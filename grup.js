/*  grup.js  — Group Management Module  */
/*  + Anti-Link System with Auto-Kick  */
/*  + Allowed Groups Management  */
/*  + Welcome & Goodbye Messages  */
/*  + User Intro System with Copy Button  */

const fs = require('fs');
const path = require('path');

const DATA_DIR = './data';
const ALLOWED_GROUPS_FILE = path.join(DATA_DIR, 'allowed_groups.json');
const USER_INTROS_FILE = path.join(DATA_DIR, 'user_intros.json');
const PENDING_INTROS_FILE = path.join(DATA_DIR, 'pending_intros.json');
const GROUP_SETTINGS_FILE = path.join(DATA_DIR, 'group_settings.json');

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

/* ---------- ALLOWED GROUPS MANAGEMENT ---------- */
function isGroupAllowed(groupId) {
  const allowed = loadData(ALLOWED_GROUPS_FILE);
  return allowed[groupId] === true;
}

function addAllowedGroup(groupId, groupName = 'Unknown Group') {
  const allowed = loadData(ALLOWED_GROUPS_FILE);
  allowed[groupId] = true;
  
  const settings = loadData(GROUP_SETTINGS_FILE);
  if (!settings[groupId]) {
    settings[groupId] = {
      name: groupName,
      antiLink: true,
      addedDate: new Date().toISOString()
    };
    saveData(GROUP_SETTINGS_FILE, settings);
  }
  
  saveData(ALLOWED_GROUPS_FILE, allowed);
  return true;
}

function removeAllowedGroup(groupId) {
  const allowed = loadData(ALLOWED_GROUPS_FILE);
  delete allowed[groupId];
  saveData(ALLOWED_GROUPS_FILE, allowed);
  return true;
}

function listAllowedGroups() {
  const allowed = loadData(ALLOWED_GROUPS_FILE);
  const settings = loadData(GROUP_SETTINGS_FILE);
  
  const groups = Object.keys(allowed).filter(gid => allowed[gid]);
  if (groups.length === 0) return '*📋 DAFTAR GRUP AKTIF*\n\nBelum ada grup yang terdaftar.';
  
  let text = '*📋 DAFTAR GRUP AKTIF*\n\n';
  groups.forEach((gid, idx) => {
    const name = settings[gid]?.name || 'Unknown';
    const antiLink = settings[gid]?.antiLink ? '🛡️ ON' : '❌ OFF';
    text += `${idx + 1}. ${name}\n`;
    text += `   ID: ${gid.split('@')[0]}\n`;
    text += `   Anti-Link: ${antiLink}\n\n`;
  });
  
  return text;
}

/* ---------- ANTI-LINK SYSTEM ---------- */
function isAntiLinkEnabled(groupId) {
  const settings = loadData(GROUP_SETTINGS_FILE);
  return settings[groupId]?.antiLink !== false;
}

function toggleAntiLink(groupId, enable) {
  const settings = loadData(GROUP_SETTINGS_FILE);
  if (!settings[groupId]) {
    settings[groupId] = { name: 'Unknown', antiLink: true };
  }
  settings[groupId].antiLink = enable;
  saveData(GROUP_SETTINGS_FILE, settings);
  return settings[groupId].antiLink;
}

function containsLink(text) {
  const linkPatterns = [
    /https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)/gi,
    /chat\.whatsapp\.com\/[a-zA-Z0-9]{22}/gi,
    /wa\.me\/[0-9]+/gi,
    /t\.me\/[a-zA-Z0-9_]+/gi,
    /instagram\.com\/[a-zA-Z0-9._]+/gi,
    /facebook\.com\/[a-zA-Z0-9.]+/gi,
    /tiktok\.com\/@?[a-zA-Z0-9._]+/gi,
    /youtube\.com\/watch\?v=[a-zA-Z0-9_-]+/gi,
    /youtu\.be\/[a-zA-Z0-9_-]+/gi,
    /bit\.ly\/[a-zA-Z0-9]+/gi,
    /s\.id\/[a-zA-Z0-9]+/gi,
    /tinyurl\.com\/[a-zA-Z0-9]+/gi
  ];
  
  for (const pattern of linkPatterns) {
    if (pattern.test(text)) return true;
  }
  
  return false;
}

/* ---------- USER INTRO SYSTEM ---------- */
function needsIntro(userId, groupId) {
  const intros = loadData(USER_INTROS_FILE);
  const key = `${groupId}_${userId}`;
  return !intros[key];
}

