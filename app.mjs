import { act, advance, dateKey, decode, fresh, minute, rewards, streak } from './timer.mjs';
import { draw } from './art.mjs';

const $ = id => document.getElementById(id);
const key = 'pixel-break-v1';
const dialog = $('reward-dialog');
const queue = [];
let memory = fresh();
let localOnly = false;
let current;
let previous;
let displayDay;
const announced = new Set();

function read() {
  if (localOnly) return structuredClone(memory);
  try { return decode(localStorage.getItem(key)); }
  catch { localOnly = true; return structuredClone(memory); }
}
function write(state) {
  memory = state;
  if (localOnly) return;
  try { localStorage.setItem(key, JSON.stringify(state)); }
  catch { localOnly = true; }
}
const locks = navigator.locks;
async function update(action, id) {
  if (!locks) return;
  try {
    await locks.request(key, () => {
      const now = Date.now();
      const state = read();
      advance(state, now);
      const matchesTimer = (action === 'start' && state.focus === null && !state.rest) ||
        (action === 'pause' && state.focus !== null) ||
        (action === 'end' && Boolean(state.rest));
      if (action === 'break' || matchesTimer) {
        act(state, now, matchesTimer ? 'toggle' : action, id);
      }
      write(state);
    });
    render();
  } catch {
    $('status').textContent = 'Could not update the timer. Try reloading this page.';
  }
}

function clock(ms, remaining = false) {
  const seconds = (remaining ? Math.ceil : Math.floor)(Math.max(0, ms) / 1000);
  const pad = value => String(value).padStart(2, '0');
  return [Math.floor(seconds / 3600), pad(Math.floor(seconds / 60) % 60), pad(seconds % 60)].join(':');
}
function notify(title, body) {
  $('status').textContent = title + ' ' + body;
  if (globalThis.Notification?.permission === 'granted' && document.hidden) {
    try { new Notification(title, { body, tag: title }); } catch { /* In-app status remains available. */ }
  }
}
function showNext() {
  if (dialog.open || !queue.length || document.hidden) return;
  const reward = queue.shift();
  const button = cards.get(reward.id).take;
  if (!button.hidden && !button.disabled) openReward(reward, false, $('toggle'));
}
function openReward(reward, preview, opener) {
  let acknowledged = false;
  current = opener;
  $('dialog-label').textContent = preview ? 'PREVIEW ONLY' : 'BREAK UNLOCKED';
  $('dialog-title').textContent = reward.title;
  $('english').textContent = reward.en;
  $('arabic').textContent = reward.ar;
  $('later').hidden = preview;
  $('nice').textContent = 'NICE';
  draw($('reward-art'), reward.id);
  $('nice').onclick = async () => {
    if (!preview && !acknowledged) {
      acknowledged = true;
      $('nice').textContent = 'Start break';
      return;
    }
    if (!preview) await update('break', reward.id);
    dialog.close();
  };
  dialog.showModal();
  $('nice').focus();
}
const cards = new Map(rewards.map(reward => {
  const card = document.createElement('article');
  card.className = 'card';
  card.style.setProperty('--accent', reward.color);
  card.innerHTML = `<div class="card-top"><canvas width="32" height="32" aria-hidden="true"></canvas>
      <div><h3>${reward.title}</h3><p class="meta">${reward.at} min focus · ${reward.length} min break</p></div></div>
    <progress aria-label="${reward.title} progress" max="${reward.at * minute}"></progress>
    <div class="card-bottom"><span class="meta"></span><button class="take primary" hidden>Take break</button>
    <button class="preview" aria-label="Preview ${reward.title}">Preview</button></div>`;
  $('cards').append(card);
  draw(card.querySelector('canvas'), reward.id);
  const take = card.querySelector('.take');
  const preview = card.querySelector('.preview');
  preview.onclick = () => openReward(reward, true, preview);
  take.onclick = () => openReward(reward, false, take);
  return [reward.id, { take, progress: card.querySelector('progress'), status: card.querySelector('.card-bottom span') }];
}));

