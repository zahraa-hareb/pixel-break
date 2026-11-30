export const minute = 60000;
export const rewards = [
  { id: 'stand', title: 'Stand Up!', at: 30, length: 3, color: '#baf582', en: 'Stretch your legs for a little while.', ar: 'قوم افرد رجليك شوية.' },
  { id: 'tea', title: 'Tea Time', at: 60, length: 10, color: '#f9b872', en: 'You earned a glass of tea.', ar: 'كوباية شاي تظبط المزاج.' },
  { id: 'coffee', title: 'Coffee Run', at: 120, length: 20, color: '#d9a7ff', en: 'Time for a coffee run.', ar: 'يلا نجيب قهوة!' },
  { id: 'cart', title: 'Cart Unlocked', at: 240, length: 15, color: '#89dcec', en: 'Take a little window-shopping break.', ar: 'خد لفة في المحلات أونلاين.' },
];
export function fresh() {
  return { version: 1, focus: null, rest: null, days: {} };
}
export function dateKey(date) {
  return [date.getFullYear(), date.getMonth()+1, date.getDate()].map(n => String(n).padStart(2,'0')).join('-');
}
const time = value => Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
export function decode(raw) {
  try {
    const s = JSON.parse(raw);
    if (s?.version !== 1 || (s.focus !== null && !time(s.focus)) || !s.days || Array.isArray(s.days) ||
      typeof s.days !== 'object' || (s.rest !== null && (!s.rest || !time(s.rest.ends) ||
      !(s.rest.id === 'short' || rewards.some(r => r.id === s.rest.id)))) || (s.focus !== null && s.rest !== null)) return fresh();
    for (const [key, d] of Object.entries(s.days)) {
      if (!/^\d{4}-\d\d-\d\d$/.test(key) || !d || !time(d.ms) ||
        !Array.isArray(d.used) || !d.used.every(id => id === 'short' || rewards.some(r => r.id === id))) return fresh();
    }
    return s;
  } catch { return fresh(); }
}
const day = (s, key) => s.days[key] ??= { ms: 0, used: [] };
export function advance(s, now) {
  if (s.rest && now >= s.rest.ends) s.rest = null;
  if (s.focus === null || now <= s.focus) return s;
  let cursor = s.focus;
  while (cursor < now) {
    const date = new Date(cursor);
    const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate()+1).getTime();
    const end = Math.min(midnight, now);
    day(s, dateKey(date)).ms += end - cursor;
    cursor = end;
  }
  s.focus = now;
  return s;
}
export function act(s, now, action, id) {
  advance(s, now);
  if (action === 'toggle') {
    if (s.rest) s.rest = null;
    else s.focus = s.focus === null ? now : null;
  }
  if (action === 'break' && !s.rest) {
    const d = day(s, dateKey(new Date(now)));
    const reward = rewards.find(r => r.id === id);
    if (reward && d.ms >= reward.at * minute && !d.used.includes(id)) {
      d.used.push(id);
      s.focus = null;
      s.rest = { id, ends: now + reward.length * minute };
    }
  }
  return s;
}
export function streak(s, now) {
  const date = new Date(now);
  const qualifies = () => (s.days[dateKey(date)]?.ms ?? 0) >= 30 * minute;
  if (!qualifies()) date.setDate(date.getDate()-1);
  let count = 0;
  while (qualifies()) {
    count++;
    date.setDate(date.getDate()-1);
  }
  return count;
}

