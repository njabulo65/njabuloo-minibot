'use strict'

const { fana } = require('../njabulo/fana')
const {
        prepareWAMessageMedia,
        proto,
        downloadMediaMessage,
        downloadContentFromMessage
} = require('@whiskeysockets/baileys')
const { randomBytes } = require('node:crypto')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const config = require('../set')
const axios = require('axios')

const ffmpegStatic = require('ffmpeg-static')

const _execFile = promisify(execFile)
const execFileAsync = (bin, args, opts = {}) =>
        _execFile(bin === 'ffmpeg' ? (ffmpegStatic || 'ffmpeg') : bin, args, {
                maxBuffer: 64 * 1024 * 1024,
                ...opts
        })
const MAX_DURATION = 45
const SESSION_SECONDS = 60
const DEFAULT_PACK = 'Njabulo Jb'
const DEFAULT_AUTHOR = 'Fana AI'

if (!globalThis.__smdAudioStickerSessions) globalThis.__smdAudioStickerSessions = new Map()
const sessions = globalThis.__smdAudioStickerSessions

/* ───────────── Translate + Button helpers ───────────── */

let translateText = async (text, targetLang) => {
        try {
                if (!targetLang || targetLang === 'en') return text
                try {
                        const { translate } = require('@vitalets/google-translate-api')
                        const r = await translate(text, { to: targetLang })
                        return r.text
                } catch {
                        const r = await axios.get(
                                `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`,
                                { timeout: 5000 }
                        )
                        return r.data?.responseData?.translatedText || text
                }
        } catch { return text }
}

async function getChannelButtons() {
        const lang = config.LANGUAGE || 'en'
        const waChannel = await translateText('bot channel', lang)
        return [{
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                        display_text: waChannel,
                        id: 'backup channel',
                        url: config.GURL || 'https://whatsapp.com/channel/0029VbE0fXdBVJkvka7HPw3m'
                }),
        }]
}

const BANNERS = [
        'https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png',
        'https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png',
        'https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png',
]
const pickBanner = () => BANNERS[Math.floor(Math.random() * BANNERS.length)]

// Sends a prompt: Android -> interactive card w/ button, iPhone -> plain text + channel link
async function sendPrompt(njabuloai, fanaai, ms, text, isIOS) {
        try {
                if (isIOS) {
                        const lang = config.LANGUAGE || 'en'
                        const chLabel = await translateText('🌐 Channel', lang)
                        await njabuloai.sendMessage(fanaai, {
                                text: `${text}\n\n🔗 *${chLabel}:* ${config.GURL || ''}`
                        }, { quoted: ms }).catch(() => {})
                        return
                }

                const buttons = await getChannelButtons()
                await njabuloai.sendMessage(fanaai, {
                        interactiveMessage: {
                                image: { url: pickBanner() },
                                header: text,
                                buttons,
                                headerType: 1,
                        }
                }, { quoted: ms }).catch(() => {})
        } catch (e) {
                console.error('[audiosticker] sendPrompt error:', e.message)
        }
}

/* ───────────── Proto patch (audio sticker support) ───────────── */

