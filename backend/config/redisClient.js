import { createClient } from 'redis';
import dotenv from 'dotenv';

dotenv.config();

const rawRedisUrl = typeof process.env.REDIS_URL === 'string'
  ? process.env.REDIS_URL.trim().replace(/^['"]|['"]$/g, '')
  : '';
const clientEnabled = rawRedisUrl.length > 0;
const isTls = rawRedisUrl.toLowerCase().startsWith('rediss://');

const state = {
  status: clientEnabled ? 'disconnected' : 'disabled',
  lastConnectedAt: null,
  lastErrorAt: null,
  lastError: null,
  reconnectAttempts: 0,
  totalOperations: 0,
  failedOperations: 0,
  cacheHits: 0,
  cacheMisses: 0,
};

const client = clientEnabled ? createClient({
  url: rawRedisUrl,
  socket: {
    connectTimeout: 5000,
    reconnectStrategy: (retries) => {
      state.reconnectAttempts = retries;
      state.status = 'connecting';
      if (retries > 20) { state.status = 'degraded'; return 30000; }
      return Math.min(retries * 1000, 10000);
    },
    ...(isTls ? { tls: true, rejectUnauthorized: true } : {})
  }
}) : null;

let connectionPromise = null;
let lastLoggedErrorTime = 0;

if (clientEnabled && client) {
  client.on('connect', () => { state.status = 'connecting'; });
  client.on('ready', () => {
    state.status = 'connected';
    state.lastConnectedAt = new Date().toISOString();
    state.reconnectAttempts = 0;
    state.lastError = null;
    console.log('✅ Redis ready');
  });
  client.on('error', (err) => {
    state.lastErrorAt = new Date().toISOString();
    state.lastError = err.message || String(err);
    if (client.isReady) { state.status = 'degraded'; return; }
    state.status = 'disconnected';
    const now = Date.now();
    if (now - lastLoggedErrorTime > 60000) {
      console.warn('⚠️ Redis offline — falling back to MongoDB directly.');
      lastLoggedErrorTime = now;
    }
  });
  client.on('end', () => { state.status = 'disconnected'; });
  client.on('reconnecting', () => { state.status = 'connecting'; });
}

async function ensureConnected() {
  if (!clientEnabled || !client) return false;
  if (client.isReady) return true;

  if (!connectionPromise) {
    state.status = 'connecting';
    const connectAttempt = client.connect()
      .then(() => {
        state.status = client.isReady ? 'connected' : 'connecting';
        state.lastConnectedAt = new Date().toISOString();
        return client.isReady;
      })
      .catch((err) => {
        state.status = 'disconnected';
        state.lastError = err.message || String(err);
        state.lastErrorAt = new Date().toISOString();
        return false;
      })
      .finally(() => {
        connectionPromise = null;
      });
    connectionPromise = connectAttempt;
  }

  let timeoutId;
  const result = await Promise.race([
    connectionPromise,
    new Promise((resolve) => { timeoutId = setTimeout(() => resolve(false), 3000); })
  ]);
  clearTimeout(timeoutId);
  return Boolean(result && client.isReady);
}

async function withRetry(operation, maxRetries = 2) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      if (attempt === maxRetries) throw err;
      await new Promise((r) => setTimeout(r, (attempt + 1) * 100));
    }
  }
}

// Bounded L1 in-memory cache storing serialized JSON to prevent reference mutation
const L1_MAX_ENTRIES = 500;
const L1_MAX_TTL_MS = 30000;
const l1Cache = new Map();

function setL1(key, jsonStr, ttlSeconds) {
  const ttlMs = Math.min(Math.max(1, ttlSeconds) * 1000, L1_MAX_TTL_MS);
  if (l1Cache.size >= L1_MAX_ENTRIES && !l1Cache.has(key)) {
    const oldestKey = l1Cache.keys().next().value;
    if (oldestKey !== undefined) l1Cache.delete(oldestKey);
  }
  l1Cache.delete(key);
  l1Cache.set(key, { json: jsonStr, expiry: Date.now() + ttlMs });
}

setInterval(() => {
  const now = Date.now();
  for (const [key, item] of l1Cache.entries()) {
    if (item.expiry < now) l1Cache.delete(key);
  }
}, 30000).unref();

