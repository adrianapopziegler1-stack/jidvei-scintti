// Ovidiu „live”: eticheta reală rămâne cea din cameră. Peste ea se pune doar zona feței,
// reluminată cu lumina reală din cameră (ca să nu arate ca un abțibild), cu sunetul în același clip.
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const FRAG = `
uniform sampler2D vmap, ref, cam; uniform float uOp, uHasCam; uniform vec4 uVR; uniform vec2 uRes; varying vec2 vUv;
void main(){
  vec3 c = texture2D(vmap, vec2(vUv.x * .5, vUv.y)).rgb;
  float a = texture2D(vmap, vec2(.5 + vUv.x * .5, vUv.y)).r;
  vec3 g = vec3(1.);
  if (uHasCam > .5) {
    vec2 cv = gl_FragCoord.xy / uRes; cv.y = 1. - cv.y;
    vec2 q = (cv - uVR.xy) / uVR.zw; q.y = 1. - q.y;
    vec3 s = vec3(0.);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture2D(cam, q + vec2(float(i), float(j)) * .045).rgb;
    s /= 9.;
    vec3 r = texture2D(ref, vUv).rgb;
    float gl = dot(s, vec3(.333)) / max(dot(r, vec3(.333)), .04);
    vec3 tint = (s / max(dot(s, vec3(.333)), .02)) / (r / max(dot(r, vec3(.333)), .02));
    g = clamp(gl, .35, 2.2) * clamp(tint, vec3(.7), vec3(1.4));
  }
  gl_FragColor = vec4(c * g, a * uOp);
}`

export async function buildOvidiuLive(THREE, base = 'ovidiu/') {
  const L = await fetch(base + 'layout.json').then((r) => r.json())
  const J = await fetch(base + 'live.json').then((r) => r.json())
  const tl = new THREE.TextureLoader()
  const load = (n) => new Promise((res, rej) => tl.load(base + n, (t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; res(t) }, undefined, rej))
  const group = new THREE.Group()

  // eticheta întreagă: doar în previzualizare (fără cameră). La scanare se vede eticheta reală.
  const labelTex = await load('label.jpg')
  const labelM = new THREE.Mesh(new THREE.PlaneGeometry(1, L.aspect), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, opacity: 0 }))
  labelTex.colorSpace = THREE.SRGBColorSpace
  labelM.position.z = .001; labelM.renderOrder = 1; group.add(labelM)

  const video = document.createElement('video')
  video.src = base + 'live.mp4'; video.preload = 'auto'; video.playsInline = true; video.crossOrigin = 'anonymous'
  video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '')
  try { video.load() } catch {}
  const vtex = new THREE.VideoTexture(video)
  const ref = await load('live-ref.jpg')
  const uni = { vmap: { value: vtex }, ref: { value: ref }, cam: { value: null }, uOp: { value: 0 }, uHasCam: { value: 0 }, uVR: { value: new THREE.Vector4(0, 0, 1, 1) }, uRes: { value: new THREE.Vector2(1, 1) } }
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uni, vertexShader: VERT, fragmentShader: FRAG })
  const [x0, y0, x1, y1] = J.box
  const patch = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) / L.W, (y1 - y0) / L.W), mat)
  patch.position.set((x0 + x1) / 2 / L.W - .5, (L.H / 2 - (y0 + y1) / 2) / L.W, .003); patch.renderOrder = 2
  group.add(patch)

  let camEl = null, renderer = null, started = false, preview = true
  return {
    group, aspect: L.aspect, duration: J.dur, tap: true,
    attachCamera(mind) {
      preview = false; renderer = mind.renderer
      camEl = mind.video || mind.container?.querySelector('video')
      if (camEl) { const ct = new THREE.VideoTexture(camEl); uni.cam.value = ct; uni.uHasCam.value = 1 }
    },
    start() { // apelat direct din atingere: iOS permite sunetul
      started = true; video.currentTime = 0; video.muted = false
      return video.play()
    },
    time: () => video.currentTime,
    playing: () => started && !video.paused && !video.ended,
    onEnded(fn) { video.onended = fn },
    setMuted(m) { video.muted = m },
    update(t) {
      const op = Math.min(1, t / .4)
      labelM.material.opacity = preview ? op : 0
      uni.uOp.value = started ? 1 : 0
      if (renderer && camEl) {
        const cr = renderer.domElement.getBoundingClientRect(), vr = camEl.getBoundingClientRect()
        uni.uVR.value.set((vr.left - cr.left) / cr.width, (vr.top - cr.top) / cr.height, vr.width / cr.width, vr.height / cr.height)
        const s = new THREE.Vector2(); renderer.getDrawingBufferSize(s); uni.uRes.value.copy(s)
      }
    },
  }
}
