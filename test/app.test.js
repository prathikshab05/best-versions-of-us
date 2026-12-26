import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../lib/app.js';
import { memory } from '../lib/redis.js';

async function pair() {
  const sent = [];
  const call = createApp({ redis: memory(), sendPush: async (sub, body) => sent.push([sub.endpoint, JSON.parse(body)]), vapidKeys: () => ({ publicKey: 'p', privateKey: 'q' }) });
  const a = (await call({ op: 'create' })).key, b = (await call({ op: 'invite', key: a })).key;
  const as = key => (op, data) => call({ op, key, ...data });
  return { call, a: as(a), b: as(b), sent };
}
const refused = (p, status) => assert.rejects(p, e => e.status === status);

test('only one pair per site, and only with a private link', async () => {
  const { call, a, b } = await pair();
  await refused(call({ op: 'create' }), 409);
  await refused(call({ op: 'state', key: 'nope' }), 401);
  await refused(call({ op: 'state' }), 401);
  assert.equal((await a('state')).seat, 'a');
  assert.equal((await b('state')).seat, 'b');
});

test('each person writes only their own goals and days', async () => {
  const { a, b } = await pair();
  const goal = { seat: 'a', week: '2027-01-04', text: 'Gym', cat: 'move', days: [0], done: {} };
  await a('write', { path: 'goals/g1', how: 'set', data: goal });
  await refused(b('write', { path: 'goals/g1', how: 'merge', data: { done: { '2027-01-04': true } } }), 403);
  await refused(b('write', { path: 'goals/g1', how: 'set', data: { ...goal, seat: 'b' } }), 403);
  await refused(b('write', { path: 'goals/g1', how: 'delete' }), 403);
  await refused(b('write', { path: 'days/a_2027-01-04', how: 'set', data: { rest: true } }), 403);
  await a('write', { path: 'goals/g1', how: 'merge', data: { done: { '2027-01-04': true } } });
  const { docs, v } = await b('state');
  assert.deepEqual(docs['goals/g1'].done, { '2027-01-04': true });
  assert.equal((await b('state', { v })).docs, undefined);
});

test('nobody signs off their own punishment', async () => {
  const { a, b } = await pair();
  const data = { seat: 'a', text: 'x', served: false };
  await refused(a('write', { path: 'owed/a_2027-01-04', how: 'set', data }), 403);
  await b('write', { path: 'owed/a_2027-01-04', how: 'set', data });
  await refused(a('write', { path: 'owed/a_2027-01-04', how: 'merge', data: { served: true } }), 403);
});

test('a message notifies only the other person, once', async () => {
  const { a, b, sent } = await pair();
  await a('subscribe', { sub: { endpoint: 'https://push/a' } });
  await b('subscribe', { sub: { endpoint: 'https://push/b' } });
  await a('write', { path: 'nudges/n1', how: 'set', data: { from: 'a', to: 'b', text: 'GET UP', at: 1, seen: 0 } });
  await b('write', { path: 'nudges/n1', how: 'merge', data: { seen: 2 } });
  assert.deepEqual(sent.map(s => [s[0], s[1].body]), [['https://push/b', 'GET UP']]);
  await refused(a('write', { path: 'nudges/n2', how: 'set', data: { from: 'b', to: 'a', text: 'x' } }), 403);
});
