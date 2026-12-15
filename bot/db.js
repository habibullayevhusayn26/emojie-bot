// Ma'lumotlar bazasi: MongoDB (MONGODB_URI bo'lsa) yoki xotira (testlar / lokal sinov uchun).
//
// Kolleksiyalar:
//   users    — { _id: userId, firstName, lastName, username, createdAt, lastSeenAt, banned, botBlocked, emojiCount, stickerCount, packs[] }
//   sessions — { _id: chatId, data, updatedAt }  (suhbat holati; SESSION_DAYS kun faol bo'lmasa — avtomatik o'chadi)
//   emojis   — { userId, templateId, text, packName, customEmojiId, createdAt }  (EMOJI_LOG_DAYS kundan keyin avtomatik o'chadi)
//   counters — { _id: 'emojis:total' | 'tpl:<shablon>', value }  (abadiy umumiy statistika — yozuvlar o'chsa ham saqlanadi)
//   channels — { _id: chatId, title, username, inviteLink, type, addedBy, addedAt }  (majburiy obuna)
//   settings — { _id: kalit, value }  (masalan, emojiChannel — yangi emojilar yuboriladigan kanal; premium — narx va karta)
//   payments — { _id, userId, amount, price, days, status: pending|paid|cancelled, createdAt, expiresAt, paidAt, txId, by, message }
//              (premium to'lovlari; txId — @CardXabarBot xabari: bitta xabar faqat bitta to'lovni yopadi)
// users.premiumUntil — premium tugash vaqti; users.premiumNotice — oxirgi eslatma (qayta yuborilmasligi uchun).
// users.referredBy — kim taklif qilgan; refCredited — taklif hisoblanganmi (birinchi emojidan keyin); refCount — taklif qilganlari.
const { MongoClient } = require('mongodb');

const DAY = 24 * 60 * 60 * 1000;
// Avtomatik tozalash (MongoDB TTL indekslari — server o'zi o'chiradi, bot hech narsa qilmaydi).
const EMOJI_LOG_DAYS = Number(process.env.EMOJI_LOG_DAYS) || 90;  // emoji yozuvlari
const SESSION_DAYS = Number(process.env.SESSION_DAYS) || 30;      // faol bo'lmagan chat sessiyalari
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function profile(from) {
  return { firstName: from.first_name || '', lastName: from.last_name || '', username: from.username || null };
}

// ---------------------------------------------------------------- MongoDB
/** TTL indeks: maydondagi vaqtdan `days` kun o'tgach hujjat avtomatik o'chadi. Eski oddiy indeks bo'lsa — almashtiriladi. */
async function ttlIndex(collection, field, days) {
  const expireAfterSeconds = Math.round(days * 24 * 60 * 60);
  const name = `${field}_1`;
  const existing = (await collection.indexes().catch(() => [])).find((index) => index.name === name);
  if (existing && existing.expireAfterSeconds === expireAfterSeconds) return;
  if (existing) await collection.dropIndex(name);
  await collection.createIndex({ [field]: 1 }, { name, expireAfterSeconds });
}

