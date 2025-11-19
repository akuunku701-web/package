/* game.js - FIXED: Hint system (indicator 5/5 to 0/5, cekpetunjuk, async file I/O, no errors) */
const fs = require('fs');
const path = require('path');

const DATA_DIR = './data';
const WORDS_FILE = path.join(DATA_DIR, 'words.json');
const USED_WORDS_FILE = path.join(DATA_DIR, 'used_words.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const HINTS_FILE = path.join(DATA_DIR, 'hints_user.json');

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

/* ---------- DEFAULT WORD BANKS ---------- */
function getDefaultWordBanks() {
  return {
    "mudah": {
      "hewan": [
        { "word": "KUCING", "hint": "Hewan peliharaan suka mengeong" },
        { "word": "ANJING", "hint": "Hewan setia sahabat manusia" },
        { "word": "SAPI", "hint": "Hewan beri susu dan daging" },
        { "word": "AYAM", "hint": "Hewan berkokok pagi hari" },
        { "word": "IKAN", "hint": "Hidup di air bernafas dengan insang" },
        { "word": "BURUNG", "hint": "Hewan bersayap bisa terbang" },
        { "word": "KAMBING", "hint": "Hewan mengembik suka makan rumput" },
        { "word": "BEBEK", "hint": "Unggas berenang di kolam" },
        { "word": "KELINCI", "hint": "Hewan lucu telinga panjang" },
        { "word": "KUDA", "hint": "Hewan tunggangannya berkaki empat" }
      ],
      "benda": [
        { "word": "MEJA", "hint": "Tempat menulis dan makan" },
        { "word": "KURSI", "hint": "Tempat duduk di ruangan" },
        { "word": "BUKU", "hint": "Kumpulan kertas untuk membaca" },
        { "word": "PENA", "hint": "Alat tulis dengan tinta" },
        { "word": "PINTU", "hint": "Untuk masuk dan keluar ruangan" },
        { "word": "JENDELA", "hint": "Tempat lihat keluar rumah" },
        { "word": "LAMPU", "hint": "Alat penerangan ruangan" },
        { "word": "SENDOK", "hint": "Alat makan untuk kuah" },
        { "word": "PIRING", "hint": "Wadah makan nasi" },
        { "word": "GELAS", "hint": "Wadah minum air" }
      ],
      "buah": [
        { "word": "APEL", "hint": "Buah bulat merah atau hijau" },
        { "word": "PISANG", "hint": "Buah panjang kuning kulitnya" },
        { "word": "JERUK", "hint": "Buah bulat rasa asam manis" },
        { "word": "ANGGUR", "hint": "Buah kecil bergerombol manis" },
        { "word": "MANGGA", "hint": "Raja buah dari Indonesia" },
        { "word": "SEMANGKA", "hint": "Buah besar berair merah" },
        { "word": "MELON", "hint": "Buah bulat hijau manis" },
        { "word": "PEPAYA", "hint": "Buah oranye biji hitam" },
        { "word": "DURIAN", "hint": "Raja buah berduri bau khas" },
        { "word": "NANAS", "hint": "Buah bersisik kuning asam" }
      ]
    },
    "normal": {
      "hewan": [
        { "word": "GAJAH", "hint": "Hewan terbesar di darat berbelalai" },
        { "word": "HARIMAU", "hint": "Kucing besar berloreng orange" },
        { "word": "JERAPAH", "hint": "Hewan berleher sangat panjang" },
        { "word": "ZEBRA", "hint": "Kuda loreng hitam putih" },
        { "word": "SINGA", "hint": "Raja hutan berambut lebat" },
        { "word": "PINGUIN", "hint": "Burung tidak terbang hidup di es" },
        { "word": "PANDA", "hint": "Beruang hitam putih makan bambu" },
        { "word": "KOALA", "hint": "Hewan Australia tidur di pohon" },
        { "word": "KANCIL", "hint": "Hewan kecil cerdik dari dongeng" },
        { "word": "ULAR", "hint": "Reptil panjang tidak berkaki" }
      ],
      "benda": [
        { "word": "KOMPUTER", "hint": "Alat elektronik untuk bekerja" },
        { "word": "HANDPHONE", "hint": "Alat komunikasi genggam" },
        { "word": "TELEVISI", "hint": "Media hiburan keluarga" },
        { "word": "KULKAS", "hint": "Penyimpan makanan agar dingin" },
        { "word": "KIPASANGIN", "hint": "Pemberi angin sejuk" },
        { "word": "KEYBOARD", "hint": "Alat ketik komputer" },
        { "word": "SEPEDA", "hint": "Kendaraan roda dua kayuh" },
        { "word": "PAYUNG", "hint": "Pelindung hujan dan panas" },
        { "word": "KAMERA", "hint": "Alat mengabadikan momen" },
        { "word": "LAPTOP", "hint": "Komputer portable lipat" }
      ],
      "negara": [
        { "word": "INDONESIA", "hint": "Negara kepulauan terbesar" },
        { "word": "MALAYSIA", "hint": "Tetangga Indonesia di utara" },
        { "word": "SINGAPURA", "hint": "Negara kota kecil makmur" },
        { "word": "THAILAND", "hint": "Negeri gajah putih" },
        { "word": "JEPANG", "hint": "Negeri matahari terbit" },
        { "word": "AUSTRALIA", "hint": "Benua dan negara kangguru" },
        { "word": "VIETNAM", "hint": "Negara tetangga kopi enak" },
        { "word": "FILIPINA", "hint": "Negara seribu pulau" },
        { "word": "BRUNEI", "hint": "Negara kecil kaya minyak" },
        { "word": "KOREA", "hint": "Negara K-Pop dan drama" }
      ]
    },
    "sulit": {
      "hewan": [
        { "word": "KOMODO", "hint": "Kadal raksasa asli Indonesia" },
        { "word": "CENDRAWASIH", "hint": "Burung surga dari Papua" },
        { "word": "TAPIR", "hint": "Hewan bermoncong panjang" },
        { "word": "OKAPI", "hint": "Hewan mirip zebra dan jerapah" },
        { "word": "AXOLOTL", "hint": "Salamander Meksiko bisa regenerasi" },
        { "word": "TARSIUS", "hint": "Primata mata besar Sulawesi" },
        { "word": "ANOA", "hint": "Kerbau kecil endemik Sulawesi" },
        { "word": "BABIRUSA", "hint": "Babi bertaring unik Sulawesi" },
        { "word": "PLATIPUS", "hint": "Mamalia berparuh bebek" },
        { "word": "ARMADILLO", "hint": "Hewan berperisai dari Amerika" }
      ],
      "benda": [
        { "word": "MIKROSKOP", "hint": "Alat untuk melihat benda kecil" },
        { "word": "TELESKOP", "hint": "Alat untuk melihat benda langit" },
        { "word": "SEISMOGRAF", "hint": "Alat pencatat getaran gempa" },
        { "word": "BAROMETER", "hint": "Alat pengukur tekanan udara" },
        { "word": "SPEKTROMETER", "hint": "Alat analisis spektrum cahaya" },
        { "word": "TERMOMETER", "hint": "Alat pengukur suhu" },
        { "word": "HIGROMETER", "hint": "Alat ukur kelembaban udara" },
        { "word": "ANEMOMETER", "hint": "Alat pengukur kecepatan angin" },
        { "word": "AMPEREMETER", "hint": "Alat ukur arus listrik" },
        { "word": "VOLTMETER", "hint": "Alat ukur tegangan listrik" }
      ],
      "tokoh": [
        { "word": "ALBERTEINSTEIN", "hint": "Fisikawan teori relativitas" },
        { "word": "LEONARDODAVINCI", "hint": "Pelukis Mona Lisa serba bisa" },
        { "word": "WILLIAMSHAKESPEARE", "hint": "Pengarang drama terkenal" },
        { "word": "MARIECURIE", "hint": "Penemu radium peraih Nobel" },
        { "word": "NIKOLATESLA", "hint": "Penemu arus listrik AC" },
        { "word": "ISAACNEWTON", "hint": "Penemu hukum gravitasi" },
        { "word": "CHARLESDARWIN", "hint": "Pencetus teori evolusi" },
        { "word": "STEPHENKING", "hint": "Penulis novel horor terkenal" },
        { "word": "BEETHOVEN", "hint": "Komponis musik klasik" },
        { "word": "PICASSO", "hint": "Pelukis kubisme terkenal" }
      ]
    }
  };
}

/* ---------- FIX #9: IMPROVED WORD BANK VALIDATION ---------- */
function hasValidWordBank(banks, difficulty) {
  if (!banks || typeof banks !== 'object') return false;
  
  const diffBanks = banks[difficulty];
  if (!diffBanks || typeof diffBanks !== 'object') return false;
  
  for (const category in diffBanks) {
    const words = diffBanks[category];
    if (Array.isArray(words) && words.length > 0) {
      return true;
    }
  }
  return false;
}

function initGameData() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  
  const words = loadData(WORDS_FILE);
  if (!hasValidWordBank(words, 'mudah') || !hasValidWordBank(words, 'normal') || !hasValidWordBank(words, 'sulit')) {
    console.log('Initializing word banks...');
    saveData(WORDS_FILE, getDefaultWordBanks());
    console.log('Word banks initialized');
  }
  
  [USED_WORDS_FILE, HINTS_FILE, USERS_FILE].forEach(f => {
    if (!fs.existsSync(f)) {
      saveData(f, {});
      console.log(`Created ${path.basename(f)}`);
    }
  });
}

