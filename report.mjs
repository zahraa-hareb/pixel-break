import { dateKey } from './timer.mjs';

// This function is embedded in both the standalone desktop HTML and the browser report.
function displayReport(model) {
  const el = id => document.getElementById(id);
  const picker = el('date');
  const key = 'pixel-break-report-apps-v1';
  const selected = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved)) for (const app of saved) if (typeof app === 'string') selected.add(app);
  } catch { /* The report still works when browser storage is unavailable. */ }
  function duration(ms) {
    const seconds = Math.floor(ms / 1000);
    const h = Math.floor(seconds / 3600);
    const m = Math.floor(seconds / 60) % 60;
    return [h && h + 'h', m && m + 'm', (seconds % 60 || (!h && !m)) && seconds % 60 + 's'].filter(Boolean).join(' ');
  }
  function row(parent, values) {
    const tr = parent.insertRow();
    for (const value of values) tr.insertCell().textContent = value;
  }
  const appName = id => id === 'idle' ? 'Idle' : id.slice(4);
  const options = new Set(Object.values(model.activity).flatMap(Object.keys).filter(id => id.startsWith('app:')));
  for (const id of selected) options.add(id);
  for (const id of [...options].sort()) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = selected.has(id);
    box.addEventListener('change', () => {
      if (box.checked) selected.add(id); else selected.delete(id);
      try { localStorage.setItem(key, JSON.stringify([...selected])); }
      catch { el('save-note').textContent = 'Your browser could not save these choices. They apply to this report tab.'; }
      render();
    });
    label.append(box, ' ' + appName(id));
    el('choices').append(label);
  }
  function render() {
    const date = picker.value;
    const day = model.days[date];
    const apps = model.activity[date] ?? {};
    el('focus').textContent = duration(day?.ms ?? 0);
    el('breaks').textContent = day?.used.length ?? 0;
    el('selected-total').textContent = duration([...selected].reduce((sum, id) => sum + (apps[id] ?? 0), 0));
    el('sessions').replaceChildren();
    for (const session of model.sessions) {
      if (session.startDay !== date && !(session.byDay?.[date] > 0)) continue;
      const ms = session.byDay?.[date] ?? (session.byDay ? 0 : session.duration - session.remaining);
      const appTimes = Object.entries(session.activity?.[date] ?? {}).sort((a,b) => b[1]-a[1])
        .map(([id, time]) => appName(id) + ' · ' + duration(time)).join(', ');
      row(el('sessions'), [session.name, new Date(session.started).toLocaleString(), duration(ms), duration(session.duration), appTimes]);
    }
    el('no-sessions').hidden = Boolean(el('sessions').rows.length);
    el('session-total').textContent = duration(model.dailySessions[date]?.ms ?? 0);
    const count = el('sessions').rows.length;
    el('session-caption').textContent = 'Across ' + count + (count === 1 ? ' timed session' : ' timed sessions') + ' on ' + date;
    el('apps').replaceChildren();
    for (const [id, ms] of Object.entries(apps).sort((a,b) => b[1] - a[1])) row(el('apps'), [appName(id), duration(ms)]);
    el('no-activity').hidden = Boolean(el('apps').rows.length);
    el('no-day').hidden = Boolean(day?.ms || day?.used.length);
  }
  function restoreDate() {
    const hash = location.hash.slice(1);
    picker.value = /^\d{4}-\d{2}-\d{2}$/.test(hash) ? hash : '';
    if (!picker.value) picker.value = model.today();
    render();
  }
  picker.addEventListener('change', () => {
    if (!picker.value) picker.value = model.today();
    location.hash = picker.value;
    render();
  });
  window.addEventListener('hashchange', restoreDate);
  for (const [day, summary] of Object.entries(model.dailySessions).sort(([a],[b]) => b.localeCompare(a))) {
    row(el('session-history'), [day, summary.count, duration(summary.ms)]);
  }
  restoreDate();
}

