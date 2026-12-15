// Motorul comun pentru etichetele vii: poartă 18+, scanare (MindAR) sau previzualizare 3D,
// animația etichetei, narațiunea cu subtitrare și cardul final. Fiecare sticlă vine cu propriul build().
const $ = (id) => document.getElementById(id)
const show = (id) => { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id) }

export function runExperience(o) {
  const track = (t, d) => { try { window.XP && XP.track(t, { product: o.id, ...d }) } catch {} }
  let started = false, muted = false, voice = null, lineIdx = -1, timer = null, finished = false
  const narr = new Audio(); let hasAudio = !!o.audioBase
  // Vocea dintr-un singur fișier merge prin Web Audio: contextul e deblocat la apăsare,
  // apoi poate porni oricând (iOS nu mai cere o nouă atingere, nici în Low Power Mode).
  const WA = { ctx: null, buf: null, src: null, gain: null, start: 0, playing: false, data: null }
  if (o.audio) WA.data = fetch(o.audio).then((r) => r.arrayBuffer()).catch(() => null)
  window.__xpNarr = o.audio
    ? { get currentTime() { return WA.playing ? WA.ctx.currentTime - WA.start : 0 }, get paused() { return !WA.playing } }
    : narr
  // clipurile se creează din start și se „deblochează” în chiar momentul apăsării (cerință iOS)
  window.__xpVideos = window.__xpVideos || {}
  for (const src of o.videos || []) {
    const v = document.createElement('video')
    v.muted = true; v.setAttribute('muted', ''); v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '')
    v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = src
    try { v.load() } catch {}
    window.__xpVideos[src] = v // rămâne în afara paginii: iOS oprește clipurile ascunse din pagină
  }
  if (new URLSearchParams(location.search).has('debug')) {
    const d = document.createElement('pre'); d.style.cssText = 'position:fixed;top:8px;left:8px;z-index:99;background:rgba(0,0,0,.75);color:#0f0;font:11px monospace;padding:6px;border-radius:6px;pointer-events:none'
    document.body.appendChild(d)
    setInterval(() => {
      const n = window.__xpNarr, vs = Object.entries(window.__xpVideos || {})
      d.textContent = `voce: ${n ? n.currentTime.toFixed(1) + (n.paused ? ' oprit' : ' merge') : '-'}\n` + vs.map(([k, v]) => `${k.split('/').pop()}: ready ${v.readyState} ${v.paused ? 'oprit' : 'merge'} t ${v.currentTime.toFixed(1)} err ${v.error ? v.error.code : '-'}`).join('\n')
    }, 400)
  }
  // clipurile pornesc chiar la apăsare și rămân pornite (invizibile) până e nevoie de ele
  const primeVideos = () => { for (const v of Object.values(window.__xpVideos)) { v.loop = true; v.play().catch(() => {}) } }

  const pickVoice = () => {
    const vs = window.speechSynthesis?.getVoices?.() || []
    voice = vs.find((v) => /^ro/i.test(v.lang)) || null
  }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice }
  const unlock = () => {
    primeVideos()
    if (o.audio) {
      try {
        WA.ctx = WA.ctx || new (window.AudioContext || window.webkitAudioContext)()
        WA.ctx.resume()
        const b = WA.ctx.createBuffer(1, 1, 22050), s0 = WA.ctx.createBufferSource(); s0.buffer = b; s0.connect(WA.ctx.destination); s0.start(0)
        WA.gain = WA.gain || WA.ctx.createGain(); WA.gain.connect(WA.ctx.destination)
      } catch {}
    }
    else narr.play().catch(() => {})
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u) } catch {} }
  const stopVoice = () => { clearTimeout(timer); narr.onended = null; narr.pause(); try { speechSynthesis.cancel() } catch {} }

  function say(i) {
    stopVoice()
    if (i >= o.lines.length) return finish()
    lineIdx = i
    const cap = $('cap'); cap.style.opacity = 0
    setTimeout(() => { cap.textContent = o.lines[i]; cap.style.opacity = 1 }, 200)
    const text = o.lines[i], est = Math.max(3800, text.length * 70)
    const next = () => { timer = setTimeout(() => say(i + 1), 700) }
    if (muted) { timer = setTimeout(() => say(i + 1), est); return }
    if (hasAudio) {
      narr.src = `${o.audioBase}${i + 1}.mp3`
      narr.play().then(() => { narr.onended = next }).catch(() => { hasAudio = false; say(i) })
      return
    }
    if (voice) {
      const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang
      u.rate = o.rate || .9; u.pitch = o.pitch || 1
      u.onend = () => { if (lineIdx === i) next() }
      speechSynthesis.speak(u)
      timer = setTimeout(() => { if (lineIdx === i) say(i + 1) }, est + 4000)
      return
    }
    timer = setTimeout(() => say(i + 1), est)
  }
  let capTimer = null
  function captions(getT) {
    const cap = $('cap'); let cur = -1
    clearInterval(capTimer)
    capTimer = setInterval(() => {
      const ct = getT(); let i = 0
      for (let k = 0; k < o.cues.length; k++) if (ct >= o.cues[k]) i = k
      if (i !== cur) { cur = i; lineIdx = i; cap.style.opacity = 0; setTimeout(() => { cap.textContent = o.lines[i]; cap.style.opacity = 1 }, 200) }
    }, 120)
  }
  async function playTrack() {
    try { if (WA.src) { WA.src.onended = null; WA.src.stop() } } catch {}
    WA.playing = false
    try {
      if (!WA.ctx) throw new Error('no ctx')
      if (!WA.buf) { const d = await WA.data; WA.buf = await WA.ctx.decodeAudioData(d.slice(0)) }
      await WA.ctx.resume()
      const src = WA.ctx.createBufferSource(); src.buffer = WA.buf
      WA.gain.gain.value = muted ? 0 : 1; src.connect(WA.gain)
      WA.start = WA.ctx.currentTime; src.start(0); WA.src = src; WA.playing = true
      captions(() => WA.ctx.currentTime - WA.start)
      src.onended = () => { WA.playing = false; clearInterval(capTimer); setTimeout(finish, o.endDelay ?? 600) }
    } catch (e) { // fără sunet: doar subtitrare, pe aceleași repere
      const t1 = performance.now(); captions(() => (performance.now() - t1) / 1000)
      setTimeout(() => { clearInterval(capTimer); finish() }, (o.duration || 30) * 1000 + (o.endDelay ?? 600))
    }
  }
  let S = null // scena curentă (pentru modul cu atingere)
  function showTap() { const b = $('tap'); if (!b) return; b.classList.remove('hidden') }
  function tapStart() {
    const b = $('tap'); if (b) b.classList.add('hidden')
    $('hud').classList.remove('hidden'); finished = false; $('end').classList.add('hidden')
    if (!started) { started = true; track('story_start') }
    S.setMuted(muted)
    S.start().catch(() => {})
    S.onEnded(() => setTimeout(finish, o.endDelay ?? 600))
    captions(() => S.time())
  }
  function begin() {
    if (S && S.tap) { showTap(); return }
    if (started) return
    started = true; track('story_start')
    $('hud').classList.remove('hidden')
    setTimeout(() => (o.audio ? playTrack() : say(0)), o.voiceDelay ?? 1200)
  }
  function finish() {
    if (finished) return
    finished = true; if (!o.audio) stopVoice(); track('story_end')
    setTimeout(() => { $('end').classList.remove('hidden'); $('cap').style.opacity = 0 }, 900)
  }

  $('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? 'Sunet: oprit' : 'Sunet: pornit'; if (S && S.tap) S.setMuted(muted); else if (o.audio) { if (WA.gain) WA.gain.gain.value = muted ? 0 : 1 } else if (started && !finished) say(lineIdx) }
  $('replay').onclick = () => { if (S && S.tap) { tapStart(); return } finished = false; $('end').classList.add('hidden'); t0 = performance.now(); if (o.audio) { try { if (WA.src) { WA.src.onended = null; WA.src.stop() } } catch {} ; WA.playing = false; setTimeout(playTrack, o.voiceDelay ?? 1200) } else say(0) }
  $('share').onclick = async () => { track('share'); try { await navigator.clipboard.writeText(location.href.split('#')[0]); $('share').textContent = 'Link copiat ✓' } catch {} }
  if ($('shop')) $('shop').onclick = () => track('shop')
  if ($('tap')) $('tap').onclick = () => tapStart()

  // poarta 18+
  let ok = false; try { ok = sessionStorage.getItem('xp-18') === '1' } catch {}
  $('yes').onclick = () => { try { sessionStorage.setItem('xp-18', '1') } catch {} ; show('start') }
  show(ok ? 'start' : 'gate')

  let t0 = null
  async function loadScene() {
    const THREE = await import('three')
    const scene3 = await o.build(THREE)
    S = scene3
    return { THREE, s: scene3 }
  }

  // previzualizare fără cameră
  $('preview').onclick = async () => {
    unlock()
    const b = $('preview'); b.disabled = true; b.textContent = 'Se încarcă eticheta…'
    try {
      const { THREE, s } = await loadScene()
      const host = $('ar'), W = innerWidth, H = innerHeight
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(W, H); host.appendChild(r.domElement)
      const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, W / H, .01, 10)
      const tn = 2 * Math.tan((35 * Math.PI / 180) / 2)
      cam.position.set(0, -s.aspect * .08, Math.max(s.aspect * 1.25 / tn, 1.12 / (tn * (W / H))))
      scene.add(s.group)
      show('none'); t0 = performance.now(); begin()
      r.setAnimationLoop(() => {
        const t = (performance.now() - t0) / 1000
        s.group.rotation.y = Math.sin(t * .5) * .16; s.group.rotation.x = Math.sin(t * .37) * .05
        s.update(t); r.render(scene, cam)
      })
    } catch (e) { console.error(e); b.textContent = 'Nu am putut încărca eticheta' }
  }

  // scanare cu camera
  $('scan').onclick = async () => {
    unlock()
    const note = $('scanNote')
    if (!navigator.mediaDevices?.getUserMedia) { note.textContent = 'Camera nu e disponibilă aici. Deschide linkul în Safari sau Chrome.'; return }
    note.textContent = 'Pornesc camera…'
    try {
      const { THREE, s } = await loadScene()
      const { MindARThree } = await import('mindar-image-three')
      const mind = new MindARThree({ container: $('ar'), imageTargetSrc: o.targets, uiScanning: 'no', uiLoading: 'no', filterMinCF: 0.0001, filterBeta: 0.001 })
      const anchor = mind.addAnchor(0)
      if (o.anchorOffset) s.group.position.set(o.anchorOffset[0], o.anchorOffset[1], 0)
      anchor.group.add(s.group)
      anchor.onTargetFound = () => {
        $('scanning').classList.add('hidden')
        if (t0 === null) { t0 = performance.now(); track('scan'); begin() }
        else if (s.tap && !s.playing() && !finished) showTap()
      }
      await mind.start()
      if (s.attachCamera) s.attachCamera(mind)
      mind.renderer.setAnimationLoop(() => {
        if (t0 !== null) s.update((performance.now() - t0) / 1000)
        mind.renderer.render(mind.scene, mind.camera)
      })
      show('scanning')
    } catch (e) {
      console.error(e)
      note.textContent = 'Nu am putut porni camera. Permite accesul sau ascultă povestea fără cameră.'
    }
  }
}

