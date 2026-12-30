# Sticker Template Bot

Matnli animatsion TGS stikerlar yasaydigan Telegram bot. Shablonlar `../templates/` papkasidan o'qiladi.

## Ishga tushirish

1. @BotFather'da `/newbot` orqali bot yarating va token oling.
2. `.env.example` faylini `.env` nomi bilan nusxalang va `BOT_TOKEN` ni yozing.
3. Quyidagilarni bajaring:
   ```
   npm install
   npm start
   ```

`npm test` tokensiz ishlaydi: har bir shablon uchun stiker yaratib, `test-output/` papkasiga saqlaydi.

## Fayllar

- `core.js` — stiker yaratish (chizish mantig'i — `engine.js`, Mini App bilan umumiy).
- `index.js` — Telegram bilan muloqot (grammY).
- `ui.js` — emojilar va tugmalar; `icons.js` — ularni ikonka va rangga aylantiradi.
- `emoji-pack.js` — foydalanuvchining shaxsiy custom emoji pack'i.
- `db.js` — MongoDB (foydalanuvchilar, sessiyalar, emojilar). `MONGODB_URI` bo'lmasa — xotira.
- `admin.js` — admin panel.
- `premium.js` — premium obuna: to'lov hisoblari, TGS fayllar, eslatmalar.
- `userbot.js` — admin akkaunti orqali @CardXabarBot xabarlarini o'qish, sessiyani shifrlab saqlash.
- `userbot-auth.js` / `admin-userbot.js` — akkauntga kirish bosqichlari / admin paneldagi «Avtoto'lov» oynasi.
- `userbot-login.js` — zaxira usul: sessiyani terminalda olish.
- `card-parser.js` — karta bildirishnomasidan summa va kirim/chiqimni ajratish.
- `referral.js` — referal (do'stlarni taklif qilish → bepul Premium).
- `inline.js` — inline rejim (`@bot matn` istalgan chatda).
- `photo-emoji.js` — rasm / GIF / video → emoji yoki stiker (rasm: 100×100 / 512 px WEBP, `sharp`; GIF/video: 100×100 / 512 px WEBM VP9, `ffmpeg-static`).

## 🛍 Savdo stikerlari

«Stiker yasash» ichida — 16 ta tayyor stiker (`templates/st-*.json`). Foydalanuvchi asosiy matn, pastki yozuv va rangni o‘zgartiradi
(asosiy matnda `*so‘z*` — oq ramkada; shrift — Montserrat, OFL litsenziyasi);
natija emoji va oddiy stikerlardan alohida «Savdo stikerlari» paketiga tushadi.

## 👨‍💻 Dasturchilar uchun 3D stikerlar

«Stiker yasash» ichida — 15 ta 3D animatsiyali stiker (`templates/dv-*.json`), alohida «Dev stikerlar» paketi. Asosiy matn,
pastki yozuv va rang o‘zgaradi, texnologiya logotiplari o‘z rangida qoladi (belgilar — Simple Icons, CC0; logotiplar egalarining tovar belgilari).

## ✨ Animatsion emojilar (18–33) va adaptivlar

`templates/em-*.json` va `adaptive-bubble/heart/frame.json` — `build-emoji-templates.js` yaratadi (qo‘lda tahrirlanmaydi).
O‘zgartirgandan keyin loyiha papkasida: `node build-emoji-templates.js && node build-thumbs.js && node build-preview.js`.

## 🖤 Qora to‘plam

«Emoji yasash» ichida — 103 ta tayyor animatsiya (`templates/mn-*.json`), botda 24 tadan 5 sahifaga bo‘lingan. Matn va ranglar o‘zgaradi,
natija foydalanuvchining odatdagi emoji paketiga tushadi. Manba: `t.me/addemoji/e7692310743_919735_by_Skwjjeejjej_bot`.
Yozuv joyi va ko‘rgazma kadri — `engine.js` dagi `monoTemplate(id, nom, kadr, [eni, bo‘yi, markazX, markazY], …)`.

## 🏞 Banner emoji

`/banner` — 17 ta tugma ko‘rinishidagi uslub (`banner.js`). Matn (24 belgigacha) uzunligiga qarab 4–8 ta animatsion emojiga bo‘linadi; `birinchi | ikkinchi` deb yozilsa, ikki yozuv almashib turadi; foydalanuvchining hamma
bannerlari bitta «Bannerlar» paketiga tushadi (200 emoji to‘lsa — keyingisi ochiladi), har biri bepul limitda bitta emoji hisoblanadi. Tanlash rasmi (`assets/banners.png`): `node build-banners-preview.js`.

## Admin panel

1. Botga `/id` yuboring — o'z Telegram ID ingizni olasiz.
2. Uni `.env` dagi `ADMIN_IDS` ga yozing (bir nechta bo'lsa vergul bilan) va botni qayta ishga tushiring.
3. `/admin` — panel: 📊 statistika, 📢 hammaga xabar yuborish, 🔎 foydalanuvchini topish va bloklash.
   Buyruqlar: `/ban 123456789`, `/unban 123456789`.

### Majburiy obuna

`/admin` → **📌 Majburiy obuna** → **➕ Kanal / guruh qo'shish** → pastdagi **📢 Kanal tanlash** yoki
**👥 Guruh tanlash** tugmasi. Telegram ro'yxatda siz admin bo'lgan chatlarni ko'rsatadi; tanlaganingizda bot
o'sha yerga avtomatik admin qilib qo'shiladi (huquq: foydalanuvchi qo'shish). Yopiq kanal/guruh uchun bot
taklif havolasini o'zi yaratadi. Foydalanuvchi hammasiga obuna bo'lmaguncha bot ishlamaydi (adminlarga tegmaydi).
Kanalni o'chirish — ro'yxatdagi 🗑 tugmasi.

## 💎 Premium (TGS fayllar)

Premium foydalanuvchi:
- har bir yaratgan emojisi tagidagi **📥 TGS fayl** tugmasi orqali `.tgs` faylni oladi;
- botga istalgan custom emoji yoki stiker yuborsa — uning faylini oladi (video emoji — `.webm`, rasm — `.webp`).

Premium bo'lmaganlarga shu joylarda taklif ko'rsatiladi. Buyruq: `/premium`. Adminlarga premium shart emas.

### Sozlash

`/admin` → **💎 Premium**: narx (so'm), muddat (kun), karta raqami, karta egasi → **▶️ Sotuvni yoqish**.

### To'lov qanday tasdiqlanadi

Click/Payme shartnomasi yo'q — pul to'g'ridan-to'g'ri admin kartasiga tushadi:

1. Foydalanuvchi **💳 Sotib olish** ni bosadi. Bot **noyob summa** beradi: narx + 1…99 so'm (masalan, 15 000 → `15 037`).
   Hisob 30 daqiqa amal qiladi. Summa aniq bo'lishi shart: to'lov aynan shu summa orqali topiladi.
2. Kartaga pul tushganda **@CardXabarBot** admin akkauntiga xabar yuboradi.
3. **Userbot** (admin akkaunti, `userbot.js`) shu xabarni o'qiydi, summani ochiq hisob bilan solishtiradi va premiumni
   **avtomatik** yoqadi. Foydalanuvchi va adminlarga xabar boradi. Bitta bildirishnoma faqat bitta hisobni yopadi.
4. Pulni o'tkazgach foydalanuvchi **✅ To'lov qildim** ni bosadi. Bot **1 daqiqa** davomida (har 10 soniyada) to'lovni
   tekshiradi va qolgan vaqtni ko'rsatib turadi. Topilmasa, **📨 Adminga so'rov yuborish** tugmasi chiqadi — adminga
   **✅ Tasdiqlash / ❌ Rad etish** tugmalari bilan xabar boradi (zaxira yo'l, userbot ulanmagan bo'lsa ham ishlaydi).

Muddat tugashidan 3 kun oldin va tugaganda bot **🔄 Uzaytirish** tugmasi bilan eslatma yuboradi.
Karta bilan avtomatik pul yechish (haqiqiy avtoto'lov) Click/Payme shartnomasiz mumkin emas — uzaytirishni foydalanuvchi o'zi to'laydi.

Qo'lda boshqarish: foydalanuvchi kartasida (🔎 Foydalanuvchi) **💎 Premium berish / Olib tashlash**, yoki
`/premium_ber 123456789 30`, `/premium_ol 123456789`.

### Avtoto'lovni ulash (botning o'zida)

1. Karta **@CardXabarBot** ga ulangan bo'lsin.
2. `/admin` → **💎 Premium** → **🤖 Avtoto'lovni ulash** → **🔗 Akkauntni ulash**.
3. Birinchi marta bot API kalit so'raydi: https://my.telegram.org → **API development tools** → `api_id` va `api_hash`.
4. @CardXabarBot ulangan akkaunt raqamini yuboring va kelgan kodni **tugmalar bilan** tering
   (kod chatga yozilsa, Telegram uni bekor qiladi). Ikki bosqichli parol yoqilgan bo'lsa, u ham so'raladi.
5. **Holat: 🟢 ulangan** chiqsa — tayyor. Qayta ishga tushirish yoki `.env` ni o'zgartirish shart emas.

Akkauntni almashtirish va uzish ham shu oynada. Sessiya MongoDB'da shifrlangan holda saqlanadi, kalit `BOT_TOKEN` dan
olinadi: token almashsa, akkauntni qayta ulash kerak. Parol va kod saqlanmaydi. Userbot faqat @CardXabarBot xabarlarini
o'qiydi, hech narsa yubormaydi. Shubha bo'lsa — Telegram → Settings → Devices bo'limidan sessiyani o'chiring.

⚠️ `BOT_TOKEN` va `MONGODB_URI` birga qo'lga tushsa, sessiyani ochish mumkin. `.env` faylini hech kimga bermang.

Zaxira usul: `npm run userbot` bilan olingan sessiyani `.env` dagi `USERBOT_SESSION` ga yozish ham ishlaydi
(panelda akkaunt ulanmagan bo'lsa ishlatiladi).

### Botni boshqa odamga topshirish

1. Panelda **🔌 Akkauntni uzish** ni bosing.
2. `bot/.env` faylini bermang — yangi egasi `.env.example` dan o'zinikini yaratadi (o'z `BOT_TOKEN`, `MONGODB_URI`, `ADMIN_IDS`).
3. Yangi egasi narx va kartani kiritib, avtoto'lovni yuqoridagi tartibda o'zi ulaydi.

### Xabar formati

@CardXabarBot xabar formati rasmiy hujjatlashtirilmagan, shuning uchun parser (`card-parser.js`) moslashuvchan: kirim so'zini
(Пополнение, To'ldirish, ➕ …) va birinchi "summa + UZS/so'm" ni qidiradi. Karta raqami kiritilgan bo'lsa, xabardagi `*1234`
shu kartaga mos kelishi kerak. **Ishga tushirishdan oldin** `/admin` → 💎 Premium → **🧪 Xabarni tekshirish** ga haqiqiy
to'lov xabarini forward qilib, summa va "🟢 Kirim" to'g'ri aniqlanishini tekshiring.

## Qo'shimcha funksiyalar

| Funksiya | Kim uchun | Qanday |
|---|---|---|
| 🎁 Referal | hamma | `/referal` — shaxsiy havola. Do'st **yangi** bo'lsa va **birinchi emojisini** yaratsa, hisoblanadi. Har *N* ta do'st → *K* kun Premium (admin panel → 💎 Premium → 👥). |
| 💧 Suv belgisi | bepul foydalanuvchilar | Emoji pastida bot nomi chiqadi. Premium/adminlarda yo'q. Admin panelda o'chirib qo'yish mumkin. Studio'da ham oldindan ko'rinadi. |
| ⚡ Inline | hamma | Istalgan chatda `@bot_username Salom` — 6 ta tayyor emoji (stiker). |
| 🎨 Shablonlar | hamma | Emoji: Animatsion (16), Qora to‘plam (103), Belgilar (11), Ism va karta (6), Adaptiv (4). Stiker: Savdo (16), Dasturchi 3D (15) va emoji shablonlari. Toifa bosilsa, tanlov xabarining o‘zi yangilanadi. Matn oldin yozilsa (`Husayn`), shablon tanlangach qayta so‘ralmaydi. Toifalar `engine.js` → `CATEGORIES` da. |
| 🌗 Adaptiv emoji | hamma | `/adaptiv` yoki menyudagi "🌗 Adaptiv emojilar" — rangsiz (oq) matn, Telegram uni matn rangiga bo'yaydi. Matn iloji boricha katta (kerak bo'lsa 2 qator). Alohida **adaptiv paket**ga qo'shiladi (`needs_repainting`). |
| 📸 Rasm / GIF / video → emoji | hamma (bepul) | Rasm, GIF yoki video yuboring → doira / yumaloq / kvadrat (rasmda yana fonsiz) emoji. GIF/video — harakatlanuvchi video emoji (birinchi 3 s, ovozsiz, ≤256 KB). ffmpeg `ffmpeg-static` paketidan olinadi (`npm install` da yuklanadi; bo‘lmasa `FFMPEG_PATH`). |
| 🖼 Stiker yasash | hamma | Menyudagi "🖼 Stiker yasash" yoki `/stiker` (`/emoji` — emoji). Shablonlar (animatsion TGS), rasm (512 px WEBP) va GIF/video (512 px WEBM) alohida **stiker paket**ga qo‘shiladi (oddiy stiker, 120 tagacha). Rasm/videoda qo‘shimcha "🖼 Asl ko‘rinish" — kesilmaydi. Studio va adaptiv — faqat emoji. |
| 🔢 Bepul limit | bepul foydalanuvchilar | Bepul tarifda ko‘pi bilan N ta emoji va alohida N ta stiker (standart 30; admin panel → Premium → "🔢 Bepul limit", 0 — cheksiz). Premium va adminlar — cheksiz. Hisob `users.emojiCount` / `users.stickerCount` bo‘yicha. |
| 🎁 Hammasi | Premium | `/hammasi` — bitta matndan barcha shablonlarda emoji (~14 ta). |

### Inline rejimni yoqish

1. @BotFather → `/setinline` → botni tanlang → placeholder yozing (masalan: `Matn yozing...`).
2. Inline stikerlar avval "ombor" chatga yuklanadi va darhol o'chiriladi. Standart — birinchi admin (`ADMIN_IDS`)ning
   bot bilan chati. Xohlasangiz, alohida kanal/guruh oching, botni admin qiling va `INLINE_STORAGE_CHAT_ID` ga ID sini yozing.

### Fonsiz rasm (ixtiyoriy)

"🪄 Fonsiz" shakli uchun https://www.remove.bg API kaliti kerak (`REMOVE_BG_API_KEY`). Pullik servis va rasm
uchinchi tomonga yuboriladi — kalit bo'lmasa, bu tugma ko'rinmaydi.

## MongoDB

`MONGODB_URI` ni `.env` ga (Render'da — Environment bo'limiga) yozing. Atlas'da **Network Access** bo'limida
serverning IP manziliga ruxsat bering (Render uchun `0.0.0.0/0`).

**Avtomatik tozalash** (MongoDB o'zi bajaradi, TTL indekslar):
- emoji yozuvlari — `EMOJI_LOG_DAYS` (standart 90) kundan keyin o'chadi;
- faol bo'lmagan chat sessiyalari — `SESSION_DAYS` (standart 30) kundan keyin o'chadi.

Umumiy statistika (jami emojilar, shablonlar reytingi, har bir foydalanuvchining emoji soni) alohida
hisoblagichlarda abadiy saqlanadi — tozalashdan ta'sirlanmaydi. Emoji to'plamlari Telegram'da turadi va o'chmaydi.

## Emoji pack

Tayyor emoji foydalanuvchiga fayl sifatida yuborilmaydi — uning shaxsiy custom emoji pack'iga qo'shiladi
(birinchi emojida pack yaratiladi). Pack nomi: `Ism Familiya by @<bot username>` — foydalanuvchi nomni o‘zgartirsa ham, keyingi emoji qo‘shilganda yoki /paket ochilganda asliga qaytariladi. Pack havolasi foydalanuvchi
ID sidan `BOT_TOKEN` bilan hash qilib olinadi, shuning uchun baza kerak emas.

Diqqat: `BOT_TOKEN` o'zgartirilsa (revoke), foydalanuvchilarga yangi pack'lar yaratiladi — eskilari o'z joyida qoladi.
Bitta pack'ga 200 ta emoji sig'adi; to'lsa, avtomatik `#2` pack ochiladi.

## Ikonkalar va rangli tugmalar

`icons.js` hamma chiquvchi xabarlarni bezaydi: oddiy emoji (✅, 📦, …) o'rniga botning o'z rangli ikonkasi chiqadi, rangsiz tugmalar bo'yaladi.
Kodda esa oddiy emoji yoziladi. Ro'yxat — `icon-list.js`, rasmlar — `assets/icons/` (`../build-icons.js` yaratadi).

Bot ishga tushganda custom emoji paketini o'zi yaratadi (egasi — `ADMIN_IDS` dagi birinchi admin, u botga /start bosgan bo'lishi kerak).
Ikonkalar bot egasida **Telegram Premium** bo'lsa ishlaydi. Bo'lmasa oddiy emojilar qoladi, tugma ranglari esa baribir ishlaydi.

## Mini App (Emoji Studio)

Alohida ilova: `../miniapp/` (index.html, miniapp.css, miniapp.js). Bot serverida `/app/` manzilida ochiladi —
botning **Menu → Studio** tugmasi va shablonlar menyusidagi **🎨 Studio’da ochish** tugmasi orqali.

- **Yasash** — matn bir marta yoziladi va varaqdagi har bir stikerda darhol ko'rinadi (faqat ekrandagilari chiziladi). Emoji/Stiker va toifalar botdagi bilan bir xil.
- **Paketlarim** — hamma paketlar, oxirgi ishlar va ularning fayllari.
- **Muharrir** — jonli ko'rinish, tezkor so'zlar, 8 ta rang palitrasi + o'z rangi, harf qalinligi.
- **Tayyor** — konfetti, natija, "To'plamni ochish" (Telegram'ning pastki tugmasi), "📥 TGS + PNG faylini olish" (premium).
- **📥 Yuklab olish** — emoji to'plam havolasi (`t.me/addemoji/…` yoki `t.me/addstickers/…`) yoki "Mening to'plamim" →
  emojini tanlash → bot asl faylni (TGS / WEBM / WEBP) va **PNG** ni chatga yuboradi (premium). Telegram Premium shart emas.
  PNG Studio'ning o'zida chiziladi (lottie → canvas, 512×512, shaffof fon, eng to'la kadr tanlanadi).
- **💎 Premium** — narx, karta va summa (nusxa tugmalari), "✅ To'lov qildim" → 1 daqiqa kutish (har 5 soniyada tekshiruv) →
  topilmasa "📨 Adminga so'rov yuborish". Mantiq botdagi bilan bir xil (`premium.js`); API — `studio-api.js`.
- Majburiy obuna va bloklash Mini App'da ham ishlaydi; server har so'rovda Telegram imzosini tekshiradi.

Emoji chizish mantig'i `engine.js` da — bot (`core.js` orqali) va Mini App bir xil faylni ishlatadi.

- **Render'da** hech narsa sozlash shart emas: manzil `RENDER_EXTERNAL_URL/app/` bo'ladi.
- **Kompyuterda** Telegram faqat HTTPS manzilni ochadi: tunnel (masalan, `ngrok http 3000`) oching va
  `.env` ga `WEBAPP_URL=https://….ngrok-free.app/app/` yozing.

### Shablon rasmlari (thumbs)

Mini App'da shablon kartochkalarida og'ir animatsiyalar o'rniga kichik rasmlar (`../thumbs/*.webp`, jami ~560 KB, faqat ko'ringanlari yuklanadi; oq chiziqni `../miniapp/diecut.js` chizadi)
turadi. Shablon qo'shsangiz yoki o'zgartirsangiz, ularni qayta yarating (Chrome kerak):

```
node build-thumbs.js            # loyiha papkasida
```
