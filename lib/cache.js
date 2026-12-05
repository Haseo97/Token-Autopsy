// Tiny in-memory TTL cache (per serverless instance). Dedupes concurrent calls too.
const store = new Map();

/** Empty the cache (used by the offline tests and the fixture builder so tokens don't share entries). */
export function clearCache() {
  store.clear();
}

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
