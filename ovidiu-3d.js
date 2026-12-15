// Lacrima lui Ovidiu, varianta „19 Crimes”: țintă cilindrică (8th Wall open source).
// Eticheta virtuală e înfășurată pe sticlă exact peste cea reală, reluminată din cameră,
// iar în ea se mișcă doar Ovidiu (clipul live.mp4, cu sunetul inclus).
(() => {
  const $ = (id) => document.getElementById(id)
  const Q = new URLSearchParams(location.search)
  const DEBUG = Q.has('debug'), MODE = +(Q.get('mode') || 0) // mode 1: eticheta mereu, 2: arată camera eșantionată
  const BASE = 'ovidiu/'
  const ARC_OFF = Q.has('ao') ? +Q.get('ao') : Math.PI
  const LINES = ['N-am mai văzut Roma niciodată. Dorul meu a rămas aici, în pământul acesta.', 'Acum s-a făcut vin. Gustă-l încet. E lacrima mea.']
  const CUES = [0.2, 6.3]
  const track = (e, d) => { try { window.XPTrack && XPTrack('ovidiu-3d', e, d) } catch {} }
  const show = (id) => ['gate', 'start', 'scanning'].forEach((s) => $(s).classList.toggle('hidden', s !== id))
  let dbgEl = null
  const dbg = (o) => { if (!DEBUG) return; if (!dbgEl) { dbgEl = document.createElement('div'); dbgEl.id = 'dbg'; document.body.appendChild(dbgEl) } dbgEl.textContent = Object.entries(o).map(([k, v]) => k + ': ' + v).join('\n') }

  // poarta 18+
  let ok = false; try { ok = sessionStorage.getItem('xp-18') === '1' } catch {}
  $('yes').onclick = () => { try { sessionStorage.setItem('xp-18', '1') } catch {} ; show('start') }
  show(ok ? 'start' : 'gate')

  // clipul cu fața (stânga culoare | dreapta alfa) + sunet
  const video = document.createElement('video')
  video.src = BASE + 'live.mp4?v=12'; video.preload = 'auto'; video.playsInline = true; video.crossOrigin = 'anonymous'
  video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '')

  const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
  const FRAG = `
  uniform sampler2D lab, ref, vmap, cam; uniform vec4 uBox; uniform vec2 uRes; uniform float uOp, uPlay, uHasCam, uMode, uFlip;
  varying vec2 vUv;
  vec3 camAt(vec2 px){ return texture2D(cam, px / uRes).rgb; }
  void main(){
    vec2 uv = vec2(uFlip > .5 ? 1. - vUv.x : vUv.x, vUv.y);   // uv.y = 1 sus
    vec3 col = texture2D(lab, uv).rgb;
    vec2 lv = vec2(uv.x, 1. - uv.y);                             // coordonate etichetă, de sus
    vec2 pv = (lv - uBox.xy) / (uBox.zw - uBox.xy);
    if (uPlay > .5 && pv.x > 0. && pv.x < 1. && pv.y > 0. && pv.y < 1.) {
      vec3 c = texture2D(vmap, vec2(pv.x * .5, 1. - pv.y)).rgb;
      float a = texture2D(vmap, vec2(.5 + pv.x * .5, 1. - pv.y)).r;
      col = mix(col, c, a);
    }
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
        vec2 ru = uv + vec2(uFlip > .5 ? -du.x : du.x, du.y);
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
    float e = smoothstep(0., .16, vUv.x) * smoothstep(0., .16, 1. - vUv.x) * smoothstep(0., .07, vUv.y) * smoothstep(0., .1, 1. - vUv.y);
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
    const [lab, ref, J] = await Promise.all([loadTex(BASE + 'label.jpg'), loadTex(BASE + 'curbat/ref.jpg'), fetch(BASE + 'live.json').then((r) => r.json())])
    const L = await fetch(BASE + 'layout.json').then((r) => r.json())
    const [x0, y0, x1, y1] = J.box
    const vtex = new THREE.VideoTexture(video); vtex.minFilter = THREE.LinearFilter; vtex.generateMipmaps = false
    mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.FrontSide,
      extensions: { derivatives: true },
      uniforms: {
        lab: { value: lab }, ref: { value: ref }, vmap: { value: vtex }, cam: { value: null },
        uBox: { value: new THREE.Vector4(x0 / L.W, y0 / L.H, x1 / L.W, y1 / L.H) },
        uRes: { value: new THREE.Vector2(1, 1) }, uOp: { value: 0 }, uPlay: { value: 0 }, uHasCam: { value: 0 },
        uMode: { value: MODE }, uFlip: { value: +(Q.get('flip') || 0) },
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
    const t = video.currentTime
    let i = -1; CUES.forEach((c, k) => { if (t >= c) i = k })
    if (i !== capI) { capI = i; $('cap').style.opacity = 0; setTimeout(() => { $('cap').textContent = i >= 0 ? LINES[i] : ''; $('cap').style.opacity = 1 }, 200) }
  }, 100)

  function showTap(v) { $('tap').classList.toggle('hidden', !v) }
  function play() {
    started = true; ended = false; shownAt = performance.now(); capI = -1
    showTap(false); $('end').classList.add('hidden'); $('hud').classList.remove('hidden')
    video.currentTime = 0; video.muted = false
    const p = video.play(); if (p && p.catch) p.catch((e) => { started = false; showTap(true); dbg({ err: String(e) }) })
    track('play')
  }
  video.onended = () => { ended = true; setTimeout(() => $('end').classList.remove('hidden'), 900); track('complete') }
  $('tap').onclick = play
  $('replay').onclick = play
  $('again').onclick = play
  $('mute').onclick = () => { video.muted = !video.muted; $('mute').textContent = 'Sunet: ' + (video.muted ? 'oprit' : 'pornit') }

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
    name: 'ovidiu',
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
      if (mesh) mesh.visible = found
      smoothPose()
      dbg({ found, started, t: video.currentTime.toFixed(2), paused: video.paused, rs: video.readyState, res: s.x + 'x' + s.y, scale: lastDetail ? lastDetail.scale.toFixed(3) : '-' })
    },
    listeners: [].concat([
      { event: 'reality.imagefound', process: ({ detail }) => { if (!ready) return; found = true; lastDetail = detail; placeMesh(detail); $('scanning').classList.add('hidden'); if (!started || ended) showTap(true); track('found') } },
      { event: 'reality.imageupdated', process: ({ detail }) => { if (!ready) return; if (!found) { found = true; $('scanning').classList.add('hidden'); if (!started || ended) showTap(true) } lastDetail = detail; placeMesh(detail) } },
      { event: 'reality.imagelost', process: () => { found = false; poseInit = false; if (!started || ended) showTap(false) } },
    ]).map((l) => ({ event: l.event, process: (e) => { try { l.process(e) } catch (err) { console.error('[ovidiu]', l.event, err && err.stack || err) } } })),
  }

  async function startAR() {
    $('scan').disabled = true; $('scan').textContent = 'Se pornește camera…'
    const go = () => {
      const tgt = fetch(BASE + 'curbat/target.json?v=1').then((r) => r.json())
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