export async function getCache(key) {
  if (typeof key !== 'string' || !key) return null;
  state.totalOperations++;
  const l1 = l1Cache.get(key);
  if (l1 && l1.expiry > Date.now()) {
    try {
      state.cacheHits++;
      return JSON.parse(l1.json);
    } catch {
      l1Cache.delete(key);
    }
  }

  try {
    const connected = await ensureConnected();
    if (!connected || !client.isReady) {
      state.cacheMisses++;
      return null;
    }
    const value = await withRetry(() => client.get(key));
    if (value) {
      const parsed = JSON.parse(value);
      setL1(key, value, 30);
      state.cacheHits++;
      return parsed;
    }
    state.cacheMisses++;
    return null;
  } catch (err) {
    state.failedOperations++;
    state.cacheMisses++;
    console.error(`Redis GET "${key}" failed:`, err.message);
    return null;
  }
}

export async function setCache(key, value, ttlSeconds = 120) {
  if (typeof key !== 'string' || !key || value === undefined) return false;
  const ttl = Math.max(1, Math.floor(Number(ttlSeconds) || 120));
  let jsonStr;
  try {
    jsonStr = JSON.stringify(value);
    if (jsonStr === undefined) return false;
  } catch {
    return false;
  }
  state.totalOperations++;
  setL1(key, jsonStr, ttl);
  try {
    const connected = await ensureConnected();
    if (!connected || !client.isReady) return false;
    await withRetry(() => client.set(key, jsonStr, { EX: ttl }));
    return true;
  } catch (err) {
    state.failedOperations++;
    console.error(`Redis SET "${key}" failed:`, err.message);
    return false;
  }
}

export async function delCache(key) {
  if (typeof key !== 'string' || !key) return false;
  state.totalOperations++;
  l1Cache.delete(key);
  try {
    const connected = await ensureConnected();
    if (!connected || !client.isReady) return false;
    await withRetry(() => client.del(key));
    return true;
  } catch (err) {
    state.failedOperations++;
    console.error(`Redis DEL "${key}" failed:`, err.message);
    return false;
  }
}

export async function getVersion(prefix) {
  const safePrefix = String(prefix || '');
  try {
    const connected = await ensureConnected();
    if (!connected || !client.isReady) return 'v0';
    const versionKey = `${safePrefix}:version`;
    await withRetry(() => client.set(versionKey, '1', { NX: true }));
    const version = await withRetry(() => client.get(versionKey));
    return version || '1';
  } catch {
    state.failedOperations++;
    return 'v0';
  }
}

export async function invalidateVersion(prefix) {
  const safePrefix = `${String(prefix || '')}:`;
  for (const key of l1Cache.keys()) {
    if (key.startsWith(safePrefix)) l1Cache.delete(key);
  }
  try {
    const connected = await ensureConnected();
    if (!connected || !client.isReady) return;
    await withRetry(() => client.incr(`${safePrefix}version`));
  } catch {
    state.failedOperations++;
  }
}

/**
 * Best-effort distributed lock using Redis SET NX PX.
 * Falls back to `true` when Redis is disabled so single-instance cron can still run under local mutex.
 */
export async function acquireLock(lockKey, ttlMs = 55000) {
  try {
    const connected = await ensureConnected();
    if (!connected || !client.isReady) return { acquired: !clientEnabled, token: null };
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const ok = await client.set(lockKey, token, { NX: true, PX: ttlMs });
    return { acquired: ok === 'OK', token: ok === 'OK' ? token : null };
  } catch {
    return { acquired: false, token: null };
  }
}

export async function releaseLock(lockKey, token) {
  if (!token) return;
  try {
    if (client && client.isReady) {
      const current = await client.get(lockKey);
      if (current === token) {
        await client.del(lockKey);
      }
    }
  } catch {
    // Let TTL expire naturally
  }
}

export async function getRedisHealth(includeDetails = false) {
  if (!clientEnabled) return { status: 'disabled' };

  const lookups = state.cacheHits + state.cacheMisses;
  const base = { status: state.status };
  if (!includeDetails) return base;

  const health = {
    ...base,
    lastConnectedAt: state.lastConnectedAt,
    lastErrorAt: state.lastErrorAt,
    reconnectAttempts: state.reconnectAttempts,
    stats: {
      totalOperations: state.totalOperations,
      failedOperations: state.failedOperations,
      cacheHits: state.cacheHits,
      cacheMisses: state.cacheMisses,
      hitRate: lookups > 0 ? `${((state.cacheHits / lookups) * 100).toFixed(1)}%` : 'N/A',
      l1CacheSize: l1Cache.size,
    },
    ping: null,
  };

  try {
    const connected = await ensureConnected();
    if (connected && client.isReady) {
      const start = Date.now();
      const pong = await client.ping();
      health.ping = { ok: pong === 'PONG', latencyMs: Date.now() - start };
    } else {
      health.ping = { ok: false };
    }
  } catch {
    health.ping = { ok: false };
  }

  return health;
}

export default client;