function patchProtoInstance(p) {
        const M = p?.Message
        if (!M || M.__audioStickerPatchedV3) return

        if (M.StickerMessage) {
                const prevStickerEncode = M.StickerMessage.encode
                M.StickerMessage.encode = function (message, writer) {
                        const audio = message?.audioMessage
                        if (audio && Object.prototype.hasOwnProperty.call(message, 'audioMessage')) {
                                delete message.audioMessage
                        }
                        const w = prevStickerEncode.call(this, message, writer)
                        if (audio && M.AudioMessage) {
                                message.audioMessage = audio
                                M.AudioMessage.encode(audio, w.uint32(210).fork()).ldelim()
                        }
                        return w
                }

                if (typeof M.StickerMessage.fromObject === 'function') {
                        const prevStickerFromObj = M.StickerMessage.fromObject
                        M.StickerMessage.fromObject = function (object) {
                                const msg = prevStickerFromObj.call(this, object)
                                if (object?.audioMessage) {
                                        msg.audioMessage = M.AudioMessage?.fromObject
                                                ? M.AudioMessage.fromObject(object.audioMessage)
                                                : object.audioMessage
                                }
                                return msg
                        }
                }
        }

        const prevMsgEncode = M.encode
        M.encode = function (message, writer) {
                const asm = message?.audioStickerMessage
                if (asm) {
                        if (Object.prototype.hasOwnProperty.call(message, 'stickerMessage')) delete message.stickerMessage
                        if (Object.prototype.hasOwnProperty.call(message, 'audioStickerMessage')) delete message.audioStickerMessage
                }
                const w = prevMsgEncode.call(this, message, writer)
                if (asm && M.FutureProofMessage) {
                        message.audioStickerMessage = asm
                        M.FutureProofMessage.encode(asm, w.uint32(1074).fork()).ldelim()
                }
                return w
        }

        if (typeof M.fromObject === 'function') {
                const prevMsgFromObj = M.fromObject
                M.fromObject = function (object) {
                        const msg = prevMsgFromObj.call(this, object)
                        if (object?.audioStickerMessage) {
                                const inner = object.audioStickerMessage.message || object.audioStickerMessage
                                if (inner?.stickerMessage && object.audioStickerMessage.message?.stickerMessage?.audioMessage) {
                                        inner.stickerMessage.audioMessage = object.audioStickerMessage.message.stickerMessage.audioMessage
                                }
                                msg.audioStickerMessage = { message: inner }
                                delete msg.stickerMessage
                                if (inner) Object.setPrototypeOf(msg, inner)
                        }
                        return msg
                }
        }

        M.__audioStickerPatchedV3 = true
}

async function ensurePatched() {
        patchProtoInstance(proto)
        for (const pkg of ['baileys', '@whiskeysockets/baileys']) {
                try {
                        const mod = await import(pkg)
                        if (mod?.proto) patchProtoInstance(mod.proto)
                        if (mod?.default?.proto) patchProtoInstance(mod.default.proto)
                } catch {}
        }
}

/* ───────────── Message helpers ───────────── */

function unwrap(raw) {
        let cur = raw || {}
        for (let i = 0; i < 6 && cur; i++) {
                const next =
                        cur.ephemeralMessage?.message ||
                        cur.viewOnceMessageV2?.message ||
                        cur.viewOnceMessageV2Extension?.message ||
                        cur.viewOnceMessage?.message ||
                        cur.documentWithCaptionMessage?.message ||
                        cur.editedMessage?.message
                if (!next) break
                cur = next
        }
        return cur || {}
}

function mediaOf(rawMsg) {
        const msg = unwrap(rawMsg)
        if (msg.videoMessage) {
                const o = msg.videoMessage
                return { kind: 'video', obj: o, dl: 'video', mime: o.mimetype || 'video/mp4', seconds: Number(o.seconds || 0) }
        }
        if (msg.stickerMessage) {
                const o = msg.stickerMessage
                return { kind: 'webp', obj: o, dl: 'sticker', mime: 'image/webp', seconds: 0, isAnimated: !!o.isAnimated }
        }
        if (msg.imageMessage) {
                const o = msg.imageMessage
                return { kind: 'image', obj: o, dl: 'image', mime: o.mimetype || 'image/jpeg', seconds: 0 }
        }
        if (msg.audioMessage) {
                const o = msg.audioMessage
                return { kind: 'audio', obj: o, dl: 'audio', mime: o.mimetype || 'audio/mpeg', seconds: Number(o.seconds || 0) }
        }
        if (msg.documentMessage) {
                const o = msg.documentMessage
                const mime = String(o.mimetype || '').toLowerCase()
                if (/^video/.test(mime)) return { kind: 'video', obj: o, dl: 'document', mime, seconds: 0 }
                if (/^audio/.test(mime)) return { kind: 'audio', obj: o, dl: 'document', mime, seconds: 0 }
                if (/^image/.test(mime)) return { kind: 'image', obj: o, dl: 'document', mime, seconds: 0 }
        }
        return { kind: null }
}

