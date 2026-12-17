const CREDIT = /попол|зачисл|поступ|приход|перевод на карт|получен|to['ʻ‘’`]?ldir|kirim|tushum|tushdi|qabul|popoln|zachisl|postuplen|perevod na kartu|➕|🟢|📥|\bcredit\b|\bincome\b/i;
const DEBIT = /списан|оплат|покуп|снят|перевод с карт|xarid|yechil|yechib|chiqim|spisan|oplata|pokupk|snyat|➖|🔴|📤|\bdebit\b|\bpayment\b/i;
const CURRENCY = String.raw`(?:UZS|so['ʻ‘’\`]?m|сум|sum|сўм)`;
const AMOUNT = new RegExp(String.raw`([+\-−]?)\s*(\d{1,3}(?:[   ,.'’]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*${CURRENCY}`, 'i');
const CARD_TAIL = /\*{1,}[\s*]*(\d{4})\b/;

function parseNumber(raw) {
  let s = raw.replace(/[   '’]/g, '');
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  const last = Math.max(lastDot, lastComma);
  if (last !== -1 && s.length - last - 1 <= 2) {
    s = s.slice(0, last).replace(/[.,]/g, '') + '.' + s.slice(last + 1);
  } else {
    s = s.replace(/[.,]/g, '');
  }
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

function parseCardMessage(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const t = text.replace(/ /g, ' ');
  const match = t.match(AMOUNT);
  if (!match) return null;
  const amount = parseNumber(match[2]);
  if (!amount || amount <= 0) return null;
  const sign = match[1];
  const credit = sign === '+' || (!/[-−]/.test(sign) && (CREDIT.test(t) || !DEBIT.test(t)));
  const tail = t.match(CARD_TAIL);
  return { amount, credit, cardTail: tail ? tail[1] : null };
}

function cardTailOf(card) {
  const digits = String(card || '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : null;
}

module.exports = { parseCardMessage, parseNumber, cardTailOf };