function savePendingIntro(userId, groupId, userName) {
  const pending = loadData(PENDING_INTROS_FILE);
  const key = `${groupId}_${userId}`;
  pending[key] = {
    userId,
    groupId,
    userName,
    timestamp: Date.now(),
    step: 'waiting_response'
  };
  saveData(PENDING_INTROS_FILE, pending);
}

function getPendingIntro(userId, groupId) {
  const pending = loadData(PENDING_INTROS_FILE);
  const key = `${groupId}_${userId}`;
  return pending[key];
}

function clearPendingIntro(userId, groupId) {
  const pending = loadData(PENDING_INTROS_FILE);
  const key = `${groupId}_${userId}`;
  delete pending[key];
  saveData(PENDING_INTROS_FILE, pending);
}

function parseIntroData(text) {
  const data = {
    nama: null,
    umur: null,
    status: null
  };

  const lines = text.split('\n');
  for (const line of lines) {
    const lower = line.toLowerCase().trim();

    if (lower.startsWith('nama') && lower.includes(':')) {
      data.nama = line.split(':')[1]?.trim().replace(/\*/g, '').replace(/═/g, '') || null;
    }
    else if (lower.startsWith('umur') && lower.includes(':')) {
      data.umur = line.split(':')[1]?.trim().replace(/\*/g, '').replace(/═/g, '') || null;
    }
    else if (lower.startsWith('status') && lower.includes(':')) {
      data.status = line.split(':')[1]?.trim().replace(/\*/g, '').replace(/═/g, '') || null;
    }
  }

  return data;
}

function isValidIntroData(data) {
  return data.nama && data.umur && data.status;
}

function saveUserIntro(userId, groupId, data, pushName) {
  const intros = loadData(USER_INTROS_FILE);
  const key = `${groupId}_${userId}`;

  intros[key] = {
    userId,
    groupId,
    pushName,
    ...data,
    timestamp: Date.now(),
    date: new Date().toLocaleDateString('id-ID')
  };

  saveData(USER_INTROS_FILE, intros);
}

function getUserIntro(userId, groupId) {
  const intros = loadData(USER_INTROS_FILE);
  const key = `${groupId}_${userId}`;
  return intros[key];
}

/* ---------- WELCOME & GOODBYE MESSAGES ---------- */
function getIntroFormText() {
  return `┏━━━━━━━━━━━━━━━━━━━━━┓
┃   🌟 SELAMAT DATANG  ┃
┃    DI GRUP KAMI!    ┃
┗━━━━━━━━━━━━━━━━━━━━━┛

═══════════════════════
📛 *Nama*   : 
🎂 *Umur*   : 
💼 *Status* : 
═══════════════════════

✨ Silakan isi form perkenalan di atas
💫 Mari berkenalan dan berbagi cerita!`;
}

async function sendIntroMessage(sock, groupId, userId, userName) {
  try {
    const formText = getIntroFormText();
    
    // Try to send with copy button using interactiveButtons
    try {
      await sock.sendMessage(groupId, {
        text: `Halo @${userName}! 👋\n\n${formText}`,
        title: '🌟 SELAMAT DATANG',
        subtitle: 'Silakan isi form perkenalan',
        footer: '© Multi-Feature Bot',
        mentions: [userId],
        interactiveButtons: [
          {
            name: 'cta_copy',
            buttonParamsJson: JSON.stringify({
              display_text: '📋 Copy Form',
              copy_code: `┏━━━━━━━━━━━━━━━━━━━━━┓
┃   🌟 SELAMAT DATANG  ┃
┃    DI GRUP KAMI!    ┃
┗━━━━━━━━━━━━━━━━━━━━━┛

═══════════════════════
📛 *Nama*   : 
🎂 *Umur*   : 
💼 *Status* : 
═══════════════════════

✨ Silakan isi form perkenalan di atas
💫 Mari berkenalan dan berbagi cerita!`
            })
          }
        ]
      });
      
      console.log(`✅ Sent intro with copy button to ${userName}`);
      return true;
    } catch (btnError) {
      console.log(`⚠️ Button failed for ${userName}, trying fallback...`);
      
      // Fallback to regular message if button fails
      await sock.sendMessage(groupId, {
        text: `Halo @${userName}! 👋\n\n${formText}\n\n_Copy form di atas, isi, lalu kirim kembali!_`,
        mentions: [userId]
      });
      
      console.log(`✅ Sent intro (text only) to ${userName}`);
      return true;
    }
  } catch (error) {
    console.error('Error sending intro:', error);
    return false;
  }
}

