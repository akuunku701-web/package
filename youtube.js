/* =========================================================
 *  youtube.js - FINAL FULL VERSION
 *  .yta (Audio) + .ytv (Video) + Real-time Progress UI
 *  btch-downloader + ffmpeg repair + SAFE + NO CRASH
 * ======================================================== */

const yts = require('yt-search');
const { youtube } = require('btch-downloader');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg');
ffmpeg.setFfmpegPath(ffmpegInstaller.path);

// === CONFIG ===
const downloadDir = path.join(__dirname, 'downloads');
if (!fs.existsSync(downloadDir)) fs.mkdirSync(downloadDir, { recursive: true });

// === SAFE UNLINK ===
const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`Deleted: ${path.basename(filePath)}`);
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`[safeUnlink] ${err.message}`);
  }
};

// === FORMATTER ===
const formatBytes = (bytes) => {
  if (bytes === 0) return '0 B';
  const k = 1024, sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatDuration = (secs) => {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  return h > 0 ? `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
               : `${m}:${s.toString().padStart(2, '0')}`;
};

const validateYouTubeUrl = (url) => /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+$/.test(url);

const parseDuration = (duration) => {
  if (!duration) return 0;
  if (typeof duration === 'number') return duration;
  if (duration.startsWith('PT')) {
    const h = duration.match(/(\d+)H/)?.[1] || 0;
    const m = duration.match(/(\d+)M/)?.[1] || 0;
    const s = duration.match(/(\d+)S/)?.[1] || 0;
    return parseInt(h) * 3600 + parseInt(m) * 60 + parseInt(s);
  }
  const parts = duration.split(':').map(Number).filter(n => !isNaN(n));
  return parts.length === 3 ? parts[0]*3600 + parts[1]*60 + parts[2]
         : parts.length === 2 ? parts[0]*60 + parts[1] : 0;
};

const sanitizeFilename = (name) => name
  .replace(/[\/\\?%*:|"<>]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .substring(0, 80);

/* ========== DOWNLOAD CORE ========== */
async function downloadFile(url, filePath, onProgress) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 600000); // 10 menit

  let downloaded = 0, total = 0, last = 0;

  try {
    const res = await axios({
      method: 'GET', url, responseType: 'stream',
      signal: controller.signal, timeout: 600000,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });

    total = parseInt(res.headers['content-length'] || '0', 10);
    const writer = fs.createWriteStream(filePath);

    res.data.on('data', chunk => {
      downloaded += chunk.length;
      if (total > 0 && onProgress) {
        const p = Math.floor((downloaded / total) * 100);
        if (p >= last + 3 || p === 100) {
          last = p;
          onProgress(p, formatBytes(downloaded), formatBytes(total));
        }
      }
    });

    res.data.pipe(writer);

    await new Promise((resolve, reject) => {
      writer.on('finish', () => { clearTimeout(timeout); resolve(); });
      writer.on('error', err => { clearTimeout(timeout); reject(err); });
      res.data.on('error', err => { clearTimeout(timeout); reject(err); });
    });

    if (!fs.existsSync(filePath) || fs.statSync(filePath).size === 0)
      throw new Error('File kosong');

    return filePath;
  } catch (err) {
    clearTimeout(timeout);
    safeUnlink(filePath);
    throw err;
  }
}

async function downloadWithRetry(url, path, onProgress, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      return await downloadFile(url, path, onProgress);
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise(r => setTimeout(r, 2000 * (i + 1)));
    }
  }
}

/* ========== FFMPEG REPAIR (AUDIO ONLY) ========== */
async function repairAudio(input, output) {
  return new Promise((resolve, reject) => {
    console.log(`Repairing audio: ${path.basename(input)}`);
    ffmpeg(input)
      .audioCodec('libmp3lame')
      .audioBitrate(128)
      .format('mp3')
      .on('end', () => {
        safeUnlink(input);
        console.log(`Repaired: ${path.basename(output)}`);
        resolve(output);
      })
      .on('error', (err) => {
        safeUnlink(input); safeUnlink(output);
        reject(new Error('FFmpeg error: ' + err.message));
      })
      .save(output);
  });
}

/* ========== HEAD VALIDATION ========== */
async function validateUrl(url) {
  try {
    const res = await axios.head(url, { timeout: 10000 });
    const size = parseInt(res.headers['content-length'] || '0');
    const type = (res.headers['content-type'] || '').toLowerCase();
    if (size < 50000) throw new Error(`File kecil: ${formatBytes(size)}`);
    if (!type.includes('audio') && !type.includes('video') && !type.includes('octet'))
      throw new Error(`Tipe: ${type}`);
    return true;
  } catch (err) {
    throw new Error(`Link invalid: ${err.message}`);
  }
}

/* ========== QUEUE ========== */
class DownloadQueue {
  constructor(max = 2) { this.q = []; this.running = 0; this.max = max; }
  add(task) {
    return new Promise((resolve, reject) => {
      this.q.push({ task, resolve, reject });
      this.process();
    });
  }
  async process() {
    if (this.running >= this.max || this.q.length === 0) return;
    this.running++;
    const { task, resolve, reject } = this.q.shift();
    try { resolve(await task()); }
    catch (err) { reject(err); }
    finally { this.running--; this.process(); }
  }
}
const queue = new DownloadQueue(2);

/* ========== SEARCH & CLEANUP ========== */
async function searchYouTube(q) {
  try {
    const r = await yts(q);
    return r?.videos?.length ? r.videos.slice(0, 5) : null;
  } catch { return null; }
}

function cleanup() {
  try {
    const now = Date.now();
    fs.readdirSync(downloadDir).forEach(f => {
      const p = path.join(downloadDir, f);
      try {
        if (fs.statSync(p).mtimeMs < now - 600000) safeUnlink(p);
      } catch {}
    });
  } catch {}
}
setInterval(cleanup, 300000);
cleanup();

/* =========================================================
 *  MAIN CLASS
 * ======================================================== */
class YouTubeModule {
  constructor() { this.init = () => console.log('YouTube Module: FULLY READY'); }

  async handleSearch(query) {
    if (!query) return 'Masukkan kata kunci!\nContoh: *.yts* nadin amizah';
    const res = await searchYouTube(query);
    if (!res) return 'Tidak ditemukan hasil.';
    let out = `╭───「 HASIL PENCARIAN 」─╮\n`;
    res.forEach((v, i) => {
      out += `\n${i + 1}. *${v.title}*\n`;
      out += `   ${v.author.name} | ${v.timestamp} | ${v.views.toLocaleString()} views\n`;
      out += `   ${v.url}\n`;
    });
    out += `\n╰─────────────────────╯\n`;
    out += `*.yta* <url> → Audio (max 30 menit)\n`;
    out += `*.ytv* <url> → Video (max 15 menit)`;
    return out;
  }

  /* ========== AUDIO DOWNLOAD ========== */
  async handleAudioDownload(args, sock, from, msg) {
    let tempPath = null, finalPath = null, progressMsg = null;

    try {
      if (!args) return await sock.sendMessage(from, { text: 'Masukkan URL atau kata kunci!\nContoh: *.yta* https://youtu.be/xxx' });

      let url = args;
      let info = null;

      if (!validateYouTubeUrl(url)) {
        progressMsg = await sock.sendMessage(from, { text: 'Mencari video...' });
        const res = await searchYouTube(args);
        if (!res) return await sock.sendMessage(from, { text: 'Video tidak ditemukan.', edit: progressMsg.key });
        url = res[0].url; info = res[0];
        await sock.sendMessage(from, { text: `Ditemukan!\n*${res[0].title}*\n\nMengunduh audio...`, edit: progressMsg.key });
      } else {
        progressMsg = await sock.sendMessage(from, { text: 'Mengunduh audio...' });
      }

      const result = await youtube(url);
      if (!result?.mp3) throw new Error('Link audio tidak tersedia.');

      await validateUrl(result.mp3);

      const duration = parseDuration(result.duration || 0);
      if (duration > 1800) throw new Error(`Durasi terlalu panjang: ${formatDuration(duration)}\nMax: 30 menit`);

      const tempName = `audio_temp_${Date.now()}.tmp`;
      const finalName = `${sanitizeFilename(result.title || 'audio')}_${Date.now()}.mp3`;
      tempPath = path.join(downloadDir, tempName);
      finalPath = path.join(downloadDir, finalName);

      const updateProgress = async (p, d, t) => {
        const bar = '█'.repeat(Math.floor(p / 5)) + '░'.repeat(20 - Math.floor(p / 5));
        const text = `╭───「 DOWNLOAD AUDIO 」─╮\n` +
                     `│ Judul: ${result.title}\n` +
                     `│ Durasi: ${formatDuration(duration)}\n` +
                     `│ Progress: [${bar}] ${p}%\n` +
                     `│ Size: ${d} / ${t}\n` +
                     `╰─────────────────────╯`;
        try { await sock.sendMessage(from, { text, edit: progressMsg.key }); } catch {}
      };

      await queue.add(() => downloadWithRetry(result.mp3, tempPath, updateProgress));

      if (fs.statSync(tempPath).size < 50000) throw new Error('File audio rusak/kosong');

      await sock.sendMessage(from, { text: `Memperbaiki audio... (ffmpeg)`, edit: progressMsg.key });
      await repairAudio(tempPath, finalPath);
      tempPath = null;

      const stats = fs.statSync(finalPath);
      const successMsg = `╭───「 DOWNLOAD SELESAI 」─╮\n` +
                         `│ *${result.title}*\n` +
                         `│ Channel: ${result.author || 'Unknown'}\n` +
                         `│ Durasi: ${formatDuration(duration)}\n` +
                         `│ Ukuran: ${formatBytes(stats.size)}\n` +
                         `╰───「 Mengirim audio... 」─╯`;
      await sock.sendMessage(from, { text: successMsg, edit: progressMsg.key });

      await sock.sendMessage(from, {
        audio: { stream: fs.createReadStream(finalPath) },
        mimetype: 'audio/mpeg',
        fileName: `${sanitizeFilename(result.title).substring(0, 30)}.mp3`
      }, { quoted: msg });

      console.log(`Audio terkirim: ${finalName}`);
    } catch (error) {
      console.error('[AUDIO ERROR]:', error.message);
      const errMsg = `Gagal download audio:\n${error.message}`;
      if (progressMsg) await sock.sendMessage(from, { text: errMsg, edit: progressMsg.key }).catch(() => {});
      else await sock.sendMessage(from, { text: errMsg });
    } finally {
      setTimeout(() => { safeUnlink(tempPath); safeUnlink(finalPath); }, 10000);
    }
  }

  /* ========== VIDEO DOWNLOAD ========== */
  async handleVideoDownload(args, sock, from, msg) {
    let filePath = null, progressMsg = null;

    try {
      if (!args) return await sock.sendMessage(from, { text: 'Masukkan URL atau kata kunci!\nContoh: *.ytv* https://youtu.be/xxx' });

      let url = args;
      let info = null;

      if (!validateYouTubeUrl(url)) {
        progressMsg = await sock.sendMessage(from, { text: 'Mencari video...' });
        const res = await searchYouTube(args);
        if (!res) return await sock.sendMessage(from, { text: 'Video tidak ditemukan.', edit: progressMsg.key });
        url = res[0].url; info = res[0];
        await sock.sendMessage(from, { text: `Ditemukan!\n*${res[0].title}*\n\nMengunduh video... (lama)`, edit: progressMsg.key });
      } else {
        progressMsg = await sock.sendMessage(from, { text: 'Mengunduh video... (lama)' });
      }

      const result = await youtube(url);
      if (!result?.mp4) throw new Error('Link video tidak tersedia.');

      await validateUrl(result.mp4);

      const duration = parseDuration(result.duration || 0);
      if (duration > 900) throw new Error(`Durasi terlalu panjang: ${formatDuration(duration)}\nMax: 15 menit\nGunakan *.yta* untuk audio saja`);

      const safeName = `${sanitizeFilename(result.title || 'video')}_${Date.now()}.mp4`;
      filePath = path.join(downloadDir, safeName);

      const updateProgress = async (p, d, t) => {
        const bar = '█'.repeat(Math.floor(p / 5)) + '░'.repeat(20 - Math.floor(p / 5));
        const text = `╭───「 DOWNLOAD VIDEO 」─╮\n` +
                     `│ Judul: ${result.title}\n` +
                     `│ Durasi: ${formatDuration(duration)}\n` +
                     `│ Progress: [${bar}] ${p}%\n` +
                     `│ Size: ${d} / ${t}\n` +
                     `╰─────────────────────╯`;
        try { await sock.sendMessage(from, { text, edit: progressMsg.key }); } catch {}
      };

      await queue.add(() => downloadWithRetry(result.mp4, filePath, updateProgress));

      const stats = fs.statSync(filePath);
      if (stats.size > 100 * 1024 * 1024) {
        safeUnlink(filePath);
        throw new Error('File terlalu besar (> 100 MB)\nGunakan *.yta* untuk audio saja');
      }

      const successMsg = `╭───「 DOWNLOAD SELESAI 」─╮\n` +
                         `│ *${result.title}*\n` +
                         `│ Channel: ${result.author || 'Unknown'}\n` +
                         `│ Durasi: ${formatDuration(duration)}\n` +
                         `│ Ukuran: ${formatBytes(stats.size)}\n` +
                         `╰───「 Mengirim video... 」─╯`;
      await sock.sendMessage(from, { text: successMsg, edit: progressMsg.key });

      await sock.sendMessage(from, {
        video: { stream: fs.createReadStream(filePath) },
        mimetype: 'video/mp4',
        caption: `*${result.title}*\n${result.author || 'Unknown'}`,
        fileName: `${sanitizeFilename(result.title).substring(0, 30)}.mp4`
      }, { quoted: msg });

      console.log(`Video terkirim: ${safeName}`);
    } catch (error) {
      console.error('[VIDEO ERROR]:', error.message);
      const errMsg = `Gagal download video:\n${error.message}`;
      if (progressMsg) await sock.sendMessage(from, { text: errMsg, edit: progressMsg.key }).catch(() => {});
      else await sock.sendMessage(from, { text: errMsg });
    } finally {
      setTimeout(() => safeUnlink(filePath), 10000);
    }
  }

  async handleInfo(url) {
    if (!validateYouTubeUrl(url)) return 'URL tidak valid!';
    try {
      const r = await youtube(url);
      if (!r) return 'Gagal ambil info.';
      const d = parseDuration(r.duration || 0);
      return `╭───「 INFO VIDEO 」─╮\n` +
             `│ *${r.title}*\n` +
             `│ Channel: ${r.author || 'Unknown'}\n` +
             `│ Durasi: ${formatDuration(d)}\n` +
             `│ Kualitas: ${r.quality || 'N/A'}\n` +
             `│ Link: ${url}\n` +
             `╰──────────────────╯\n` +
             `*.yta* ${url}\n` +
             `*.ytv* ${url}`;
    } catch {
      return 'Gagal ambil info.';
    }
  }
}

module.exports = new YouTubeModule();