async function downloadBuffer(info, mek, conn) {
        if (!info?.obj) return null
        try {
                const stream = await downloadContentFromMessage(info.obj, info.dl)
                const chunks = []
                for await (const c of stream) chunks.push(c)
                const buf = Buffer.concat(chunks)
                if (buf.length) return buf
        } catch {}
        try {
                const synthetic = {
                        key: { remoteJid: mek?.key?.remoteJid || 'status@broadcast', id: '0' },
                        message: { [`${info.dl}Message`]: info.obj }
                }
                const buf = await downloadMediaMessage(
                        synthetic,
                        'buffer',
                        {},
                        {
                                logger: { info() {}, error() {}, warn() {}, debug() {}, trace() {}, child() { return this } },
                                reuploadRequest: conn?.updateMediaMessage
                        }
                )
                if (buf?.length) return buf
        } catch {}
        return null
}

/* ───────────── Sticker building ───────────── */

function buildExifPayload(packname, author) {
        const json = {
                'sticker-pack-id': 'com.draxenmini.audiosticker',
                'sticker-pack-name': String(packname ?? ''),
                'sticker-pack-publisher': String(author ?? ''),
                emojis: ['🔊']
        }
        const exifAttr = Buffer.from([
                0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
                0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
                0x00, 0x00, 0x16, 0x00, 0x00, 0x00
        ])
        const jsonBuff = Buffer.from(JSON.stringify(json), 'utf-8')
        const exif = Buffer.concat([exifAttr, jsonBuff])
        exif.writeUIntLE(jsonBuff.length, 14, 4)
        return exif
}

function injectExifRiffFallback(webpBuffer, exifData) {
        if (
                !Buffer.isBuffer(webpBuffer) ||
                webpBuffer.length < 16 ||
                webpBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
                webpBuffer.toString('ascii', 8, 12) !== 'WEBP'
        ) return webpBuffer

        const chunks = []
        let offset = 12
        let hasVp8x = false
        let isAnim = false

        while (offset + 8 <= webpBuffer.length) {
                const id = webpBuffer.toString('ascii', offset, offset + 4)
                const size = webpBuffer.readUInt32LE(offset + 4)
                const padded = size + (size % 2)
                const end = Math.min(webpBuffer.length, offset + 8 + padded)
                const rawChunk = Buffer.from(webpBuffer.subarray(offset, end))
                if (id === 'VP8X') hasVp8x = true
                if (id === 'ANIM' || id === 'ANMF') isAnim = true
                if (id !== 'EXIF') chunks.push({ id, rawChunk })
                offset = end
        }

        if (!hasVp8x) {
                const vp8x = Buffer.alloc(18)
                vp8x.write('VP8X', 0, 4, 'ascii')
                vp8x.writeUInt32LE(10, 4)
                vp8x[8] = 0x18
                vp8x.writeUIntLE(511, 12, 3)
                vp8x.writeUIntLE(511, 15, 3)
                chunks.unshift({ id: 'VP8X', rawChunk: vp8x })
        } else {
                const e = chunks.find(c => c.id === 'VP8X')
                if (e && e.rawChunk.length >= 18) {
                        e.rawChunk[8] |= 0x08
                        if (isAnim) e.rawChunk[8] |= 0x02
                }
        }

        const padByte = exifData.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0)
        const exifHeader = Buffer.alloc(8)
        exifHeader.write('EXIF', 0, 4, 'ascii')
        exifHeader.writeUInt32LE(exifData.length, 4)
        chunks.push({ id: 'EXIF', rawChunk: Buffer.concat([exifHeader, exifData, padByte]) })

        const body = Buffer.concat(chunks.map(c => c.rawChunk))
        const header = Buffer.alloc(12)
        header.write('RIFF', 0, 4, 'ascii')
        header.writeUInt32LE(body.length + 4, 4)
        header.write('WEBP', 8, 4, 'ascii')
        return Buffer.concat([header, body])
}

async function addStickerExif(webpBuffer, packname, author) {
        const exifData = buildExifPayload(packname, author)
        try {
                const webpMod = await import('node-webpmux')
                const WebpImage = webpMod.default?.Image || webpMod.Image || webpMod.default
                if (WebpImage) {
                        const img = new WebpImage()
                        await img.load(webpBuffer)
                        img.exif = exifData
                        return await img.save(null)
                }
        } catch {}
        return injectExifRiffFallback(webpBuffer, exifData)
}

