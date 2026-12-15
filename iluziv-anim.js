import { fxMaterial, clamp, ease, bump } from './ar-core.js?v=11'

// Iluziv: dungile încep să curgă ca apa, culorile își schimbă locul,
// apoi literele ascunse I-L-U-Z-I-V se ridică din etichetă și strălucesc. La final, totul revine.
export async function buildIluziv(THREE, base = 'iluziv/') {
  const L = await fetch(base + 'layout.json').then((r) => r.json())
  const tl = new THREE.TextureLoader()
  const load = (n) => new Promise((res, rej) => tl.load(base + n, (t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; res(t) }, undefined, rej))
  const group = new THREE.Group()

  const baseM = new THREE.Mesh(new THREE.PlaneGeometry(1, L.aspect), fxMaterial(THREE, await load('base.jpg')))
  baseM.position.z = .002; baseM.renderOrder = 1; group.add(baseM)
  baseM.material.uniforms.uBand.value = L.band

  const cyanTex = await load('cyan.png')
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, L.aspect), fxMaterial(THREE, cyanTex, 'c.rgb = vec3(.02, .03, .12); c.a *= .55;'))
  shadow.position.z = .003; shadow.renderOrder = 2; group.add(shadow)
  shadow.material.uniforms.uBand.value = L.band
  const cyan = new THREE.Mesh(new THREE.PlaneGeometry(1, L.aspect), fxMaterial(THREE, cyanTex))
  cyan.position.z = .004; cyan.renderOrder = 3; group.add(cyan)
  cyan.material.uniforms.uBand.value = L.band

  // scântei argintii care se desprind din dungi
  const N = 120, pos = new Float32Array(N * 3), seed = Array.from({ length: N }, () => ({ x: Math.random() - .5, y: (Math.random() - .3) * L.aspect * .8, v: .1 + Math.random() * .3, d: Math.random() * 2 }))
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xBFEFFF, size: .016, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
  sparks.renderOrder = 4; group.add(sparks)

  function update(t) {
    const op = ease(clamp(t / .5))
    const wave = ease(clamp((t - .8) / 1.6)) * (1 - ease(clamp((t - 15) / 2)))
    const hue = .3 * bump(t, 3, 6.5)
    const lift = bump(t, 7.5, 7)
    for (const m of [baseM, cyan]) {
      const u = m.material.uniforms
      u.uOp.value = op; u.uT.value = t; u.uHue.value = m === baseM ? hue : 0
    }
    baseM.material.uniforms.uWave.value = wave
    baseM.material.uniforms.uSweep.value = t < 5 ? -0.4 + 2.2 * clamp((t - .6) / 1.6) : -0.4 + 2.2 * clamp((t - 15.5) / 1.6)
    // literele ascunse: urmează unda la început, apoi se ridică drepte și strălucesc
    cyan.material.uniforms.uWave.value = wave * (1 - clamp(lift * 2))
    cyan.position.z = .004 + .13 * lift
    cyan.scale.setScalar(1 + .035 * lift)
    cyan.material.uniforms.uGlow.value = .28 * lift + .1 * bump(t, 3, 6.5)
    const su = shadow.material.uniforms; su.uOp.value = op * lift; su.uT.value = t; su.uWave.value = 0
    shadow.position.z = .004 + .05 * lift; shadow.scale.setScalar(1 + .045 * lift); shadow.position.x = .006 * lift; shadow.position.y = -.008 * lift
    cyan.material.uniforms.uSweep.value = -0.4 + 2.2 * clamp((t - 8.5) / 2.5)
    sparks.material.opacity = .9 * clamp(lift * 1.5)
    for (let i = 0; i < N; i++) {
      const s = seed[i], life = (t * s.v + s.d) % 1.3
      pos[i * 3] = s.x + Math.sin(life * 4 + i) * .01; pos[i * 3 + 1] = s.y + life * .5; pos[i * 3 + 2] = .02 + life * .25
    }
    geo.attributes.position.needsUpdate = true
  }
  update(0)
  return { group, update, aspect: L.aspect }
}