export function reportPage(days, source, now = new Date(), sessions = [], activity = {}) {
  const desktop = source === 'desktop';
  const totals = {};
  for (const owner of [{ activity }, ...sessions]) {
    for (const [date, apps] of Object.entries(owner.activity ?? {})) {
      const day = totals[date] ??= {};
      for (const [id, ms] of Object.entries(apps)) day[id] = (day[id] ?? 0) + ms;
    }
  }
  const model = {
    days, activity: totals,
    sessions: sessions.slice().reverse().map(({name, started, byDay, duration, remaining, activity}) => ({
      name, started, startDay: dateKey(new Date(started)), byDay, duration, remaining, activity,
    })),
  };
  model.dailySessions = {};
  for (const item of model.sessions) {
    const allocations = item.byDay ?? { [item.startDay]: item.duration - item.remaining };
    for (const [date, ms] of Object.entries({ [item.startDay]: 0, ...allocations })) {
      if (!ms && date !== item.startDay) continue;
      const day = model.dailySessions[date] ??= { count: 0, ms: 0 };
      day.count++;
      day.ms += ms;
    }
  }
  const json = JSON.stringify(model).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${desktop ? '<meta http-equiv="refresh" content="15">' : ''}
<title>Focus report · Pixel Break</title><style>
*{box-sizing:border-box}body{color-scheme:dark;margin:0;background:#17151e;color:#f6f2fa;font:1rem/1.5 system-ui,sans-serif}
main{max-width:56rem;margin:auto;padding:clamp(1rem,5vw,3rem)}header{color:#baf582;font:bold .9rem monospace;letter-spacing:.1em}
h1{font-size:clamp(2rem,6vw,3rem);margin:.8rem 0 0}p{color:#cec2da}.stats,#choices{display:flex;gap:.75rem;flex-wrap:wrap}.stats>div,fieldset{padding:1rem;border:1px solid #524760;border-radius:.75rem}
.stats>div{flex:1}strong{display:block;color:#baf582;font-size:1.5rem}fieldset{margin:1rem 0}input{font:inherit;accent-color:#baf582}input[type=date]{padding:.4rem;margin:0 0 1rem .5rem}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:.65rem .25rem;border-bottom:1px solid #453d50}
@media print{body{background:white;color:black}header,p,strong{color:black}tr{break-inside:avoid}}
</style><main><header>PIXEL BREAK</header><h1>Focus report</h1><p>${desktop ? 'Windows widget' : 'Browser timer'} · As of ${now.toLocaleString()}</p>
<label>Report date <input id="date" type="date"></label>
<section class="stats"><div><strong id="focus"></strong>Focused time</div><div><strong id="breaks"></strong>Breaks taken</div>
${desktop ? '<div><strong id="selected-total"></strong>Time in selected apps</div>' : '<span id="selected-total" hidden></span>'}</section>
<p id="no-day" hidden>No focus recorded for this date.</p>
<section ${desktop ? '' : 'hidden'}><fieldset><legend>Apps to include in the total</legend><div id="choices"></div>
<p id="save-note">${Object.keys(totals).some(date => Object.keys(totals[date]).some(id => id.startsWith('app:'))) ? 'Your choices are saved in this browser.' : 'Enable app tracking in the widget during focus to record app usage.'}</p></fieldset>
<h2>Timed sessions</h2><p><strong id="session-total"></strong><span id="session-caption"></span></p>
<table><thead><tr><th>Task</th><th>Started</th><th>Focus on this date</th><th>Goal</th><th>Activity</th></tr></thead><tbody id="sessions"></tbody></table><p id="no-sessions">No sessions for this date.</p>
<details><summary>Compare session totals by date</summary><table><thead><tr><th>Date</th><th>Sessions</th><th>Timed focus</th></tr></thead><tbody id="session-history"></tbody></table></details>
<h2>Activity during focus</h2><table><thead><tr><th>App or idle</th><th>Sampled time</th></tr></thead><tbody id="apps"></tbody></table><p id="no-activity">No activity samples for this date.</p></section>
</main><script>const model=${json};model.today=()=> (${dateKey.toString()})(new Date());(${displayReport.toString()})(model);</script></html>`;
}

