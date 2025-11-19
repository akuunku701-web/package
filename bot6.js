/*  bot.js  — WhatsApp Bot FIXED v8.10  */
/*  + Command prefix changed to . (dot)  */
/*  + Private: Interactive buttons, Group: Text menu  */
/*  + Online indicator & typing simulation  */
/*  + API Key management added  */
/*  + NO CODE DELETED - All features intact  */

const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  delay
} = require('atexovi-baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const question = (txt) => new Promise((resolve) => rl.question(txt, resolve));

/* ---------- FIX #1: MODULE IMPORT WITH ERROR HANDLING ---------- */
let gameModule, youtubeModule, tiktokModule, modeModule, grupModule;

try {
  gameModule = require('./game.js');
  console.log('✔ game.js loaded');
} catch (e) {
  console.error('✗ game.js error:', e.message);
  process.exit(1);
}

try {
  youtubeModule = require('./youtube.js');
  console.log('✔ youtube.js loaded');
} catch (e) {
  console.warn('⚠ youtube.js missing - features disabled');
  youtubeModule = {
    init: () => {},
    handleSearch: () => 'YouTube module tidak tersedia',
    handleAudioDownload: async () => {},
    handleVideoDownload: async () => {},
    handleInfo: () => 'YouTube module tidak tersedia'
  };
}

try {
  tiktokModule = require('./tiktok.js');
  console.log('✔ tiktok.js loaded');
} catch (e) {
  console.warn('⚠ tiktok.js missing - features disabled');
  tiktokModule = {
    init: () => {},
    handleDownload: async () => {}
  };
}

try {
  modeModule = require('./mode.js');
  console.log('✔ mode.js loaded');
} catch (e) {
  console.error('✗ mode.js error:', e.message);
  process.exit(1);
}

try {
  grupModule = require('./grup.js');
  console.log('✔ grup.js loaded');
} catch (e) {
  console.error('✗ grup.js error:', e.message);
  process.exit(1);
}

/* ---------- CONFIG ---------- */
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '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';
const ADMIN_NUMBER = '6285143835394@s.whatsapp.net';
const SUKRI_NUMBER = '6285143835394@s.whatsapp.net';
const SUKRI_NAME = 'Ivory';
const BOT_NAME = 'Multi-Feature Bot';
const BOT_VERSION = '8.10';
const COPYRIGHT = 'Sukri Mardana 2025';
const ADMIN_LINK = 'https://wa.me/6285143835394';

const USE_QR_CODE_ONLY = true;

const DATA_DIR = './data';
const SUKRI_MEMORY = path.join(DATA_DIR, 'sukri_memory.json');
const USER_SETTINGS = path.join(DATA_DIR, 'user_settings.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------- FIX #2: IMPROVED FILE OPERATIONS ---------- */
const loadData = (f) => {
  try {
    if (!fs.existsSync(f)) return {};
    const data = JSON.parse(fs.readFileSync(f, 'utf8'));
    return (data && typeof data === 'object') ? data : {};
  } catch (err) {
    console.warn(`Warning: Could not load ${f}, returning empty object`);
    return {};
  }
};

const saveData = (f, d) => {
  try {
    const dir = path.dirname(f);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(f, JSON.stringify(d, null, 2));
    return true;
  } catch (error) {
    console.error(`Error saving ${f}:`, error.message);
    return false;
  }
};

/* ---------- INITIALIZE MODULES ---------- */
gameModule.initGameData();
youtubeModule.init();
tiktokModule.init();
modeModule.init();

/* ---------- GLOBAL VARIABLES ---------- */
let aiSessions = {};
let botActive = true;
let userTimezones = {};
let globalSock = null;
let OWNER_NUMBER = '';
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 10;

/* ---------- FIX: PROCESSED MESSAGES TRACKER (Prevent Double Messages) ---------- */
const processedMessages = new Map();
const MESSAGE_EXPIRY = 60000; // 1 minute

function isMessageProcessed(messageId) {
  if (!messageId) return false;
  return processedMessages.has(messageId);
}

function markMessageProcessed(messageId) {
  if (!messageId) return;
  processedMessages.set(messageId, Date.now());
}

// Clean up old processed messages
setInterval(() => {
  const now = Date.now();
  let cleaned = 0;
  
  for (const [msgId, timestamp] of processedMessages.entries()) {
    if (now - timestamp > MESSAGE_EXPIRY) {
      processedMessages.delete(msgId);
      cleaned++;
    }
  }
  
  if (cleaned > 0) {
    console.log(`Cleaned ${cleaned} old message IDs`);
  }
}, 30000); // Every 30 seconds

/* ---------- FIX #8: IMPROVED COOLDOWN WITH CLEANUP ---------- */
const cooldowns = new Map();
const COOLDOWN_TIME = 1000;
const COOLDOWN_CLEANUP_INTERVAL = 5 * 60 * 1000;
const COOLDOWN_MAX_AGE = 10 * 60 * 1000;

function checkCooldown(userId, chatId) {
  if (!userId || !chatId) return true;

  const key = `user_${userId}_chat_${chatId}`;
  const now = Date.now();
  const last = cooldowns.get(key) || 0;

  if (now - last < COOLDOWN_TIME) {
    return false;
  }

  cooldowns.set(key, now);
  return true;
}

setInterval(() => {
  const now = Date.now();
  let cleaned = 0;

  for (const [key, timestamp] of cooldowns.entries()) {
    if (now - timestamp > COOLDOWN_MAX_AGE) {
      cooldowns.delete(key);
      cleaned++;
    }
  }

  if (cleaned > 0) {
    console.log(`Cleaned ${cleaned} old cooldown entries`);
  }
}, COOLDOWN_CLEANUP_INTERVAL);

/* ---------- FIX #7: SESSION CLEANUP SYSTEM ---------- */
function cleanupOldSessions() {
  const SESSION_TIMEOUT = 60 * 60 * 1000;
  const now = Date.now();
  let cleaned = 0;

  if (gameModule.gameSessions && typeof gameModule.gameSessions === 'object') {
    for (const [chatId, session] of Object.entries(gameModule.gameSessions)) {
      if (session && !session.active && (now - (session.startTime || 0)) > SESSION_TIMEOUT) {
        delete gameModule.gameSessions[chatId];
        cleaned++;
      }
    }
  }

  if (cleaned > 0) {
    console.log(`Session cleanup: Removed ${cleaned} old sessions`);
  }
}

setInterval(cleanupOldSessions, 30 * 60 * 1000);

/* ---------- FIX NEW: AI SESSIONS CLEANUP (Memory Leak Fix) ---------- */
function cleanupAISessions() {
  const AI_SESSION_TIMEOUT = 2 * 60 * 60 * 1000;
  const now = Date.now();
  let cleaned = 0;

  for (const [chatId, session] of Object.entries(aiSessions)) {
    if (session && session.lastActivity && (now - session.lastActivity > AI_SESSION_TIMEOUT)) {
      delete aiSessions[chatId];
      cleaned++;
    }
  }

  if (cleaned > 0) {
    console.log(`AI Session cleanup: Removed ${cleaned} old AI sessions`);
  }
}

setInterval(cleanupAISessions, 30 * 60 * 1000);

/* ---------- NEW: PRESENCE & TYPING SIMULATION ---------- */
async function simulateTyping(sock, jid, duration = 2000) {
  try {
    await sock.sendPresenceUpdate('composing', jid);
    await delay(duration);
    await sock.sendPresenceUpdate('paused', jid);
  } catch (error) {
    console.error('Typing simulation error:', error.message);
  }
}

async function setOnlinePresence(sock) {
  try {
    await sock.sendPresenceUpdate('available');
  } catch (error) {
    console.error('Presence update error:', error.message);
  }
}

/* ---------- FIX: INTERACTIVE GUI FUNCTIONS WITH GROUP DETECTION ---------- */
async function sendButtonMessage(sock, jid, text, buttons, footer = '') {
  try {
    if (!sock || !jid) return false;

    const isGroup = jid.endsWith('@g.us');
    
    if (isGroup) {
      let textMenu = text + '\n\n';
      buttons.forEach((btn, idx) => {
        const commandMap = {
          'menu_games': '.gemes',
          'menu_sosmed': '.sosmed',
          'menu_ai': '.ai_mode',
          'menu_help': '.help'
        };
        const cmd = commandMap[btn.id] || '';
        textMenu += `${idx + 1}. ${btn.text}`;
        if (cmd) textMenu += ` → ${cmd}`;
        textMenu += '\n';
      });
      if (footer) textMenu += `\n${footer}`;
      
      await sock.sendMessage(jid, { text: textMenu });
      return true;
    }

    const buttonMessage = {
      text: text || 'Menu',
      footer: footer || '',
      buttons: buttons.map((btn, index) => ({
        buttonId: btn.id || `btn_${index}`,
        buttonText: { displayText: btn.text || `Option ${index + 1}` },
        type: 1
      })),
      headerType: 1
    };

    await sock.sendMessage(jid, buttonMessage);
    return true;
  } catch (error) {
    console.error('Error send button:', error.message);
    return false;
  }
}

async function sendListMessage(sock, jid, title, description, buttonText, sections, footer = '') {
  try {
    if (!sock || !jid) return false;

    const isGroup = jid.endsWith('@g.us');
    
    if (isGroup) {
      let textMenu = `*${title}*\n\n${description}\n\n`;
      
      sections.forEach(section => {
        textMenu += `*${section.title}*\n`;
        section.rows.forEach((row, idx) => {
          const commandMap = {
            'game_mudah': '.mudah',
            'game_normal': '.normal',
            'game_sulit': '.sulit',
            'game_cekskor': '.cek_skor',
            'game_peringkat': '.peringkat',
            'game_peringkat_mudah': '.peringkatmudah',
            'game_peringkat_normal': '.peringkatnormal',
            'game_peringkat_sulit': '.peringkatsulit',
            'game_tutorial': '.gemes',
            'game_daftar': '.daftar Wilson',
            'menu_utama': '.menu'
          };
          const cmd = commandMap[row.rowId] || '';
          textMenu += `${idx + 1}. ${row.title}`;
          if (cmd) textMenu += ` → ${cmd}`;
          textMenu += `\n   ${row.description}\n`;
        });
        textMenu += '\n';
      });
      
      if (footer) textMenu += `${footer}`;
      
      await sock.sendMessage(jid, { text: textMenu });
      return true;
    }

    const listMessage = {
      text: description || 'Menu',
      footer: footer || '',
      title: title || 'Menu',
      buttonText: buttonText || 'Pilih',
      sections: sections || []
    };

    await sock.sendMessage(jid, listMessage);
    return true;
  } catch (error) {
    console.error('Error send list:', error.message);
    return false;
  }
}

async function sendMainMenu(sock, jid) {
  const buttons = [
    { id: 'menu_games', text: '🎮 Game Tebak Kata' },
    { id: 'menu_sosmed', text: '📱 Sosial Media' },
    { id: 'menu_ai', text: '🤖 AI Chat' },
    { id: 'menu_help', text: 'ℹ Help' }
  ];

  const text = `*🎉 SELAMAT DATANG! 🎉*

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 🤖 ${BOT_NAME}  ┃
┃ v${BOT_VERSION}  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

Pilih menu di bawah untuk mulai!`;

  return await sendButtonMessage(sock, jid, text, buttons, `© ${COPYRIGHT}`);
}

async function sendGameMenuList(sock, jid) {
  const sections = [
    {
      title: "🎮 PILIH MODE GAME",
      rows: [
        {
          title: "🟢 Mode Mudah",
          description: "Kata 5 huruf • 3 poin/benar",
          rowId: "game_mudah"
        },
        {
          title: "🟡 Mode Normal",
          description: "Kata 6-8 huruf • 5 poin/benar",
          rowId: "game_normal"
        },
        {
          title: "🔴 Mode Sulit",
          description: "Kata 9+ huruf • 8 poin/benar",
          rowId: "game_sulit"
        }
      ]
    },
    {
      title: "🏆 PERINGKAT & SKOR",
      rows: [
        {
          title: "📊 Cek Skor Saya",
          description: "Lihat skor & ranking kamu",
          rowId: "game_cekskor"
        },
        {
          title: "🥇 Top 5 Overall",
          description: "Peringkat gabungan semua mode",
          rowId: "game_peringkat"
        },
        {
          title: "🟢 Top 5 Mudah",
          description: "Peringkat mode mudah",
          rowId: "game_peringkat_mudah"
        },
        {
          title: "🟡 Top 5 Normal",
          description: "Peringkat mode normal",
          rowId: "game_peringkat_normal"
        },
        {
          title: "🔴 Top 5 Sulit",
          description: "Peringkat mode sulit",
          rowId: "game_peringkat_sulit"
        }
      ]
    },
    {
      title: "🎓 BANTUAN & INFO",
      rows: [
        {
          title: "ℹ Cara Main",
          description: "Tutorial lengkap game",
          rowId: "game_tutorial"
        },
        {
          title: "✋ Daftar Pemain",
          description: "Daftar untuk main game",
          rowId: "game_daftar"
        },
        {
          title: "🏠 Menu Utama",
          description: "Kembali ke menu utama bot",
          rowId: "menu_utama"
        }
      ]
    }
  ];

  return await sendListMessage(
    sock,
    jid,
    "🎮 GAME TEBAK KATA",
    "Pilih mode game atau lihat peringkat!\n\n🎓 Tips: Kumpulkan poin sebanyak-banyaknya!",
    "🎯 Pilih Menu",
    sections,
    `© ${COPYRIGHT}`
  );
}

/* ---------- FIX #5: IMPROVED INTERACTIVE RESPONSE HANDLER ---------- */
async function handleInteractiveResponse(m, userId, pushName, chatId, isGroup, sock) {
  let selectedId = null;

  try {
    if (m.message?.buttonsResponseMessage) {
      selectedId = m.message.buttonsResponseMessage.selectedButtonId;
    } else if (m.message?.listResponseMessage) {
      selectedId = m.message.listResponseMessage.singleSelectReply.selectedRowId;
    }

    if (!selectedId) return null;

    console.log(`📱 Interactive: ${selectedId}`);

    let response = null;

    if (selectedId === 'menu_games') {
      await sendGameMenuList(sock, chatId);
      return 'ok';
    }
    else if (selectedId === 'menu_sosmed') {
      response = handleSosmedMenu();
    }
    else if (selectedId === 'menu_ai') {
      response = modeModule.handleAIMode();
    }
    else if (selectedId === 'menu_help') {
      response = handleHelp();
    }
    else if (selectedId === 'game_mudah') {
      response = await handleTebakKataInteractive(chatId, userId, 'mudah', isGroup);
    }
    else if (selectedId === 'game_normal') {
      response = await handleTebakKataInteractive(chatId, userId, 'normal', isGroup);
    }
    else if (selectedId === 'game_sulit') {
      response = await handleTebakKataInteractive(chatId, userId, 'sulit', isGroup);
    }
    else if (selectedId === 'game_petunjuk') {
      response = await handleHint(chatId, userId, pushName);
    }
    else if (selectedId === 'game_menyerah') {
      response = gameModule.handleMenyerah(chatId);
    }
    else if (selectedId.startsWith('game_next_')) {
      const diff = selectedId.replace('game_next_', '');
      response = await handleTebakKataInteractive(chatId, userId, diff, isGroup);
    }
    else if (selectedId === 'game_cekskor') {
      response = await handleCheckScore(userId, pushName);
    }
    else if (selectedId === 'game_peringkat') {
      response = gameModule.handleLeaderboard();
    }
    else if (selectedId === 'game_peringkat_mudah') {
      response = gameModule.handlePeringkatMudah();
    }
    else if (selectedId === 'game_peringkat_normal') {
      response = gameModule.handlePeringkatNormal();
    }
    else if (selectedId === 'game_peringkat_sulit') {
      response = gameModule.handlePeringkatSulit();
    }
    else if (selectedId === 'game_tutorial') {
      response = handleGamesMenu();
    }
    else if (selectedId === 'game_daftar') {
      response = handleRegistration(userId, pushName);
    }
    else if (selectedId === 'menu_utama') {
      response = handleStart();
    }

    return response;
  } catch (error) {
    console.error('Error in handleInteractiveResponse:', error);
    return 'Terjadi error, coba lagi nanti';
  }
}

/* ---------- USER SETTINGS SYSTEM ---------- */
function getUserSettings(userId) {
  const settings = loadData(USER_SETTINGS);
  if (!settings[userId]) {
    settings[userId] = {
      timezone: 'Asia/Makassar',
      manualTimeOffset: 0,
      useManualTime: false,
      autoDetectTime: true
    };
    saveData(USER_SETTINGS, settings);
  }
  return settings[userId];
}

function updateUserSettings(userId, updates) {
  const settings = loadData(USER_SETTINGS);
  if (!settings[userId]) settings[userId] = {};
  Object.assign(settings[userId], updates);
  saveData(USER_SETTINGS, settings);
}

/* ---------- MEMORY SUKRI ---------- */
function getSukriMemory(userId) {
  const memory = loadData(SUKRI_MEMORY);
  if (!memory[userId]) {
    memory[userId] = {
      name: SUKRI_NAME,
      lastChat: 0,
      mood: 'happy',
      conversationCount: 0,
      favoriteTopics: [],
      lastGreetingDate: null,
      lastMealAskDate: null,
      mealConversationDone: false,
      conversationHistory: [],
      lastUserMessage: '',
      lastBotMessage: ''
    };
    saveData(SUKRI_MEMORY, memory);
  }
  return memory[userId];
}

function updateSukriMemory(userId, updates) {
  const memory = loadData(SUKRI_MEMORY);
  if (!memory[userId]) memory[userId] = {};
  Object.assign(memory[userId], updates);
  memory[userId].lastChat = Date.now();
  memory[userId].conversationCount = (memory[userId].conversationCount || 0) + 1;
  saveData(SUKRI_MEMORY, memory);
}

/* ---------- TIME SYSTEM ---------- */
function getCurrentDateString() {
  return new Date().toISOString().split('T')[0];
}

async function getAccurateTimeForUser(userId) {
  const settings = getUserSettings(userId);

  if (settings.useManualTime && settings.manualTimeOffset !== 0) {
    return getManualTimeWithOffset(settings.manualTimeOffset);
  }

  try {
    const systemTime = getSystemTime(settings.timezone);
    if (systemTime.isAccurate) return systemTime;

    const apiTime = await getAPITime(settings.timezone);
    if (apiTime.isAccurate) return apiTime;

    return getManualTime(settings.timezone);
  } catch (error) {
    return getManualTime(settings.timezone);
  }
}

function getSystemTime(timezone) {
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('id-ID', {
      timeZone: timezone,
      hour: 'numeric',
      minute: 'numeric',
      hour12: false
    });

    const dateFormatter = new Intl.DateTimeFormat('id-ID', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });

    const timeString = formatter.format(now);
    const [hour, minute] = timeString.split(':').map(Number);
    const today = dateFormatter.format(now);

    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
      throw new Error('Invalid time from system');
    }

    const formatted = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    const timeOfDay = getTimeOfDay(hour);

    return {
      hour, minute, formatted, today,
      dateString: getCurrentDateString(),
      timeOfDay,
      greeting: `Selamat ${timeOfDay}`,
      timezone: timezone.replace('Asia/', ''),
      source: 'system',
      isAccurate: true
    };
  } catch (error) {
    throw new Error('System time failed');
  }
}

