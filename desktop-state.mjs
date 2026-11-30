import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { reportPage } from './report.mjs';
import { createInterface } from 'node:readline';
import { fresh, decode, act, advance, dateKey, minute, rewards, streak } from './timer.mjs';

const dir = join(process.env.LOCALAPPDATA, 'PixelBreak');
mkdirSync(dir, { recursive: true });
const file = join(dir, 'desktop.json');
const reportPath = join(dir, 'focus-report.html');
function saveReport(s, now) {
  const today = dateKey(new Date(now));
  const days = { [today]: { ms: 0, used: [] }, ...s.days };
  writeFileSync(reportPath + '.tmp', reportPage(days, 'desktop', new Date(now), s.sessions, s.activity));
  renameSync(reportPath + '.tmp', reportPath);
}
let state = fresh();
try { state = decode(readFileSync(file, 'utf8')); }
catch (err) { if (err.code !== 'ENOENT') throw err; }
for (const [index, entry] of (state.sessions ?? []).entries()) {
  entry.id ??= randomUUID();
  if (index < state.sessions.length - 1) entry.closed = true;
  if (!entry.byDay) {
    const startDay = dateKey(new Date(entry.started));
    const upperBound = state.sessions[index + 1]?.started ?? Date.now();
    entry.byDay = {};
    if (startDay === dateKey(new Date(upperBound))) {
      entry.byDay[startDay] = entry.duration - entry.remaining;
    } else entry.partialHistory = entry.duration !== entry.remaining;
  }
}
let lastSample = Date.now();
let lastSave = lastSample;
let pendingSamples = false;
for await (const line of createInterface({ input: process.stdin })) {
  const [action, id] = line.split(' ');
  const now = Date.now();
  const s = structuredClone(state);
  s.sessions ??= [];
  let session = s.sessions.at(-1);
  if (session && !session.closed && s.focus !== null && session.remaining > 0) {
    const elapsed = Math.min(session.remaining, Math.max(0, now - s.focus));
    const from = s.focus;
    advance(s, s.focus + elapsed);
    for (let cursor = from; cursor < from + elapsed;) {
      const midnight = new Date(cursor);
      midnight.setHours(24, 0, 0, 0);
      const end = Math.min(from + elapsed, midnight.getTime());
      const day = dateKey(new Date(cursor));
      session.byDay[day] = (session.byDay[day] ?? 0) + end - cursor;
      cursor = end;
    }
    session.remaining -= elapsed;
    if (!session.remaining) s.focus = null;
  } else advance(s, now);
  if (action === 'toggle' || action === 'break') {
    if (action === 'toggle' && session?.remaining === 0) session.closed = true;
    act(s, now, action, id);
  }
  if (action === 'session') {
    const minutes = Number(id);
    const name = line.split(' ').slice(2).join(' ').trim().slice(0, 80);
    if (Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440 && name) {
      if (session) session.closed = true;
      session = { id: randomUUID(), name, started: now, duration: minutes * minute, remaining: minutes * minute, byDay: {} };
      s.sessions.push(session);
      s.rest = null;
      s.focus = now;
    }
  }
  const today = dateKey(new Date(now));
  if (action === 'reward-choice') {
    const [, , rewardId, sessionId, shownDay] = line.split(' ');
    const completed = session && session.id === sessionId && !session.closed && session.remaining === 0;
    if (completed) session.celebrated = true;
    const day = s.days[today];
    const earned = shownDay === today && day && rewards.find(r => r.id === rewardId && day.ms >= r.at * minute && !day.used.includes(r.id));
    if (earned) {
      day.announced ??= [];
      for (const reward of rewards.filter(r => r.at <= earned.at)) {
        if (!day.announced.includes(reward.id)) day.announced.push(reward.id);
      }
    }
    if (id === 'break' && earned) act(s, now, 'break', rewardId);
    else if (id === 'break' && completed && !s.rest) {
      (s.days[today] ??= { ms: 0, used: [] }).used.push('short');
      s.rest = { id: 'short', ends: now + 3 * minute };
    } else if (id === 'continue' && !s.rest && s.focus === null) {
      if (session?.remaining === 0) session.closed = true;
      s.focus = now;
    }
  }
  if (action === 'tracking') s.tracking = id === 'on';
  if (['tracking', 'toggle', 'break', 'session', 'reset-today'].includes(action)) lastSample = now;
  if (action === 'sample') {
    const label = line.slice(7).trim();
    if (s.tracking && s.focus !== null && state.focus !== null &&
        (label === 'idle' || /^app:.{1,260}$/u.test(label))) {
      const midnight = new Date(now);
      midnight.setHours(0, 0, 0, 0);
      const elapsed = Math.max(0, now - Math.max(lastSample, now - 5000, state.focus, midnight.getTime()));
      const owner = session && !session.closed ? session : s;
      owner.activity ??= {};
      const bucket = owner.activity[today] ??= {};
      bucket[label] = (bucket[label] ?? 0) + elapsed;
    }
    lastSample = now;
  }
  if (action === 'list-sessions') {
    console.log(JSON.stringify(s.sessions.map(item => ({
      id: item.id, name: item.name, date: new Date(item.started).toLocaleString(),
      minutes: Number(((item.duration - item.remaining) / minute).toFixed(1)),
      partial: Boolean(item.partialHistory),
    })).reverse()));
    continue;
  }
  if (action === 'delete-session') {
    const index = s.sessions.findIndex(item => item.id === id);
    if (index >= 0) {
      const [removed] = s.sessions.splice(index, 1);
      for (const [day, ms] of Object.entries(removed.byDay)) {
        if (s.days[day]) s.days[day].ms = Math.max(0, s.days[day].ms - ms);
      }
      if (removed === session) {
        if (!removed.closed) s.focus = null;
        session = s.sessions.at(-1);
      }
    }
  }
  if (action === 'web-report') {
    try {
      saveReport(s, now);
      console.log(JSON.stringify({ path: reportPath }));
    } catch (error) { console.log(JSON.stringify({ error: error.message })); }
    continue;
  }
  if (action === 'reset-today') {
    s.focus = null;
    s.rest = null;
    s.sessions = s.sessions.filter(item => dateKey(new Date(item.started)) !== today);
    for (const item of s.sessions) delete item.byDay[today];
    for (const owner of [s, ...s.sessions]) {
      if (owner.activity) delete owner.activity[today];
    }
    session = undefined;
    if (s.sessions.length) s.sessions.at(-1).closed = true;
    s.days[today] = { ms: 0, used: [] };
  }
  if (action === 'report') {
    const days = { [today]: { ms: 0, used: [] }, ...s.days };
    const rows = Object.keys(days).sort().map(date => ({
      Date: date, FocusSeconds: Math.floor(days[date].ms / 1000),
      FocusMinutes: Number((days[date].ms / minute).toFixed(2)), BreaksTaken: days[date].used.length,
    }));
    console.log(JSON.stringify(rows));
    continue;
  }
  const finished = (state.rest && !s.rest) || (state.focus !== null && s.focus === null);
  if ((action !== 'tick' && action !== 'sample') || finished || (action === 'sample' && now - lastSave >= minute)) {
    writeFileSync(file + '.tmp', JSON.stringify(s));
    renameSync(file + '.tmp', file);
    state = s;
    lastSave = now;
    pendingSamples = false;
    if (action === 'reset-today' || action === 'delete-session') {
      try { saveReport(s, now); }
      catch { console.error('Could not refresh the report file. Reopen Report to retry.'); }
    }
  } else if (action === 'sample') {
    state = s;
    pendingSamples = true;
  }
  const d = s.days[dateKey(new Date(now))] ?? { ms: 0, used: [] };
  const next = rewards.find(r => r.at * minute > d.ms);
  const available = rewards.filter(r => r.at * minute <= d.ms && !d.used.includes(r.id));
  const complete = session && !session.closed && !session.celebrated && session.remaining === 0;
  const unlock = available.filter(r => !d.announced?.includes(r.id)).at(-1);
  const offer = unlock ?? (complete && available.at(-1));
  console.log(JSON.stringify({
    tracking: s.tracking === true,
    celebration: !s.rest && (complete || unlock) ? {
      day: today, sessionId: complete ? session.id : '-', sessionName: complete ? session.name : '',
      reward: offer || { id: 'short', title: 'Stretch break', length: 3, ar: 'برافو عليك! وقت استراحة صغيرة.' },
    } : null,
    focusSeconds: Math.floor(d.ms / 1000),
    sessionName: session && !session.closed ? session.name : '',
    seconds: s.rest ? Math.ceil((s.rest.ends-now)/1000) : session && !session.closed ?
      Math.ceil(session.remaining/1000) : Math.floor(d.ms/1000),
    mode: s.rest ? 'Break' : s.focus !== null ? 'Focus' : 'Paused',
    next: next ? next.title + ' in ' + Math.ceil((next.at * minute-d.ms)/minute) + 'm' : 'All rewards unlocked',
    progress: next ? d.ms/(next.at * minute) : 1,
    streak: streak(s, now), available,
  }));
}
if (pendingSamples) {
  writeFileSync(file + '.tmp', JSON.stringify(state));
  renameSync(file + '.tmp', file);
}

