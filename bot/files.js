const { Composer, InputFile, GrammyError } = require('grammy');

const MAX_FILES = 10;

function createFiles({ token, isAdmin }) {
  async function sendStickerFile(ctx, sticker, index = 1) {
    const ext = sticker.is_animated ? 'tgs' : sticker.is_video ? 'webm' : 'webp';
    const file = await ctx.api.getFile(sticker.file_id);
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
    if (!res.ok) throw new Error(`Faylni yuklab bo‘lmadi (${res.status})`);
    const name = `${sticker.custom_emoji_id ? 'emoji' : 'sticker'}_${sticker.custom_emoji_id || sticker.file_unique_id || index}.${ext}`;
    const note = ext === 'tgs' ? '' : `\n<i>Bu ${ext === 'webm' ? 'video' : 'rasm'} emoji — .tgs emas, .${ext} fayl.</i>`;
    await ctx.replyWithDocument(new InputFile(Buffer.from(await res.arrayBuffer()), name), {
      parse_mode: 'HTML', caption: `📥 <b>${name}</b>${note}`, disable_content_type_detection: true
    });
  }
  async function sendEmojiFiles(ctx, ids) {
    const stickers = await ctx.api.getCustomEmojiStickers([...new Set(ids)].slice(0, MAX_FILES));
    if (!stickers.length) return ctx.reply('⚠️ Emoji topilmadi.');
    await ctx.replyWithChatAction('upload_document').catch(() => {});
    for (const [i, sticker] of stickers.entries()) await sendStickerFile(ctx, sticker, i + 1);
  }
  const fileError = (ctx, error) => {
    console.error('TGS faylni yuborib bo‘lmadi:', error instanceof GrammyError ? error.description : error.message);
    return ctx.reply('⚠️ Faylni olib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.').catch(() => {});
  };

  const composer = new Composer();
  composer.callbackQuery(/^tgs:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery({ text: '📥 Yuborilmoqda...' });
    await sendEmojiFiles(ctx, [ctx.match[1]]).catch((error) => fileError(ctx, error));
  });
  composer.on(['message:text', 'message:sticker'], async (ctx, next) => {
    if (ctx.chat.type !== 'private') return next();
    const sticker = ctx.message.sticker;
    const ids = (ctx.message.entities || []).filter((x) => x.type === 'custom_emoji').map((x) => x.custom_emoji_id);
    if (!sticker && !ids.length) return next();
    try {
      await (sticker ? sendStickerFile(ctx, sticker) : sendEmojiFiles(ctx, ids));
    } catch (error) {
      await fileError(ctx, error);
    }
    if (isAdmin(ctx.from.id)) return next();
  });
  return { composer };
}

module.exports = { createFiles };