function render() {
  const now = Date.now();
  const state = advance(read(), now);
  const date = new Date(now);
  const today = dateKey(date);
  const { ms = 0, used = [] } = state.days[today] ?? {};
  const next = rewards.find(r => ms < r.at * minute);
  if (displayDay !== today) { announced.clear(); queue.length = 0; }
  for (const reward of rewards) {
    const { take, progress, status } = cards.get(reward.id);
    const active = state.rest?.id === reward.id;
    const spent = used.includes(reward.id);
    const earned = ms >= reward.at * minute;
    progress.value = Math.min(ms, reward.at * minute);
    status.textContent = active ? 'In progress' : spent ? 'Used' : earned ? 'Available' : 'Locked';
    take.hidden = !earned || spent;
    take.disabled = !locks || Boolean(state.rest);
    if (earned && !announced.has(reward.id)) {
      announced.add(reward.id);
      if (previous?.focus !== null && previous && !spent) {
        queue.push(reward);
        notify(reward.title, 'Your break is ready.');
      }
    }
  }
  if (previous?.rest && !state.rest && previous.rest.ends <= now) {
    notify('Break complete.', 'Resume focus whenever you’re ready.');
  }
  $('mode').textContent = state.rest ? 'ON A BREAK' : state.focus !== null ? 'FOCUSING' : ms ? 'FOCUS PAUSED' : 'READY TO FOCUS';
  const formatted = clock(state.rest ? state.rest.ends - now : ms, Boolean(state.rest));
  if ($('clock').textContent !== formatted) $('clock').textContent = formatted;
  $('next').textContent = state.rest ? rewards.find(r => r.id === state.rest.id).title : next ?
    `${clock(next.at * minute - ms, true)} to ${next.title}` : 'All rewards unlocked today';
  $('toggle').textContent = state.rest ? 'End break' : state.focus !== null ? 'Pause focus' :
    ms ? 'Resume focus' : 'Start focus';
  $('toggle').disabled = !locks;
  $('date').textContent = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();
  const minutes = Math.floor(ms / minute);
  $('worked').textContent = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
  const days = streak(state, now);
  $('streak').textContent = `${days} ${days === 1 ? 'day' : 'days'}`;
  $('goal').textContent = minutes >= 30 ? 'Daily focus goal met.' : days ?
    `${30 - minutes} min of focus to extend your streak.` : 'Work 30 min a day to start a streak.';
  if (!locks) $('status').textContent = 'Open this app on localhost in a browser that supports Web Locks to use the timer.';
  else if (localOnly) $('status').textContent = 'Browser storage is unavailable. Timer progress lasts until you close or reload this tab.';
  displayDay = today;
  previous = state;
  showNext();
}

draw($('mascot'), 'stand');
$('report').onclick = async () => {
  const tab = window.open('about:blank', '_blank');
  if (!tab) { $('status').textContent = 'Allow pop-ups for this timer to open the report.'; return; }
  tab.opener = null;
  try {
    const { reportPage } = await import('./report.mjs');
    const now = new Date();
    const state = advance(read(), now.getTime());
    const days = { [dateKey(now)]: { ms: 0, used: [] }, ...state.days };
    tab.document.open();
    tab.document.write(reportPage(days, 'browser', now));
    tab.document.close();
  } catch {
    tab.close();
    $('status').textContent = 'Could not open the report. Restart the local server and try again.';
  }
};
$('toggle').onclick = () => update(previous.rest ? 'end' : previous.focus === null ? 'start' : 'pause');
$('compact').onclick = () => {
  const hidden = $('details').hidden = !$('details').hidden;
  $('compact').setAttribute('aria-pressed', String(hidden));
  $('compact').textContent = hidden ? 'Show Today' : 'Compact view';
};
$('later').onclick = () => dialog.close();
dialog.addEventListener('close', () => {
  if (current?.isConnected && !current.hidden && !current.disabled) current.focus();
  else $('toggle').focus();
  current = null;
});
const reminders = $('notifications');
function syncPermission() {
  const permission = globalThis.Notification?.permission;
  reminders.disabled = !permission || permission !== 'default';
  reminders.textContent = {
    default: 'Enable reminders', granted: 'Reminders enabled', denied: 'Reminders blocked'
  }[permission] ?? 'Reminders unavailable';
}
reminders.onclick = async () => {
  try { await Notification.requestPermission(); } catch { notify('Reminders unavailable.', 'In-app reminders are still active.'); }
  syncPermission();
};
syncPermission();
window.addEventListener('storage', event => { if (event.key === key || event.key === null) render(); });
document.addEventListener('visibilitychange', render);
render();
if (previous.focus !== null) $('status').textContent = 'Focus recovered. Time left running was included.';
setInterval(render, 500);

