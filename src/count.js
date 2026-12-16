// What people do with the model, for GoatCounter. No cookies and nothing personal: only the name of an action, once per visit.
// The counter itself is added when the site is published (.github/workflows/pages.yml). Without it, this does nothing.
const done = new Set(), line = []; let timer = 0, tries = 0
const send = () => { const c = window.goatcounter?.count, e = line.shift(); if (e) c({ path: 'submarine-' + e, title: 'Submarine: ' + e.replaceAll('-', ' '), event: true }) }
function next() { // the counter loads later than the page, and it must not get many events at once
  if (window.goatcounter?.count) send(); else if (++tries > 60) line.length = 0
  if (!line.length) { clearInterval(timer); timer = 0 }
}
export function count(name) { if (done.has(name)) return; done.add(name); line.push(name); timer ||= setInterval(next, 500) }
addEventListener('pagehide', () => { if (window.goatcounter?.count) while (line.length) send() })
let seconds = 0; const clock = setInterval(() => { if (document.hidden) return; seconds += 5; if (seconds === 30) count('stayed-30-seconds'); if (seconds === 120) { count('stayed-2-minutes'); clearInterval(clock) } }, 5000)
