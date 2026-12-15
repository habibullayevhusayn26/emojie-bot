// Botning profil rasmini o'rnatadi (assets/avatar.png).
// Bir marta ishga tushiriladi: npm run avatar
// Har chaqiruv Telegram'ga yangi rasm yuklaydi, shuning uchun bot ishga tushganda avtomatik chaqirilmaydi.
const path = require('path');
const { Api, InputFile } = require('grammy');

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('BOT_TOKEN topilmadi. bot/.env faylini yarating (namuna: bot/.env.example).');
  process.exit(1);
}

const file = path.join(__dirname, 'assets', process.argv[2] || 'avatar.png');
new Api(token)
  .setMyProfilePhoto({ type: 'static', photo: new InputFile(file) })
  .then(() => console.log('Profil rasmi o‘rnatildi:', file))
  .catch((error) => {
    console.error('Profil rasmini o‘rnatib bo‘lmadi:', error.description || error.message);
    process.exit(1);
  });
