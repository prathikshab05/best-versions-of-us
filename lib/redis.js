// Talks to Upstash Redis over HTTP. Vercel adds the two settings when the database is connected.
// Vercel can put a prefix in front of their names, so match the ending.
const setting = end => Object.entries(process.env).find(([k]) => k.endsWith(end))?.[1];
const url = setting('KV_REST_API_URL') || setting('UPSTASH_REDIS_REST_URL');
const token = setting('KV_REST_API_TOKEN') || setting('UPSTASH_REDIS_REST_TOKEN');

export async function upstash(...command) {
  if (!url || !token) throw Object.assign(new Error('no database'), { code: 'nodb' });
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  const body = await r.json();
  if (!r.ok || body.error) throw new Error(`Redis: ${body.error || r.status}`);
  return body.result;
}

// Same commands in memory, for local development and tests.
export function memory() {
  const db = new Map();
  const hash = k => db.get(k) ?? db.set(k, new Map()).get(k);
  const run = {
    GET: k => db.get(k) ?? null,
    INCR: k => { const n = Number(db.get(k) ?? 0) + 1; db.set(k, String(n)); return n; },
    HGET: (k, f) => hash(k).get(f) ?? null,
    HSET: (k, f, v) => { hash(k).set(f, v); return 1; },
    HSETNX: (k, f, v) => (hash(k).has(f) ? 0 : (hash(k).set(f, v), 1)),
    HDEL: (k, f) => Number(hash(k).delete(f)),
    HGETALL: k => [...hash(k)].flat(),
  };
  return async (name, ...args) => run[name](...args);
}
