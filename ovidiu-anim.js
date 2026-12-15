import { fxMaterial, clamp, ease } from './ar-core.js?v=7'

// Lacrima lui Ovidiu: portretul se desprinde de pergament și se întoarce spre tine,
// o lacrimă de vin rubiniu se formează în colțul ochiului, curge pe obraz și pătează pergamentul.
export async function buildOvidiu(THREE, base = 'ovidiu/', timing = {}) {
  const L = await fetch(base + 'layout.json').then((r) => r.json())
  const tl = new THREE.TextureLoader()
  const load = (n) => new Promise((res, rej) => tl.load(base + n, (t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; res(t) }, undefined, rej))
  const group = new THREE.Group()

  const baseM = new THREE.Mesh(new THREE.PlaneGeometry(1, L.aspect), fxMaterial(THREE, await load('base.jpg')))
  baseM.position.z = .002; baseM.renderOrder = 1; group.add(baseM)

  // pată și picătura care cade: canvas peste pergament
  const BW = 512, BH = Math.round(512 * L.aspect), bs = BW / L.W
  const bc = document.createElement('canvas'); bc.width = BW; bc.height = BH
  const bx = bc.getContext('2d'), btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace
  const baseFx = new THREE.Mesh(new THREE.PlaneGeometry(1, L.aspect), new THREE.MeshBasicMaterial({ map: btex, transparent: true, depthWrite: false }))
  baseFx.position.z = .003; baseFx.renderOrder = 2; group.add(baseFx)

  // portretul, ca strat separat
  const P = L.portrait
  const pivot = new THREE.Group(); pivot.position.set(P.c[0], P.c[1], .004); group.add(pivot)
  const portrait = new THREE.Mesh(new THREE.PlaneGeometry(P.w, P.h), fxMaterial(THREE, await load('portrait.png')))
  portrait.renderOrder = 3; pivot.add(portrait)

  // lacrima pe obraz: canvas atașat portretului, ca să se miște odată cu el
  const px0 = Math.round((.5 + P.c[0] - P.w / 2) * L.W), py0 = Math.round(L.H / 2 - (P.c[1] + P.h / 2) * L.W)
  const PW = 280, PH = Math.round(280 * P.h / P.w), ps = PW / (P.w * L.W)
  const pc = document.createElement('canvas'); pc.width = PW; pc.height = PH
  const pxc = pc.getContext('2d'), ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace
  const tearM = new THREE.Mesh(new THREE.PlaneGeometry(P.w, P.h), new THREE.MeshBasicMaterial({ map: ptex, transparent: true, depthWrite: false }))
  tearM.position.z = .002; tearM.renderOrder = 4; pivot.add(tearM)

  // opțional: clipul cu buze sincronizate (doar liniile gravurii, cu mască), peste portret
  let lips = null
  if (timing.lips) {
    const Lp = timing.lips, [bx0, by0, bx1, by1] = Lp.box
    let v = window.__xpVideos?.[Lp.src]
    if (!v) {
      v = document.createElement('video')
      Object.assign(v, { src: Lp.src, muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' })
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); try { v.load() } catch {}
    }
    const vt = new THREE.VideoTexture(v); vt.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: vt }, uOp: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float uOp; varying vec2 vUv; void main(){ vec3 c = texture2D(map, vec2(vUv.x * .5, vUv.y)).rgb; float a = texture2D(map, vec2(.5 + vUv.x * .5, vUv.y)).r; gl_FragColor = vec4(c, a * uOp); }',
    })
    const w = (bx1 - bx0) / L.W, h = (by1 - by0) / L.W
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
    m.position.set((bx0 + bx1) / 2 / L.W - .5, (L.H / 2 - (by0 + by1) / 2) / L.W, .0045); m.renderOrder = 3
    group.add(m)
    lips = { v, mat, at: Lp.voiceAt, dur: Lp.dur }
  }

  const path = L.tear.map(([x, y]) => [(x - px0) * ps, (y - py0) * ps])
  const seg = []; let total = 0
  for (let i = 1; i < path.length; i++) { const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(d); total += d }
  const at = (f) => { let d = f * total; for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const k = d / seg[i]; return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k] } d -= seg[i] } return path.at(-1) }

  function drop(ctx, x, y, r, a = 1) {
    const g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r)
    g.addColorStop(0, `rgba(235,120,130,${a})`); g.addColorStop(.35, `rgba(150,20,38,${a})`); g.addColorStop(1, `rgba(70,6,16,${a})`)
    ctx.fillStyle = g; ctx.beginPath()
    ctx.moveTo(x, y - r * 1.9); ctx.bezierCurveTo(x + r * .9, y - r * .6, x + r, y + r * .2, x, y + r); ctx.bezierCurveTo(x - r, y + r * .2, x - r * .9, y - r * .6, x, y - r * 1.9); ctx.fill()
  }
  const blobs = Array.from({ length: 9 }, (_, i) => ({ a: i * .7 + Math.random(), d: .25 + Math.random() * .55, r: .35 + Math.random() * .45 }))

  const T = { form: 3.6, run: 5.6, chin: 10.2, land: 10.9, bloom: 13.5, back: 21, ...timing }
  function update(t) {
    const op = ease(clamp(t / .6))
    for (const m of [baseM, portrait]) { m.material.uniforms.uOp.value = op; m.material.uniforms.uT.value = t }
    baseFx.material.opacity = op; tearM.material.opacity = op
    baseM.material.uniforms.uWarm.value = ease(clamp((t - .5) / 1.6))
    baseM.material.uniforms.uSweep.value = -0.4 + 2.2 * clamp((t - .6) / 2.2)

    // portretul se desprinde și se întoarce ușor spre privitor
    const up = ease(clamp((t - 1) / 1.6)) * (1 - ease(clamp((t - T.back) / 1.8)))
    pivot.position.z = .004 + .055 * up
    pivot.rotation.y = up * (-.2 + .05 * Math.sin(t * .7))
    pivot.rotation.x = up * .035 * Math.sin(t * .5)
    pivot.scale.setScalar(1 + .04 * up)
    portrait.material.uniforms.uGlow.value = .12 * up

    // buzele sincronizate pe voce: urmăresc timpul real al vocii, cu t ca rezervă
    if (lips) {
      const n = window.__xpNarr
      const vt = n && !n.paused && n.currentTime > 0 ? n.currentTime : t - 1.2
      const lt = vt - lips.at
      const ready = lips.v.readyState >= 2 && (lt >= lips.dur || (!lips.v.paused && Math.abs(lips.v.currentTime - lt) < .4))
      const lo = ready ? ease(clamp(lt / .3)) : 0
      lips.mat.uniforms.uOp.value = op * lo
      portrait.material.uniforms.uOp.value = op * (1 - lo)
      if (lt >= 0 && lt < lips.dur) {
        if (lips.v.paused) lips.v.play().catch(() => {})
        if (Math.abs(lips.v.currentTime - lt) > .2) lips.v.currentTime = lt
      } else if (lt >= lips.dur && !lips.v.paused) { lips.v.pause(); lips.v.currentTime = lips.dur - .05 }
    }

    // lacrima
    pxc.clearRect(0, 0, PW, PH)
    if (t > T.form) {
      const f = clamp((t - T.run) / (T.chin - T.run))
      const k = ease(f)
      // dâra lăsată pe obraz
      if (f > 0) {
        pxc.lineCap = 'round'
        const steps = 40
        for (let i = 1; i <= steps; i++) {
          const a = (i - 1) / steps * k, b2 = i / steps * k
          const [x1, y1] = at(a), [x2, y2] = at(b2)
          pxc.strokeStyle = `rgba(140,18,34,${.25 + .45 * (i / steps)})`; pxc.lineWidth = 1.6 + 1.4 * (i / steps)
          pxc.beginPath(); pxc.moveTo(x1, y1); pxc.lineTo(x2, y2); pxc.stroke()
        }
      }
      if (t < T.chin) {
        const grow = ease(clamp((t - T.form) / 1.8))
        const [x, y] = at(k)
        drop(pxc, x, y, 2 + 3.4 * grow)
      }
    }
    ptex.needsUpdate = true

    // căderea și pata pe pergament
    bx.clearRect(0, 0, BW, BH)
    const cx = L.drop[0] * bs, cy = L.drop[1] * bs
    if (t >= T.chin && t < T.land) {
      const f = clamp((t - T.chin) / (T.land - T.chin)) ** 2
      const sx = L.tear.at(-1)[0] * bs, sy = L.tear.at(-1)[1] * bs
      drop(bx, sx + (cx - sx) * f, sy + (cy - sy) * f, 3.2)
    }
    if (t >= T.land) {
      const g = ease(clamp((t - T.land) / (T.bloom - T.land)))
      const R = 24 * g
      bx.globalCompositeOperation = 'source-over'
      for (const b of blobs) {
        const x = cx + Math.cos(b.a) * R * b.d, y = cy + Math.sin(b.a) * R * b.d * .8
        const gr = bx.createRadialGradient(x, y, 0, x, y, R * b.r + 2)
        gr.addColorStop(0, 'rgba(120,14,30,.55)'); gr.addColorStop(.7, 'rgba(110,12,28,.32)'); gr.addColorStop(1, 'rgba(110,12,28,0)')
        bx.fillStyle = gr; bx.beginPath(); bx.arc(x, y, R * b.r + 2, 0, 6.283); bx.fill()
      }
      const gr = bx.createRadialGradient(cx, cy, 0, cx, cy, R)
      gr.addColorStop(0, 'rgba(96,8,22,.7)'); gr.addColorStop(.6, 'rgba(120,14,30,.45)'); gr.addColorStop(.92, 'rgba(90,10,24,.5)'); gr.addColorStop(1, 'rgba(90,10,24,0)')
      bx.fillStyle = gr; bx.beginPath(); bx.arc(cx, cy, R, 0, 6.283); bx.fill()
    }
    btex.needsUpdate = true
  }
  update(0)
  return { group, update, aspect: L.aspect }
}