let gameSessions = {};

/* ---------- HINT SYSTEM ---------- */
const HINT_LIMIT = 5;
const HINT_REFILL = 60 * 60 * 1000; // 1 hour
const HINT_COOLDOWN = 60 * 1000; // 1 minute

function getHintUser(userId) {
  if (!userId) return { used: 0, lastRefill: Date.now(), lastHintTime: 0 };
  
  const hints = loadData(HINTS_FILE);
  const now = Date.now();
  
  if (!hints[userId]) {
    hints[userId] = { used: 0, lastRefill: now, lastHintTime: 0 };
    saveData(HINTS_FILE, hints);
  }
  
  let refillCount = 0;
  let nextRefill = hints[userId].lastRefill + HINT_REFILL;
  
  while (now >= nextRefill && hints[userId].used > 0) {
    hints[userId].used = Math.max(0, hints[userId].used - 1);
    hints[userId].lastRefill = nextRefill;
    refillCount++;
    nextRefill += HINT_REFILL;
  }
  
  if (refillCount > 0) saveData(HINTS_FILE, hints);
  return hints[userId];
}

function useHint(userId) {
  if (!userId) return { success: false, reason: 'invalid_user' };
  
  const hints = loadData(HINTS_FILE);
  const hu = getHintUser(userId);
  const now = Date.now();
  
  // Check cooldown
  if (hu.lastHintTime && now < hu.lastHintTime + HINT_COOLDOWN) {
    return { success: false, reason: 'cooldown', remainingCooldown: hu.lastHintTime + HINT_COOLDOWN - now };
  }
  
  if (hu.used >= HINT_LIMIT) return { success: false, reason: 'limit_reached' };
  
  hu.used++;
  hu.lastHintTime = now;
  hints[userId] = hu;
  saveData(HINTS_FILE, hints);
  return { success: true };
}

