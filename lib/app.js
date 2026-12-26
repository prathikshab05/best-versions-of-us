import { createHash, randomBytes } from 'node:crypto';

const KEYS = 'us27:keys', DOCS = 'us27:docs', VERSION = 'us27:version', SUBS = 'us27:subs', META = 'us27:meta';
const PATH = /^(people|goals|days|deck|owed|settings|nudges)\/[\w-]{1,64}$/;
const DECK = [
  'Deactivate Instagram for a week. No excuses.',
  'No TikTok, Reels or Shorts for five days.',
  'Delete the app you use most for three days and send a screenshot.',
  'Your phone stays in another room every time you study this week.',
  'Your bestie picks your phone wallpaper for a week.',
  'Learn 30 seconds of a dance your bestie picks and send the video.',
  'Send a full voice note apology. It has to be sung.',
  'Phone in black and white mode for a week.',
  'No Netflix or YouTube until you finish every goal three days in a row.',
  'Do the chore you keep avoiding and send before and after photos.',
  'Your bestie chooses one extra goal for you next week.',
  'Get rid of five things you don’t need and send proof.',
];

const hashed = key => createHash('sha256').update(key).digest('hex');
const other = seat => (seat === 'a' ? 'b' : 'a');
const fail = (status, error) => { throw Object.assign(new Error(error), { status }); };
const id = () => randomBytes(9).toString('base64url');
const isObject = x => x && typeof x === 'object' && !Array.isArray(x);
const merge = (old, patch) => {
  const out = { ...old };
  for (const [k, v] of Object.entries(patch)) out[k] = isObject(v) && isObject(out[k]) ? merge(out[k], v) : v;
  return out;
};

export function createApp({ redis, sendPush, vapidKeys }) {
  const newKey = async seat => {
    const key = randomBytes(24).toString('base64url');
    await redis('HSET', KEYS, hashed(key), seat);
    return key;
  };
  const read = async path => JSON.parse((await redis('HGET', DOCS, path)) ?? 'null');

  // Each person writes only their own goals and days. Punishments are drawn and signed off by the other one.
  function check(seat, path, old, next) {
    const [kind, name] = path.split('/');
    const mine =
      kind === 'people' ? name === seat :
      kind === 'goals' ? (old ?? next).seat === seat && (next ?? old).seat === seat :
      kind === 'days' ? name.startsWith(seat + '_') :
      kind === 'owed' ? name.startsWith(other(seat) + '_') && !!next :
      kind === 'nudges' ? !!next && (old ? old.to === seat && next.text === old.text && next.from === old.from && next.to === old.to : next.from === seat && next.to === other(seat)) :
      true;
    if (!mine) fail(403, 'not yours');
    if (next && JSON.stringify(next).length > 4000) fail(400, 'too long');
  }

  async function vapid() {
    const saved = await redis('HGET', META, 'vapid');
    if (saved) return JSON.parse(saved);
    await redis('HSETNX', META, 'vapid', JSON.stringify(vapidKeys()));
    return JSON.parse(await redis('HGET', META, 'vapid'));
  }

  async function notify(from, text) {
    const flat = await redis('HGETALL', SUBS), to = other(from), keys = await vapid();
    const sender = await read('people/' + from);
    for (let i = 0; i < flat.length; i += 2) {
      if (!flat[i].startsWith(to + ':')) continue;
      try { await sendPush(JSON.parse(flat[i + 1]), JSON.stringify({ title: sender?.name || 'Your bestie', body: text }), keys); }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await redis('HDEL', SUBS, flat[i]); }
    }
  }

  const ops = {
    async state(seat, { v }) {
      const now = Number((await redis('GET', VERSION)) ?? 0);
      if (v === now) return { v: now, seat };
      const flat = await redis('HGETALL', DOCS), docs = {};
      for (let i = 0; i < flat.length; i += 2) docs[flat[i]] = JSON.parse(flat[i + 1]);
      return { v: now, seat, docs };
    },
    async write(seat, { path, how, data }) {
      if (!PATH.test(path) || !['set', 'merge', 'delete'].includes(how)) fail(400, 'bad request');
      if (how !== 'delete' && !isObject(data)) fail(400, 'bad request');
      const old = await read(path);
      if (how === 'merge' && !old) fail(404, 'gone');
      const next = how === 'delete' ? null : how === 'merge' ? merge(old, data) : data;
      if (!old && !next) return { v: Number(await redis('GET', VERSION)) };
      check(seat, path, old, next);
      if (next) await redis('HSET', DOCS, path, JSON.stringify(next));
      else await redis('HDEL', DOCS, path);
      const v = Number(await redis('INCR', VERSION));
      if (path.startsWith('nudges/') && !old) await notify(seat, String(next.text)).catch(() => {});
      return { v, doc: next };
    },
    async invite(seat) { return { key: await newKey(other(seat)) }; },
    async pushKey() { return { publicKey: (await vapid()).publicKey }; },
    async subscribe(seat, { sub }) {
      if (!isObject(sub) || !/^https:\/\//.test(sub.endpoint) || JSON.stringify(sub).length > 2000) fail(400, 'bad request');
      await redis('HSET', SUBS, `${seat}:${hashed(sub.endpoint).slice(0, 24)}`, JSON.stringify(sub));
      return {};
    },
  };

  return async function handle(body) {
    if (!isObject(body)) fail(400, 'bad request');
    if (body.op === 'hello') return { started: !!(await redis('HGET', META, 'started')) };
    if (body.op === 'create') {
      // The site holds one pair of people. Whoever opens it first starts it.
      if (!(await redis('HSETNX', META, 'started', '1'))) fail(409, 'already started');
      for (const [i, text] of DECK.entries()) await redis('HSET', DOCS, 'deck/' + id(), JSON.stringify({ text, at: i }));
      await redis('INCR', VERSION);
      return { key: await newKey('a') };
    }
    const seat = typeof body.key === 'string' && (await redis('HGET', KEYS, hashed(body.key)));
    if (!seat) fail(401, 'unknown link');
    if (!Object.hasOwn(ops, body.op)) fail(400, 'bad request');
    return ops[body.op](seat, body);
  };
}

export const respond = handle => async request => {
  if (request.method !== 'POST') return Response.json({ error: 'post only' }, { status: 405 });
  try {
    return Response.json(await handle(await request.json()), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (!e.status && e.code !== 'nodb') console.error(e);
    const status = e.status || (e.code === 'nodb' ? 503 : e instanceof SyntaxError ? 400 : 500);
    return Response.json({ error: e.status || e.code === 'nodb' ? e.message : 'server error' }, { status });
  }
};
