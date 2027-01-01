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
- `billing.js` — balans: Telegram Stars bilan to'ldirish, narx, bepul emojilar, qaytarish.
- `promo.js` — promokodlar: foydalanuvchi kiritishi va admin yaratishi.
- `files.js` — emoji va stikerlarning TGS / WEBM / WEBP fayllarini yuborish.
- `referral.js` — referal (do'stlarni taklif qilish → balansga Stars).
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
bannerlari bitta «Bannerlar» paketiga tushadi (200 emoji to‘lsa — keyingisi ochiladi), har biri bitta emoji narxida. Tanlash rasmi (`assets/banners.png`): `node build-banners-preview.js`.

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

### Emoji kanal

`/admin` → **📣 Emoji kanal**: foydalanuvchi **yangi paket** ochganda shu kanalga paket nomi, turi va havolasi yuboriladi.
Bor paketga qo'shilgan emojilar, telefon raqamli stiker yoki rasm/videodan ochilgan paketlar yuborilmaydi.

## ⭐ Balans (Telegram Stars)

- Yangi foydalanuvchi **2 ta** emoji yoki stikerni bepul yasaydi, keyingi har biri **2 Stars**. Bepul va pullik natijada suv belgisi yo'q.
- Balans botning o'zida Telegram Stars bilan to'ldiriladi: `/balans`, menyudagi **⭐ Balans** yoki Studio'dagi **Balans** bo'limi.
  To'lov provayderi, karta yoki admin tasdig'i kerak emas. Stars botning o'z hisobiga tushadi.
- Balans yetmasa ham foydalanuvchi emojini oxirigacha tayyorlaydi. Tasdiqlashdan oldin yetmagan miqdorni to'laydi va
  bot o'sha joydan davom ettiradi. Stars faqat **✅ Yasash** bosilganda yechiladi.
- Emoji yaratilmasa, Stars (yoki bepul urinish) o'zi qaytariladi. Bitta to'lov ikki marta hisoblanmaydi.
- To'lov bo'yicha murojaat: `/paysupport matn` — adminlarga boradi.
- Adminlar uchun hammasi bepul.

`/admin` → **⭐ Balans va narx**: narx, bepul soni, taklif mukofoti, to'lovlar statistikasi.
Bitta foydalanuvchining balansi: **🔎 Foydalanuvchi** → **⭐ Balansni o'zgartirish**.

Balans oldingi versiyadan keyin qo'shilgan: eski foydalanuvchilarning avval yasagan emojilari bepul sondan hisoblanadi.

## 🏷 Promokodlar

- Foydalanuvchi: menyudagi **🏷 Promokod**, `/promokod`, balans oynasidagi tugma yoki Studio'dagi **Balans** bo'limi → kodni yuboradi (katta-kichik harf farq qilmaydi).
- Admin: `/admin` → **🏷 Promokodlar** → **➕ Yangi promokod** → kod → sovg'a (1 hafta / boshqa muddat / emojilar soni) → necha kishi ishlata olishi.
- Muddatli promokod vaqtida hamma narsa bepul, emojilar soni esa dastlabki bepul emojilardan keyin sarflanadi. Bir nechta promokod qo'shiladi.
- Har kim bitta kodni bir marta ishlatadi (kod o'chirilib, qayta yaratilsa ham). Soatiga 10 ta noto'g'ri urinishdan keyin kiritish bir soatga to'xtaydi.
- Promokodni o'chirish uni ishlatib bo'lganlarning sovg'asiga tegmaydi.

## Qo'shimcha funksiyalar

| Funksiya | Kim uchun | Qanday |
|---|---|---|
| 👥 Referal | hamma | `/referal` — shaxsiy havola. Do'st **yangi** bo'lsa va **birinchi emojisini** yaratsa, hisoblanadi. Har *N* ta do'st → balansga *K* Stars (admin panel → ⭐ Balans va narx). |
| 💧 Suv belgisi | faqat inline | Inline rejimdagi bepul stikerlarda bot nomi chiqadi. Botda va Studio'da yasalganlarda yo'q. |
| ⚡ Inline | hamma | Istalgan chatda `@bot_username Salom` — 6 ta tayyor emoji (stiker). |
| 🎨 Shablonlar | hamma | Emoji: Animatsion (16), Qora to‘plam (103), Belgilar (11), Ism va karta (6), Adaptiv (4). Stiker: Savdo (16), Dasturchi 3D (15) va emoji shablonlari. Toifa bosilsa, tanlov xabarining o‘zi yangilanadi. Matn oldin yozilsa (`Husayn`), shablon tanlangach qayta so‘ralmaydi. Toifalar `engine.js` → `CATEGORIES` da. |
| 🌗 Adaptiv emoji | hamma | `/adaptiv` yoki menyudagi "🌗 Adaptiv emojilar" — rangsiz (oq) matn, Telegram uni matn rangiga bo'yaydi. Matn iloji boricha katta (kerak bo'lsa 2 qator). Alohida **adaptiv paket**ga qo'shiladi (`needs_repainting`). |
| 📸 Rasm / GIF / video → emoji | hamma | Rasm, GIF yoki video yuboring → doira / yumaloq / kvadrat (rasmda yana fonsiz) emoji. GIF/video — harakatlanuvchi video emoji (birinchi 3 s, ovozsiz, ≤256 KB). ffmpeg `ffmpeg-static` paketidan olinadi (`npm install` da yuklanadi; bo‘lmasa `FFMPEG_PATH`). |
| 🖼 Stiker yasash | hamma | Menyudagi "🖼 Stiker yasash" yoki `/stiker` (`/emoji` — emoji). Shablonlar (animatsion TGS), rasm (512 px WEBP) va GIF/video (512 px WEBM) alohida **stiker paket**ga qo‘shiladi (oddiy stiker, 120 tagacha). Rasm/videoda qo‘shimcha "🖼 Asl ko‘rinish" — kesilmaydi. Studio va adaptiv — faqat emoji. |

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
- **Tayyor** — konfetti, natija, "To'plamni ochish" (Telegram'ning pastki tugmasi), "TGS va PNG faylini olish".
- **📥 Yuklab olish** — emoji to'plam havolasi (`t.me/addemoji/…` yoki `t.me/addstickers/…`) yoki "Mening to'plamim" →
  emojini tanlash → bot asl faylni (TGS / WEBM / WEBP) va **PNG** ni chatga yuboradi. Telegram Premium shart emas.
  PNG Studio'ning o'zida chiziladi (lottie → canvas, 512×512, shaffof fon, eng to'la kadr tanlanadi).
- **Balans** — qoldiq, Telegram Stars bilan to'ldirish va promokod kiritish. Mantiq botdagi bilan bir xil (`billing.js`); API — `studio-api.js`.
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