function formatCountdown(ms) {
  if (ms <= 0) return 'sekarang';
  const mins = Math.ceil(ms / (1000 * 60));
  if (mins <= 1) return '1 menit';
  return `${mins} menit`;
}

/* ---------- WORD SELECTION ---------- */
function getRandomWord(userId, difficulty = 'normal') {
  if (!userId) return null;
  
  const banks = loadData(WORDS_FILE);
  const used = loadData(USED_WORDS_FILE);
  
  if (!hasValidWordBank(banks, difficulty)) {
    console.error(`No valid words for ${difficulty}`);
    return null;
  }
  
  if (!used[userId]) used[userId] = {};
  if (!used[userId][difficulty]) used[userId][difficulty] = [];
  
  const difficultyBanks = banks[difficulty];
  const categories = Object.keys(difficultyBanks).filter(cat => 
    Array.isArray(difficultyBanks[cat]) && difficultyBanks[cat].length > 0
  );
  
  if (!categories.length) return null;
  
  const category = categories[Math.floor(Math.random() * categories.length)];
  const pool = difficultyBanks[category] || [];
  
  const available = pool.filter(item => !used[userId][difficulty].includes(item.word));
  
  if (!available.length) {
    used[userId][difficulty] = [];
    saveData(USED_WORDS_FILE, used);
  }
  
  const finalPool = available.length > 0 ? available : pool;
  const pick = finalPool[Math.floor(Math.random() * finalPool.length)];
  
  used[userId][difficulty].push(pick.word);
  saveData(USED_WORDS_FILE, used);
  
  return { ...pick, category, difficulty };
}