async function getAPITime(timezone) {
  try {
    const response = await axios.get(`http://worldtimeapi.org/api/timezone/${timezone}`, { timeout: 5000 });
    const datetime = new Date(response.data.datetime);
    const hour = datetime.getHours();
    const minute = datetime.getMinutes();
    const formatted = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    const timeOfDay = getTimeOfDay(hour);

    return {
      hour, minute, formatted,
      today: datetime.toLocaleDateString('id-ID'),
      dateString: getCurrentDateString(),
      timeOfDay,
      greeting: `Selamat ${timeOfDay}`,
      timezone: timezone.replace('Asia/', ''),
      source: 'worldtimeapi',
      isAccurate: true
    };
  } catch (error) {
    console.error('Error in getAPITime:', error.message);
    throw new Error('API time failed');
  }
}

function getManualTime(timezone) {
  const now = new Date();
  let offset = 8;

  if (timezone === 'Asia/Jakarta') offset = 7;
  else if (timezone === 'Asia/Jayapura') offset = 9;

  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const localTime = new Date(utc + (offset * 3600000));

  const hour = localTime.getHours();
  const minute = localTime.getMinutes();
  const formatted = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
  const timeOfDay = getTimeOfDay(hour);

  return {
    hour, minute, formatted,
    today: localTime.toLocaleDateString('id-ID'),
    dateString: getCurrentDateString(),
    timeOfDay,
    greeting: `Selamat ${timeOfDay}`,
    timezone: timezone.replace('Asia/', ''),
    source: 'manual',
    isAccurate: true
  };
}