// Material comun: textură + efecte (opacitate, baleiaj de lumină, strălucire, undă, deplasare de nuanță)
export function fxMaterial(THREE, tex, extra = '') {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { map: { value: tex }, uOp: { value: 0 }, uSweep: { value: -1 }, uGlow: { value: 0 }, uT: { value: 0 }, uWave: { value: 0 }, uHue: { value: 0 }, uWarm: { value: 0 }, uBand: { value: 0 }, uRev: { value: 9 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
uniform sampler2D map; uniform float uOp, uSweep, uGlow, uT, uWave, uHue, uWarm, uBand, uRev; varying vec2 vUv;
vec3 hue(vec3 c, float a){ const vec3 k = vec3(.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca); }
void main(){
  vec2 uv = vUv;
  float live = step(uBand, uv.y);
  uv.x += live * uWave * (sin(uv.y * 14. + uT * 2.6) * .012 + sin(uv.y * 37. - uT * 4.1) * .004);
  vec4 c = texture2D(map, uv);
  c.rgb = mix(c.rgb, hue(c.rgb, uHue * 6.2832 * (.5 + .5 * sin(uv.x * 6.2832 - uT * 1.7))), live * step(.001, abs(uHue)));
  float l = dot(c.rgb, vec3(.299, .587, .114));
  float band = exp(-pow(((vUv.x * .8 + vUv.y * .6) - uSweep) * 7.0, 2.0));
  c.rgb += vec3(1., .9, .65) * (band * smoothstep(.2, .7, l) * 1.0 + uGlow * l * .8);
  float flick = .5 + .5 * sin(uT * 7.3) * sin(uT * 3.1 + 1.3);
  float d = distance(vUv, vec2(.55, .72));
  c.rgb *= 1. + uWarm * (.10 + .06 * flick) * (1. - smoothstep(.0, .75, d));
  c.rgb = mix(c.rgb, c.rgb * vec3(1.06, .97, .86), uWarm * .5);
  ${extra}
  gl_FragColor = vec4(c.rgb, c.a * uOp);
}`,
  })
}

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const ease = (p) => p * p * (3 - 2 * p)
export const bump = (t, s, d) => Math.sin(Math.PI * clamp((t - s) / d))