function isWebpAnimated(buf) {
        if (!Buffer.isBuffer(buf) || buf.length < 22) return false
        if (buf.toString('ascii', 12, 16) === 'VP8X' && (buf[20] & 0x02) !== 0) return true
        return buf.includes(Buffer.from('ANIM'))
}

async function videoBufferToAnimatedWebp(buffer) {
        const tmpId = randomBytes(6).toString('hex')
        const inPath = path.join(os.tmpdir(), `as_vid_${tmpId}.mp4`)
        const outPath = path.join(os.tmpdir(), `as_out_${tmpId}.webp`)

        const encodeAttempt = async (fps, qv) => {
                await execFileAsync('ffmpeg', [
                        '-y', '-i', inPath,
                        '-t', String(MAX_DURATION),
                        '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
                        '-c:v', 'libwebp',
                        '-lossless', '0',
                        '-compression_level', '6',
                        '-q:v', String(qv),
                        '-loop', '0',
                        '-preset', 'picture',
                        '-an',
                        '-vsync', '0',
                        outPath
                ])
                return await fs.readFile(outPath)
        }

        try {
                await fs.writeFile(inPath, buffer)
                const profiles = [[10, 50], [8, 36], [6, 24], [5, 16]]
                let webp = null
                for (const [fps, qv] of profiles) {
                        webp = await encodeAttempt(fps, qv)
                        if (webp.length <= 880 * 1024) break
                }
                return webp
        } finally {
                await fs.unlink(inPath).catch(() => {})
                await fs.unlink(outPath).catch(() => {})
        }
}

async function imageBufferToWebp(buffer) {
        try {
                const sharp = require('sharp')
                return await sharp(buffer, { animated: true })
                        .rotate()
                        .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
                        .webp({ quality: 82 })
                        .toBuffer()
        } catch {
                const tmpId = randomBytes(6).toString('hex')
                const inPath = path.join(os.tmpdir(), `as_img_${tmpId}.jpg`)
                const outPath = path.join(os.tmpdir(), `as_img_out_${tmpId}.webp`)
                try {
                        await fs.writeFile(inPath, buffer)
                        await execFileAsync('ffmpeg', [
                                '-y', '-i', inPath,
                                '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1',
                                '-c:v', 'libwebp',
                                '-lossless', '0',
                                '-q:v', '80',
                                '-an',
                                outPath
                        ])
                        return await fs.readFile(outPath)
                } finally {
                        await fs.unlink(inPath).catch(() => {})
                        await fs.unlink(outPath).catch(() => {})
                }
        }
}

async function buildStickerWithExif(buffer, kind, packname, author) {
        let rawWebp = buffer
        if (kind === 'video') rawWebp = await videoBufferToAnimatedWebp(buffer)
        else if (kind === 'image') rawWebp = await imageBufferToWebp(buffer)
        return await addStickerExif(rawWebp, packname, author)
}

/* ───────────── Audio building ───────────── */

function parseFfmpegDuration(stderrText) {
        const matches = [...String(stderrText || '').matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)]
        if (!matches.length) return 0
        const last = matches[matches.length - 1]
        const sec = Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])
        return Number.isFinite(sec) ? sec : 0
}

function generateWaveform(seedBuf, length = 64) {
        const wf = Buffer.alloc(length)
        for (let i = 0; i < length; i++) {
                const b = seedBuf && seedBuf.length ? seedBuf[(i * 19 + 7) % seedBuf.length] : i * 11
                wf[i] = 18 + (b % 76)
        }
        return wf
}

async function convertToOggOpus(buffer, ext = 'mp3') {
        const tmpId = randomBytes(6).toString('hex')
        const inPath = path.join(os.tmpdir(), `ptt_in_${tmpId}.${ext}`)
        const outPath = path.join(os.tmpdir(), `ptt_out_${tmpId}.ogg`)
        try {
                await fs.writeFile(inPath, buffer)
                const { stderr } = await execFileAsync('ffmpeg', [
                        '-y', '-i', inPath,
                        '-vn',
                        '-map', '0:a:0',
                        '-t', String(MAX_DURATION),
                        '-af', 'aresample=48000:async=1:first_pts=0',
                        '-c:a', 'libopus',
                        '-b:a', '48k',
                        '-vbr', 'on',
                        '-compression_level', '10',
                        '-ac', '1',
                        '-ar', '48000',
                        '-application', 'audio',
                        '-avoid_negative_ts', 'make_zero',
                        '-f', 'ogg',
                        outPath
                ])
                const oggBuffer = await fs.readFile(outPath)
                if (!oggBuffer || oggBuffer.length < 200) throw new Error('Audio output is empty or too short.')
                return { oggBuffer, realSeconds: parseFfmpegDuration(stderr) }
        } finally {
                await fs.unlink(inPath).catch(() => {})
                await fs.unlink(outPath).catch(() => {})
        }
}

