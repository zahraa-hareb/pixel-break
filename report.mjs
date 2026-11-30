export function reportPage(days, source, now = new Date(), sessions = [], activity = {}) {
  const safeText = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const rows = Object.entries(days)
    .filter(([date]) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort(([a], [b]) => b.localeCompare(a));
  const total = rows.reduce((sum, [, day]) => sum + day.ms, 0);
  const breaks = rows.reduce((sum, [, day]) => sum + day.used.length, 0);
  const peak = Math.max(1, ...rows.map(([, d]) => d.ms));
  function duration(ms) {
    const seconds = Math.floor(ms / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    return hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
  }
  const sampled = new Map();
  for (const owner of [{ activity }, ...sessions]) {
    for (const [day, apps] of Object.entries(owner.activity ?? {})) {
      const totals = sampled.get(day) ?? new Map();
      sampled.set(day, totals);
      for (const [name, ms] of Object.entries(apps)) totals.set(name, (totals.get(name) ?? 0) + ms);
    }
  }
  function appName(key) { return key === 'idle' ? 'Idle' : safeText(key.slice(4)); }
  function appSummary(item) {
    const totals = new Map();
    for (const apps of Object.values(item.activity ?? {})) {
      for (const [key, value] of Object.entries(apps)) totals.set(key, (totals.get(key) ?? 0) + value);
    }
    return [...totals].sort((a,b) => b[1]-a[1]).map(([key, ms]) => `${appName(key)} · ${duration(ms)}`).join(', ');
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${source === 'desktop' ? '<meta http-equiv="refresh" content="15">' : ''}
<title>Focus report · Pixel Break</title><style>
*{box-sizing:border-box}body{margin:0;background:#17151e;color:#f6f2fa;font:1rem/1.5 system-ui,sans-serif}
main{max-width:56rem;margin:auto;padding:clamp(1rem,5vw,3rem)}header{color:#baf582;font:bold .9rem monospace;letter-spacing:.1em}
h1{font-size:clamp(2rem,6vw,3rem);margin:.8rem 0 0}p{color:#cec2da;margin:.35rem 0 1.5rem}
.stats{display:flex;gap:1rem;flex-wrap:wrap}.stats div{flex:1;padding:1rem;border:1px solid #524760;border-radius:.75rem}
strong{display:block;color:#baf582;font-size:1.5rem}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:.65rem .25rem;border-bottom:1px solid #453d50}
meter{display:block;width:90%;height:.7rem;accent-color:#baf582}time{white-space:nowrap}
@media print{body{background:white;color:black}header,p,strong{color:black}tr{break-inside:avoid}}
</style><main><header>PIXEL BREAK</header><h1>Focus report</h1>
<p>${source === 'desktop' ? 'Windows widget' : 'Browser timer'} · As of ${now.toLocaleString()}</p>
<section class="stats" aria-label="All-time totals"><div><strong>${duration(total)}</strong>Total focus</div><div><strong>${breaks}</strong>Breaks taken</div></section>
<h2>Daily history</h2><table><thead><tr><th>Date</th><th>Focused time</th><th>Breaks</th></tr></thead><tbody>
${rows.map(([date, day]) => `<tr><th scope="row"><time>${date}</time></th><td>${duration(day.ms)}<meter aria-label="Focus relative to your longest day" max="${peak}" value="${day.ms}"></meter></td><td>${day.used.length}</td></tr>`).join('')}
</tbody></table>${sessions.length ? `<h2>Timed sessions</h2><table><thead><tr><th>Task</th><th>Started</th><th>Focused time</th><th>Goal</th></tr></thead><tbody>
${sessions.slice().reverse().map(item => `<tr><th scope="row">${safeText(item.name)}<small style="display:block;font-weight:normal">${appSummary(item)}</small></th><td>${new Date(item.started).toLocaleString()}</td><td>${duration(item.duration - item.remaining)}</td><td>${duration(item.duration)}</td></tr>`).join('')}
</tbody></table>` : ''}${sampled.size ? `<h2>Activity during focus</h2><p>Estimated from five-second samples. Idle begins after two minutes without input and counts toward focus time.</p><table><thead><tr><th>Date</th><th>App or idle</th><th>Sampled time</th></tr></thead><tbody>
${[...sampled].sort(([a],[b]) => b.localeCompare(a)).flatMap(([day, apps]) => [...apps].sort((a,b) => b[1]-a[1]).map(([key, ms]) => `<tr><td>${safeText(day)}</td><th scope="row">${appName(key)}</th><td>${duration(ms)}</td></tr>`)).join('')}</tbody></table>` : ''}</main></html>`;
}