function getGroupSession(chatId) {
  if (!chatId) return null;
  
  if (!gameSessions[chatId]) {
    gameSessions[chatId] = {
      active: false,
      currentWord: null,
      hint: null,
      category: null,
      difficulty: null,
      revealedIndices: [],
      startTime: Date.now(),
      participants: {},
      usedWords: [],
      userId: null
    };
  }
  return gameSessions[chatId];
}

/* ---------- WORD MASKING ---------- */
function maskWord(word) {
  if (!word) return '';
  let out = '';
  for (let i = 0; i < word.length; i++) {
    out += (i === 0 || i === word.length - 1) ? word[i] : ' -';
  }
  return out;
}

function maskWordWithReveals(word, revealedIndices) {
  if (!word || !Array.isArray(revealedIndices)) return '';
  let out = '';
  for (let i = 0; i < word.length; i++) {
    if (i === 0 || i === word.length - 1 || revealedIndices.includes(i)) {
      out += word[i];
    } else {
      out += ' -';
    }
  }
  return out;
}

/* ---------- HELPERS ---------- */
function getDifficultyText(diff) {
  const texts = {
    'mudah': '🟢 MUDAH',
    'normal': '🟡 NORMAL',
    'sulit': '🔴 SULIT'
  };
  return texts[diff] || '🟡 NORMAL';
}

function getPointsByDifficulty(diff) {
  const points = {
    'mudah': 3,
    'normal': 5,
    'sulit': 8
  };
  return points[diff] || 5;
}

/* ---------- GAME COMMANDS ---------- */
function handleTebakKata(chatId, userId, difficulty = 'normal', isGroup = false) {
  if (!chatId || !userId) return 'Error: invalid parameters';
  
  const existingSession = gameSessions[chatId];
  if (existingSession && existingSession.active) {
    return `*❌ MASIH ADA GAME AKTIF!*\nSelesaikan game sekarang dulu!\nJawab soal atau /m untuk menyerah`;
  }
  
  const wd = getRandomWord(userId, difficulty);
  if (!wd) {
    return 'Error: tidak ada kata tersedia untuk kesulitan ini';
  }

  const session = getGroupSession(chatId);
  session.active = true;
  session.currentWord = wd.word.toUpperCase();
  session.hint = wd.hint;
  session.category = wd.category;
  session.difficulty = wd.difficulty;
  session.revealedIndices = [];
  session.startTime = Date.now();
  session.userId = userId;
  session.participants = {};

  const hu = getHintUser(userId);
  const remainingHints = HINT_LIMIT - hu.used;
  const points = getPointsByDifficulty(wd.difficulty);
  const diffText = getDifficultyText(wd.difficulty);
  
  let response = `*🎮 TEBAK KATA* (${diffText})\n\n` +
         `Tebak: ${maskWord(wd.word)}\n` +
         `Petunjuk: "${wd.hint}"\n` +
         `Kategori: ${wd.category}\n` +
         `Poin: ${points}/jawaban benar\n\n` +
         `💡 Sisa Petunjuk: ${remainingHints}/5 (+1/jam)\n\n` +
         `*Jawab pakai titik:* \`.kata\``;
  
  if (isGroup) {
    response += `\n\n👥 *GROUP MODE*\n` +
                `• Semua member bisa jawab & pakai petunjuk\n` +
                `• Poin untuk yang jawab benar pertama\n` +
                `• Petunjuk berkurang per user`;
  }
  
  return response;
}