async function buildAudioMessageFromBuffer(conn, buffer, ext, fallbackSeconds = 0) {
        const { oggBuffer, realSeconds } = await convertToOggOpus(buffer, ext)

        const { audioMessage } = await prepareWAMessageMedia(
                { audio: oggBuffer, mimetype: 'audio/ogg; codecs=opus', ptt: true },
                { upload: conn.waUploadToServer }
        )

        const chosenSec = realSeconds > 0 ? realSeconds : fallbackSeconds > 0 ? fallbackSeconds : 5
        audioMessage.seconds = Math.max(1, Math.min(MAX_DURATION, Math.round(chosenSec)))
        audioMessage.ptt = true
        audioMessage.mimetype = 'audio/ogg; codecs=opus'
        if (!audioMessage.waveform || !audioMessage.waveform.length) {
                audioMessage.waveform = generateWaveform(oggBuffer)
        }
        return audioMessage
}

async function sendCombinedAudioSticker(conn, chat, stickerBuffer, isAnimated, audioMsg) {
        await ensurePatched()

        const prepared = await prepareWAMessageMedia(
                { sticker: stickerBuffer, isAnimated },
                { upload: conn.waUploadToServer }
        )

        prepared.stickerMessage.isAnimated = Boolean(isAnimated)
        prepared.stickerMessage.audioMessage = audioMsg

        const payload = {
                __proto__: prepared,
                audioStickerMessage: { message: prepared },
                messageContextInfo: { messageSecret: randomBytes(32) }
        }

        await conn.relayMessage(chat, payload, {})
}

/* ───────────── Sessions ───────────── */

function clearSession(key) {
        const s = sessions.get(key)
        if (s?.timer) clearTimeout(s.timer)
        sessions.delete(key)
}

function audioExt(info) {
        if (info.kind === 'video') return 'mp4'
        if (/ogg|opus/i.test(info.mime)) return 'ogg'
        if (/mp4|m4a|aac/i.test(info.mime)) return 'm4a'
        return 'mp3'
}

/* ───────────── Command ───────────── */

