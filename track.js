// Jurnal de evenimente pentru prototip.
// Acum: se salvează în browser (localStorage) și se transmite live între tab-urile aceluiași dispozitiv.
// În producție: aceeași funcție trimite evenimentul către serverul platformei.
(function () {
  const KEY = 'xp-events-v1'
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('xp-live') : null
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }
  const write = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a.slice(-500))) } catch {} }
  const params = new URLSearchParams(location.search)
  const channel = params.get('c') || (params.get('gift') ? 'cadou' : params.get('event') ? 'eveniment' : 'raft')

  window.XP = {
    channel,
    track(type, data = {}) {
      const e = { type, channel, t: Date.now(), ...data }
      const all = read(); all.push(e); write(all)
      if (bc) bc.postMessage(e)
      return e
    },
    all: read,
    clear() { write([]) },
    onLive(fn) {
      if (bc) bc.onmessage = (m) => fn(m.data)
      else addEventListener('storage', (ev) => { if (ev.key === KEY) { const a = read(); if (a.length) fn(a[a.length - 1]) } })
    },
  }
})()
