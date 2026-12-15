// @CardXabarBot (UZCARD/HUMO bildirishnomalari) xabarini tahlil qilish.
// Xabar formati rasmiy hujjatlashtirilmagan, shuning uchun parser moslashuvchan: kirim (to'ldirish) belgisini
// va birinchi "summa + valyuta" ni qidiradi. Format o'zgarsa — admin paneldagi "🧪 Xabarni tekshirish" orqali
// haqiqiy xabarni yuborib ko'ring va kerak bo'lsa shu yerdagi so'zlarni to'ldiring.

// Kirim: pul kartaga tushgan.
const CREDIT = /попол|зачисл|поступ|приход|перевод на карт|получен|to['ʻ‘’`]?ldir|kirim|tushum|tushdi|qabul|popoln|zachisl|postuplen|perevod na kartu|➕|🟢|📥|\bcredit\b|\bincome\b/i;
// Chiqim: pul kartadan ketgan (xarid, yechib olish, o'tkazma).
const DEBIT = /списан|оплат|покуп|снят|перевод с карт|xarid|yechil|yechib|chiqim|spisan|oplata|pokupk|snyat|➖|🔴|📤|\bdebit\b|\bpayment\b/i;
const CURRENCY = String.raw`(?:UZS|so['ʻ‘’\`]?m|сум|sum|сўм)`;
const AMOUNT = new RegExp(String.raw`([+\-−]?)\s*(\d{1,3}(?:[   ,.'’]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*${CURRENCY}`, 'i');
// Karta maskasi: "*1234", "**** 1234", "8600 **** **** 1234", "HUMO *1234".
const CARD_TAIL = /\*{1,}[\s*]*(\d{4})\b/;

/** "10 037.00" / "10,037.00" / "10.037,00" / "10037" -> 10037 (so'm). */
function parseNumber(raw) {
  let s = raw.replace(/[   '’]/g, '');
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  const last = Math.max(lastDot, lastComma);
  // Oxirgi ajratkichdan keyin 1–2 raqam bo'lsa — bu tiyin; qolgan ajratkichlar — minglik.
  if (last !== -1 && s.length - last - 1 <= 2) {
    s = s.slice(0, last).replace(/[.,]/g, '') + '.' + s.slice(last + 1);
  } else {
    s = s.replace(/[.,]/g, '');
  }
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

/**
 * Qaytaradi: { amount, credit, cardTail } yoki null (summa topilmasa).
 *   amount   — so'mda (tiyin bilan bo'lishi mumkin: 10037.5)
 *   credit   — true: kartaga pul tushgan
 *   cardTail — xabardagi karta raqamining oxirgi 4 raqami (bo'lsa)
 */
function parseCardMessage(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const t = text.replace(/ /g, ' ');
  const match = t.match(AMOUNT);
  if (!match) return null;
  const amount = parseNumber(match[2]);
  if (!amount || amount <= 0) return null;
  const sign = match[1];
  // Minus — aniq chiqim. Aks holda: kirim so'zi bo'lsa — kirim; faqat chiqim so'zi bo'lsa — chiqim.
  const credit = sign === '+' || (!/[-−]/.test(sign) && (CREDIT.test(t) || !DEBIT.test(t)));
  const tail = t.match(CARD_TAIL);
  return { amount, credit, cardTail: tail ? tail[1] : null };
}

/** Karta raqamidan oxirgi 4 raqam ("8600 1234 5678 9012" -> "9012"). */
function cardTailOf(card) {
  const digits = String(card || '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : null;
}

module.exports = { parseCardMessage, parseNumber, cardTailOf };
