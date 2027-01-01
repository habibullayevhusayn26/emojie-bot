const { MongoClient } = require('mongodb');

const DAY = 24 * 60 * 60 * 1000;
const EMOJI_LOG_DAYS = Number(process.env.EMOJI_LOG_DAYS) || 90;
const SESSION_DAYS = Number(process.env.SESSION_DAYS) || 30;
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function profile(from) {
  return { firstName: from.first_name || '', lastName: from.last_name || '', username: from.username || null };
}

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
  let users, sessions, emojis, channels, settings, counters, payments, promos;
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
      counters = db.collection('counters'); payments = db.collection('payments'); promos = db.collection('promos');
      await migrateCounters();
      await Promise.all([
        users.createIndex({ username: 1 }),
        users.createIndex({ createdAt: 1 }),
        users.createIndex({ lastSeenAt: 1 }),
        emojis.createIndex({ userId: 1 }),
        payments.createIndex({ userId: 1, createdAt: -1 }),
        payments.createIndex({ currency: 1, paidAt: -1 }),
        users.updateMany({ freeUsed: { $exists: false } }, [{ $set: { freeUsed: { $add: [{ $ifNull: ['$emojiCount', 0] }, { $ifNull: ['$stickerCount', 0] }] } } }]),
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
          $setOnInsert: { createdAt: now, banned: false, emojiCount: 0, packs: [], balance: 0, freeUsed: 0 } },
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

    async storageInfo() {
      const limit = (Number(process.env.MONGODB_LIMIT_MB) || 512) * 1024 * 1024;
      const db = client.db(dbName);
      const st = await db.command({ dbStats: 1, scale: 1 });
      let clusterUsed = null, databases = [];
      try {
        const list = await client.db('admin').command({ listDatabases: 1 });
        clusterUsed = list.totalSize;
        databases = list.databases.filter((d) => d.sizeOnDisk > 0).map((d) => ({ name: d.name, size: d.sizeOnDisk })).sort((a, b) => b.size - a.size);
      } catch { }
      const botUsed = st.storageSize + st.indexSize;
      return { limit, used: clusterUsed ?? botUsed, botUsed, dataSize: st.dataSize, objects: st.objects, databases, botDb: dbName };
    },

    async setReferrer(id, refId) {
      const res = await users.updateOne({ _id: id, referredBy: { $exists: false } }, { $set: { referredBy: refId } });
      return res.modifiedCount === 1;
    },
    creditReferral: (id) => users.findOneAndUpdate({ _id: id, referredBy: { $type: 'number' }, refCredited: { $ne: true } }, { $set: { refCredited: true } }),
    incRefCount: (id) => users.findOneAndUpdate({ _id: id }, { $inc: { refCount: 1 } }, { returnDocument: 'after' }),
    async referralStats() {
      const [joined, credited] = await Promise.all([users.countDocuments({ referredBy: { $type: 'number' } }), users.countDocuments({ refCredited: true })]);
      return { joined, credited };
    },

    async useFree(id, limit) {
      return (await users.updateOne({ _id: id, freeUsed: { $not: { $gte: limit } } }, { $inc: { freeUsed: 1 } })).modifiedCount === 1;
    },
    returnFree: (id) => users.updateOne({ _id: id, freeUsed: { $gt: 0 } }, { $inc: { freeUsed: -1 } }),
    async usePromo(id) {
      return (await users.updateOne({ _id: id, promoLeft: { $gt: 0 } }, { $inc: { promoLeft: -1 } })).modifiedCount === 1;
    },
    returnPromo: (id) => users.updateOne({ _id: id }, { $inc: { promoLeft: 1 } }),
    getPromo: (code) => promos.findOne({ _id: code }),
    listPromos: (limit = 30) => promos.find().sort({ createdAt: -1 }).limit(limit).toArray(),
    async createPromo(promo) {
      try { await promos.insertOne(promo); return true; }
      catch (error) { if (error.code === 11000) return false; throw error; }
    },
    deletePromo: (code) => promos.deleteOne({ _id: code }),
    async claimPromo(code) {
      return (await promos.updateOne({ _id: code, $or: [{ maxUses: 0 }, { $expr: { $lt: ['$used', '$maxUses'] } }] }, { $inc: { used: 1 } })).modifiedCount === 1;
    },
    releasePromo: (code) => promos.updateOne({ _id: code, used: { $gt: 0 } }, { $inc: { used: -1 } }),
    applyPromo(id, { _id: code, kind, value }) {
      const now = new Date();
      const gift = kind === 'days'
        ? { promoUntil: { $add: [{ $max: [{ $ifNull: ['$promoUntil', now] }, now] }, value * DAY] } }
        : { promoLeft: { $add: [{ $ifNull: ['$promoLeft', 0] }, value] } };
      return users.findOneAndUpdate(
        { _id: id, promos: { $ne: code } },
        [{ $set: { ...gift, promos: { $concatArrays: [{ $ifNull: ['$promos', []] }, [{ $literal: code }]] } } }],
        { returnDocument: 'after' }
      );
    },
    async spend(id, amount) {
      return (await users.updateOne({ _id: id, balance: { $gte: amount } }, { $inc: { balance: -amount } })).modifiedCount === 1;
    },
    addBalance: (id, amount) => users.findOneAndUpdate(
      { _id: id },
      [{ $set: { balance: { $max: [0, { $add: [{ $ifNull: ['$balance', 0] }, amount] }] } } }],
      { returnDocument: 'after' }
    ),
    async creditPayment({ id, userId, amount }) {
      const user = await users.findOneAndUpdate(
        { _id: userId, paidCharges: { $ne: id } },
        { $inc: { balance: amount }, $push: { paidCharges: id } },
        { returnDocument: 'after' }
      );
      await payments.updateOne({ _id: id }, { $setOnInsert: { userId, amount, currency: 'XTR', status: 'paid', paidAt: new Date() } }, { upsert: true })
        .catch((error) => console.error('To‘lov tarixiga yozib bo‘lmadi:', error.message));
      return { added: Boolean(user), balance: user?.balance ?? null };
    },
    recentPayments: (limit = 10) => payments.find({ currency: 'XTR' }).sort({ paidAt: -1 }).limit(limit).toArray(),
    async paymentStats() {
      const sum = (match) => payments.aggregate([{ $match: { currency: 'XTR', ...match } }, { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$amount' } } }])
        .toArray().then(([doc]) => ({ count: doc?.count || 0, total: doc?.total || 0 }));
      const [all, today] = await Promise.all([sum({}), sum({ paidAt: { $gte: startOfToday() } })]);
      return { all, today };
    },

    async broadcastIds() {
      const docs = await users.find({ banned: { $ne: true }, botBlocked: { $ne: true } }, { projection: { _id: 1 } }).toArray();
      return docs.map((doc) => doc._id);
    }
  };
}

function memoryStore() {
  const users = new Map(), sessions = new Map(), emojis = [], channels = new Map(), settings = new Map(), counts = {}, payments = new Map(), promos = new Map();
  let emojiTotal = 0;
  return {
    kind: 'xotira (MONGODB_URI yo‘q — ma’lumotlar saqlanmaydi)',
    async connect() {}, async close() {},
    async touchUser(from) {
      const now = new Date();
      const user = users.get(from.id) || { _id: from.id, createdAt: now, banned: false, emojiCount: 0, packs: [], balance: 0, freeUsed: 0 };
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

    async useFree(id, limit) { const u = users.get(id); if (!u || u.freeUsed >= limit) return false; u.freeUsed++; return true; },
    async returnFree(id) { const u = users.get(id); if (u?.freeUsed > 0) u.freeUsed--; },
    async usePromo(id) { const u = users.get(id); if (!(u?.promoLeft > 0)) return false; u.promoLeft--; return true; },
    async returnPromo(id) { const u = users.get(id); if (u) u.promoLeft = (u.promoLeft || 0) + 1; },
    async getPromo(code) { return promos.get(code) || null; },
    async listPromos(limit = 30) { return [...promos.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, limit); },
    async createPromo(promo) { if (promos.has(promo._id)) return false; promos.set(promo._id, { ...promo }); return true; },
    async deletePromo(code) { promos.delete(code); },
    async claimPromo(code) { const p = promos.get(code); if (!p || (p.maxUses && p.used >= p.maxUses)) return false; p.used++; return true; },
    async releasePromo(code) { const p = promos.get(code); if (p?.used > 0) p.used--; },
    async applyPromo(id, { _id: code, kind, value }) {
      const u = users.get(id);
      if (!u || u.promos?.includes(code)) return null;
      if (kind === 'days') u.promoUntil = new Date(Math.max(u.promoUntil || 0, Date.now()) + value * DAY);
      else u.promoLeft = (u.promoLeft || 0) + value;
      u.promos = [...(u.promos || []), code];
      return u;
    },
    async spend(id, amount) { const u = users.get(id); if (!u || u.balance < amount) return false; u.balance -= amount; return true; },
    async addBalance(id, amount) { const u = users.get(id); if (u) u.balance = Math.max(0, u.balance + amount); return u || null; },
    async creditPayment({ id, userId, amount }) {
      const u = users.get(userId);
      if (!u || payments.has(id)) return { added: false, balance: u?.balance ?? null };
      payments.set(id, { _id: id, userId, amount, currency: 'XTR', status: 'paid', paidAt: new Date() });
      u.balance += amount;
      return { added: true, balance: u.balance };
    },
    async recentPayments(limit = 10) { return [...payments.values()].sort((a, b) => b.paidAt - a.paidAt).slice(0, limit); },
    async paymentStats() {
      const all = [...payments.values()], today = startOfToday();
      const sum = (list) => ({ count: list.length, total: list.reduce((total, p) => total + p.amount, 0) });
      return { all: sum(all), today: sum(all.filter((p) => p.paidAt >= today)) };
    },

    async broadcastIds() { return [...users.values()].filter((u) => !u.banned && !u.botBlocked).map((u) => u._id); }
  };
}

function createStore() {
  const uri = process.env.MONGODB_URI;
  return uri ? mongoStore(uri, process.env.MONGODB_DB || 'emojieee_bot') : memoryStore();
}

module.exports = { createStore };
