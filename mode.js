/* mode.js — AI Mode Functions for WhatsApp Bot */
/* + API Key Management System */
/* + Admin commands: .addkey, .deleteapi, .listapi */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

/* ---------- CONFIG ---------- */
const SUKRI_NUMBER = '6285143835394@s.whatsapp.net';
const SUKRI_NAME = 'Ivory';
const DATA_DIR = './data';
const SUKRI_MEMORY = path.join(DATA_DIR, 'sukri_memory.json');
const API_KEYS_FILE = path.join(DATA_DIR, 'api_keys.json');

/* ---------- FILE OPERATIONS ---------- */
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

/* ---------- API KEY MANAGEMENT ---------- */
function getApiKeys() {
  const keys = loadData(API_KEYS_FILE);
  if (!keys.apiKeys || !Array.isArray(keys.apiKeys)) {
    keys.apiKeys = ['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'];
    keys.currentIndex = 0;
    saveData(API_KEYS_FILE, keys);
  }
  return keys;
}

function getCurrentApiKey() {
  const keys = getApiKeys();
  if (keys.apiKeys.length === 0) {
    return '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';
  }
  const index = keys.currentIndex || 0;
  return keys.apiKeys[index % keys.apiKeys.length];
}

function rotateApiKey() {
  const keys = getApiKeys();
  if (keys.apiKeys.length <= 1) return;
  
  keys.currentIndex = ((keys.currentIndex || 0) + 1) % keys.apiKeys.length;
  saveData(API_KEYS_FILE, keys);
  console.log(`🔄 Rotated to API key #${keys.currentIndex + 1}`);
}

function addApiKey(apiKey) {
  const keys = getApiKeys();
  
  if (keys.apiKeys.includes(apiKey)) {
    return { success: false, message: 'API key sudah ada dalam daftar!' };
  }
  
  keys.apiKeys.push(apiKey);
  saveData(API_KEYS_FILE, keys);
  
  return { 
    success: true, 
    message: `✅ API key berhasil ditambahkan!\nTotal keys: ${keys.apiKeys.length}` 
  };
}

function deleteApiKey(index) {
  const keys = getApiKeys();
  
  if (keys.apiKeys.length <= 1) {
    return { success: false, message: 'Tidak bisa menghapus! Minimal harus ada 1 API key.' };
  }
  
  const idx = parseInt(index) - 1;
  if (isNaN(idx) || idx < 0 || idx >= keys.apiKeys.length) {
    return { success: false, message: 'Index tidak valid!' };
  }
  
  const deletedKey = keys.apiKeys[idx];
  keys.apiKeys.splice(idx, 1);
  
  if (keys.currentIndex >= keys.apiKeys.length) {
    keys.currentIndex = 0;
  }
  
  saveData(API_KEYS_FILE, keys);
  
  return { 
    success: true, 
    message: `✅ API key #${index} berhasil dihapus!\nKey: ${maskApiKey(deletedKey)}\nTotal keys: ${keys.apiKeys.length}` 
  };
}

function listApiKeys() {
  const keys = getApiKeys();
  const currentIndex = keys.currentIndex || 0;
  
  let list = '*🔑 DAFTAR API KEYS*\n\n';
  list += `Total: ${keys.apiKeys.length} keys\n`;
  list += `Current: #${currentIndex + 1}\n\n`;
  
  keys.apiKeys.forEach((key, idx) => {
    const isCurrent = idx === currentIndex;
    const marker = isCurrent ? '✅' : '⚪';
    list += `${marker} #${idx + 1}: ${maskApiKey(key)}\n`;
  });
  
  list += `\n💡 *Cara pakai:*\n`;
  list += `• .addkey <api_key> - Tambah key\n`;
  list += `• .deleteapi <nomor> - Hapus key\n`;
  list += `• .listapi - Lihat daftar\n`;
  
  return list;
}

function maskApiKey(key) {
  if (!key || key.length < 20) return '***';
  return key.substring(0, 15) + '...' + key.substring(key.length - 4);
}

/* ---------- ADMIN HANDLERS ---------- */
async function handleAddApiKey(text, userId, adminNumber) {
  if (userId !== adminNumber) {
    return '*⌫ AKSES DITOLAK*\nPerintah ini hanya untuk admin.';
  }
  
  const args = text.split(' ').slice(1);
  if (args.length === 0) {
    return '*⌫ FORMAT SALAH*\n\nGunakan: .addkey <api_key>\n\nContoh:\n.addkey sk-or-v1-abc123...';
  }
  
  const apiKey = args.join(' ').trim();
  
  if (!apiKey.startsWith('sk-or-v1-') || apiKey.length < 50) {
    return '*⌫ API KEY TIDAK VALID*\n\nAPI key harus:\n• Dimulai dengan sk-or-v1-\n• Minimal 50 karakter\n\nContoh format:\nsk-or-v1-abc123def456...';
  }
  
  const result = addApiKey(apiKey);
  return result.success ? 
    `*${result.message}*\n\nKey: ${maskApiKey(apiKey)}` : 
    `*⌫ GAGAL*\n${result.message}`;
}

