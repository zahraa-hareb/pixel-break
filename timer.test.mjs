import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, dateKey, decode, fresh, minute, streak } from './timer.mjs';

test('running focus survives reload, pauses and resumes without counting the pause', () => {
  const t = new Date(2026, 10, 30, 9).getTime();
  const s = decode(JSON.stringify(act(fresh(), t, 'toggle')));
  act(s, t + 10 * minute, 'toggle');
  act(s, t + 20 * minute, 'toggle');
  advance(s, t + 25 * minute);
  assert.equal(s.days[dateKey(new Date(t))].ms, 15 * minute);
});
test('a reward requires its threshold and can only be used once per day', () => {
  const t = new Date(2026, 10, 30, 9).getTime();
  const s = act(fresh(), t, 'toggle');
  act(s, t + 29 * minute, 'break', 'stand');
  assert.equal(s.rest, null);
  act(s, t + 30 * minute, 'break', 'stand');
  assert.equal(s.rest.ends, t + 33 * minute);
  act(s, t + 40 * minute, 'break', 'stand');
  assert.equal(s.rest, null);
  assert.equal(s.focus, null);
  assert.equal(s.days[dateKey(new Date(t))].ms, 30 * minute);
});
test('a single elapsed interval can make multiple rewards available', () => {
  const t = new Date(2026, 10, 30, 9).getTime();
  const earned = advance(act(fresh(), t, 'toggle'), t + 120 * minute);
  for (const id of ['stand', 'tea', 'coffee']) {
    assert.equal(act(structuredClone(earned), t + 120 * minute, 'break', id).rest.id, id);
  }
});
test('focus splits at midnight and streak retains yesterday until a day is missed', () => {
  const t = new Date(2026, 10, 30, 23, 30).getTime();
  const s = advance(act(fresh(), t, 'toggle'), t + 40 * minute);
  assert.equal(s.days['2026-11-30'].ms, 30 * minute);
  assert.equal(s.days['2026-12-01'].ms, 10 * minute);
  assert.equal(streak(s, t + 40 * minute), 1);
  assert.equal(streak(s, new Date(2026, 11, 2, 9).getTime()), 0);
});
test('invalid saves and backward clock jumps are safe', () => {
  assert.deepEqual(decode('{broken'), fresh());
  assert.deepEqual(decode('{"version":9}'), fresh());
  const s = act(fresh(), 1000, 'toggle');
  assert.deepEqual(advance(s, 1).days, {});
});

