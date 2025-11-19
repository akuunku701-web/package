/* =========================================================
 *  tiktok.js - TikTok Downloader Module for bot1.js
 *  Wrapper dari bot(3).js untuk integrasi ke bot utama
 * ======================================================== */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

const downloadDir = path.join(__dirname, 'downloads');
if (!fs.existsSync(downloadDir)) fs.mkdirSync(downloadDir, { recursive: true });

/* ---------- HELPER FUNCTIONS ---------- */
const formatBytes = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const validateTikTokUrl = (url) => {
  return url && (url.includes('tiktok.com') || url.includes('vm.tiktok.com'));
};

/* ---------- TIKTOK DOWNLOADER CLASS ---------- */
class TikTokDownloader {
  async downloadVideo(tiktokUrl) {
    try {
      console.log('🎬 Processing TikTok URL:', tiktokUrl);
      
      const response = await axios.post(
        'https://www.tikwm.com/api/',
        `url=${encodeURIComponent(tiktokUrl)}`,
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          timeout: 30000
        }
      );
      
      const data = response.data;
      
      if (data.code === 0 && data.data && data.data.play) {
        // Download video buffer
        const videoResponse = await axios({
          method: 'GET',
          url: data.data.play,
          responseType: 'arraybuffer',
          timeout: 60000
        });
        
        return {
          success: true,
          videoBuffer: videoResponse.data,
          meta: {
            author: data.data.author?.unique_id || 'Unknown',
            title: data.data.title || 'TikTok Video',
            likes: data.data.digg_count || 0,
            comments: data.data.comment_count || 0,
            shares: data.data.share_count || 0,
            duration: data.data.duration || 'N/A',
            plays: data.data.play_count || 0
          }
        };
      }
      throw new Error('Video not found or private');
    } catch (error) {
      console.error('❌ TikTok Download Error:', error.message);
      throw error;
    }
  }
  
  formatVideoCaption(meta) {
    return `✅ *DOWNLOAD BERHASIL!*\n\n` +
      `👤 *Author:* @${meta.author}\n` +
      `📝 *Title:* ${meta.title}\n` +
      `❤️ *Likes:* ${meta.likes.toLocaleString()}\n` +
      `💬 *Comments:* ${meta.comments.toLocaleString()}\n` +
      `🔄 *Shares:* ${meta.shares.toLocaleString()}\n` +
      `👁️ *Plays:* ${meta.plays.toLocaleString()}\n` +
      `⏱️ *Duration:* ${meta.duration}s\n\n` +
      `_🔥 Downloaded via TikTok Bot_`;
  }
}

/* ---------- CLEANUP OLD FILES ---------- */
function cleanupOldFiles() {
  try {
    const now = Date.now();
    fs.readdirSync(downloadDir).forEach(f => {
      const full = path.join(downloadDir, f);
      if (fs.statSync(full).isFile() && now - fs.statSync(full).mtimeMs > 600000) {
        fs.unlinkSync(full);
        console.log(`🗑️ Cleaned up: ${f}`);
      }
    });
  } catch (error) {
    console.error('[TikTok Cleanup] error:', error.message);
  }
}

// Cleanup otomatis setiap 5 menit
setInterval(cleanupOldFiles, 300000);

/* =========================================================
 *  EXPORTED MODULE FOR BOT1.JS
 * ======================================================== */

class TikTokModule {
  constructor() {
    this.downloader = new TikTokDownloader();
    this.initialized = false;
  }
  
  init() {
    console.log('✅ TikTok Module initialized');
    this.initialized = true;
  }
  