function getManualTimeWithOffset(offsetHours) {
  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const localTime = new Date(utc + (offsetHours * 3600000));

  const hour = localTime.getHours();
  const minute = localTime.getMinutes();
  const formatted = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
  const timeOfDay = getTimeOfDay(hour);

  let timezone = 'Custom';
  if (offsetHours === 7) timezone = 'WIB';
  else if (offsetHours === 8) timezone = 'WITA';
  else if (offsetHours === 9) timezone = 'WIT';

  return {
    hour, minute, formatted,
    today: localTime.toLocaleDateString('id-ID'),
    dateString: getCurrentDateString(),
    timeOfDay,
    greeting: `Selamat ${timeOfDay}`,
    timezone,
    source: 'manual_offset',
    isAccurate: true
  };
}

function getTimeOfDay(hour) {
  if (hour >= 4 && hour < 11) return 'pagi';
  else if (hour >= 11 && hour < 15) return 'siang';
  else if (hour >= 15 && hour < 19) return 'sore';
  else return 'malam';
}

/* ---------- MENU HANDLERS ---------- */
function handleStart() {
  return `*🎉 SELAMAT DATANG! 🎉*

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 🤖 ${BOT_NAME}  ┃
┃ v${BOT_VERSION}  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

✅ *MENU UTAMA:*
• .gemes - Game Tebak Kata
• .sosmed - Download Sosmed
• .ai_mode - Mode AI Chat
• .help - Bantuan lengkap

💡 *TIPS:*
• Daftar dulu: .daftar
• Cek skor: .cek_skor
• Setting jam: .settingsjam

*Admin:* ${ADMIN_LINK}

© ${COPYRIGHT}`;
}