function getWelcomeMessage(data, userName) {
  return `┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ ✅ *PERKENALAN BERHASIL!* ✅  ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

🎉 *Selamat datang ${data.nama}!* 🎉

Terima kasih @${userName} sudah memperkenalkan diri! 
Data kamu sudah tersimpan dengan aman 📝

┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
🎯 *PROFIL KAMU:*

📛 Nama: *${data.nama}*
🎂 Umur: *${data.umur}*
💼 Status: *${data.status}*

┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

✅ *Selamat bergabung ${data.nama}!* ✅

Semoga betah di grup ini dan jangan lupa 
aktif ya! Kalau ada pertanyaan, langsung 
tanya aja 🙏 

👋 Mari kita saling kenal dan support!

_Ketik /start untuk lihat menu bot_`;
}

function getGoodbyeMessage(userName, userIntro) {
  if (userIntro && userIntro.nama) {
    return `┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃      👋 SELAMAT JALAN 👋       ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

*${userIntro.nama}* telah meninggalkan grup.

📛 Nama: ${userIntro.nama}
🎂 Umur: ${userIntro.umur}
💼 Status: ${userIntro.status}

Semoga sukses selalu di luar sana! 🙏
Terima kasih sudah menjadi bagian dari kita 💙

_Pintu selalu terbuka kalau mau balik lagi!_ 😌`;
  }
  
  return `┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃      👋 SELAMAT JALAN 👋       ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛

@${userName} telah meninggalkan grup.

Semoga sukses selalu! 🙏
_Sampai jumpa lagi!_ 😊`;
}

/* ---------- ADMIN COMMANDS ---------- */
function handleAddGroup(groupId, groupName, senderId, adminNumber) {
  if (senderId !== adminNumber) {
    return '❌ *AKSES DITOLAK*\nHanya admin yang bisa menambah grup.';
  }
  
  addAllowedGroup(groupId, groupName);
  return `✅ *GRUP DITAMBAHKAN*\n\nGrup: ${groupName}\nID: ${groupId.split('@')[0]}\n\nBot sekarang aktif di grup ini! 🤖`;
}

function handleRemoveGroup(groupId, senderId, adminNumber) {
  if (senderId !== adminNumber) {
    return '❌ *AKSES DITOLAK*\nHanya admin yang bisa menghapus grup.';
  }
  
  removeAllowedGroup(groupId);
  return `✅ *GRUP DIHAPUS*\n\nBot tidak akan merespon di grup ini lagi.`;
}

function handleListGroups(senderId, adminNumber) {
  if (senderId !== adminNumber) {
    return '❌ *AKSES DITOLAK*\nHanya admin yang bisa melihat daftar grup.';
  }
  
  return listAllowedGroups();
}

function handleToggleAntiLink(groupId, enable, senderId, adminNumber) {
  if (senderId !== adminNumber) {
    return '❌ *AKSES DITOLAK*\nHanya admin yang bisa mengatur anti-link.';
  }
  
  const status = toggleAntiLink(groupId, enable);
  return `✅ *ANTI-LINK ${status ? 'DIAKTIFKAN' : 'DIMATIKAN'}*\n\nGrup: ${groupId.split('@')[0]}\n\n${status ? '🛡️ User yang kirim link akan otomatis di-kick!' : '❌ Link sekarang diperbolehkan.'}`;
}

/* ---------- EXPORTS ---------- */
module.exports = {
  // Group Access
  isGroupAllowed,
  addAllowedGroup,
  removeAllowedGroup,
  listAllowedGroups,
  
  // Anti-Link
  isAntiLinkEnabled,
  toggleAntiLink,
  containsLink,
  
  // User Intro
  needsIntro,
  savePendingIntro,
  getPendingIntro,
  clearPendingIntro,
  parseIntroData,
  isValidIntroData,
  saveUserIntro,
  getUserIntro,
  
  // Messages
  getIntroFormText,
  sendIntroMessage,
  getWelcomeMessage,
  getGoodbyeMessage,
  
  // Admin Commands
  handleAddGroup,
  handleRemoveGroup,
  handleListGroups,
  handleToggleAntiLink,
  
  // File paths
  USER_INTROS_FILE,
  PENDING_INTROS_FILE
};