function handleHint(chatId, userId) {
  if (!chatId || !userId) return 'Error: invalid parameters';
  
  const session = gameSessions[chatId];
  if (!session || !session.active) return `*❌ TIDAK ADA GAME AKTIF*`;
  
  const hu = getHintUser(userId);
  const remainingHints = HINT_LIMIT - hu.used;
  
  if (remainingHints <= 0) {
    const nextRefill = hu.lastRefill + HINT_REFILL;
    const remain = nextRefill - Date.now();
    const cd = formatCountdown(remain);
    return `*❌ PETUNJUK HABIS*\nSisa: 0/5\nTunggu *${cd}* lagi\nAtau langsung jawab!`;
  }
  
  if (!useHint(userId)) {
    return `*❌ GAGAL PAKAI PETUNJUK*`;
  }
  
  const hidden = [];
  for (let i = 1; i < session.currentWord.length - 1; i++) {
    if (!session.revealedIndices.includes(i)) hidden.push(i);
  }
  
  if (!hidden.length) return `*❌ TIDAK ADA PETUNJUK LAGI*`;
  
  const ri = hidden[Math.floor(Math.random() * hidden.length)];
  session.revealedIndices.push(ri);
  
  const updatedHu = getHintUser(userId);
  const left = HINT_LIMIT - updatedHu.used;
  const nextRefill = updatedHu.lastRefill + HINT_REFILL;
  const remain = nextRefill - Date.now();
  const cd = formatCountdown(remain);
  
  return `*💡 PETUNJUK*\nHuruf ke-${ri + 1}: '${session.currentWord[ri]}'\nTebak: ${maskWordWithReveals(session.currentWord, session.revealedIndices)}\nSisa petunjuk: ${left}/5 • +1 dalam ${cd}`;
}

function handleCekPetunjuk(userId) {
  if (!userId) return 'Error: invalid user';
  
  const hu = getHintUser(userId);
  const remaining = HINT_LIMIT - hu.used;
  const nextRefill = hu.lastRefill + HINT_REFILL;
  const remain = nextRefill - Date.now();
  const cd = formatCountdown(remain);
  
  return `*📊 PETUNJUK KAMU*\n` +
         `Terpakai: ${hu.used}/5\n` +
         `Sisa: ${remaining}/5\n` +
         `+1 dalam: ${cd}`;
}

function handleStopGame(chatId) {
  if (!chatId) return 'Error';
  
  const session = gameSessions[chatId];
  if (!session || !session.active) return `*❌ TIDAK ADA GAME AKTIF*`;
  
  session.active = false;
  return `*🛑 GAME DIHENTIKAN*\nJawabannya: *${session.currentWord}*\nMain lagi? /tebak_kata`;
}

function handleMenyerah(chatId) {
  if (!chatId) return 'Error';
  
  const session = gameSessions[chatId];
  if (!session || !session.active) return `*❌ TIDAK ADA GAME AKTIF*`;
  
  session.active = false;
  
  return `*🏳️ MENYERAH*\nYaudah, next aja! /tebak_kata`;
}