function mongoStore(uri, dbName) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  let users, sessions, emojis, channels, settings, counters, payments;
  /** Bir martalik: hisoblagichlar hali yo'q bo'lsa — mavjud emoji yozuvlaridan hisoblab qo'yadi. */
  async function migrateCounters() {
    if (await counters.findOne({ _id: 'emojis:total' })) return;
    const groups = await emojis.aggregate([{ $group: { _id: '$templateId', count: { $sum: 1 } } }]).toArray();
    const total = groups.reduce((sum, g) => sum + g.count, 0);
    const ops = groups.filter((g) => g._id).map((g) => ({ updateOne: { filter: { _id: `tpl:${g._id}` }, update: { $inc: { value: g.count } }, upsert: true } }));
    ops.push({ updateOne: { filter: { _id: 'emojis:total' }, update: { $inc: { value: total } }, upsert: true } });
    await counters.bulkWrite(ops);
    console.log(`Statistika hisoblagichlari yaratildi: ${total} ta emoji, ${groups.length} ta shablon.`);
  }

  return {
    kind: 'MongoDB',
    async connect() {
      await client.connect();
      const db = client.db(dbName);
      users = db.collection('users'); sessions = db.collection('sessions'); emojis = db.collection('emojis'); channels = db.collection('channels'); settings = db.collection('settings');
      counters = db.collection('counters'); payments = db.collection('payments');
      await migrateCounters(); // TTL yozuvlarni o'chirishidan OLDIN — eski emojilar hisobdan yo'qolmasin
      await Promise.all([
        users.createIndex({ username: 1 }),
        users.createIndex({ createdAt: 1 }),
        users.createIndex({ lastSeenAt: 1 }),
        emojis.createIndex({ userId: 1 }),
        users.createIndex({ premiumUntil: 1 }),
        payments.createIndex({ status: 1, expiresAt: 1 }),
        payments.createIndex({ userId: 1, createdAt: -1 }),
        payments.createIndex({ txId: 1 }, { unique: true, partialFilterExpression: { txId: { $type: 'string' } } }),
        ttlIndex(emojis, 'createdAt', EMOJI_LOG_DAYS),
        ttlIndex(sessions, 'updatedAt', SESSION_DAYS)
      ]);
    },
    close: () => client.close(),

    async touchUser(from) {
      const now = new Date();
      return users.findOneAndUpdate(
        { _id: from.id },
        { $set: { ...profile(from), lastSeenAt: now, botBlocked: false },
          $setOnInsert: { createdAt: now, banned: false, emojiCount: 0, packs: [] } },
        { upsert: true, returnDocument: 'after' }
      );
    },
    getUser: (id) => users.findOne({ _id: id }),
    countUsers: () => users.estimatedDocumentCount(),
    findUserByUsername: (username) => users.findOne({ username: new RegExp(`^${username.replace(/[^\w]/g, '')}$`, 'i') }),
    async setBanned(id, banned) {
      return users.findOneAndUpdate({ _id: id }, { $set: { banned } }, { returnDocument: 'after' });
    },
    setBotBlocked: (id, botBlocked) => users.updateOne({ _id: id }, { $set: { botBlocked } }),

    async loadSession(chatId) { return (await sessions.findOne({ _id: chatId }))?.data || null; },
    saveSession: (chatId, data) => sessions.updateOne({ _id: chatId }, { $set: { data, updatedAt: new Date() } }, { upsert: true }),

    async logEmoji(record) {
      await Promise.all([
        emojis.insertOne({ ...record, createdAt: new Date() }),
        users.updateOne({ _id: record.userId }, { $inc: { [record.kind === 'sticker' ? 'stickerCount' : 'emojiCount']: 1 }, $addToSet: { packs: record.packName } }),
        counters.bulkWrite([
          { updateOne: { filter: { _id: 'emojis:total' }, update: { $inc: { value: 1 } }, upsert: true } },
          { updateOne: { filter: { _id: `tpl:${record.templateId}` }, update: { $inc: { value: 1 } }, upsert: true } }
        ])
      ]);
    },

    async stats() {
      const today = startOfToday(), dayAgo = new Date(Date.now() - DAY);
      const [total, newToday, active24h, banned, botBlocked, emojiTotal, emojisToday, top] = await Promise.all([
        users.countDocuments(),
        users.countDocuments({ createdAt: { $gte: today } }),
        users.countDocuments({ lastSeenAt: { $gte: dayAgo } }),
        users.countDocuments({ banned: true }),
        users.countDocuments({ botBlocked: true }),
        // Jami va eng ko'p ishlatilgan shablonlar — abadiy hisoblagichlardan (yozuvlar o'chsa ham to'g'ri).
        counters.findOne({ _id: 'emojis:total' }).then((doc) => doc?.value || 0),
        emojis.countDocuments({ createdAt: { $gte: today } }),
        counters.find({ _id: /^tpl:/ }).sort({ value: -1 }).limit(5).toArray()
          .then((docs) => docs.map((doc) => ({ _id: doc._id.slice(4), count: doc.value })))
      ]);
      return { total, newToday, active24h, banned, botBlocked, emojiTotal, emojisToday, top, cleanup: { emojiDays: EMOJI_LOG_DAYS, sessionDays: SESSION_DAYS } };
    },
    listChannels: () => channels.find().sort({ addedAt: 1 }).toArray(),
    saveChannel: (channel) => channels.updateOne({ _id: channel._id }, { $set: channel, $setOnInsert: { addedAt: new Date() } }, { upsert: true }),
    removeChannel: (id) => channels.deleteOne({ _id: id }),

    async getSetting(key) { return (await settings.findOne({ _id: key }))?.value ?? null; },
    setSetting: (key, value) => settings.updateOne({ _id: key }, { $set: { value, updatedAt: new Date() } }, { upsert: true }),
    deleteSetting: (key) => settings.deleteOne({ _id: key }),

    /** Xotira bandligi: butun klaster (Atlas limiti shunga qo'llanadi) va botning o'z bazasi. */
    async storageInfo() {
      const limit = (Number(process.env.MONGODB_LIMIT_MB) || 512) * 1024 * 1024; // Atlas M0 (bepul) — 512 MB
      const db = client.db(dbName);
      const st = await db.command({ dbStats: 1, scale: 1 });
      let clusterUsed = null, databases = [];
      try {
        const list = await client.db('admin').command({ listDatabases: 1 });
        clusterUsed = list.totalSize;
        databases = list.databases.filter((d) => d.sizeOnDisk > 0).map((d) => ({ name: d.name, size: d.sizeOnDisk })).sort((a, b) => b.size - a.size);
      } catch { /* ruxsat bo'lmasa — faqat bot bazasi ko'rsatiladi */ }
      const botUsed = st.storageSize + st.indexSize;
      return { limit, used: clusterUsed ?? botUsed, botUsed, dataSize: st.dataSize, objects: st.objects, databases, botDb: dbName };
    },

    // --- Referal ---
    /** Taklif qilgan odamni bir marta yozadi (oldin yozilgan bo'lsa — o'zgarmaydi). */
    async setReferrer(id, refId) {
      const res = await users.updateOne({ _id: id, referredBy: { $exists: false } }, { $set: { referredBy: refId } });
      return res.modifiedCount === 1;
    },
    /** Atomik: taklif hali hisoblanmagan bo'lsa — hisoblangan deb belgilaydi va foydalanuvchini qaytaradi. */
    creditReferral: (id) => users.findOneAndUpdate({ _id: id, referredBy: { $type: 'number' }, refCredited: { $ne: true } }, { $set: { refCredited: true } }),
    incRefCount: (id) => users.findOneAndUpdate({ _id: id }, { $inc: { refCount: 1 } }, { returnDocument: 'after' }),
    async referralStats() {
      const [joined, credited] = await Promise.all([users.countDocuments({ referredBy: { $type: 'number' } }), users.countDocuments({ refCredited: true })]);
      return { joined, credited };
    },

    // --- Premium ---
    /** Premiumni `days` kunga uzaytiradi (tugagan bo'lsa — hozirdan boshlab). */
    addPremium(id, days) {
      const now = new Date();
      return users.findOneAndUpdate(
        { _id: id },
        [{ $set: { premiumUntil: { $add: [{ $max: [{ $ifNull: ['$premiumUntil', now] }, now] }, Math.round(days * DAY)] }, premiumNotice: null } }],
        { returnDocument: 'after' }
      );
    },
    removePremium: (id) => users.findOneAndUpdate({ _id: id }, { $set: { premiumUntil: null, premiumNotice: null } }, { returnDocument: 'after' }),
    countPremium: () => users.countDocuments({ premiumUntil: { $gt: new Date() } }),
    premiumUsersBetween: (from, to) => users.find({ premiumUntil: { $gte: from, $lt: to } }).toArray(),
    setPremiumNotice: (id, premiumNotice) => users.updateOne({ _id: id }, { $set: { premiumNotice } }),

    createPayment: (doc) => payments.insertOne(doc),
    getPayment: (id) => payments.findOne({ _id: id }),
    updatePayment: (id, fields) => payments.updateOne({ _id: id }, { $set: fields }),
    /** Foydalanuvchining muddati o'tmagan, hali to'lanmagan hisobi. */
    activePayment: (userId) => payments.findOne({ userId, status: 'pending', expiresAt: { $gt: new Date() } }),
    /** To'lanmagan hisoblar (muddati `since` dan keyin tugaydiganlar). */
    openPayments: (since) => payments.find({ status: 'pending', expiresAt: { $gt: since } }).toArray(),
    /** Atomik: faqat hali to'lanmagan bo'lsa — to'langan deb belgilaydi. Shu xabar boshqa to'lovga ishlatilgan bo'lsa — false. */
    async markPaid(id, fields) {
      try {
        const res = await payments.updateOne({ _id: id, status: 'pending' }, { $set: { ...fields, status: 'paid', paidAt: new Date() } });
        return res.modifiedCount === 1;
      } catch (error) {
        if (error.code === 11000) return false; // txId allaqachon ishlatilgan
        throw error;
      }
    },
    async isTxUsed(txId) { return Boolean(await payments.findOne({ txId }, { projection: { _id: 1 } })); },
    recentPayments: (limit = 10) => payments.find({ status: 'paid' }).sort({ paidAt: -1 }).limit(limit).toArray(),
    async paymentStats() {
      const sum = (match) => payments.aggregate([{ $match: match }, { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$amount' } } }])
        .toArray().then(([doc]) => ({ count: doc?.count || 0, total: doc?.total || 0 }));
      const [all, today] = await Promise.all([sum({ status: 'paid' }), sum({ status: 'paid', paidAt: { $gte: startOfToday() } })]);
      return { all, today };
    },

    async broadcastIds() {
      const docs = await users.find({ banned: { $ne: true }, botBlocked: { $ne: true } }, { projection: { _id: 1 } }).toArray();
      return docs.map((doc) => doc._id);
    }
  };
}

// ---------------------------------------------------------------- Xotira
function memoryStore() {
  const users = new Map(), sessions = new Map(), emojis = [], channels = new Map(), settings = new Map(), counts = {}, payments = new Map();
  let emojiTotal = 0;
  return {
    kind: 'xotira (MONGODB_URI yo‘q — ma’lumotlar saqlanmaydi)',
    async connect() {}, async close() {},
    async touchUser(from) {
      const now = new Date();
      const user = users.get(from.id) || { _id: from.id, createdAt: now, banned: false, emojiCount: 0, packs: [] };
      Object.assign(user, profile(from), { lastSeenAt: now, botBlocked: false });
      users.set(from.id, user);
      return user;
    },
    async getUser(id) { return users.get(id) || null; },
    async countUsers() { return users.size; },
    async findUserByUsername(username) { return [...users.values()].find((u) => u.username?.toLowerCase() === username.toLowerCase()) || null; },
    async setBanned(id, banned) { const u = users.get(id); if (u) u.banned = banned; return u || null; },
    async setBotBlocked(id, botBlocked) { const u = users.get(id); if (u) u.botBlocked = botBlocked; },
    async loadSession(chatId) { return sessions.get(chatId) || null; },
    async saveSession(chatId, data) { sessions.set(chatId, structuredClone(data)); },
    async logEmoji(record) {
      emojis.push({ ...record, createdAt: new Date() });
      emojiTotal++; counts[record.templateId] = (counts[record.templateId] || 0) + 1;
      const u = users.get(record.userId);
      if (u) {
        if (record.kind === 'sticker') u.stickerCount = (u.stickerCount || 0) + 1; else u.emojiCount++;
        if (!u.packs.includes(record.packName)) u.packs.push(record.packName);
      }
    },
    async stats() {
      const today = startOfToday(), dayAgo = new Date(Date.now() - DAY), all = [...users.values()];
      return {
        total: all.length,
        newToday: all.filter((u) => u.createdAt >= today).length,
        active24h: all.filter((u) => u.lastSeenAt >= dayAgo).length,
        banned: all.filter((u) => u.banned).length,
        botBlocked: all.filter((u) => u.botBlocked).length,
        emojiTotal,
        emojisToday: emojis.filter((item) => item.createdAt >= today).length,
        top: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([_id, count]) => ({ _id, count }))
      };
    },
    async listChannels() { return [...channels.values()]; },
    async saveChannel(channel) { channels.set(channel._id, { addedAt: new Date(), ...channels.get(channel._id), ...channel }); },
    async removeChannel(id) { channels.delete(id); },
    async getSetting(key) { return settings.get(key) ?? null; },
    async setSetting(key, value) { settings.set(key, value); },
    async deleteSetting(key) { settings.delete(key); },
    async storageInfo() { return null; },

    async setReferrer(id, refId) { const u = users.get(id); if (!u || u.referredBy !== undefined) return false; u.referredBy = refId; return true; },
    async creditReferral(id) {
      const u = users.get(id);
      if (!u || typeof u.referredBy !== 'number' || u.refCredited) return null;
      u.refCredited = true; return u;
    },
    async incRefCount(id) { const u = users.get(id); if (!u) return null; u.refCount = (u.refCount || 0) + 1; return u; },
    async referralStats() { const all = [...users.values()]; return { joined: all.filter((u) => typeof u.referredBy === 'number').length, credited: all.filter((u) => u.refCredited).length }; },

    async addPremium(id, days) {
      const u = users.get(id); if (!u) return null;
      const base = Math.max(Date.now(), u.premiumUntil?.getTime() || 0);
      u.premiumUntil = new Date(base + Math.round(days * DAY)); u.premiumNotice = null;
      return u;
    },
    async removePremium(id) { const u = users.get(id); if (u) { u.premiumUntil = null; u.premiumNotice = null; } return u || null; },
    async countPremium() { return [...users.values()].filter((u) => u.premiumUntil > new Date()).length; },
    async premiumUsersBetween(from, to) { return [...users.values()].filter((u) => u.premiumUntil >= from && u.premiumUntil < to); },
    async setPremiumNotice(id, premiumNotice) { const u = users.get(id); if (u) u.premiumNotice = premiumNotice; },
    async createPayment(doc) { payments.set(doc._id, { ...doc }); },
    async getPayment(id) { return payments.get(id) || null; },
    async updatePayment(id, fields) { const p = payments.get(id); if (p) Object.assign(p, fields); },
    async activePayment(userId) { return [...payments.values()].find((p) => p.userId === userId && p.status === 'pending' && p.expiresAt > new Date()) || null; },
    async openPayments(since) { return [...payments.values()].filter((p) => p.status === 'pending' && p.expiresAt > since); },
    async markPaid(id, fields) {
      const p = payments.get(id);
      if (!p || p.status !== 'pending') return false;
      if (fields.txId && [...payments.values()].some((x) => x.txId === fields.txId)) return false;
      Object.assign(p, fields, { status: 'paid', paidAt: new Date() });
      return true;
    },
    async isTxUsed(txId) { return [...payments.values()].some((p) => p.txId === txId); },
    async recentPayments(limit = 10) { return [...payments.values()].filter((p) => p.status === 'paid').sort((a, b) => b.paidAt - a.paidAt).slice(0, limit); },
    async paymentStats() {
      const paid = [...payments.values()].filter((p) => p.status === 'paid'), today = startOfToday();
      const sum = (list) => ({ count: list.length, total: list.reduce((s, p) => s + p.amount, 0) });
      return { all: sum(paid), today: sum(paid.filter((p) => p.paidAt >= today)) };
    },

    async broadcastIds() { return [...users.values()].filter((u) => !u.banned && !u.botBlocked).map((u) => u._id); }
  };
}

function createStore() {
  const uri = process.env.MONGODB_URI;
  return uri ? mongoStore(uri, process.env.MONGODB_DB || 'emojieee_bot') : memoryStore();
}

module.exports = { createStore };