function handleHelp() {
  return `*ℹ BANTUAN BOT*

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 🎮 *GAME MENU:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• .gemes - Buka menu game
• .mudah - Mode mudah
• .normal - Mode normal
• .sulit - Mode sulit
• .petunjuk - Minta petunjuk
• .cekpetunjuk - Cek sisa
• .m - Menyerah
• .next - Soal baru
• .daftar - Daftar pemain
• .cek_skor - Skor kamu
• .peringkat - Top 5 overall
• .peringkatmudah - Top 5 mudah
• .peringkatnormal - Top 5 normal
• .peringkatsulit - Top 5 sulit

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 📱 *SOSMED DOWNLOAD:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• .yts <judul> - Cari YouTube
• .yta <url> - Audio YouTube
• .ytv <url> - Video YouTube
• .ytinfo <url> - Info video
• .tiktok <url> - Download TikTok

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 🤖 *AI MODE:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• .mode_normal - AI Normal
• .mode_creative - AI Kreatif
• .mode_gaul - AI Gaul
• .mode_boy - AI Cowok
• .ai_sukri - Mode Sukri
• .ai_off - Matikan AI

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ ⏰ *WAKTU & SETTING:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• .cekjam - Cek waktu
• .timezone <wib/wita/wit> - Set zona
• .settingsjam - Setting jam

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ ⚙️ *ADMIN ONLY:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• .addgrup - Tambah grup aktif
• .removegrup - Hapus grup
• .listgrup - Daftar grup
• .antilink on/off - Toggle anti-link
• .stop_game - Hentikan game
• .addkey <api_key> - Tambah API key
• .deleteapi <index> - Hapus API key
• .listapi - Lihat daftar API key

*Admin:* ${ADMIN_LINK}

© ${COPYRIGHT}`;
}

function handleSosmedMenu() {
  return `*📱 SOSMED DOWNLOAD*

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 🎥 *YOUTUBE:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• .yts <judul> - Cari video
• .yta <url> - Download audio
• .ytv <url> - Download video
• .ytinfo <url> - Info video

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 🎵 *TIKTOK:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• .tiktok <url> - Download video

💡 *CONTOH:*
• .yts tutorial bot
• .yta https://youtu.be/abc
• .tiktok https://vt.tiktok.com/abc

© ${COPYRIGHT}`;
}

function handleGamesMenu() {
  return `*🎮 GAME TEBAK KATA*

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 🎯 *CARA MAIN:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• Pilih mode: .mudah .normal .sulit
• Tebak kata dari hint & kategori
• Jawab dengan: .kata (titik depan)
• .petunjuk - Buka huruf (limit 5)
• .m - Menyerah
• .next - Soal baru

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 📊 *POIN & PERINGKAT:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• Mudah: 3 poin
• Normal: 5 poin
• Sulit: 8 poin
• .daftar - Daftar pemain
• .cek_skor - Skor kamu
• .peringkat - Top 5

💡 *TIPS:* Kumpul poin & naik rank!

© ${COPYRIGHT}`;
}

/* ---------- USER REGISTRATION & SCORE ---------- */
function handleRegistration(userId, pushName) {
  try {
    const USERS_FILE = gameModule.USERS_FILE;
    const users = loadData(USERS_FILE);

    if (users[userId]) {
      const totalSkor = (users[userId].mudah || 0) + (users[userId].normal || 0) + (users[userId].sulit || 0);
      return `*✔ SUDAH TERDAFTAR*\nNama: ${users[userId].nama}\nSkor Total: ${totalSkor}`;
    }

    users[userId] = {
      nama: pushName,
      skor: 0,
      mudah: 0,
      normal: 0,
      sulit: 0
    };
    saveData(USERS_FILE, users);

    return `*✔ BERHASIL DAFTAR*\nNama: ${pushName}\nSkor: 0\nSekarang kamu bisa main & kumpul poin!`;
  } catch (error) {
    console.error('✗ ERROR di handleRegistration:', error);
    return `*✗ ERROR DAFTAR*\nCoba lagi nanti atau kontak admin.`;
  }
}

async function handleCheckScore(userId, pushName) {
  try {
    const USERS_FILE = gameModule.USERS_FILE;
    const users = loadData(USERS_FILE);

    if (!users[userId]) {
      return handleRegistration(userId, pushName);
    }

    const userData = users[userId];
    const totalSkor = (userData.mudah || 0) + (userData.normal || 0) + (userData.sulit || 0);

    const sorted = Object.entries(users)
      .map(([id, data]) => ({
        id,
        total: (data.mudah || 0) + (data.normal || 0) + (data.sulit || 0)
      }))
      .sort((a, b) => b.total - a.total);

    const rank = sorted.findIndex(u => u.id === userId) + 1;

    return `*📊 SKOR KAMU*\n\n` +
      `👤 Nama: ${userData.nama}\n` +
      `🏆 Skor Total: ${totalSkor}\n` +
      `🥇 Peringkat: #${rank}\n\n` +
      `*DETAIL POIN:*\n` +
      `🟢 Mudah: ${userData.mudah || 0}\n` +
      `🟡 Normal: ${userData.normal || 0}\n` +
      `🔴 Sulit: ${userData.sulit || 0}`;
  } catch (error) {
    console.error('✗ ERROR di handleCheckScore:', error);
    return `*✗ ERROR CEK SKOR*\nCoba lagi nanti.`;
  }
}

/* ---------- GAME HELPER FUNCTIONS ---------- */
function getHintUser(userId) {
  return gameModule.getHintUser(userId);
}

function formatCountdown(ms) {
  const mins = Math.ceil(ms / (1000 * 60));
  if (mins <= 1) return '1 menit';
  return `${mins} menit`;
}

async function handleTebakKataInteractive(chatId, userId, difficulty = 'normal', isGroup = false) {
  const existingSession = gameModule.gameSessions && gameModule.gameSessions[chatId];
  if (existingSession && existingSession.active) {
    return `*✗ MASIH ADA GAME AKTIF!*\nSelesaikan game sekarang dulu!\nJawab soal atau .m untuk menyerah`;
  }

  return gameModule.handleTebakKata(chatId, userId, difficulty, isGroup);
}

async function handleHint(chatId, userId, pushName) {
  return gameModule.handleHint(chatId, userId);
}