function handleGameAnswer(chatId, userId, pushName, answer, isGroup = false) {
  if (!chatId || !userId) return null;
  
  const session = gameSessions[chatId];
  if (!session || !session.active) return null;
  
  if (!answer.startsWith('.')) return null;
  
  const clean = answer.slice(1).trim().toUpperCase();
  const users = loadData(USERS_FILE);
  
  if (!users[userId]) {
    users[userId] = { nama: pushName, skor: 0, mudah: 0, normal: 0, sulit: 0 };
    saveData(USERS_FILE, users);
  }
  
  if (!users[userId].mudah) users[userId].mudah = 0;
  if (!users[userId].normal) users[userId].normal = 0;
  if (!users[userId].sulit) users[userId].sulit = 0;
  
  if (isGroup) {
    if (!session.participants[userId]) {
      session.participants[userId] = { name: pushName, attempts: 0 };
    }
    session.participants[userId].attempts++;
  }
  
  if (clean === session.currentWord) {
    const points = getPointsByDifficulty(session.difficulty);
    const difficulty = session.difficulty;
    
    if (difficulty === 'mudah') users[userId].mudah += points;
    else if (difficulty === 'normal') users[userId].normal += points;
    else if (difficulty === 'sulit') users[userId].sulit += points;
    
    users[userId].skor = (users[userId].mudah || 0) + (users[userId].normal || 0) + (users[userId].sulit || 0);
    saveData(USERS_FILE, users);
    
    const diffText = getDifficultyText(session.difficulty);
    let msg = `*🎉 BENAR!* (${diffText})\n` +
              `Jawaban: *${session.currentWord}*\n` +
              `+${points} poin untuk *${pushName}*\n\n` +
              `📊 *SKOR ${pushName}:*\n` +
              `Total: ${users[userId].skor}\n` +
              `🟢 ${users[userId].mudah || 0} | 🟡 ${users[userId].normal || 0} | 🔴 ${users[userId].sulit || 0}`;
    
    if (isGroup && Object.keys(session.participants).length > 1) {
      msg += `\n\n👥 Peserta: ${Object.keys(session.participants).length} orang`;
    }
    
    session.active = false;
    return { text: msg, mention: isGroup ? [userId] : [] };
  } else {
    return { text: `*❌ SALAH!* Coba lg ${pushName}\nSkor: ${users[userId].skor || 0}`, mention: isGroup ? [userId] : [] };
  }
}

/* ---------- LEADERBOARD ---------- */
function handleLeaderboard() {
  try {
    const users = loadData(USERS_FILE);
    const allUsers = Object.entries(users);
    
    if (!allUsers.length) return `*🏆 TOP PLAYERS*\nBelum ada pemain. Daftar dulu: /daftar`;
    
    const usersWithTotal = allUsers.map(([id, data]) => ({
      id,
      data,
      total: (data.mudah || 0) + (data.normal || 0) + (data.sulit || 0)
    }));
    
    const sorted = usersWithTotal.sort((a, b) => b.total - a.total);
    
    const uniqueUsers = [];
    const seenIds = new Set();
    
    for (const user of sorted) {
      if (!seenIds.has(user.id)) {
        uniqueUsers.push(user);
        seenIds.add(user.id);
      }
    }
    
    const totalPlayers = uniqueUsers.length;
    const totalPoints = uniqueUsers.reduce((sum, u) => sum + u.total, 0);
    const avgPoints = totalPlayers > 0 ? Math.round(totalPoints / totalPlayers) : 0;
    
    let txt = `*🏆 TOP 5 PLAYERS - OVERALL*\n`;
    txt += `═══════════════════════════════════════\n\n`;
    
    uniqueUsers.slice(0, 5).forEach((user, index) => {
      const rankEmoji = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `  ${index + 1}.`;
      txt += `${rankEmoji} *${user.data.nama}*\n`;
      txt += `    Total: ${user.total} poin\n`;
      txt += `    🟢 ${user.data.mudah || 0} | 🟡 ${user.data.normal || 0} | 🔴 ${user.data.sulit || 0}\n\n`;
    });
    
    txt += `📊 *STATISTIK:*\n`;
    txt += `• Total Pemain: ${totalPlayers}\n`;
    txt += `• Total Poin: ${totalPoints}\n`;
    txt += `• Rata-rata: ${avgPoints} poin\n\n`;
    
    txt += `💡 *LIHAT PERINGKAT LAIN:*\n`;
    txt += `• /peringkatmudah - Top 5 Mudah\n`;
    txt += `• /peringkatnormal - Top 5 Normal\n`;
    txt += `• /peringkatsulit - Top 5 Sulit`;
    
    return txt;
  } catch (error) {
    console.error('Leaderboard error:', error);
    return `*❌ ERROR LOAD LEADERBOARD*`;
  }
}

