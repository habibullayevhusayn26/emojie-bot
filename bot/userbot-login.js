// Userbot sessiyasini olish (bir marta): npm run userbot
// Kartangizga @CardXabarBot xabarlari keladigan admin akkaunt bilan kiring.
// Natijadagi qatorni .env (yoki Render → Environment) dagi USERBOT_SESSION ga qo'ying.
// DIQQAT: bu qator akkauntingizga to'liq kirish beradi — hech kimga bermang, GitHub'ga yuklamang.
const readline = require('readline/promises');
const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => rl.question(q);
  const apiId = Number(process.env.TG_API_ID || await ask('TG_API_ID (my.telegram.org): '));
  const apiHash = process.env.TG_API_HASH || await ask('TG_API_HASH: ');
  const client = new TelegramClient(new StringSession(''), apiId, apiHash.trim(), { connectionRetries: 5 });
  client.setLogLevel('error');
  await client.start({
    phoneNumber: () => ask('Telefon raqam (+998...): '),
    phoneCode: () => ask('Telegram yuborgan kod: '),
    password: () => ask('2 bosqichli parol (bo‘lmasa Enter): '),
    onError: (error) => console.error('Xato:', error.errorMessage || error.message)
  });
  const me = await client.getMe();
  console.log(`\nKirildi: ${me.username ? '@' + me.username : me.firstName}\n`);
  console.log('USERBOT_SESSION qiymati (.env ga qo‘ying):\n');
  console.log(client.session.save());
  console.log('\nTG_API_ID=' + apiId + '\nTG_API_HASH=' + apiHash.trim());
  rl.close();
  await client.disconnect();
  process.exit(0);
}

main().catch((error) => {
  console.error('Kirib bo‘lmadi:', error.errorMessage || error.message);
  process.exit(1);
});