function handleSettingJam(userId, text) {
  const args = text.split(' ').slice(1);
  const settings = getUserSettings(userId);

  if (args.length === 0) {
    return `*⏰ SETTINGS JAM*

Sekarang: ${settings.timezone} (${settings.useManualTime ? 'Manual' : 'Auto'})
Offset: ${settings.manualTimeOffset} jam

🤖 *CARA PAKAI:*
• .settingsjam auto - Gunakan waktu otomatis
• .settingsjam manual <jam> - Set manual offset
• .settingsjam info - Info waktu
• .settingsjam reset - Reset ke default

*Contoh:*
• .settingsjam auto
• .settingsjam manual 7 (WIB - Jakarta)
• .settingsjam manual 8 (WITA - Sulawesi)
• .settingsjam manual 9 (WIT - Papua)`;
  }

  if (args[0] === 'auto') {
    updateUserSettings(userId, {
      useManualTime: false,
      autoDetectTime: true,
      manualTimeOffset: 0
    });
    return `*⏰ Waktu diset ke AUTO*\nMenggunakan: ${settings.timezone}`;
  }

  if (args[0] === 'manual' && args[1]) {
    const offset = parseInt(args[1]);
    if (isNaN(offset) || offset < -12 || offset > 12) {
      return `*✗ Offset tidak valid!*\nGunakan angka antara -12 sampai +12`;
    }
    updateUserSettings(userId, {
      useManualTime: true,
      autoDetectTime: false,
      manualTimeOffset: offset
    });
    return `*⏰ Waktu diset ke MANUAL*\nOffset: ${offset} jam`;
  }

  if (args[0] === 'info') {
    const userTime = getManualTime(settings.timezone);
    return `*⏰ INFO WAKTU*

Zona: ${settings.timezone}
Mode: ${settings.useManualTime ? 'Manual' : 'Auto'}
Waktu: ${userTime.formatted} ${userTime.timezone}
Offset: ${settings.manualTimeOffset} jam`;
  }

  if (args[0] === 'reset') {
    updateUserSettings(userId, {
      timezone: 'Asia/Makassar',
      useManualTime: false,
      autoDetectTime: true,
      manualTimeOffset: 0
    });
    return `*⏰ Reset ke default*\nZona: Asia/Makassar (Auto)`;
  }

  return `*✗ Perintah salah!*\nKetik .settingsjam untuk bantuan`;
}

/* ---------- FIX: BAILEYS CONNECTION WITH RECONNECT LIMIT ---------- */
async function connectToWhatsApp() {
  try {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');

    const sock = makeWASocket({
      auth: state,
      printQRInTerminal: USE_QR_CODE_ONLY,
      logger: pino({ level: 'fatal' }),
      browser: ['Multi-Feature Bot', 'Chrome', BOT_VERSION]
    });

    globalSock = sock;

    sock.ev.on('creds.update', saveCreds);

    /* ---------- PAIRING CODE LOGIC ---------- */
    if (!USE_QR_CODE_ONLY && !sock.authState.creds.registered) {
      console.log('\n┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓');
      console.log('┃  PAIRING CODE - PERTAMA KALI      ┃');
      console.log('┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛\n');
      const phone = await question('📱 Masukkan nomor HP (contoh: 6281234567890):\n> ');

      if (!phone || phone.length < 10) {
        console.error('Nomor tidak valid');
        process.exit(1);
      }

      console.log('\n⏳ Menunggu kode pairing...\n');
      try {
        const code = await sock.requestPairingCode(phone);
        const formattedCode = code.match(/.{1,4}/g).join('-');
        console.log('┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓');
        console.log('┃    KODE PAIRING BERHASIL DIBUAT    ┃');
        console.log('┃━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┃');
        console.log(`┃  ${formattedCode}                    ┃`);
        console.log('┃━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┃');
        console.log('┃  • Buka WhatsApp di HP Anda        ┃');
        console.log('┃  • Pergi ke Settings/Pengaturan    ┃');
        console.log('┃  • Pilih Linked Devices/Perangkat  ┃');
        console.log('┃  • Pilih Link a Device/Tautan      ┃');
        console.log('┃  • Masukkan kode di atas           ┃');
        console.log('┃  • Tunggu hingga terkoneksi        ┃');
        console.log('┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛\n');
      } catch (pairingError) {
        console.error('✗ Error membuat pairing code:', pairingError.message);
        console.log('Coba lagi atau gunakan nomor yang berbeda.\n');
        process.exit(1);
      }
    }

    /* ---------- EVENT LISTENERS ---------- */
    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr && USE_QR_CODE_ONLY) {
        console.log('\n┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓');
        console.log('┃     SCAN QR CODE DENGAN WHATSAPP    ┃');
        console.log('┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛\n');
        qrcode.generate(qr, { small: true });
        console.log('\n📱 Scan QR code di atas dengan WhatsApp');
        console.log('• Buka WhatsApp > Settings > Linked Devices');
        console.log('• Tap "Link a Device"');
        console.log('• Scan QR code yang muncul di layar\n');
      }

      if (connection === 'open') {
        OWNER_NUMBER = sock.user?.id || '';
        reconnectAttempts = 0;
        console.log('\n┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓');
        console.log('┃         ✔ BOT CONNECTED!          ┃');
        console.log('┃━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┃');
        console.log(`┃  📱 Owner: ${OWNER_NUMBER.split('@')[0]?.slice(0, 20).padEnd(20) || 'Unknown'} ┃`);
        console.log(`┃  🤖 Bot: ${BOT_NAME} v${BOT_VERSION}`.padEnd(39) + '┃');
        console.log('┃  🟢 Status: ONLINE                 ┃');
        console.log('┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛\n');

        // Set online presence
        await setOnlinePresence(sock);

        try {
          await sock.sendMessage(OWNER_NUMBER, { text: 'Bot online 🟢' });
          await sendMainMenu(sock, OWNER_NUMBER);
        } catch (e) {
          console.error('Send message error:', e);
        }
      } else if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

        console.log('\n🔴 Bot OFFLINE');

        if (shouldReconnect && reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttempts++;
          console.log(`🔄 Reconnecting... (Attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`);
          await delay(3000);
          connectToWhatsApp();
        } else if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
          console.log('✗ Max reconnection attempts reached. Please restart bot manually.');
          process.exit(1);
        } else {
          console.log('✗ Logged out. Please restart bot.');
          process.exit(0);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
      for (const m of messages) {
        await handleIncomingMessage(m, sock);
      }
    });

    sock.ev.on('group-participants.update', async (update) => {
      await handleGroupParticipantUpdate(update, sock);
    });

  } catch (error) {
    console.error('Connection error:', error.message);
    if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      reconnectAttempts++;
      console.log(`🔄 Retrying connection... (${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`);
      setTimeout(() => connectToWhatsApp(), 5000);
    } else {
      console.log('✗ Max reconnection attempts reached. Exiting...');
      process.exit(1);
    }
  }
}