async function handleDeleteApiKey(text, userId, adminNumber) {
  if (userId !== adminNumber) {
    return '*⌫ AKSES DITOLAK*\nPerintah ini hanya untuk admin.';
  }
  
  const args = text.split(' ').slice(1);
  if (args.length === 0) {
    return '*⌫ FORMAT SALAH*\n\nGunakan: .deleteapi <nomor>\n\nContoh:\n.deleteapi 2\n\nLihat nomor dengan: .listapi';
  }
  
  const index = args[0];
  const result = deleteApiKey(index);
  
  return result.success ? 
    `*${result.message}*` : 
    `*⌫ GAGAL*\n${result.message}`;
}

async function handleListApiKeys(userId, adminNumber) {
  if (userId !== adminNumber) {
    return '*⌫ AKSES DITOLAK*\nPerintah ini hanya untuk admin.';
  }
  
  return listApiKeys();
}

/* ---------- AI SUKRI HELPERS ---------- */
function shouldGiveGreeting(memory, currentDate) {
  return memory.lastGreetingDate !== currentDate;
}

function shouldAskAboutMeal(memory, currentDate) {
  return memory.lastMealAskDate !== currentDate && !memory.mealConversationDone;
}

function detectMealContext(userMessage, lastBotMessage) {
  const message = userMessage.toLowerCase().trim();

  if (message.includes('udah') || message.includes('sudah') ||
      message.includes('belum') || message.includes('iya') ||
      message.includes('enggak') || message.includes('ga') ||
      message.includes('sudah makan') || message.includes('makan') ||
      lastBotMessage.includes('makan')) {
    return true;
  }
  return false;
}

