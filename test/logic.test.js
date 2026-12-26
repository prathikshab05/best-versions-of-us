import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('../public/logic.js', import.meta.url), 'utf8');
function at(time) {
  class Clock extends Date { constructor(...a) { a.length ? super(...a) : super(time); } }
  return new Function('Date', source + ';return{S,add,today,streak,duo,score,slacked,stat,gcal}')(Clock);
}
// Toronto is on Tuesday 19 January, Kolkata already on Wednesday 20.
function sample() {
  const L = at('2027-01-19T20:00:00Z');
  L.S.people = { a: { tz: 'America/Toronto', joined: '2026-12-28' }, b: { tz: 'Asia/Kolkata', joined: '2026-12-28' } };
  const goal = (seat, week, days, done) => L.S.goals.push({ seat, week, cat: 'study', days, text: 'x', done: Object.fromEntries(done.map(i => [L.add(week, i), true])) });
  for (const p of 'ab') {
    goal(p, '2026-12-28', [0, 1, 2, 3, 4], [0, 1, 2, 3, 4]);
    goal(p, '2027-01-04', [0, 2, 4], [0, 2, 4]);
    goal(p, '2027-01-11', [0, 1, 2, 3], p === 'a' ? [0, 1, 2, 3] : [0]);
    goal(p, '2027-01-18', [0, 1, 2], [0, 1]);
  }
  return L;
}

test('each person has their own date', () => {
  const L = sample();
  assert.deepEqual([L.today('a'), L.today('b')], ['2027-01-19', '2027-01-20']);
});
test('streaks skip unplanned days, and today does not break them', () => {
  const L = sample();
  assert.equal(L.streak('a').cur, 14);
  assert.equal(L.streak('b').cur, 2);
  assert.deepEqual(L.duo(), { cur: 2, best: 9 });
  assert.equal(L.streak('a', 'dance').cur, 0);
});
test('punishments only for closed weeks under the pass mark, from January 4', () => {
  const L = sample();
  assert.equal(L.slacked('b', '2027-01-11'), true);
  assert.equal(L.slacked('a', '2027-01-11'), false);
  assert.equal(L.slacked('b', '2027-01-18'), false);
  assert.equal(L.slacked('b', '2026-12-28'), false);
});
test('a rest day protects the streak and is not counted', () => {
  const L = sample();
  L.S.days['b_2027-01-12'] = { rest: true };
  assert.equal(L.stat('b', '2027-01-12'), 'rest');
  assert.equal(L.score('b', '2027-01-11').plan, 3);
});
test('calendar link keeps the time zone and rolls past midnight', () => {
  const q = new URL(sample().gcal({ text: 'Gym & run', cat: 'move', days: [0, 2], week: '2027-01-04', time: '23:30' }, 'Asia/Kolkata')).searchParams;
  assert.equal(q.get('dates'), '20270104T233000/20270105T003000');
  assert.equal(q.get('ctz'), 'Asia/Kolkata');
  assert.equal(q.get('recur'), 'RRULE:FREQ=WEEKLY;WKST=MO;BYDAY=MO,WE;COUNT=2');
});
