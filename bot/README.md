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

- `core.js` — stiker yaratish (`../app.js` dagi mantiqdan ko'chirilgan). Saytda shablon qo'shsangiz yoki o'zgartirsangiz, bu yerni ham yangilang.
- `index.js` — Telegram bilan muloqot (grammY).
- `ui.js` — emojilar (premium emoji ID lari) va tugma ranglari.
- `emoji-pack.js` — foydalanuvchining shaxsiy custom emoji pack'i.
- `db.js` — MongoDB (foydalanuvchilar, sessiyalar, emojilar). `MONGODB_URI` bo'lmasa — xotira.
- `admin.js` — admin panel.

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
(birinchi emojida pack yaratiladi). Pack nomi: `Ism Familiya by @emojieee`. Pack havolasi foydalanuvchi
ID sidan `BOT_TOKEN` bilan hash qilib olinadi, shuning uchun baza kerak emas.

Diqqat: `BOT_TOKEN` o'zgartirilsa (revoke), foydalanuvchilarga yangi pack'lar yaratiladi — eskilari o'z joyida qoladi.
Bitta pack'ga 200 ta emoji sig'adi; to'lsa, avtomatik `#2` pack ochiladi.

## Premium emoji

Premium emoji faqat bot egasida Telegram Premium bo'lsa ishlaydi. ID olish uchun botga premium emojini yuboring — u tayyor qatorni qaytaradi, uni `ui.js` dagi kerakli joyning `id` maydoniga qo'ying va botni qayta ishga tushiring. Telegram rad etsa, bot avtomatik oddiy emojilarga o'tadi.

## Mini App (Emoji Studio)

Alohida ilova: `../miniapp/` (index.html, miniapp.css, miniapp.js). Bot serverida `/app/` manzilida ochiladi —
botning **Menu → Studio** tugmasi va shablonlar menyusidagi **🎨 Studio’da ochish** tugmasi orqali.

- **Galereya** — salomlashuv, shaxsiy to'plam kartasi, toifalar, shablonlar (1–11, botdagi raqamlar bilan bir xil).
- **Muharrir** — jonli ko'rinish, tezkor so'zlar, 8 ta rang palitrasi + o'z rangi, harf qalinligi.
- **Tayyor** — konfetti, natija, "To'plamni ochish" (Telegram'ning pastki tugmasi).
- Majburiy obuna va bloklash Mini App'da ham ishlaydi; server har so'rovda Telegram imzosini tekshiradi.

Emoji chizish mantig'i `engine.js` da — bot (`core.js` orqali) va Mini App bir xil faylni ishlatadi.
Kompyuterdagi oddiy sayt (`../index.html`) alohida va o'zgarmagan.

- **Render'da** hech narsa sozlash shart emas: manzil `RENDER_EXTERNAL_URL/app/` bo'ladi.
- **Kompyuterda** Telegram faqat HTTPS manzilni ochadi: tunnel (masalan, `ngrok http 3000`) oching va
  `.env` ga `WEBAPP_URL=https://….ngrok-free.app/app/` yozing.

### Shablon rasmlari (thumbs)

Mini App'da shablon kartochkalarida og'ir animatsiyalar o'rniga kichik rasmlar (`../thumbs/*.webp`, jami ~40 KB)
turadi. Shablon qo'shsangiz yoki o'zgartirsangiz, ularni qayta yarating (Chrome kerak):

```
node build-thumbs.js            # loyiha papkasida
node build-data.js              # file:// orqali ochish uchun templates/data.js
```