function getMealResponse(userMessage, memory, currentTime) {
  const lower = userMessage.toLowerCase().trim();

  if (lower.includes('udah') || lower.includes('sudah') || lower.includes('iya')) {
    return `Wah bagus! Jaga kesehatan ya, ${SUKRI_NAME} ❤️`;
  } else if (lower.includes('belum') || lower.includes('enggak') || lower.includes('ga')) {
    return `Yah, jangan lupa makan ya! ${SUKRI_NAME} harus sehat 😌`;
  } else {
    return `Oke deh, jangan lupa makan nanti ya! ❤️`;
  }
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

/* ---------- AI CLASS WITH API KEY ROTATION ---------- */
class DeepseekAI {
  constructor() {
    this.histories = {};
    this.baseUrl = 'https://openrouter.ai/api/v1/chat/completions';
    this.failedAttempts = 0;
    this.maxRetries = 3;
  }

  init() {
    console.log('✔ DeepseekAI initialized');
    const keys = getApiKeys();
    console.log(`✔ Loaded ${keys.apiKeys.length} API key(s)`);
  }

  clearHistory(chatId) {
    delete this.histories[chatId];
  }

  async generateResponse(prompt, chatId, mode = 'normal') {
    if (!this.histories[chatId]) this.histories[chatId] = [];

    this.histories[chatId].push({ role: 'user', content: prompt });
    if (this.histories[chatId].length > 20) {
      this.histories[chatId] = this.histories[chatId].slice(-10);
    }

    let systemPrompt = 'You are a helpful AI assistant.';
    if (mode === 'creative') systemPrompt = 'You are a creative storyteller.';
    if (mode === 'gaul') systemPrompt = 'Kamu Rama, 18 tahun, Jaksel style, gaul, santai, banyak "wkwk", "bro", "gue", "lo". Jawab pendek max 50 kata.';
    if (mode === 'boy') systemPrompt = 'Kamu cowok umur 20-25 tahun, ramah, natural, seperti teman biasa. Jawab santai, pendek, gunakan bahasa Indonesia sehari-hari.';
    if (mode === 'sukri') systemPrompt = `Kamu Sukri, panggil user "${SUKRI_NAME}", ramah, perhatian, seperti teman dekat. Jawab pendek, natural, gunakan emoji.`;

    let attempt = 0;
    let lastError = null;

    while (attempt < this.maxRetries) {
      try {
        const apiKey = getCurrentApiKey();
        
        const response = await axios.post(this.baseUrl, {
          model: 'nousresearch/hermes-3-llama-3.1-405b:free',
          messages: [
            { role: 'system', content: systemPrompt },
            ...this.histories[chatId]
          ]
        }, {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        });

        let reply = response.data.choices[0].message.content.trim();
        
        if (reply.length > 4000) {
          reply = reply.substring(0, 3997) + '...';
        }
        
        this.histories[chatId].push({ role: 'assistant', content: reply });
        this.failedAttempts = 0;
        return reply;
      } catch (error) {
        lastError = error;
        attempt++;
        
        console.error(`✗ AI error (attempt ${attempt}/${this.maxRetries}):`, error.message);
        
        // Rotate to next API key on error
        if (attempt < this.maxRetries) {
          rotateApiKey();
          console.log(`🔄 Retrying with next API key...`);
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    }
    
    console.error('✗ All API attempts failed');
    return 'Maaf, ada error. Coba lagi nanti.';
  }

  async generateGaul(prompt, chatId) {
    return this.generateResponse(prompt, chatId, 'gaul');
  }

  async generateBoy(prompt, chatId) {
    return this.generateResponse(prompt, chatId, 'boy');
  }

  async generateSukri(prompt, chatId, pushName) {
    const memory = getSukriMemory(chatId);
    const currentDate = new Date().toISOString().split('T')[0];

    let fullPrompt = prompt;
    let response = '';

    if (shouldGiveGreeting(memory, currentDate)) {
      response += `Selamat ${getTimeOfDay(new Date().getHours())} ${SUKRI_NAME}! 😌\n`;
      updateSukriMemory(chatId, { lastGreetingDate: currentDate });
    }

    if (shouldAskAboutMeal(memory, currentDate)) {
      response += `Udah makan belum? 😊\n`;
      updateSukriMemory(chatId, { lastMealAskDate: currentDate });
      return response;
    }

    if (detectMealContext(prompt, memory.lastBotMessage)) {
      response = getMealResponse(prompt, memory, { timeOfDay: getTimeOfDay(new Date().getHours()) });
      updateSukriMemory(chatId, { mealConversationDone: true });
      return response;
    }

    const historySummary = memory.conversationHistory.join('\n');
    fullPrompt = `Ingat ini: ${historySummary}\nUser: ${prompt}`;

    const aiResponse = await this.generateResponse(fullPrompt, chatId, 'sukri');

    updateSukriMemory(chatId, {
      conversationHistory: [...memory.conversationHistory, `User: ${prompt}\nSukri: ${aiResponse}`].slice(-5),
      lastUserMessage: prompt,
      lastBotMessage: aiResponse
    });

    return aiResponse;
  }
}

const deepseekAI = new DeepseekAI();

function handleAIMode() {
  return `*🤖 AI CHAT MODE*

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 🎯 *PILIH MODE:*  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
• .mode_normal - AI Normal
• .mode_creative - AI Kreatif
• .mode_gaul - AI Gaul
• .mode_boy - AI Cowok
• .ai_sukri - Mode Sukri
• .ai_off - Matikan AI

💡 *CARA PAKAI:*
Setelah aktif, chat langsung tanpa prefix. AI akan jawab natural sesuai mode.

© Sukri Mardana 2025`;
}

function handleSukriActivation(userId, pushName) {
  if (userId !== SUKRI_NUMBER) {
    return `*✗ FITUR KHUSUS*\n\nMaaf, mode Sukri hanya untuk ${SUKRI_NAME}.\nKamu bisa pakai mode AI lainnya:\n.mode_gaul - Gaya gaul\n.mode_boy - Gaya natural\n.mode_normal - Gaya formal`;
  }

  const userTime = getManualTime('Asia/Makassar');
  updateSukriMemory(userId, {
    lastGreetingDate: '',
    lastMealAskDate: '',
    mealConversationDone: false,
    conversationHistory: [],
    lastUserMessage: '',
    lastBotMessage: ''
  });

  return `*❤️ MODE SUKRI AKTIF*\n\n${userTime.greeting} ${SUKRI_NAME}! 😌 Aku Sukri\n\nSekarang kita bisa ngobrol layaknya manusia sungguhan!\n\n✅ *Fitur Spesial:*\n• Selalu panggil "${SUKRI_NAME}" dengan lembut\n• Ingat percakapan kita dan sambung obrolan\n• Tanya makan hanya sekali sehari\n• Auto detect waktu akurat\n• Respons natural dan perhatian\n\nAyo ngobrol ${SUKRI_NAME}! Cerita apa hari ini? ❤️`;
}

function getTimeOfDay(hour) {
  if (hour >= 4 && hour < 11) return 'pagi';
  else if (hour >= 11 && hour < 15) return 'siang';
  else if (hour >= 15 && hour < 19) return 'sore';
  else return 'malam';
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
    hour,
    minute,
    formatted,
    today: localTime.toLocaleDateString('id-ID'),
    dateString: new Date().toISOString().split('T')[0],
    timeOfDay,
    greeting: `Selamat ${timeOfDay}`,
    timezone: timezone.replace('Asia/', ''),
    source: 'manual',
    isAccurate: true
  };
}

module.exports = {
  init: deepseekAI.init.bind(deepseekAI),
  generateResponse: deepseekAI.generateResponse.bind(deepseekAI),
  generateGaul: deepseekAI.generateGaul.bind(deepseekAI),
  generateBoy: deepseekAI.generateBoy.bind(deepseekAI),
  generateSukri: deepseekAI.generateSukri.bind(deepseekAI),
  clearHistory: deepseekAI.clearHistory.bind(deepseekAI),
  handleAIMode,
  handleSukriActivation,
  handleAddApiKey,
  handleDeleteApiKey,
  handleListApiKeys
};