/* ---------- FIX: GROUP PARTICIPANT UPDATE WITH WELCOME & GOODBYE ---------- */
async function handleGroupParticipantUpdate(update, sock) {
  try {
    console.log('🔥 Group update received:', JSON.stringify(update, null, 2));
    
    if (!update || !update.id || !update.participants || !update.action) {
      console.warn('⌫ Invalid group participant update data');
      return;
    }

    const { id: groupId, participants, action } = update;

    console.log(`👥 Group: ${groupId}`);
    console.log(`🎬 Action: ${action}`);
    console.log(`👤 Participants:`, participants);

    // Check if group is allowed
    if (!grupModule.isGroupAllowed(groupId)) {
      console.log(`⌫ Group ${groupId} not in whitelist, skipping participant update`);
      return;
    }

    console.log(`✅ Group is whitelisted, processing ${action}...`);

    if (action === 'add') {
      for (const participant of participants) {
        if (!participant) continue;
        
        const userName = participant.split('@')[0];
        console.log(`🔍 Checking intro for ${userName}...`);
        
        if (grupModule.needsIntro(participant, groupId)) {
          console.log(`📝 Sending intro to ${userName}...`);
          await grupModule.sendIntroMessage(sock, groupId, participant, userName);
          grupModule.savePendingIntro(participant, groupId, userName);
          console.log(`✅ Intro sent to ${userName} in ${groupId}`);
        } else {
          console.log(`ℹ️ ${userName} already has intro, skipping`);
        }
      }
    } else if (action === 'remove') {
      for (const participant of participants) {
        if (!participant) continue;
        
        const userName = participant.split('@')[0];
        const userIntro = grupModule.getUserIntro(participant, groupId);
        
        console.log(`👋 Sending goodbye to ${userName}...`);
        const goodbyeMsg = grupModule.getGoodbyeMessage(userName, userIntro);
        await sock.sendMessage(groupId, { 
          text: goodbyeMsg, 
          mentions: [participant] 
        });
        console.log(`✅ Goodbye sent to ${userName} from ${groupId}`);
      }
    }
  } catch (error) {
    console.error('⌫ Error handling group participant update:', error);
    console.error('Stack:', error.stack);
  }
}

