// „Eticheta prinde viață”: elementele reale ale etichetei Scintti, decupate în straturi și animate.
// Coordonatele sunt cele ale țintei MindAR: lățimea etichetei = 1, originea în centru, y în sus.

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const FRAG = `
uniform sampler2D map; uniform float uOp; uniform float uSweep; uniform float uGlow; varying vec2 vUv;
void main(){
  vec4 c = texture2D(map, vUv);
  float l = dot(c.rgb, vec3(.299, .587, .114));
  float s = vUv.x * .8 + vUv.y * .6;
  float band = exp(-pow((s - uSweep) * 7.0, 2.0));
  vec3 add = vec3(1.0, .88, .6) * (band * smoothstep(.22, .7, l) * 1.15 + uGlow * l * .9);
  gl_FragColor = vec4(c.rgb + add, c.a * uOp);
}`

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (p) => p * p * (3 - 2 * p)
const bump = (t, start, dur) => { const p = clamp((t - start) / dur); return Math.sin(Math.PI * p) }
const sweep = (t, start, dur) => -0.4 + 2.2 * clamp((t - start) / dur)

export async function buildLabel(THREE, base = 'label/') {
  const cfg = await fetch(base + 'layers.json').then((r) => r.json())
  const loader = new THREE.TextureLoader()
  const load = (n) => new Promise((res, rej) => loader.load(base + n + '.png', res, undefined, rej))
  const group = new THREE.Group()

  function plane(tex, w, h) {
    tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      uniforms: { map: { value: tex }, uOp: { value: 0 }, uSweep: { value: -1 }, uGlow: { value: 0 } },
    })
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
  }

  const baseMesh = plane(await load('base'), 1, cfg.aspect)
  baseMesh.position.z = 0.002
  baseMesh.renderOrder = 1
  group.add(baseMesh)

  const L = {}
  for (const l of cfg.layers) {
    const m = plane(await load(l.name), l.w, l.h)
    m.position.set(l.x, l.y, 0.004)
    m.userData.home = { x: l.x, y: l.y }
    m.renderOrder = 2
    group.add(m); L[l.name] = m
  }
  const letters = Object.keys(L).filter((k) => /^L\d+$/.test(k)).sort((a, b) => +a.slice(1) - +b.slice(1)).map((k) => L[k])

  // scântei care urcă din marginea de sus a ovalului
  const N = 160, pos = new Float32Array(N * 3), seed = []
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI
    seed.push({ x: Math.cos(a) * .36, y: .1 + Math.sin(a) * .32, v: .12 + Math.random() * .4, d: Math.random() * 2, w: Math.random() * 6 })
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xF3DC94, size: 0.022, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
  sparks.renderOrder = 3
  group.add(sparks)

  const all = [baseMesh, ...Object.values(L)]
  const DURATION = 5.8

  function update(t) {
    const op = ease(clamp(t / .5))
    for (const m of all) m.material.uniforms.uOp.value = op

    // 1. lumina trece peste chenarul auriu și peste dungi
    baseMesh.material.uniforms.uSweep.value = t < 3 ? sweep(t, .5, 1.5) : sweep(t, 4.2, 1.2)

    // 2. blazonul cu săbii iese din etichetă, se rotește și sclipește
    const e = L.emblem
    if (e) {
      const b = bump(t, .9, 1.6)
      e.position.z = .004 + .26 * b
      e.scale.setScalar(1 + 1.1 * b)
      e.rotation.z = Math.sin(t * 7) * .2 * b
      e.material.uniforms.uGlow.value = Math.max(.55 * bump(t, 1.4, .5), .12 * b)
      e.material.uniforms.uSweep.value = sweep(t, 1.2, .9)
    }
    // CHARMAT / METHOD se deschid ca o cortină în jurul blazonului
    for (const [k, dir] of [['charmat', -1], ['method', 1]]) {
      const m = L[k]; if (!m) continue
      const b = bump(t, 1.1, 1.4)
      m.position.x = m.userData.home.x + dir * .07 * b
      m.material.uniforms.uGlow.value = .3 * b
    }

    // 3. literele SCINTTI se ridică pe rând, ca bulele, cu un reflex auriu
    letters.forEach((m, i) => {
      const s = 2.1 + i * .2, b = bump(t, s, .9)
      m.position.z = .004 + .16 * b
      m.position.y = m.userData.home.y + .07 * b
      m.scale.setScalar(1 + .28 * b)
      m.material.uniforms.uGlow.value = .45 * b
      m.material.uniforms.uSweep.value = sweep(t, s + .1, .7)
    })

    // 4. textele de jos pulsează pe rând
    ;[['brut', 3.5], ['sparkling', 3.8], ['est', 4.1]].forEach(([k, s]) => {
      const m = L[k]; if (!m) return
      const b = bump(t, s, .8)
      m.position.z = .004 + .04 * b
      m.material.uniforms.uGlow.value = .5 * b
      m.material.uniforms.uSweep.value = sweep(t, s, .8)
    })

    // 5. scântei
    sparks.material.opacity = clamp((t - .7) * 1.2, 0, .95)
    for (let i = 0; i < N; i++) {
      const sd = seed[i], life = (t * sd.v + sd.d) % 1.4
      pos[i * 3] = sd.x + Math.sin(life * 5 + sd.w) * .025
      pos[i * 3 + 1] = sd.y + life * .8
      pos[i * 3 + 2] = .02 + life * .3
    }
    geo.attributes.position.needsUpdate = true
  }
  update(0)
  return { group, update, duration: DURATION }
}
