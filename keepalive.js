// keepalive.js - External keep-alive monitor for 24/7 uptime
const fetch = require('node-fetch');
const path = require('path');
const fs = require('fs');

// Configuration
const CONFIG = {
    INTERVAL: 240000, // 4 minutes
    RETRY_DELAY: 30000, // 30 seconds retry delay
    MAX_RETRIES: 3,
    LOG_FILE: './keepalive.log'
};

// Get bot URL from environment or use default
const BOT_URL = process.env.BOT_URL || 
                process.env.HEROKU_APP_NAME ? 
                `https://${process.env.HEROKU_APP_NAME}.herokuapp.com` : 
                'http://localhost:10000';

// Logger function
function log(message, type = 'INFO') {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] ${type}: ${message}`;
    console.log(logMessage);
    
    // Also write to log file
    try {
        fs.appendFileSync(CONFIG.LOG_FILE, logMessage + '\n');
    } catch (error) {
        // Ignore file write errors
    }
}

// Main ping function
async function pingBot(retryCount = 0) {
    try {
        const startTime = Date.now();
        const response = await fetch(`${BOT_URL}/keep-alive`, {
            timeout: 10000 // 10 second timeout
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        const responseTime = Date.now() - startTime;
        
        log(`✅ Keep-alive SUCCESS [${responseTime}ms] | Status: ${data.status} | Sessions: ${data.active_sessions || 0} | Uptime: ${data.uptime || 'N/A'}`, 'SUCCESS');
        
        // Reset retry count on success
        return { success: true, data };
        
    } catch (error) {
        log(`❌ Keep-alive FAILED: ${error.message}`, 'ERROR');
        
        // Retry logic
        if (retryCount < CONFIG.MAX_RETRIES) {
            log(`🔄 Retry ${retryCount + 1}/${CONFIG.MAX_RETRIES} in ${CONFIG.RETRY_DELAY/1000}s...`, 'RETRY');
            await new Promise(resolve => setTimeout(resolve, CONFIG.RETRY_DELAY));
            return pingBot(retryCount + 1);
        }
        
        log(`💀 Keep-alive CRITICAL: Max retries exceeded`, 'CRITICAL');
        return { success: false, error: error.message };
    }
}

// Send status message to console
function printStatus() {
    const uptime = process.uptime();
    const days = Math.floor(uptime / 86400);
    const hours = Math.floor((uptime % 86400) / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const seconds = Math.floor(uptime % 60);
    
    log(`🕐 Monitor Uptime: ${days}d ${hours}h ${minutes}m ${seconds}s`, 'INFO');
    log(`📍 Target URL: ${BOT_URL}`, 'INFO');
    log(`⏱️  Interval: ${CONFIG.INTERVAL/1000}s`, 'INFO');
    log(`📝 Log file: ${CONFIG.LOG_FILE}`, 'INFO');
}

// Start the keep-alive monitor
async function startMonitor() {
    log('🚀 Starting Keep-Alive Monitor...', 'START');
    printStatus();
    log('🔍 Initial ping...', 'INFO');
    
    // Initial ping
    await pingBot();
    
    // Set up interval
    setInterval(async () => {
        await pingBot();
    }, CONFIG.INTERVAL);
    
    log(`✅ Keep-Alive Monitor running (every ${CONFIG.INTERVAL/1000}s)`, 'SUCCESS');
}

// ========== HANDLE PROCESS EVENTS ==========
process.on('SIGINT', () => {
    log('🛑 Received SIGINT. Shutting down...', 'SHUTDOWN');
    process.exit(0);
});

process.on('SIGTERM', () => {
    log('🛑 Received SIGTERM. Shutting down...', 'SHUTDOWN');
    process.exit(0);
});

process.on('uncaughtException', (err) => {
    log(`💥 Uncaught Exception: ${err.message}`, 'CRITICAL');
    console.error(err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
    log(`💥 Unhandled Rejection: ${reason}`, 'CRITICAL');
});

// ========== START ==========
startMonitor();

module.exports = { pingBot, startMonitor };
