// Tiny in-memory TTL cache (per serverless instance). Dedupes concurrent calls too.
const store = new Map();

export async function cached(key, ttlMs, fn) {
  const hit = store.get(key);
  const now = Date.now();
  if (hit && hit.exp > now) return hit.val;
  const val = fn();
  store.set(key, { exp: now + ttlMs, val });
  try {
    return await val;
  } catch (e) {
    store.delete(key);
    throw e;
  }
}