  /* ---------- HANDLE DOWNLOAD ---------- */
  async handleDownload(url, sock, from) {
    try {
      // Validasi URL
      if (!url) {
        return await sock.sendMessage(from, {
          text: '❌ *FORMAT SALAH*\n\n' +
            '📝 *Cara Pakai:*\n' +
            '`.tiktok <url_tiktok>`\n' +
            '`.tt <url_tiktok>`\n\n' +
            '🎯 *Contoh:*\n' +
            '`.tiktok https://www.tiktok.com/@user/video/123`\n' +
            '`.tt https://vm.tiktok.com/ABC123/`'
        });
      }
      
      if (!validateTikTokUrl(url)) {
        return await sock.sendMessage(from, {
          text: '❌ *URL TIDAK VALID*\n\n' +
            'URL harus dari TikTok!\n\n' +
            '✅ *Format yang benar:*\n' +
            '• https://www.tiktok.com/@user/video/123\n' +
            '• https://vm.tiktok.com/ABC123/\n' +
            '• https://vt.tiktok.com/ABC123/'
        });
      }
      
      // Kirim status processing
      await sock.sendMessage(from, {
        text: '⏳ *MEMPROSES VIDEO TIKTOK...*\n\n' +
          '📥 Mengunduh video\n' +
          '⏱️ Mohon tunggu 10-30 detik...\n\n' +
          '_Video tanpa watermark!_'
      });
      
      // Download video
      const result = await this.downloader.downloadVideo(url);
      
      if (result.success) {
        const size = Buffer.byteLength(result.videoBuffer);
        
        // Check size (max 100 MB)
        if (size > 100 * 1024 * 1024) {
          return await sock.sendMessage(from, {
            text: '❌ *FILE TERLALU BESAR*\n\n' +
              `📦 Ukuran: ${formatBytes(size)}\n` +
              `⚠️ Max: 100 MB\n\n` +
              '💡 Coba video yang lebih pendek.'
          });
        }
        
        // Send status
        await sock.sendMessage(from, {
          text: `✅ *DOWNLOAD SELESAI!*\n\n` +
            `📌 ${result.meta.title}\n` +
            `👤 @${result.meta.author}\n` +
            `📦 ${formatBytes(size)}\n\n` +
            `⬆️ Mengirim video...`
        });
        
        // Send video dengan caption
        await sock.sendMessage(from, {
          video: result.videoBuffer,
          caption: this.downloader.formatVideoCaption(result.meta),
          mimetype: 'video/mp4'
        });
        
        console.log('✅ TikTok video berhasil dikirim ke:', from);
        return null; // No text response needed
        
      } else {
        return await sock.sendMessage(from, {
          text: '❌ *GAGAL DOWNLOAD*\n\n' +
            'Video tidak dapat diunduh.\n\n' +
            '💡 *Kemungkinan:*\n' +
            '• Video sudah dihapus\n' +
            '• Video di-private\n' +
            '• Link tidak valid\n' +
            '• Server TikTok sedang down\n\n' +
            'Coba lagi nanti atau gunakan link lain.'
        });
      }
      
    } catch (error) {
      console.error('❌ TikTok Handler Error:', error);
      
      let errorMsg = '❌ *TERJADI KESALAHAN*\n\n';
      
      if (error.message.includes('timeout')) {
        errorMsg += '⏱️ *Timeout*\n' +
          'Proses terlalu lama.\n' +
          'Coba lagi nanti.';
      } else if (error.message.includes('not found') || error.message.includes('private')) {
        errorMsg += '🔒 *Video Tidak Tersedia*\n' +
          '• Video mungkin di-private\n' +
          '• Video sudah dihapus\n' +
          '• Link tidak valid';
      } else if (error.message.includes('Network')) {
        errorMsg += '🌐 *Masalah Koneksi*\n' +
          'Coba lagi nanti.';
      } else {
        errorMsg += `📝 Error: ${error.message}\n\n` +
          '💡 *Tips:*\n' +
          '• Pastikan URL TikTok valid\n' +
          '• Video harus public\n' +
          '• Coba lagi beberapa saat';
      }
      
      return await sock.sendMessage(from, { text: errorMsg });
    }
  }
  
  /* ---------- HANDLE STATUS ---------- */
  async handleStatus(sock, from) {
    const uptime = this.formatUptime(process.uptime());
    
    return await sock.sendMessage(from, {
      text: `📊 *TIKTOK MODULE STATUS*\n\n` +
        `• Status: 🟢 ONLINE\n` +
        `• Uptime: ${uptime}\n` +
        `• Downloads: Unlimited\n` +
        `• Max Size: 100 MB\n` +
        `• Watermark: ❌ No\n\n` +
        `_🤖 TikTok Downloader Bot_`
    });
  }
  
  formatUptime(seconds) {
    const days = Math.floor(seconds / (24 * 60 * 60));
    const hours = Math.floor((seconds % (24 * 60 * 60)) / (60 * 60));
    const mins = Math.floor((seconds % (60 * 60)) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (days > 0) return `${days}d ${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }
}

/* ---------- EXPORT MODULE ---------- */
module.exports = new TikTokModule();