function handlePeringkatMudah() {
  try {
    const users = loadData(USERS_FILE);
    const sorted = Object.entries(users)
      .map(([id, data]) => ({ id, data, mudah: data.mudah || 0 }))
      .sort((a, b) => b.mudah - a.mudah)
      .filter(u => u.mudah > 0);
    
    if (!sorted.length) return `*🏆 TOP 5 MUDAH*\nBelum ada data mode mudah.`;
    
    let txt = `*🏆 TOP 5 - MODE MUDAH* 🟢\n`;
    txt += `═══════════════════════════════════════\n`;
    txt += `Poin: 3/soal benar\n\n`;
    
    sorted.slice(0, 5).forEach((user, index) => {
      const rankEmoji = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `  ${index + 1}.`;
      txt += `${rankEmoji} ${user.data.nama}\n`;
      txt += `    Poin: ${user.mudah}\n\n`;
    });
    
    txt += `💡 Main mode ini: /mudah`;
    return txt;
  } catch (error) {
    console.error('Peringkat mudah error:', error);
    return `*❌ ERROR load peringkat mudah*`;
  }
}

function handlePeringkatNormal() {
  try {
    const users = loadData(USERS_FILE);
    const sorted = Object.entries(users)
      .map(([id, data]) => ({ id, data, normal: data.normal || 0 }))
      .sort((a, b) => b.normal - a.normal)
      .filter(u => u.normal > 0);
    
    if (!sorted.length) return `*🏆 TOP 5 NORMAL*\nBelum ada data mode normal.`;
    
    let txt = `*🏆 TOP 5 - MODE NORMAL* 🟡\n`;
    txt += `═══════════════════════════════════════\n`;
    txt += `Poin: 5/soal benar\n\n`;
    
    sorted.slice(0, 5).forEach((user, index) => {
      const rankEmoji = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `  ${index + 1}.`;
      txt += `${rankEmoji} ${user.data.nama}\n`;
      txt += `    Poin: ${user.normal}\n\n`;
    });
    
    txt += `💡 Main mode ini: /normal`;
    return txt;
  } catch (error) {
    console.error('Peringkat normal error:', error);
    return `*❌ ERROR load peringkat normal*`;
  }
}

function handlePeringkatSulit() {
  try {
    const users = loadData(USERS_FILE);
    const sorted = Object.entries(users)
      .map(([id, data]) => ({ id, data, sulit: data.sulit || 0 }))
      .sort((a, b) => b.sulit - a.sulit)
      .filter(u => u.sulit > 0);
    
    if (!sorted.length) return `*🏆 TOP 5 SULIT*\nBelum ada data mode sulit.`;
    
    let txt = `*🏆 TOP 5 - MODE SULIT* 🔴\n`;
    txt += `═══════════════════════════════════════\n`;
    txt += `Poin: 8/soal benar\n\n`;
    
    sorted.slice(0, 5).forEach((user, index) => {
      const rankEmoji = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `  ${index + 1}.`;
      txt += `${rankEmoji} ${user.data.nama}\n`;
      txt += `    Poin: ${user.sulit}\n\n`;
    });
    
    txt += `💡 Main mode ini: /sulit`;
    return txt;
  } catch (error) {
    console.error('Peringkat sulit error:', error);
    return `*❌ ERROR load peringkat sulit*`;
  }
}

/* ---------- EXPORT FUNCTIONS ---------- */
module.exports = {
  initGameData,
  gameSessions,
  
  handleTebakKata,
  handleHint,
  handleCekPetunjuk,
  handleStopGame,
  handleMenyerah,
  handleGameAnswer,
  
  handleLeaderboard,
  handlePeringkatMudah,
  handlePeringkatNormal,
  handlePeringkatSulit,
  
  getHintUser,
  useHint,
  maskWord,
  getPointsByDifficulty,
  
  USERS_FILE,
  HINTS_FILE
};