/* ---------- FIX: MESSAGE HANDLER - COMPLETE FROM ORIGINAL ---------- */
async function handleIncomingMessage(m, sock) {
  try {
    if (!m || !m.message || m.key.fromMe || !botActive) return;

    // FIX: Prevent double message processing
    const messageId = m.key.id;
    if (isMessageProcessed(messageId)) {
      console.log(`⭐️ Skipping already processed message: ${messageId}`);
      return;
    }
    markMessageProcessed(messageId);

    const from = m.key.remoteJid;
    const isGroup = from.endsWith('@g.us');
    const sender = isGroup ? m.key.participant : from;
    const pushName = m.pushName || 'User';
    const chatId = from;
    const userId = sender;

    // FIX: Check if group is allowed
    if (isGroup && !grupModule.isGroupAllowed(from)) {
      console.log(`⌫ Group ${from} not in whitelist, ignoring message`);
      return;
    }

    if (!checkCooldown(userId, chatId)) return;

    const body = m.message.conversation ||
      m.message.extendedTextMessage?.text ||
      m.message.imageMessage?.caption || '';
    const text = body.trim();
    const cmd = text.split(' ')[0].toLowerCase();

    console.log(`[${isGroup ? 'Group' : 'Private'}] ${pushName}: ${text}`);

    // FIX: Anti-Link System with Auto-Kick
    if (isGroup && grupModule.isAntiLinkEnabled(from) && grupModule.containsLink(text)) {
      // Skip if user is admin
      if (userId !== ADMIN_NUMBER) {
        try {
          // Send warning message
          await sock.sendMessage(from, { 
            text: `*🛡️ ANTI-LINK AKTIF*\n\n⌫ Link terdeteksi dari @${userId.split('@')[0]}!\n\n⚠️ User akan di-kick dalam 3 detik...\n\nLink tidak diperbolehkan di grup ini.`,
            mentions: [userId]
          });
          
          // Wait 3 seconds then kick
          await delay(3000);
          
          // Kick user from group
          await sock.groupParticipantsUpdate(from, [userId], 'remove');
          
          // Send kicked notification
          await sock.sendMessage(from, { 
            text: `✅ @${userId.split('@')[0]} telah di-kick karena mengirim link.\n\n🛡️ Anti-Link: ACTIVE`,
            mentions: [userId]
          });
          
          console.log(`🛡️ Anti-link: Kicked ${pushName} from ${from}`);
          return;
        } catch (error) {
          console.error('Anti-link kick error:', error.message);
          // If kick fails, just send warning
          await sock.sendMessage(from, { 
            text: `*🛡️ ANTI-LINK AKTIF*\n\n⌫ Link terdeteksi!\n\n_Bot tidak punya izin untuk kick user. Hubungi admin grup._`
          });
        }
      }
    }

    let response = '';
    let mentions = [];

    if (m.message?.buttonsResponseMessage || m.message?.listResponseMessage) {
      const interactiveResponse = await handleInteractiveResponse(m, userId, pushName, chatId, isGroup, sock);
      if (interactiveResponse) {
        if (interactiveResponse !== 'ok') {
          await simulateTyping(sock, from);
          await sock.sendMessage(from, { text: interactiveResponse });
        }
        return;
      }
    }

    // FIX: Handle user intro in groups
    if (isGroup) {
      const pending = grupModule.getPendingIntro(userId, chatId);
      if (pending && !cmd.startsWith('.') && !text.startsWith('/')) {
        const introData = grupModule.parseIntroData(text);

        if (grupModule.isValidIntroData(introData)) {
          grupModule.saveUserIntro(userId, chatId, introData, pushName);
          grupModule.clearPendingIntro(userId, chatId);
          
          const userName = userId.split('@')[0];
          response = grupModule.getWelcomeMessage(introData, userName);
          mentions = [userId];

          await simulateTyping(sock, from);
          await sock.sendMessage(from, { text: response, mentions });
          console.log(`✔ User ${pushName} intro saved and welcomed`);
          return;
        }
      }
    }

    // Admin Commands
    if (cmd === '.addgrup') {
      if (isGroup) {
        const groupMeta = await sock.groupMetadata(from);
        response = grupModule.handleAddGroup(from, groupMeta.subject, userId, ADMIN_NUMBER);
      } else {
        response = '⌫ Perintah ini hanya bisa digunakan di grup!';
      }
    }
    else if (cmd === '.removegrup') {
      if (isGroup) {
        response = grupModule.handleRemoveGroup(from, userId, ADMIN_NUMBER);
      } else {
        response = '⌫ Perintah ini hanya bisa digunakan di grup!';
      }
    }
    else if (cmd === '.listgrup') {
      response = grupModule.handleListGroups(userId, ADMIN_NUMBER);
    }
    else if (cmd === '.antilink') {
      const status = text.split(' ')[1];
      if (isGroup) {
        if (status === 'on') {
          response = grupModule.handleToggleAntiLink(from, true, userId, ADMIN_NUMBER);
        } else if (status === 'off') {
          response = grupModule.handleToggleAntiLink(from, false, userId, ADMIN_NUMBER);
        } else {
          response = '*🛡️ ANTI-LINK SYSTEM*\n\nGunakan:\n• .antilink on - Aktifkan\n• .antilink off - Matikan';
        }
      } else {
        response = '⌫ Perintah ini hanya bisa digunakan di grup!';
      }
    }
    // NEW: API Key Management (Admin Only)
    else if (cmd === '.addkey') {
      response = await modeModule.handleAddApiKey(text, userId, ADMIN_NUMBER);
    }
    else if (cmd === '.deleteapi') {
      response = await modeModule.handleDeleteApiKey(text, userId, ADMIN_NUMBER);
    }
    else if (cmd === '.listapi') {
      response = await modeModule.handleListApiKeys(userId, ADMIN_NUMBER);
    }

    // Regular Commands (changed from / to .)
    else if (cmd === '.menu' || cmd === '.start') {
      const menuResult = await sendMainMenu(sock, from);
      if (!menuResult) response = handleStart();
    }
    else if (cmd === '.help') response = handleHelp();

    else if (cmd === '.gemes' || cmd === '.game') {
      const listResult = await sendGameMenuList(sock, from);
      if (!listResult) response = handleGamesMenu();
    }

    else if (cmd === '.sosmed' || cmd === '.sosial' || cmd === '.sosialmedia') response = handleSosmedMenu();
    else if (cmd === '.ai_mode') response = modeModule.handleAIMode();

    else if (cmd === '.tebak_kata') {
      const result = await handleTebakKataInteractive(chatId, userId, 'normal', isGroup);
      if (result) response = result;
      else return;
    }
    else if (cmd === '.mudah') {
      const result = await handleTebakKataInteractive(chatId, userId, 'mudah', isGroup);
      if (result) response = result;
      else return;
    }
    else if (cmd === '.normal') {
      const result = await handleTebakKataInteractive(chatId, userId, 'normal', isGroup);
      if (result) response = result;
      else return;
    }
    else if (cmd === '.sulit') {
      const result = await handleTebakKataInteractive(chatId, userId, 'sulit', isGroup);
      if (result) response = result;
      else return;
    }
    else if (cmd === '.petunjuk') response = await handleHint(chatId, userId, pushName);
    else if (cmd === '.cekpetunjuk') response = gameModule.handleCekPetunjuk(userId);
    else if (cmd === '.stop_game') response = gameModule.handleStopGame(chatId);

    else if (cmd === '.next') {
      const session = gameModule.gameSessions && gameModule.gameSessions[chatId];

      if (session && session.active) {
        response = `*✗ MASIH ADA GAME AKTIF!*\nSelesaikan game sekarang dulu!\nJawab soal atau .m (menyerah)`;
      } else {
        const lastDifficulty = session?.difficulty || 'normal';
        const result = await handleTebakKataInteractive(chatId, userId, lastDifficulty, isGroup);
        if (result) response = result;
        else return;
      }
    }

    else if (cmd === '.m') response = gameModule.handleMenyerah(chatId);

    else if (cmd === '.daftar') response = handleRegistration(userId, pushName);
    else if (cmd === '.cek_skor') response = await handleCheckScore(userId, pushName);
    else if (cmd === '.peringkat') response = gameModule.handleLeaderboard();
    else if (cmd === '.peringkatmudah') response = gameModule.handlePeringkatMudah();
    else if (cmd === '.peringkatnormal') response = gameModule.handlePeringkatNormal();
    else if (cmd === '.peringkatsulit') response = gameModule.handlePeringkatSulit();

    else if (cmd === '.timezone') {
      const zone = text.split(' ')[1];
      if (zone === 'wib') {
        userTimezones[userId] = 'Asia/Jakarta';
        updateUserSettings(userId, { timezone: 'Asia/Jakarta' });
        response = `⏰ Timezone diset ke WIB (Jakarta)`;
      } else if (zone === 'wita') {
        userTimezones[userId] = 'Asia/Makassar';
        updateUserSettings(userId, { timezone: 'Asia/Makassar' });
        response = `⏰ Timezone diset ke WITA (Sulawesi)`;
      } else if (zone === 'wit') {
        userTimezones[userId] = 'Asia/Jayapura';
        updateUserSettings(userId, { timezone: 'Asia/Jayapura' });
        response = `⏰ Timezone diset ke WIT (Papua)`;
      } else {
        response = `⏰ Pilih timezone:\n• .timezone wib (Jakarta)\n• .timezone wita (Sulawesi)\n• .timezone wit (Papua)`;
      }
    }
    else if (cmd === '.settingsjam') response = handleSettingJam(userId, text);
    else if (cmd === '.cekjam') {
      const userTime = await getAccurateTimeForUser(userId);
      const settings = getUserSettings(userId);
      const mode = settings.autoDetectTime ? '🌍 Auto-detect' : '⚙️ Manual';
      response = `⏰ Waktu: ${userTime.formatted} ${userTime.timezone}\n${userTime.greeting}!\nMode: ${mode}`;
    }

    else if (cmd === '.yts') {
      const query = text.split(' ').slice(1).join(' ');
      response = await youtubeModule.handleSearch(query);
    }
    else if (cmd === '.yta') {
      const args = text.split(' ').slice(1).join(' ');
      await simulateTyping(sock, from, 3000);
      await youtubeModule.handleAudioDownload(args, sock, from, m);
      return;
    }
    else if (cmd === '.ytv') {
      const args = text.split(' ').slice(1).join(' ');
      await simulateTyping(sock, from, 3000);
      await youtubeModule.handleVideoDownload(args, sock, from, m);
      return;
    }
    else if (cmd === '.ytinfo') {
      const url = text.split(' ')[1];
      response = await youtubeModule.handleInfo(url);
    }

    else if (cmd === '.tiktok' || cmd === '.tt') {
      const url = text.split(' ')[1];
      await simulateTyping(sock, from, 3000);
      await tiktokModule.handleDownload(url, sock, from);
      return;
    }

    else if (cmd === '.mode_normal') {
      aiSessions[chatId] = { active: true, mode: 'normal', lastActivity: Date.now() };
      response = `*🤖 MODE NORMAL AKTIF*\nAI mode nyala, gaya normal.\nKetik .ai_off untuk stop.`;
    }
    else if (cmd === '.mode_creative') {
      aiSessions[chatId] = { active: true, mode: 'creative', lastActivity: Date.now() };
      response = `*✨ MODE KREATIF AKTIF*\nAI mode nyala, gaya kreatif.\nKetik .ai_off untuk stop.`;
    }
    else if (cmd === '.mode_gaul') {
      aiSessions[chatId] = { active: true, mode: 'gaul', lastActivity: Date.now() };
      response = `*🎤 MODE GAUL AKTIF*\nYo bro! Gue Rama, 18 th Jaksel. Chat aja kyk temen lo 😄\nKetik .ai_off kalo udh keselek wkwk`;
    }
    else if (cmd === '.mode_boy') {
      aiSessions[chatId] = { active: true, mode: 'boy', lastActivity: Date.now() };
      response = `*👨 MODE BOY AKTIF*\nHai! Aku teman chat natural 20-25th. Cerita aja 😌 \nKetik .ai_off kalau mau berhenti.`;
    }
    else if (cmd === '.ai_sukri') {
      response = modeModule.handleSukriActivation(userId, pushName);
    }
    else if (cmd === '.ai_off') {
      if (aiSessions[chatId]?.active) {
        const mode = aiSessions[chatId].mode;
        delete aiSessions[chatId];
        modeModule.clearHistory(chatId);

        if (mode === 'sukri') {
          response = `*🎯 MODE SUKRI DIMATIKAN*\nYaudah, kita ngobrol lagi lain kali ya! 😌`;
        } else {
          response = `*🎯 AI MODE DIMATIKAN*\nUdahan dulu yaa!`;
        }
      } else {
        response = `*✗ AI MODE BELUM NYALA*\nKetik .ai_mode dulu`;
      }
    }

    // IMPORTANT: Game answer handler - KEPT EXACTLY AS ORIGINAL
    else if (text && !text.startsWith('/')) {
      if (text.startsWith('.') && gameModule.gameSessions && gameModule.gameSessions[chatId]?.active) {
        const res = gameModule.handleGameAnswer(chatId, userId, pushName, text, isGroup);
        if (res) {
          response = res.text;
          mentions = res.mention;

          if (response && response.includes('BENAR!')) {
            const session = gameModule.gameSessions[chatId];
            const USERS_FILE = gameModule.USERS_FILE;
            const users = loadData(USERS_FILE);

            if (users[userId] && session) {
              const points = gameModule.getPointsByDifficulty(session.difficulty);

              const buttons = [
                { id: `game_next_${session.difficulty}`, text: '🎮 Main Lagi' },
                { id: 'game_cekskor', text: '📊 Cek Skor' },
                { id: 'game_peringkat', text: '🏆 Peringkat' }
              ];

              const diffText = session.difficulty === 'mudah' ? '🟢 MUDAH' :
                session.difficulty === 'normal' ? '🟡 NORMAL' : '🔴 SULIT';

              const totalSkor = (users[userId].mudah || 0) + (users[userId].normal || 0) + (users[userId].sulit || 0);

              const msg = `*✅ BENAR!* (${diffText})\n\nJawaban: *${session.currentWord}*\n+${points} poin untuk *${pushName}*\n\n📊 *SKOR ${pushName}:*\nTotal: ${totalSkor}\n🟢 ${users[userId].mudah || 0} | 🟡 ${users[userId].normal || 0} | 🔴 ${users[userId].sulit || 0}\n\nMau lanjut main?`;

              await simulateTyping(sock, from);
              await sendButtonMessage(sock, from, msg, buttons, 'Good job! 🎉');
              return;
            }
          }
        }
      }
      else if (!text.startsWith('.') && aiSessions[chatId]?.active) {
        if (aiSessions[chatId]) {
          aiSessions[chatId].lastActivity = Date.now();
        }
        
        await simulateTyping(sock, from, 2000);
        const md = aiSessions[chatId].mode;
        if (md === 'gaul') response = await modeModule.generateGaul(text, chatId);
        else if (md === 'boy') response = await modeModule.generateBoy(text, chatId);
        else if (md === 'sukri') response = await modeModule.generateSukri(text, chatId, pushName);
        else response = await modeModule.generateResponse(text, chatId, md);
      }
    }

    if (response) {
      try {
        if (response.length > 4096) {
          response = response.substring(0, 4093) + '...';
        }
        await simulateTyping(sock, from);
        await sock.sendMessage(from, { text: response, mentions });
        console.log('✔ Respons terkirim');
      } catch (sendError) {
        console.error('✗ Error kirim pesan:', sendError.message);
      }
    }
  } catch (handlerError) {
    console.error('✗ Handler error:', handlerError.message);
    try {
      await sock.sendMessage(from, { text: '*✗ Error memproses pesan. Coba lagi nanti.*' });
    } catch {}
  }
}