fana({
        nomCom: "audiosticker",
        alias: ["asticker", "ssticker", "soundsticker", "asound", "as"],
        categorie: "General",
        reaction: "🔊",
        use: ".audiosticker",
}, async (fanaai, njabuloai, commandeOptions) => {
        const { ms, msgRepondu, repondre, auteurMessage, isIOS } = commandeOptions
        const key = auteurMessage || fanaai

        try {
                const targetContent = msgRepondu || ms.message
                const info = mediaOf(targetContent)

                if (!info.kind) {
                        return await sendPrompt(
                                njabuloai, fanaai, ms,
                                "⚠️ Reply to an *image*, *video*, or *audio* with .audiosticker",
                                isIOS
                        )
                }

                // ========== Existing session (2-step flow) ==========
                const existing = sessions.get(key)
                if (existing) {
                        clearSession(key)

                        // Step 2a: sticker saved → new is audio
                        if (info.kind === 'audio' && existing.sticker) {
                                const audioBuffer = await downloadBuffer(info, ms, njabuloai)
                                if (!audioBuffer) throw new Error("Couldn't download audio")

                                const ext = audioExt(info)
                                const audioMsg = await buildAudioMessageFromBuffer(njabuloai, audioBuffer, ext, info.seconds)
                                await sendCombinedAudioSticker(njabuloai, fanaai, existing.sticker, existing.isAnimated, audioMsg)
                                return
                        }

                        // Step 2b: audio saved → new is image/video/sticker
                        if ((info.kind === 'image' || info.kind === 'video' || info.kind === 'webp') && existing.audio) {
                                const mediaBuffer = await downloadBuffer(info, ms, njabuloai)
                                if (!mediaBuffer) throw new Error("Couldn't download media")

                                const stickerBuffer = await buildStickerWithExif(mediaBuffer, info.kind, DEFAULT_PACK, DEFAULT_AUTHOR)
                                const isAnimated = (info.kind === 'video' || info.kind === 'webp') && isWebpAnimated(stickerBuffer)
                                await sendCombinedAudioSticker(njabuloai, fanaai, stickerBuffer, isAnimated, existing.audio)
                                return
                        }
                }

                // ========== Video → one-step ==========
                if (info.kind === 'video') {
                        const videoBuffer = await downloadBuffer(info, ms, njabuloai)
                        if (!videoBuffer) throw new Error("Couldn't download video")

                        const stickerBuffer = await buildStickerWithExif(videoBuffer, 'video', DEFAULT_PACK, DEFAULT_AUTHOR)
                        const isAnimated = isWebpAnimated(stickerBuffer)

                        const audioMsg = await buildAudioMessageFromBuffer(njabuloai, videoBuffer, 'mp4', info.seconds || 5)

                        await sendCombinedAudioSticker(njabuloai, fanaai, stickerBuffer, isAnimated, audioMsg)
                        return
                }

                // ========== Image → save sticker, ask for audio ==========
                if (info.kind === 'image') {
                        const imageBuffer = await downloadBuffer(info, ms, njabuloai)
                        if (!imageBuffer) throw new Error("Couldn't download image")

                        const stickerBuffer = await buildStickerWithExif(imageBuffer, 'image', DEFAULT_PACK, DEFAULT_AUTHOR)

                        const timer = setTimeout(() => clearSession(key), SESSION_SECONDS * 1000)
                        sessions.set(key, { sticker: stickerBuffer, isAnimated: false, timer })

                        await njabuloai.sendMessage(fanaai, { sticker: stickerBuffer }, { quoted: ms })
                        return await sendPrompt(
                                njabuloai, fanaai, ms,
                                `✅ Sticker ready!\n\n📌 Reply with an *audio* within ${SESSION_SECONDS}s to attach sound.`,
                                isIOS
                        )
                }

                // ========== Sticker → save it, ask for audio ==========
                if (info.kind === 'webp') {
                        const webpBuffer = await downloadBuffer(info, ms, njabuloai)
                        if (!webpBuffer) throw new Error("Couldn't download sticker")

                        const stickerBuffer = await addStickerExif(webpBuffer, DEFAULT_PACK, DEFAULT_AUTHOR)
                        const isAnimated = isWebpAnimated(stickerBuffer)

                        const timer = setTimeout(() => clearSession(key), SESSION_SECONDS * 1000)
                        sessions.set(key, { sticker: stickerBuffer, isAnimated, timer })

                        return await sendPrompt(
                                njabuloai, fanaai, ms,
                                `✅ Sticker saved!\n\n📌 Reply with an *audio* within ${SESSION_SECONDS}s to attach sound.`,
                                isIOS
                        )
                }

                // ========== Audio → save audio, ask for image/video/sticker ==========
                if (info.kind === 'audio') {
                        const audioBuffer = await downloadBuffer(info, ms, njabuloai)
                        if (!audioBuffer) throw new Error("Couldn't download audio")

                        const ext = audioExt(info)
                        const audioMsg = await buildAudioMessageFromBuffer(njabuloai, audioBuffer, ext, info.seconds)

                        const timer = setTimeout(() => clearSession(key), SESSION_SECONDS * 1000)
                        sessions.set(key, { audio: audioMsg, timer })

                        return await sendPrompt(
                                njabuloai, fanaai, ms,
                                `✅ Audio saved!\n\n📌 Reply with an *image*, *video*, or *sticker* within ${SESSION_SECONDS}s to create an audio sticker.`,
                                isIOS
                        )
                }

        } catch (e) {
                console.error('[audiosticker] Error:', e)
                await sendPrompt(
                        njabuloai, fanaai, ms,
                        `❌ Error: ${e.message}`,
                        isIOS
                )
        }
})
