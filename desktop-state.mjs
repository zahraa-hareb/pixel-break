import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fresh, decode, act, advance, dateKey, minute, rewards, streak } from './timer.mjs';

const dir = join(process.env.LOCALAPPDATA, 'PixelBreak');
mkdirSync(dir, { recursive: true });
const file = join(dir, 'desktop.json');
let state = fresh();
try { state = decode(readFileSync(file, 'utf8')); }
catch (err) { if (err.code !== 'ENOENT') throw err; }
for await (const line of createInterface({ input: process.stdin })) {
  const [action, id] = line.split(' ');
  const now = Date.now();
  const s = structuredClone(state);
  if (action === 'toggle' || action === 'break') act(s, now, action, id);
  else advance(s, now);
  if (action !== 'tick' || (state.rest && !s.rest)) {
    writeFileSync(file + '.tmp', JSON.stringify(s));
    renameSync(file + '.tmp', file);
    state = s;
  }
  const d = s.days[dateKey(new Date(now))] ?? { ms: 0, used: [] };
  const next = rewards.find(r => r.at * minute > d.ms);
  console.log(JSON.stringify({
    seconds: s.rest ? Math.ceil((s.rest.ends-now)/1000) : Math.floor(d.ms/1000),
    mode: s.rest ? 'Break' : s.focus !== null ? 'Focus' : 'Paused',
    next: next ? next.title + ' in ' + Math.ceil((next.at * minute-d.ms)/minute) + 'm' : 'All rewards unlocked',
    progress: next ? d.ms/(next.at * minute) : 1,
    streak: streak(s, now), available: rewards.filter(r => r.at * minute <= d.ms && !d.used.includes(r.id)),
  }));
}