/* ---------- START BOT ---------- */
console.log('\n┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓');
console.log(`┃   ${BOT_NAME} v${BOT_VERSION}`.padEnd(51) + '┃');
console.log('┃━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┃');
console.log('┃  🚀 Starting bot...                            ┃');
console.log('┃  📱 Connection Mode: QR Code Only              ┃');
console.log('┃  🛠 All bugs fixed: v8.10                      ┃');
console.log('┃  ✅ Group Whitelist: ACTIVE                    ┃');
console.log('┃  🛡️ Anti-Link System: ACTIVE                  ┃');
console.log('┃  🎯 Command prefix: . (dot)                    ┃');
console.log('┃  🟢 Online indicator: ACTIVE                   ┃');
console.log('┃  ⌨️ Typing simulation: ACTIVE                  ┃');
console.log('┃  👋 Auto Intro & Welcome: ACTIVE               ┃');
console.log('┃  🔑 API Key Management: ACTIVE                 ┃');
console.log('┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛\n');

connectToWhatsApp();

/* ---------- MANUAL GROUP MANAGEMENT VIA CONSOLE ---------- */
console.log('\n💡 TIPS: Untuk menambah grup pertama kali, ketik di console:');
console.log('   addgroup <group_id> <nama_grup>');
console.log('   Contoh: addgroup 120363403567623065@g.us "Grup Testing"\n');

process.stdin.on('data', (data) => {
  const input = data.toString().trim();
  
  if (input.startsWith('addgroup ')) {
    const parts = input.split(' ');
    const groupId = parts[1];
    const groupName = parts.slice(2).join(' ').replace(/"/g, '') || 'Unknown Group';
    
    if (!groupId || !groupId.includes('@g.us')) {
      console.log('⌫ Format salah! Gunakan: addgroup <group_id> <nama_grup>');
      console.log('   Contoh: addgroup 120363403567623065@g.us "Grup Testing"');
      return;
    }
    
    grupModule.addAllowedGroup(groupId, groupName);
    console.log(`✅ Grup berhasil ditambahkan!`);
    console.log(`   ID: ${groupId}`);
    console.log(`   Nama: ${groupName}`);
    console.log(`\n🤖 Bot sekarang akan merespon di grup ini!\n`);
  }
  else if (input === 'listgroups' || input === 'listgrup') {
    const allowed = loadData(path.join(DATA_DIR, 'allowed_groups.json'));
    const settings = loadData(path.join(DATA_DIR, 'group_settings.json'));
    
    const groups = Object.keys(allowed).filter(gid => allowed[gid]);
    if (groups.length === 0) {
      console.log('📋 Belum ada grup yang terdaftar.\n');
      return;
    }
    
    console.log('\n📋 DAFTAR GRUP AKTIF:\n');
    groups.forEach((gid, idx) => {
      const name = settings[gid]?.name || 'Unknown';
      const antiLink = settings[gid]?.antiLink ? '🛡️ ON' : '⌫ OFF';
      console.log(`${idx + 1}. ${name}`);
      console.log(`   ID: ${gid}`);
      console.log(`   Anti-Link: ${antiLink}\n`);
    });
  }
  else if (input.startsWith('removegroup ')) {
    const groupId = input.split(' ')[1];
    
    if (!groupId || !groupId.includes('@g.us')) {
      console.log('⌫ Format salah! Gunakan: removegroup <group_id>');
      return;
    }
    
    grupModule.removeAllowedGroup(groupId);
    console.log(`✅ Grup dihapus dari whitelist!`);
    console.log(`   ID: ${groupId}\n`);
  }
  else if (input === 'help' || input === 'h') {
    console.log('\n📖 CONSOLE COMMANDS:');
    console.log('   addgroup <id> <nama>  - Tambah grup ke whitelist');
    console.log('   removegroup <id>      - Hapus grup dari whitelist');
    console.log('   listgroups            - Lihat daftar grup aktif');
    console.log('   help                  - Tampilkan help ini\n');
  }
});

process.on('SIGINT', () => {
  console.log('\n👋 Bot dihentikan dengan aman...');
  process.exit(0);
});