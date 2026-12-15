// Ma'lumotlar bazasi: MongoDB (MONGODB_URI bo'lsa) yoki xotira (testlar / lokal sinov uchun).
//
// Kolleksiyalar:
//   users    — { _id: userId, firstName, lastName, username, createdAt, lastSeenAt, banned, botBlocked, emojiCount, packs[] }
//   sessions — { _id: chatId, data, updatedAt }  (bot qayta ishga tushsa ham suhbat holati saqlanadi)
//   emojis   — { userId, templateId, text, packName, customEmojiId, createdAt }
//   channels — { _id: chatId, title, username, inviteLink, type, addedBy, addedAt }  (majburiy obuna)
//   settings — { _id: kalit, value }  (masalan, emojiChannel — yangi emojilar yuboriladigan kanal)
const { MongoClient } = require('mongodb');

const DAY = 24 * 60 * 60 * 1000;
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function profile(from) {
  return { firstName: from.first_name || '', lastName: from.last_name || '', username: from.username || null };
}

// ---------------------------------------------------------------- MongoDB
function mongoStore(uri, dbName) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  let users, sessions, emojis, channels, settings;
  return {
    kind: 'MongoDB',
    async connect() {
      await client.connect();
      const db = client.db(dbName);
      users = db.collection('users'); sessions = db.collection('sessions'); emojis = db.collection('emojis'); channels = db.collection('channels'); settings = db.collection('settings');
      await Promise.all([
        users.createIndex({ username: 1 }),
        users.createIndex({ createdAt: 1 }),
        users.createIndex({ lastSeenAt: 1 }),
        emojis.createIndex({ createdAt: 1 }),
        emojis.createIndex({ userId: 1 })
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
      await emojis.insertOne({ ...record, createdAt: new Date() });
      await users.updateOne({ _id: record.userId }, { $inc: { emojiCount: 1 }, $addToSet: { packs: record.packName } });
    },

    async stats() {
      const today = startOfToday(), dayAgo = new Date(Date.now() - DAY);
      const [total, newToday, active24h, banned, botBlocked, emojiTotal, emojisToday, top] = await Promise.all([
        users.countDocuments(),
        users.countDocuments({ createdAt: { $gte: today } }),
        users.countDocuments({ lastSeenAt: { $gte: dayAgo } }),
        users.countDocuments({ banned: true }),
        users.countDocuments({ botBlocked: true }),
        emojis.countDocuments(),
        emojis.countDocuments({ createdAt: { $gte: today } }),
        emojis.aggregate([{ $group: { _id: '$templateId', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 5 }]).toArray()
      ]);
      return { total, newToday, active24h, banned, botBlocked, emojiTotal, emojisToday, top };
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

    async broadcastIds() {
      const docs = await users.find({ banned: { $ne: true }, botBlocked: { $ne: true } }, { projection: { _id: 1 } }).toArray();
      return docs.map((doc) => doc._id);
    }
  };
}

// ---------------------------------------------------------------- Xotira
function memoryStore() {
  const users = new Map(), sessions = new Map(), emojis = [], channels = new Map(), settings = new Map();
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
      const u = users.get(record.userId);
      if (u) { u.emojiCount++; if (!u.packs.includes(record.packName)) u.packs.push(record.packName); }
    },
    async stats() {
      const today = startOfToday(), dayAgo = new Date(Date.now() - DAY), all = [...users.values()];
      const counts = {};
      for (const item of emojis) counts[item.templateId] = (counts[item.templateId] || 0) + 1;
      return {
        total: all.length,
        newToday: all.filter((u) => u.createdAt >= today).length,
        active24h: all.filter((u) => u.lastSeenAt >= dayAgo).length,
        banned: all.filter((u) => u.banned).length,
        botBlocked: all.filter((u) => u.botBlocked).length,
        emojiTotal: emojis.length,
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
    async broadcastIds() { return [...users.values()].filter((u) => !u.banned && !u.botBlocked).map((u) => u._id); }
  };
}

function createStore() {
  const uri = process.env.MONGODB_URI;
  return uri ? mongoStore(uri, process.env.MONGODB_DB || 'emojieee_bot') : memoryStore();
}

module.exports = { createStore };
