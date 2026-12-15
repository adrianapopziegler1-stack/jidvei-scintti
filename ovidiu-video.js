import { fxMaterial, clamp, ease } from './ar-core.js?v=10'

// Varianta cu clipul din Google Flow: clipul e întins exact peste zona etichetei pe care o acoperă
// (Flow a mărit eticheta și a întins-o la 9:16; aici o readucem la proporțiile reale) și pornește din eticheta reală.
const RECT = { w: .896, h: 1.297, x: .0035, y: -.0125 } // zona din etichetă acoperită de clip, în unități de țintă

export async function buildOvidiuVideo(THREE, base = 'ovidiu/', opts = {}) {
  const startAt = opts.startAt ?? .4
  const L = await fetch(base + 'layout.json').then((r) => r.json())
  const tex = await new Promise((res, rej) => new THREE.TextureLoader().load(base + 'label.jpg', res, undefined, rej))
  tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false
  const group = new THREE.Group()
  const baseM = new THREE.Mesh(new THREE.PlaneGeometry(1, L.aspect), fxMaterial(THREE, tex))
  baseM.position.z = .002; baseM.renderOrder = 1; group.add(baseM)

  const video = document.createElement('video')
  Object.assign(video, { src: base + 'flow.mp4', muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' })
  video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '')
  try { video.load() } catch {}
  const vtex = new THREE.VideoTexture(video); vtex.colorSpace = THREE.SRGBColorSpace
  const vmat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { map: { value: vtex }, uOp: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float uOp; varying vec2 vUv;
      void main(){ vec4 c = texture2D(map, vUv);
        float e = smoothstep(0., .05, vUv.x) * smoothstep(0., .05, 1. - vUv.x) * smoothstep(0., .03, vUv.y) * smoothstep(0., .03, 1. - vUv.y);
        gl_FragColor = vec4(c.rgb, uOp * e); }`,
  })
  const vplane = new THREE.Mesh(new THREE.PlaneGeometry(RECT.w, RECT.h), vmat)
  vplane.position.set(RECT.x, RECT.y, .004); vplane.renderOrder = 2; group.add(vplane)

  let started = false
  function update(t) {
    const op = ease(clamp(t / .5))
    baseM.material.uniforms.uOp.value = op; baseM.material.uniforms.uT.value = t
    baseM.material.uniforms.uWarm.value = ease(clamp((t - .3) / 1.5))
    if (!started && t > startAt) { started = true; video.currentTime = 0; video.play().catch(() => {}) }
    vmat.uniforms.uOp.value = ease(clamp((t - .5) / .9))
  }
  update(0)
  return { group, update, aspect: L.aspect, video }
}
