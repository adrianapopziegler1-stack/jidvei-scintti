// Castel Jidvei Muscat Ottonel — eticheta vie pe sticlă (țintă cilindrică, 8th Wall open source).
// Eticheta virtuală e înfășurată exact peste cea reală și reluminată din cameră.
// Se mișcă doar desenul: ceața, apa, păsările, lumina pe castel și sclipirea aurului.
(() => {
  const $ = (id) => document.getElementById(id)
  const Q = new URLSearchParams(location.search)
  const DEBUG = Q.has('debug'), MODE = +(Q.get('mode') || 0) // mode 1: eticheta mereu, 2: arată camera eșantionată
  const BASE = 'castel/'
  const ARC_OFF = Q.has('ao') ? +Q.get('ao') : Math.PI
  const LINES = ['Cetatea de Baltă, pe Târnave. Dimineața, ceața se ridică de pe apă.', 'Muscat Ottonel, demidulce. Private Reserve.']
  const CUES = [0.6, 7.6]
  const DUR = 12
  const track = (e, d) => { try { window.XPTrack && XPTrack('castel-3d', e, d) } catch {} }
  const show = (id) => ['gate', 'start', 'scanning'].forEach((s) => $(s).classList.toggle('hidden', s !== id))
  let dbgEl = null
  const dbg = (o) => { if (!DEBUG) return; if (!dbgEl) { dbgEl = document.createElement('div'); dbgEl.id = 'dbg'; document.body.appendChild(dbgEl) } dbgEl.textContent = Object.entries(o).map(([k, v]) => k + ': ' + v).join('\n') }

  // poarta 18+
  let ok = false; try { ok = sessionStorage.getItem('xp-18') === '1' } catch {}
  $('yes').onclick = () => { try { sessionStorage.setItem('xp-18', '1') } catch {} ; show('start') }
  show(ok ? 'start' : 'gate')

  // ceasul animației și sunetul ambiental (vânt, păsări, un clinchet), generat în browser
  let t0 = 0, actx = null, master = null
  const clock = () => started ? (performance.now() - t0) / 1000 : 0
  function sound() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)()
      actx.resume()
      const now = actx.currentTime
      master = actx.createGain(); master.gain.setValueAtTime(0, now); master.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 1.2)
      master.gain.setValueAtTime(muted ? 0 : 1, now + DUR - 1.6); master.gain.linearRampToValueAtTime(0, now + DUR); master.connect(actx.destination)
      const len = actx.sampleRate * 2, buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0)
      let l = 0; for (let i = 0; i < len; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5 }
      const n = actx.createBufferSource(); n.buffer = buf; n.loop = true
      const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = .6
      const wg = actx.createGain(); wg.gain.value = .22
      const lfo = actx.createOscillator(), lg = actx.createGain(); lfo.frequency.value = .17; lg.gain.value = .12; lfo.connect(lg); lg.connect(wg.gain); lfo.start(now)
      n.connect(bp); bp.connect(wg); wg.connect(master); n.start(now); n.stop(now + DUR + .2); lfo.stop(now + DUR + .2)
      const chirp = (at, f) => { for (let k = 0; k < 3; k++) { const o = actx.createOscillator(), g = actx.createGain(), s0 = now + at + k * .13
        o.type = 'sine'; o.frequency.setValueAtTime(f, s0); o.frequency.exponentialRampToValueAtTime(f * 1.45, s0 + .07)
        g.gain.setValueAtTime(0, s0); g.gain.linearRampToValueAtTime(.05, s0 + .01); g.gain.exponentialRampToValueAtTime(.0008, s0 + .09)
        o.connect(g); g.connect(master); o.start(s0); o.stop(s0 + .1) } }
      ;[[3.2, 3400], [3.9, 3900], [5.1, 3600], [6.2, 4100]].forEach(([a, f]) => chirp(a, f))
      ;[[8.3, 1318.5], [8.45, 1975.5], [9.7, 2637]].forEach(([a, f]) => { const o = actx.createOscillator(), g = actx.createGain(), s0 = now + a
        o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, s0); g.gain.linearRampToValueAtTime(.06, s0 + .01); g.gain.exponentialRampToValueAtTime(.0005, s0 + 2.2)
        o.connect(g); g.connect(master); o.start(s0); o.stop(s0 + 2.3) })
    } catch (e) { dbg({ audio: String(e) }) }
  }
  let muted = false

  const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
  const FRAG = `
  uniform sampler2D lab, ref, masks, cam; uniform vec4 uCrop; uniform vec2 uRes; uniform float uOp, uPlay, uHasCam, uMode, uFlip, uT, uMist, uWater, uBirds, uSheen, uWarm;
  varying vec2 vUv;
  vec3 camAt(vec2 px){ return texture2D(cam, px / uRes).rgb; }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= .5; } return s; }
  float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
  float bird(vec2 p, vec2 c, float s, float flap){ vec2 q = (p - c) / s; float w = flap * .55;
    return min(seg(q, vec2(0.), vec2(-1., -.35 - w)), seg(q, vec2(0.), vec2(1., -.35 - w))) * s; }
  void main(){
    vec2 vu = vec2(uFlip > .5 ? 1. - vUv.x : vUv.x, vUv.y);
    vec2 uv = vec2(uCrop.x + vu.x * uCrop.y, uCrop.z + vu.y * uCrop.w);   // uv.y = 1 sus
    vec2 lv = vec2(uv.x, 1. - uv.y);                                        // coordonate etichetă, de sus
    vec2 P = lv * vec2(1024., 1332.);                                       // în pixeli de etichetă
    vec4 M = texture2D(masks, uv);                                          // r ceață, g apă, b aur
    // apa: unduire și sclipiri pe lac
    float dy = (sin(P.x * .055 + uT * 2.1) * 1.3 + sin(P.x * .12 - uT * 3.3) * .7) * M.g * uWater;
    vec3 col = texture2D(lab, uv + vec2(0., dy / 1332.)).rgb;
    col += vec3(.16) * M.g * uWater * pow(max(0., sin(P.x * .045 + P.y * .35 - uT * 3.6)), 24.);
    // ceața: se ridică și trece încet peste deal și lac
    float n = fbm(P * .0042 + vec2(uT * .09, -uT * .02)) * .65 + fbm(P * .011 - vec2(uT * .05, 0.)) * .35;
    float mist = smoothstep(.42, .78, n) * M.r * uMist;
    col = mix(col, vec3(.965, .96, .945), mist * .78);
    // lumina caldă a dimineții pe castel
    float dc = length((P - vec2(835., 285.)) / vec2(230., 190.));
    col *= 1. + uWarm * exp(-dc * dc) * vec3(.10, .045, -.06) * (M.r + .35);
    // păsările: un stol mic trece prin dreptul castelului
    if (uBirds > 0. && uBirds < 1.) {
      float ink = 0.;
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        vec2 c = vec2(mix(-60., 1100., uBirds) - fi * 55. + sin(fi * 2.3) * 25., 140. + fi * 22. + sin(uBirds * 9. + fi) * 12. - uBirds * 40.);
        float d = bird(P, c, 21. - fi * 1.8, sin(uT * 11. + fi * 1.7));
        ink = max(ink, 1. - smoothstep(.9, 2.2, d));
      }
      col = mix(col, vec3(.33, .32, .31), ink * .75 * (1. - M.b));
    }
    // aurul: o sclipire care trece peste JIDVEI și peste sigiliul CJ
    float sw = (lv.x * .9 + lv.y) - mix(.2, 1.9, uSheen);
    col += vec3(1., .82, .45) * exp(-sw * sw / .0016) * M.b * step(.001, uSheen) * step(uSheen, .999) * .9;
    vec3 g = vec3(1.);
    if (uHasCam > .5) {
      // aceleași 9 puncte de pe etichetă, căutate și în cameră și în eticheta de referință
      vec2 ux = dFdx(vUv), uy = dFdy(vUv);
      float det = ux.x * uy.y - uy.x * ux.y;
      vec3 s = vec3(0.), r = vec3(0.);
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
        vec2 du = vec2(float(i) * .07, float(j) * .055);
        vec2 p = abs(det) > 1e-12 ? vec2(uy.y * du.x - uy.x * du.y, -ux.y * du.x + ux.x * du.y) / det : vec2(0.);
        s += camAt(gl_FragCoord.xy + p);
        vec2 ru = uv + vec2((uFlip > .5 ? -du.x : du.x) * uCrop.y, du.y * uCrop.w);
        r += texture2D(ref, clamp(ru, .002, .998)).rgb;
      }
      s /= 9.; r /= 9.;
      float gl = dot(s, vec3(.333)) / max(dot(r, vec3(.333)), .04);
      vec3 tint = (s / max(dot(s, vec3(.333)), .02)) / (r / max(dot(r, vec3(.333)), .02));
      g = clamp(gl, .3, 1.8) * clamp(tint, vec3(.75), vec3(1.3));
    }
    if (uMode > 2.5) { gl_FragColor = vec4(col * vec3(1., .35, .35), .55); return; }
    if (uMode > 1.5) { gl_FragColor = vec4(camAt(gl_FragCoord.xy), 1.); return; }
    // marginile se topesc în eticheta reală, ca să nu se vadă niciun cadru
    float e = smoothstep(0., .16, vu.x) * smoothstep(0., .16, 1. - vu.x) * smoothstep(0., .13, 1. - vu.y) * (1. - smoothstep(.79, .86, lv.y));  // jos (Muscat Ottonel, Demidulce) rămâne eticheta reală
    gl_FragColor = vec4(col * g, uOp * e);
  }`

  // camera, micșorată și estompată (doar lumina, fără detalii) — o textură mică, pe ecran
  const LOWF = `uniform sampler2D raw; uniform vec4 uVP; uniform vec2 uRes, uStep; uniform float uCamFlip; varying vec2 vUv;
  void main(){ vec3 s = vec3(0.);
    for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
      vec2 px = vUv * uRes + (vec2(float(i), float(j)) - 1.5) * uStep;
      vec2 t = (px - uVP.xy) / uVP.zw; if (uCamFlip > .5) t.y = 1. - t.y;
      s += texture2D(raw, t).rgb; }
    gl_FragColor = vec4(s / 16., 1.); }`
  let low = null
  function makeLow() {
    const rt1 = new THREE.WebGLRenderTarget(64, 128, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
    const rt2 = new THREE.WebGLRenderTarget(32, 64, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
    const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const mk = (frag, uni) => { const sc = new THREE.Scene(); const m = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: frag, depthTest: false, depthWrite: false }); sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); return { sc, m } }
    const p1 = mk(LOWF, { raw: { value: null }, uVP: { value: new THREE.Vector4() }, uRes: { value: new THREE.Vector2() }, uStep: { value: new THREE.Vector2() }, uCamFlip: { value: Q.has('cf') ? +Q.get('cf') : 1 } })
    const p2 = mk(`uniform sampler2D src; uniform vec2 uPx; varying vec2 vUv; void main(){ vec3 s = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture2D(src, vUv + vec2(float(i), float(j)) * uPx).rgb; gl_FragColor = vec4(s / 9., 1.); }`, { src: { value: rt1.texture }, uPx: { value: new THREE.Vector2(1 / 64, 1 / 128) } })
    return { rt1, rt2, cam2, p1, p2 }
  }
  // netezirea poziției: tremurul mic al urmăririi e filtrat, mișcările reale trec repede
  const tgtP = new THREE.Vector3(), tgtQ = new THREE.Quaternion(); let tgtS = 1, poseInit = false
  function smoothPose() {
    if (!mesh || !poseInit) return
    const dist = mesh.position.distanceTo(tgtP) / Math.max(tgtS, 1e-3), ang = mesh.quaternion.angleTo(tgtQ)
    const a = Math.min(1, .3 + dist * 18 + ang * 12)
    const ar = Math.min(1, .12 + ang * 7 + dist * 6)   // rotația, mai netezită: tremurul ei se vede cel mai mult la marginile etichetei
    mesh.position.lerp(tgtP, a); mesh.quaternion.slerp(tgtQ, ar); mesh.scale.setScalar(mesh.scale.x + (tgtS - mesh.scale.x) * a)
  }
  let VW = 0, VH = 0, camTex = null, mesh = null, mat = null, found = false, started = false, shownAt = 0, ended = false, XRS = null, lastDetail = null

  function loadTex(url) {
    return new Promise((res) => new THREE.TextureLoader().load(url, (t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; res(t) }))
  }

  async function buildMaterial() {
    const [lab, ref, masks, T] = await Promise.all([loadTex(BASE + 'label.jpg'), loadTex(BASE + 'ref.jpg'), loadTex(BASE + 'masks.png'), fetch(BASE + 'target.json?v=1').then((r) => r.json())])
    const p = T.properties
    mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.FrontSide,
      extensions: { derivatives: true },
      uniforms: {
        lab: { value: lab }, ref: { value: ref }, masks: { value: masks }, cam: { value: null },
        uCrop: { value: new THREE.Vector4(p.left / p.originalWidth, p.width / p.originalWidth, 1 - (p.top + p.height) / p.originalHeight, p.height / p.originalHeight) },
        uRes: { value: new THREE.Vector2(1, 1) }, uOp: { value: 0 }, uPlay: { value: 0 }, uHasCam: { value: 0 },
        uMode: { value: MODE }, uFlip: { value: +(Q.get('flip') || 0) },
        uT: { value: 0 }, uMist: { value: 0 }, uWater: { value: 0 }, uBirds: { value: 0 }, uSheen: { value: 0 }, uWarm: { value: 0 },
      },
      vertexShader: VERT, fragmentShader: FRAG,
    })
  }

  function placeMesh(d) {
    const { scene } = XRS
    if (!mesh) {
      const g = d.geometry || d
      const geo = new THREE.CylinderGeometry(g.radiusTop, g.radiusBottom, g.height, 64, 1, true, g.arcStartRadians + ARC_OFF, g.arcLengthRadians)
      mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 5; scene.add(mesh)
    }
    tgtP.set(d.position.x, d.position.y, d.position.z); tgtQ.set(d.rotation.x, d.rotation.y, d.rotation.z, d.rotation.w); tgtS = d.scale
    if (!poseInit) { mesh.position.copy(tgtP); mesh.quaternion.copy(tgtQ); mesh.scale.setScalar(tgtS); poseInit = true }
    mesh.visible = true
  }

  // subtitrări
  let capI = -1
  setInterval(() => {
    if (!started) return
    const t = clock()
    let i = -1; CUES.forEach((c, k) => { if (t >= c) i = k })
    if (i !== capI) { capI = i; $('cap').style.opacity = 0; setTimeout(() => { $('cap').textContent = i >= 0 ? LINES[i] : ''; $('cap').style.opacity = 1 }, 200) }
  }, 100)

  function showTap(v) { $('tap').classList.toggle('hidden', !v) }
  function play() {
    started = true; ended = false; shownAt = performance.now(); t0 = performance.now(); capI = -1
    showTap(false); $('end').classList.add('hidden'); $('hud').classList.remove('hidden')
    sound()
    track('play')
  }
  $('tap').onclick = play
  $('replay').onclick = play
  $('again').onclick = play
  $('mute').onclick = () => { muted = !muted; if (master && actx) master.gain.setTargetAtTime(muted ? 0 : 1, actx.currentTime, .05); $('mute').textContent = 'Sunet: ' + (muted ? 'oprit' : 'pornit') }

  // pânza AR pe tot ecranul, la rezoluția reală
  // camera întreagă, fără zoom: pânza are proporția camerei (nu e tăiată ca să umple ecranul)
  const fitCanvas = () => {
    const c = $('cv'), d = Math.min(window.devicePixelRatio || 1, 2)
    let w = innerWidth, h = innerHeight
    if (!Q.has('full')) {   // camerele web dau de obicei 4:3; fixăm cadrul înainte de pornire (motorul nu acceptă redimensionarea din mers)
      const ar = innerHeight >= innerWidth ? 4 / 3 : 3 / 4
      if (w * ar < h) h = Math.round(w * ar)
    }
    c.style.width = w + 'px'; c.style.height = h + 'px'
    c.style.top = Math.max(0, Math.round((innerHeight - h) / 2 - 40)) + 'px'
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d) }
  }
  addEventListener('resize', fitCanvas)
  let ready = false
  const appModule = {
    name: 'castel',
    onBeforeRun: fitCanvas,
    onDeviceOrientationChange: fitCanvas,
    onVideoSizeChange: ({ videoWidth, videoHeight }) => { VW = videoWidth; VH = videoHeight },
    onStart: async ({ canvas, videoWidth, videoHeight }) => {
      VW = videoWidth; VH = videoHeight
      fitCanvas()
      XRS = XR8.Threejs.xrScene()
      const { scene, camera, renderer } = XRS
      renderer.outputEncoding = THREE.LinearEncoding
      XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion })
      show('scanning')
      await buildMaterial()
      ready = true
    },
    onUpdate: ({ frameStartResult }) => {
      if (!mat || !XRS) return
      const { renderer } = XRS
      const s = new THREE.Vector2(); renderer.getDrawingBufferSize(s); mat.uniforms.uRes.value.copy(s)
      // fluxul brut al camerei, cu aceeași încadrare ca pe ecran
      const raw = frameStartResult && frameStartResult.cameraTexture
      if (raw && VW) {
        if (!camTex) { camTex = new THREE.Texture(); low = makeLow(); low.p1.m.uniforms.raw.value = camTex; mat.uniforms.cam.value = low.rt2.texture; mat.uniforms.uHasCam.value = 1 }
        const pr = renderer.properties.get(camTex); pr.__webglTexture = raw; pr.__webglInit = true
        const vp = XR8.GlTextureRenderer.fillTextureViewport(VW, VH, s.x, s.y)
        const u = low.p1.m.uniforms
        u.uVP.value.set(vp.offsetX, vp.offsetY, vp.width, vp.height); u.uRes.value.copy(s); u.uStep.value.set(s.x / 64 / 4, s.y / 128 / 4)
        const prev = renderer.getRenderTarget(), ac = renderer.autoClear
        renderer.autoClear = false
        renderer.setRenderTarget(low.rt1); renderer.render(low.p1.sc, low.cam2)
        renderer.setRenderTarget(low.rt2); renderer.render(low.p2.sc, low.cam2)
        renderer.setRenderTarget(prev); renderer.autoClear = ac
      }
      const visible = MODE ? found : (found && started)
      const k = started ? Math.min(1, (performance.now() - shownAt) / 350) : 1
      mat.uniforms.uOp.value = visible ? k : 0
      mat.uniforms.uPlay.value = started ? 1 : 0
      const t = clock(), sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
      const U = mat.uniforms
      U.uT.value = t
      U.uMist.value = sm(.4, 2.6, t) * (1 - sm(10.4, 12, t))
      U.uWater.value = sm(.6, 2.4, t) * (1 - sm(10.6, 12, t))
      U.uBirds.value = t < 2.8 || t > 7.8 ? 0 : (t - 2.8) / 5
      U.uSheen.value = t < 8.1 || t > 10.3 ? 0 : (t - 8.1) / 2.2
      U.uWarm.value = sm(4.5, 8.5, t) * (1 - sm(10.8, 12, t))
      if (started && !ended && t > DUR) { ended = true; setTimeout(() => $('end').classList.remove('hidden'), 400); track('complete') }
      if (mesh) mesh.visible = found
      smoothPose()
      dbg({ found, started, t: clock().toFixed(2), res: s.x + 'x' + s.y, scale: lastDetail ? lastDetail.scale.toFixed(3) : '-' })
    },
    listeners: [].concat([
      { event: 'reality.imagefound', process: ({ detail }) => { if (!ready) return; found = true; lastDetail = detail; placeMesh(detail); $('scanning').classList.add('hidden'); if (!started) setTimeout(() => { if (found && !started) play() }, 500); else if (ended) showTap(true); track('found') } },
      { event: 'reality.imageupdated', process: ({ detail }) => { if (!ready) return; if (!found) { found = true; $('scanning').classList.add('hidden'); if (!started) setTimeout(() => { if (found && !started) play() }, 500); else if (ended) showTap(true) } lastDetail = detail; placeMesh(detail) } },
      { event: 'reality.imagelost', process: () => { found = false; poseInit = false; showTap(false) } },
    ]).map((l) => ({ event: l.event, process: (e) => { try { l.process(e) } catch (err) { console.error('[castel]', l.event, err && err.stack || err) } } })),
  }

  async function startAR() {
    // sunetul se deblochează la această atingere, ca animația să pornească singură când apare sticla
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); const b = actx.createBuffer(1, 1, 22050), src = actx.createBufferSource(); src.buffer = b; src.connect(actx.destination); src.start(0); actx.resume() } catch {}
    $('scan').disabled = true; $('scan').textContent = 'Se pornește camera…'
    const go = () => {
      const tgt = fetch(BASE + 'target.json?v=1').then((r) => r.json())
      tgt.then((t) => {
        XR8.XrController.configure({ imageTargetData: [t], disableWorldTracking: true })
        XR8.addCameraPipelineModules([
          XR8.GlTextureRenderer.pipelineModule(),
          XR8.Threejs.pipelineModule(),
          XR8.XrController.pipelineModule(),
          appModule,
          { name: 'errs', onCameraStatusChange: ({ status }) => { if (status === 'failed') { $('scanNote').textContent = 'Camera nu a pornit. Permite accesul la cameră și reîncarcă pagina.'; show('start') } }, onException: (e) => dbg({ exc: String(e && e.message || e) }) },
        ])
        fitCanvas()
        XR8.run({ canvas: $('cv'), allowedDevices: XR8.XrConfig.device().ANY, cameraConfig: { direction: XR8.XrConfig.camera().BACK } })
      })
    }
    window.XR8 ? go() : window.addEventListener('xrloaded', go, { once: true })
    track('scan')
  }
  $('scan').onclick = startAR
})()
