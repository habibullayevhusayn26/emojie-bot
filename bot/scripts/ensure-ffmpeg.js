// postinstall: ffmpeg-static binarisi borligini tekshiradi (GIF/video → emoji uchun).
// Ba'zi npm versiyalari paketlarning o'z install skriptlarini bloklaydi — shunda binarini shu yerda yuklab olamiz.
// Muvaffaqiyatsiz bo'lsa ham o'rnatish to'xtamaydi: bot ishlaydi, faqat GIF/video → emoji o'chiq bo'ladi.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

try {
  const binary = require('ffmpeg-static');
  if (binary && fs.existsSync(binary)) {
    console.log('ffmpeg: tayyor');
  } else {
    const installer = path.join(path.dirname(require.resolve('ffmpeg-static')), 'install.js');
    const result = spawnSync(process.execPath, [installer], { stdio: 'inherit' });
    console.log(result.status === 0 ? 'ffmpeg: yuklab olindi' : 'ffmpeg: yuklab bo‘lmadi — GIF/video → emoji o‘chiq bo‘ladi');
  }
} catch (error) {
  console.warn('ffmpeg tekshiruvi:', error.message, '— GIF/video → emoji o‘chiq bo‘ladi');
}
