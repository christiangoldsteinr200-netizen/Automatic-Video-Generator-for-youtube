/* =====================================================================
   MOTOR 3D — Three.js. Lee el estado `CINE.S` que anima el scroll y lo
   dibuja en cada cuadro. Si algo falla, la página pasa al modo en imágenes.
   ===================================================================== */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { NOISE, BG_FRAG, HALF_FRAG, TILE_FRAG, DOF_FRAG, FILL_FRAG, DOWN_FRAG, UP_FRAG, FINAL_FRAG, FS_VERT, CAN_PARS, CAN_MAP, CAN_NORMAL, ICE_VERT, ICE_PARS, ICE_FRAG } from './shaders.js';
import { canBody, canLid, canCrust, berryGeo, leafGeo, appleGeo, stemGeo, halfAppleGeo, appleTexture, fleshTexture, leafTexture, lemonWheelGeo, lemonGeo, lemonWheelTexture, lemonSkin } from './shapes.js';

const C = window.CINE;
if (C && C.mode === 'pending') {
  C.engineStarted = true;
  boot().catch((err) => {
    console.warn('[Si caes, traes] El 3D no está disponible; se muestra la versión en imágenes.', err);
    C.enterFallback('error');
  });
}

async function boot() {
  if (!C.hasWebGL) { C.enterFallback('nowebgl'); return; }
  await C.assetsReady;
  if (C.mode !== 'pending') return;

  const S = C.S, Q = C.Q, P = C.PLAYLIST;
  const TAU = Math.PI * 2;
  const pause = () => new Promise((r) => setTimeout(r, 0));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const rand = (() => { let s = 1337; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; })();
  const rr = (a, b) => a + (b - a) * rand();

  /* =====================================================================
     1. RENDERER · ESCENA · CÁMARA
     ===================================================================== */
  const canvas = document.getElementById('gl');
  const vw = () => canvas.clientWidth || window.innerWidth;
  const vh = () => canvas.clientHeight || window.innerHeight;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) { C.enterFallback('webgl1'); return; }
  renderer.setClearColor(0x000000, 1);
  renderer.autoClear = false;
  renderer.toneMapping = THREE.NoToneMapping;       // el revelado de color se hace en el último pase
  const BASE = Math.min(window.devicePixelRatio || 1, Q.dprMax);
  let dpr = BASE;                                   // puntos dibujados por punto de pantalla; sube si el equipo va sobrado (ver `extraSharp`)
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  let running = true;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    running = false;
    C.enterFallback('context-lost');
  }, false);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.03);
  const camera = new THREE.PerspectiveCamera(28, vw() / vh(), 0.05, 200);
  camera.layers.enable(1);                          // capa 1: fondo y partículas (no salen en el reflejo del piso)
  scene.add(camera);

  /* =====================================================================
     2. CADENA DE IMAGEN: fondo → escena → enfoque → brillo → revelado
     ===================================================================== */
  const HF = THREE.HalfFloatType;
  const makeRT = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: HF, depthBuffer: false, ...o });
  const rtBg = makeRT(Q.bgW, Q.bgW * 0.5625);
  rtBg.texture.wrapS = rtBg.texture.wrapT = THREE.MirroredRepeatWrapping;
  const rtScene = makeRT(vw() * dpr, vh() * dpr, { depthBuffer: true, samples: Q.msaa, depthTexture: new THREE.DepthTexture(2, 2) });
  const rtHalf = makeRT(4, 4), rtDof = makeRT(4, 4), rtFill = makeRT(4, 4), rtTile = makeRT(4, 4), rtTile2 = makeRT(4, 4);
  const LEVELS = 5;
  const rtDown = Array.from({ length: LEVELS }, () => makeRT(4, 4));
  const rtUp = Array.from({ length: LEVELS - 1 }, () => makeRT(4, 4));

  const fsScene = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsGeo = new THREE.BufferGeometry();
  fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  fsGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const fsMesh = new THREE.Mesh(fsGeo);
  fsMesh.frustumCulled = false;
  fsScene.add(fsMesh);
  const fsMat = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false });
  const blit = (mat, rt) => { fsMesh.material = mat; renderer.setRenderTarget(rt); renderer.render(fsScene, fsCam); };

  const V2 = (x = 1, y = 1) => ({ value: new THREE.Vector2(x, y) });
  const uTime = { value: 0 }, uRes = V2(), uMirror = { value: 0 };          // uMirror: 1 mientras se dibuja el reflejo del piso

  const halfMat = fsMat(HALF_FRAG, {
    tColor: { value: rtScene.texture }, tDepth: { value: rtScene.depthTexture }, uTexel: V2(),
    uNear: { value: camera.near }, uFar: { value: camera.far }, uFocus: { value: 3 }, uAp: { value: 1 },
  });
  const tileMat = fsMat(TILE_FRAG, { tHalf: { value: rtHalf.texture } }), spreadMat = fsMat(TILE_FRAG, { tHalf: { value: rtTile.texture } }, { DILATE: 1 });
  const dofMat = fsMat(DOF_FRAG, { tHalf: { value: rtHalf.texture }, tTile: { value: rtTile2.texture }, uTexel: V2(), uR: { value: 12 } }, { TAPS: Q.dofTaps });
  const fillMat = fsMat(FILL_FRAG, { tSrc: { value: rtDof.texture }, uTexel: V2() });
  const downMat = fsMat(DOWN_FRAG, { tSrc: { value: null }, uTexel: V2(), uFirst: { value: 0 } });
  const upMat = fsMat(UP_FRAG, { tSrc: { value: null }, tAdd: { value: null }, uTexel: V2(), uSpread: { value: 1 } });
  const finalMat = fsMat(FINAL_FRAG, {
    tScene: { value: rtScene.texture }, tDof: { value: rtFill.texture }, tBloom: { value: rtUp[0].texture },
    uRes, uDofTexel: V2(), uTime, uBloom: { value: 0.5 }, uExp: { value: 1 }, uFlash: { value: 0 }, uAberr: { value: 0 }, uBlur: { value: 0 },
    uVignette: { value: 0.8 }, uText: { value: new THREE.Vector4() }, uTextK: { value: 0 }, uHud: { value: new THREE.Vector3(...C.hud) },
    tDepth: { value: rtScene.depthTexture }, uZ: { value: 1 - camera.near / camera.far },
  }, Q.msaa ? {} : { AA: 1 });

  /* =====================================================================
     3. FONDOS — los 8 PNG, suavizados para que no se vean puntos ni bandas
     ===================================================================== */
  const toLin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; toLin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function softBackground(src) {
    const w = 192, h = 108, n = w * h;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    // Mediana 5×5 por luminancia: quita los puntos sueltos del PNG sin tocar el degradado
    const lum = new Float32Array(n), med = new Float32Array(n * 3), win = new Float32Array(25), wi = new Int32Array(25);
    for (let i = 0; i < n; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let k = 0;
      for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) {
        const j = clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1), v = lum[j];
        let m = k++;
        while (m > 0 && win[m - 1] > v) { win[m] = win[m - 1]; wi[m] = wi[m - 1]; m--; }
        win[m] = v; wi[m] = j;
      }
      const j = wi[12] * 4, o = (y * w + x) * 3;
      med[o] = toLin[d[j]]; med[o + 1] = toLin[d[j + 1]]; med[o + 2] = toLin[d[j + 2]];
    }
    // Desenfoque separable en coma flotante: elimina las bandas de 8 bits
    const R = 5, ker = []; let ks = 0;
    for (let i = -R; i <= R; i++) { const v = Math.exp(-0.5 * (i / 2.2) ** 2); ker.push(v); ks += v; }
    const tmp = new Float32Array(n * 3), out = new Uint16Array(n * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let a = 0; for (let i = -R; i <= R; i++) a += ker[i + R] * med[(y * w + clamp(x + i, 0, w - 1)) * 3 + c];
      tmp[(y * w + x) * 3 + c] = a / ks;
    }
    const half = THREE.DataUtils.toHalfFloat, one = half(1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = ((h - 1 - y) * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let a = 0; for (let i = -R; i <= R; i++) a += ker[i + R] * tmp[(clamp(y + i, 0, h - 1) * w + x) * 3 + c];
        out[o + c] = half(a / ks);
      }
      out[o + 3] = one;
    }
    const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, HF);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.needsUpdate = true;
    return t;
  }
  const okImg = (im) => im && im.complete && im.naturalWidth > 0;
  const bgTex = [];
  for (let i = 0; i < C.images.length; i++) {
    bgTex.push(softBackground(okImg(C.images[i]) ? C.images[i] : C.placeholder(i)));
    C.setProgress(0.32 + 0.14 * (i + 1) / C.images.length);
    await pause();
  }

  const bgMat = fsMat(BG_FRAG, {
    tA: { value: bgTex[0] }, tB: { value: bgTex[0] }, uMix: { value: 0 }, uTime, uAspect: { value: 1.78 },
    uZoom: { value: 1.15 }, uGain: { value: 1.1 }, uHaze: { value: 0.5 }, uHazeCol: { value: new THREE.Color() },
    uRays: { value: 0 }, uDistort: { value: 0 }, uRoll: { value: 0 }, uOff: V2(0, 0),
  });
  const backdrop = new THREE.Mesh(fsGeo, new THREE.ShaderMaterial({
    uniforms: { tBg: { value: rtBg.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }',
    fragmentShader: 'uniform sampler2D tBg; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tBg, vUv).rgb, 1.0); }',
  }));
  backdrop.frustumCulled = false; backdrop.renderOrder = -100; backdrop.layers.set(1);
  scene.add(backdrop);

  // Suma de luz con color ya multiplicado (partículas, haces, estelas)
  const additive = (m) => {
    m.transparent = true; m.depthWrite = false;
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation;
    m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor;
    return m;
  };

  /* =====================================================================
     4. LATAS — cuerpo con la etiqueta de la foto, tapa con anilla,
        gotas de agua reales en el shader, escarcha y paso a líquido
     ===================================================================== */
  /* La foto se sube a tamaño completo (en celular, a tres cuartos). Va multiplicada por su transparencia: así el borde no se ensucia. */
  const photoTex = (img) => {
    let src = img;
    if (Q.photo < 1 && img.naturalWidth) {
      src = document.createElement('canvas'); src.width = Math.round(img.naturalWidth * Q.photo); src.height = Math.round(img.naturalHeight * Q.photo);
      const g = src.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, src.width, src.height);
    }
    const t = new THREE.Texture(src);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(16, maxAniso); t.premultiplyAlpha = true; t.needsUpdate = true;
    return t;
  };
  const plainPhoto = (hex) => { const c = document.createElement('canvas'); c.width = 400; c.height = 936; const g = c.getContext('2d'); g.fillStyle = '#c9ccd2'; g.fillRect(18, 14, 364, 912); g.fillStyle = hex; g.fillRect(18, 180, 364, 520); return c; };
  const sideTex = (rows) => {
    const n = 128, d = new Uint16Array(n * 2 * 4), h = THREE.DataUtils.toHalfFloat;
    for (let y = 0; y < n; y++) for (let k = 0; k < 2; k++) { const o = ((n - 1 - y) * 2 + k) * 4; for (let c = 0; c < 3; c++) d[o + c] = h(rows ? rows[k][y * 3 + c] : 0.6); d[o + 3] = h(1); }
    const t = new THREE.DataTexture(d, 2, n, THREE.RGBAFormat, HF); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };

  const bodyGeo = canBody(Q.mobile ? 80 : 144), lidGeo = canLid(Q.mobile ? 48 : 80), crustGeo = canCrust();
  const lidMat = new THREE.MeshStandardMaterial({ color: '#cfd2d8', metalness: 1, roughness: 0.24, envMapIntensity: 1.25 });

  function canMaterial(u, crust) {
    const m = new THREE.MeshPhysicalMaterial({ map: u.map, roughness: 0.42, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.12, envMapIntensity: 1, side: crust ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: !!crust && Q.msaa > 0 });
    if (crust) m.defines.CRUST = 1;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u.shared);
      sh.vertexShader = /* glsl */`
        uniform float uMorph; uniform float uTime;
        varying vec3 vObj; varying vec3 vAxisV; varying vec3 vLiq;
        float blobR(vec3 d) { return 0.41 * (1.0 + 0.060 * sin(dot(d, vec3(1.7, 0.9, -0.6)) + uTime * 0.9) + 0.050 * sin(dot(d, vec3(-1.1, 2.1, 0.8)) - uTime * 0.7 + 1.3) + 0.032 * sin(dot(d, vec3(0.9, -1.4, 2.6)) + uTime * 1.15 + 2.1) + 0.018 * sin(dot(d, vec3(3.4, 2.2, 1.2)) - uTime * 1.5)); }
      ` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vec3 mDir = normalize(position + vec3(0.0, 1e-4, 0.0));
          vec3 mPos = position;
          // Primero la etiqueta se vuelve líquido con forma de lata (hasta 0.3), luego se redondea y al final es una gota
          if (uMorph > 0.30) {
            float s1 = smoothstep(0.30, 0.66, uMorph), s2 = smoothstep(0.46, 1.0, uMorph);
            vec3 ax2 = vec3(9.4, 2.9, 9.4), nE = normalize(mDir * ax2);
            mPos = mDir * mix(mix(length(position), inversesqrt(dot(mDir * mDir, ax2)), s1), blobR(mDir), s2);
            vec3 t1 = normalize(cross(mDir, vec3(0.31, 0.93, 0.17))), t2 = cross(mDir, t1);
            vec3 a = normalize(mDir + t1 * 0.03), b = normalize(mDir + t2 * 0.03);
            vec3 c0 = mDir * blobR(mDir), mN = normalize(cross(a * blobR(a) - c0, b * blobR(b) - c0));
            objectNormal = normalize(mix(mix(objectNormal, nE, s1), mN * sign(dot(mN, mDir)), s2));
          }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vObj = position;
          vAxisV = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
          transformed = mPos; vLiq = mPos;`);
      sh.fragmentShader = CAN_PARS + sh.fragmentShader
        .replace('#include <map_fragment>', CAN_MAP)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = canRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = canMetal;')
        .replace('#include <normal_fragment_maps>', CAN_NORMAL)
        .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal = ccN;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += canGlow;')
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          material.clearcoat = mix(material.clearcoat * (1.0 - frost * 0.85), 0.22 + 0.78 * smoothstep(0.04, 0.45, clamp(dot(ccN, normalize(vViewPosition)), 0.0, 1.0)), lq);
          material.clearcoatRoughness = mix(clamp(material.clearcoatRoughness + frost * 0.5, 0.05, 1.0), 0.04, lq);`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          gl_FragColor = vec4(min(gl_FragColor.rgb, vec3(mix(${crust ? '1.05' : '2.4'}, 1.6, lq))), crustA);`);
      sh.fragmentShader = sh.fragmentShader.replace('material.clearcoat = mix(', 'material.specularColor *= 1.0 - lq; material.specularF90 *= 1.0 - lq;\n          material.clearcoat = mix(');
    };
    m.customProgramCacheKey = () => 'lata' + (crust ? 'c' : '');
    return m;
  }
  function makeCan(name, hex, absorb, light, seed) {
    const img = C.labelImages[name], map = photoTex(okImg(img) ? img : plainPhoto(hex));
    const shared = {
      uTime, uMirror, uMorph: { value: 0 }, uFrost: { value: 0 }, uSweep: { value: -2 }, uSweepI: { value: 0 }, uLabel: { value: 0.3 }, uTint: { value: new THREE.Color(1, 1, 1) },
      uAbs: { value: new THREE.Vector3(...absorb) }, uLight: { value: new THREE.Color(light) }, tBg: { value: rtBg.texture }, tSide: { value: sideTex((C.DATA.sides || {})[name]) }, uRes,
    };
    const group = new THREE.Group();
    group.rotation.order = 'XZY';
    const mat = canMaterial({ map, shared }, false), crustMat = canMaterial({ map, shared }, true);
    const body = new THREE.Mesh(bodyGeo, mat), lid = new THREE.Mesh(lidGeo, lidMat), crust = new THREE.Mesh(crustGeo, crustMat);
    group.add(body, lid, crust);
    scene.add(group);
    return { group, body, lid, crust, mat, crustMat, map, u: shared, seed, az: 0, first: true };
  }
  const canA = makeCan('raspberry', '#e0417e', [0.10, 2.30, 0.95], '#ff4f86', 0.3);
  const canB = makeCan('green_apple', '#8cc63a', [0.95, 0.10, 2.40], '#b9f25a', 2.1);
  const canO = makeCan('original', '#f0d21c', [0.00, 0.10, 1.95], '#ffe23c', 4.0);
  const CANS = [[canA, 'A'], [canB, 'B'], [canO, 'O']];
  // Gotas sueltas que acompañan a cada lata cuando se hace líquido: dejan ver el fondo teñido de su sabor
  const dropMat = new THREE.ShaderMaterial({
    uniforms: { tBg: { value: rtBg.texture }, uRes },
    vertexShader: 'varying vec3 vN; varying vec3 vC; varying vec3 vP; void main() { vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vC = instanceColor; vP = mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */`
      uniform sampler2D tBg; uniform vec2 uRes; varying vec3 vN; varying vec3 vC; varying vec3 vP;
      void main() {
        vec3 N = normalize(vN); float nv = clamp(dot(N, normalize(-vP)), 0.0, 1.0);
        vec3 col = textureLod(tBg, gl_FragCoord.xy / uRes - N.xy * 0.12, 0.0).rgb * mix(vec3(1.0), vC, 0.7) * 1.3;
        col += vC * (0.14 + 0.86 * smoothstep(0.35, -0.90, N.y + N.x * 0.30));                              // la luz se junta abajo, como en una lente
        col *= 0.50 + 0.50 * smoothstep(0.0, 0.55, nv);
        col += smoothstep(0.955, 0.990, dot(N, normalize(vec3(-0.42, 0.52, 0.74)))) * 1.1 + smoothstep(0.90, 1.0, dot(N, normalize(vec3(0.45, 0.30, 0.55)))) * 0.10;
        gl_FragColor = vec4(min(col, vec3(1.6)), 1.0);
      }`,
  });
  const drops = (() => {
    const n = Q.mobile ? 24 : 42, mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 20), dropMat, n), tint = ['#ea2f74', '#8fdc1e', '#f6d62a'].map((h) => new THREE.Color(h)), data = [];
    for (let i = 0; i < n; i++) { mesh.setColorAt(i, tint[i % 3]); data.push({ a: rand() * TAU, e: rr(-0.95, 1.0), R: rr(0.47, 0.78), s: 0.007 + Math.pow(rand(), 2.6) * 0.045, w: rr(0.15, 0.5) * (i & 1 ? 1 : -1), p: rand() * TAU, stg: rand() }); }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.visible = false;
    scene.add(mesh);
    return { mesh, data };
  })();
  C.setProgress(0.5);
  await pause();

  /* =====================================================================
     5. PARTÍCULAS
     ===================================================================== */
  const PU = {
    uTime, uBox: { value: new THREE.Vector3(14, 10, 26) }, uCam: { value: new THREE.Vector3() },
    uFlow: { value: 0 }, uRise: { value: 0 }, uConverge: { value: 0 }, uCenter: { value: new THREE.Vector3(0, 0.12, -0.9) },
    uRingR: { value: 1.15 }, uFocus: { value: 4 }, uAperture: { value: 0.3 }, uProj: { value: 1000 }, uPR: { value: dpr },
    uColA: { value: new THREE.Color() }, uColB: { value: new THREE.Color() }, uAlpha: { value: 0.8 }, uAmt: { value: 1 }, uBub: { value: 0 },
    uQuiet: { value: new THREE.Vector4(0, 0, 0, 0) }, uQuietK: { value: 0 },
  };
  const particles = (() => {
    const n = Q.particles, g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), rnd = new Float32Array(n * 4), size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = rand() - 0.5;
      for (let k = 0; k < 4; k++) rnd[i * 4 + k] = rand();
      size[i] = 0.005 + Math.pow(rand(), 4) * 0.034;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const mat = additive(new THREE.ShaderMaterial({
      uniforms: PU,
      vertexShader: /* glsl */`
        attribute vec4 aRnd; attribute float aSize;
        uniform float uTime; uniform float uFlow; uniform float uRise; uniform float uConverge; uniform float uRingR; uniform float uAmt; uniform float uBub;
        uniform float uFocus; uniform float uAperture; uniform float uProj; uniform float uPR; uniform float uAlpha; uniform vec4 uQuiet; uniform float uQuietK;
        uniform vec3 uBox; uniform vec3 uCam; uniform vec3 uCenter; uniform vec3 uColA; uniform vec3 uColB;
        varying vec3 vCol; varying float vA; varying float vBok; varying float vBub;
        float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
        void main() {
          vec3 p = position * uBox;
          float t = uTime;
          p += vec3(sin(t * 0.21 + aRnd.x * 6.2831), cos(t * 0.17 + aRnd.y * 6.2831), sin(t * 0.19 + aRnd.z * 6.2831)) * (0.12 + 0.3 * aRnd.w);
          p.y += uRise * (0.5 + aRnd.y) + t * (0.035 * (aRnd.z - 0.25) + uBub * (0.10 + 0.16 * aRnd.y));
          p.z += uFlow * (0.7 + 0.6 * aRnd.z);
          vec3 rel = mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox;
          vec3 wp = uCam + rel;
          // Anillo final alrededor de las latas
          float ang = aRnd.x * 6.2831853 + t * (0.05 + 0.10 * aRnd.y);
          float q = aRnd.z * 2.0 - 1.0;
          float rad = uRingR * (1.0 + 0.16 * q * abs(q) * abs(q)) + (aRnd.w > 0.86 ? 0.35 * (aRnd.y) : 0.0);
          vec3 ring = uCenter + vec3(cos(ang) * rad, sin(ang) * rad, (aRnd.w - 0.5) * 0.3);
          float cv = smoothstep(0.0, 1.0, clamp(uConverge * 1.5 - aRnd.y * 0.5, 0.0, 1.0));
          wp = mix(wp, ring, cv);
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          float depth = max(-mv.z, 0.001);
          float sizePx = aSize * uProj / depth * (1.0 + uBub * 0.7) * mix(1.0, 0.55, cv);
          float coc = min(uAperture * abs(depth - uFocus) / depth, 1.3) * uProj * 0.0085 * (1.0 - cv);
          float total = min(sizePx + coc, 90.0 * uPR);
          float energy = (sizePx * sizePx + 2.0) / (total * total + 2.0);
          float on = step(aRnd.y, mix(uAmt, 1.0, cv));
          gl_Position = projectionMatrix * mv;
          vec2 nd = gl_Position.xy / max(gl_Position.w, 0.001);
          float quiet = uQuietK * band(nd.x, uQuiet.x, uQuiet.z, 0.10) * band(nd.y, uQuiet.y, uQuiet.w, 0.12);
          vA = on * uAlpha * clamp(energy, 0.03, 1.0) * smoothstep(0.1, 0.7, depth) * (1.0 - smoothstep(12.0, 20.0, depth)) * (0.35 + 0.65 * aRnd.w) * (1.0 + cv * 0.9) * (1.0 - 0.96 * quiet);
          vBok = smoothstep(2.5 * uPR, 10.0 * uPR, coc);
          vBub = uBub * step(0.35, aRnd.x);
          vCol = mix(uColA, uColB, step(0.72, aRnd.w)) * mix(1.5, 2.3, cv);
          gl_PointSize = max(total, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vCol; varying float vA; varying float vBok; varying float vBub;
        void main() {
          vec2 d = gl_PointCoord * 2.0 - 1.0;
          float r = length(d);
          if (r > 1.0 || vA < 0.002) discard;
          float soft = exp(-r * r * 3.8);
          float disc = (1.0 - smoothstep(0.80, 1.0, r)) * (0.55 + 0.35 * smoothstep(0.4, 0.95, r));
          float s = mix(soft, disc, vBok);
          // Burbuja: borde brillante, centro casi vacío y dos reflejos
          float rim = smoothstep(0.62, 0.90, r) * (1.0 - smoothstep(0.92, 1.0, r));
          float hl = exp(-dot(d - vec2(-0.38, -0.42), d - vec2(-0.38, -0.42)) * 26.0) * 1.6 + exp(-dot(d - vec2(0.4, 0.45), d - vec2(0.4, 0.45)) * 34.0) * 0.6;
          s = mix(s, rim * 0.75 + hl + 0.05, vBub);
          s *= vA;
          gl_FragColor = vec4(vCol * s, s);
        }`,
    }));
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false; pts.renderOrder = 5; pts.layers.set(1);
    scene.add(pts);
    return pts;
  })();

  // Estelas de velocidad del túnel: cintas de luz con los colores de los tres sabores
  const SU = { uCam: PU.uCam, uBox: { value: new THREE.Vector3(12, 8, 26) }, uFlow: PU.uFlow, uStretch: { value: 0 }, uAlpha: { value: 0 }, uRes };
  const streaks = (() => {
    const n = Q.streaks, g = new THREE.BufferGeometry(), idx = [];
    const pos = new Float32Array(n * 12), rnd = new Float32Array(n * 16), end = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const v = [rand() - 0.5, rand() - 0.5, rand() - 0.5], r = [rand(), rand(), rand(), rand()];
      for (let k = 0; k < 4; k++) { pos.set(v, (i * 4 + k) * 3); rnd.set(r, (i * 4 + k) * 4); end.set([k >> 1, (k & 1) * 2 - 1], (i * 4 + k) * 2); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 2));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, additive(new THREE.ShaderMaterial({
      uniforms: SU, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec4 aRnd; attribute vec2 aEnd;
        uniform vec3 uCam; uniform vec3 uBox; uniform float uFlow; uniform float uStretch; uniform float uAlpha; uniform vec2 uRes;
        varying float vA; varying vec3 vC; varying vec2 vE;
        void main() {
          vec3 p = position * uBox;
          p.z += uFlow * (0.7 + 0.6 * aRnd.z);
          vec3 wp = uCam + mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox;
          wp.xy += normalize(wp.xy - uCam.xy + 1e-3) * 1.2;
          float len = uStretch * (0.4 + aRnd.x);
          vec4 a = viewMatrix * vec4(wp, 1.0), b = viewMatrix * vec4(wp - vec3(0.0, 0.0, len), 1.0);
          float depth = -a.z;
          a.z = min(a.z, -0.12); b.z = min(b.z, -0.12);
          vec4 ca = projectionMatrix * a, cb = projectionMatrix * b, c = aEnd.x < 0.5 ? ca : cb;
          vec2 dir = (cb.xy / cb.w - ca.xy / ca.w) * uRes; dir = length(dir) > 1e-4 ? normalize(dir) : vec2(1.0, 0.0);
          float w = max(0.010 * (0.5 + aRnd.w) * projectionMatrix[1][1] * uRes.y * 0.5 / c.w, 0.75);
          c.xy += vec2(-dir.y, dir.x) * aEnd.y * w * 2.0 / uRes * c.w;
          gl_Position = c;
          vE = vec2(aEnd.x, aEnd.y);
          vA = uAlpha * smoothstep(0.2, 1.5, depth) * (1.0 - smoothstep(9.0, 13.0, depth)) * (0.35 + 0.65 * aRnd.w);
          vC = aRnd.y < 0.34 ? vec3(1.6, 0.16, 0.42) : (aRnd.y < 0.55 ? vec3(1.5, 1.1, 0.16) : (aRnd.y < 0.72 ? vec3(0.55, 1.4, 0.20) : (aRnd.y < 0.84 ? vec3(0.20, 0.95, 1.6) : vec3(1.35, 1.25, 1.2))));
        }`,
      fragmentShader: 'varying float vA; varying vec3 vC; varying vec2 vE; void main() { float a = vA * (1.0 - vE.x) * (1.0 - vE.y * vE.y); gl_FragColor = vec4(vC * a, a); }',
    })));
    mesh.frustumCulled = false; mesh.layers.set(1);
    scene.add(mesh);
    return mesh;
  })();

  // Salpicadura del brindis: chorros que se rompen en gotas y rocío fino, desde los dos puntos donde chocan las latas
  const BU = { uB: { value: 0 }, uO1: { value: new THREE.Vector3() }, uO2: { value: new THREE.Vector3() }, uRes, tBg: { value: rtBg.texture }, uKeep: V2(-2, 2), uColA: { value: new THREE.Color('#ff5a90') }, uColB: { value: new THREE.Color('#b4ee4e') }, uColC: { value: new THREE.Color('#ffe25a') } };
  const burst = (() => {
    const n = Q.burst, g = new THREE.BufferGeometry(), idx = [], pos = new Float32Array(n * 12), rnd = new Float32Array(n * 16), end = new Float32Array(n * 8), list = [];
    const dir = (open) => { const th = Math.pow(rand(), 0.75) * open, az = rand() * TAU; return [Math.sin(th) * Math.cos(az), Math.cos(th), Math.sin(th) * Math.sin(az) * 0.8]; };
    for (let j = 0; list.length < n * 0.62; j++) {              // chorro: gotas en la misma dirección, cada vez más separadas
      const d = dir(1.05), sp = 0.30 + Math.pow(rand(), 1.3) * 1.05, w = 0.0062 + Math.pow(rand(), 2.0) * 0.0115, col = rand(), dl = rand() * 0.10, m = 9 + Math.floor(rand() * 9);
      for (let q = 0; q < m; q++) {
        const f = q / (m - 1), k = sp * (0.32 + 0.68 * f), e = 0.045 * f;
        list.push([d[0] * k + rr(-e, e), d[1] * k + rr(-e, e), d[2] * k + rr(-e, e), dl + (1 - f) * 0.05, col, j % 2, q === m - 1 ? w * rr(1.3, 2.0) : w * rr(0.45, 1.1)]);
      }
    }
    for (let i = list.length; i < n; i++) { const d = dir(1.40), k = 0.22 + Math.pow(rand(), 1.3) * 1.35; list.push([d[0] * k, d[1] * k, d[2] * k, rand() * 0.12, rand(), i % 2, 0.0018 + Math.pow(rand(), 2.6) * 0.0105]); }
    list.length = n;
    list.forEach((o, i) => {
      for (let k = 0; k < 4; k++) { pos.set(o.slice(0, 3), (i * 4 + k) * 3); rnd.set(o.slice(3), (i * 4 + k) * 4); end.set([(k >> 1) * 2 - 1, (k & 1) * 2 - 1], (i * 4 + k) * 2); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 2));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: BU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec4 aRnd; attribute vec2 aEnd; uniform float uB; uniform vec3 uO1; uniform vec3 uO2; uniform vec2 uRes; uniform vec2 uKeep; uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC;
        varying float vA; varying vec3 vC; varying vec2 vE; varying vec2 vR; varying float vS;
        vec3 path(float t) { return position * (1.0 - pow(1.0 - t, 2.2)) * 1.05 - vec3(0.0, 1.10 * t * t, 0.0); }
        void main() {
          float t = clamp(uB * 1.2 - aRnd.x, 0.0, 0.98), side = aRnd.z; vec3 o = side < 0.5 ? uO1 : uO2;
          vec4 mv = viewMatrix * vec4(o + path(t), 1.0), m2 = viewMatrix * vec4(o + path(t + 0.02), 1.0);
          vec2 vel = (m2.xy - mv.xy) / 0.02; float sp = length(vel); vec2 dir = sp > 1e-4 ? vel / sp : vec2(0.0, 1.0);
          float st = 1.0 + min(sp * 0.60, 1.9), px = -mv.z * 1.3 / (projectionMatrix[1][1] * uRes.y);     // nunca más fina que un píxel
          float rad = max(aRnd.w * (1.0 - 0.30 * t), px), wd = rad / pow(st, 0.35), ln = rad * st;
          vec4 c = projectionMatrix * mv; vec2 nd = c.xy / c.w;
          mv.xy += dir * aEnd.x * ln + vec2(-dir.y, dir.x) * aEnd.y * wd;
          vA = smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.62, 0.98, t)) * min(1.0, aRnd.w / px + 0.25);
          vA *= 1.0 - (1.0 - smoothstep(uKeep.x, uKeep.x + 0.14, nd.x)) * smoothstep(uKeep.y - 0.12, uKeep.y, nd.y);   // el logo queda libre
          vC = aRnd.y < 0.62 ? (side < 0.5 ? uColA : uColB) : uColC;
          vE = aEnd; vR = vec2(-dir.y, dir.x); vS = clamp((st - 1.0) * 0.8, 0.0, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tBg; uniform vec2 uRes; varying float vA; varying vec3 vC; varying vec2 vE; varying vec2 vR; varying float vS;
        void main() {
          vec2 e = vec2(vE.x, vE.y / mix(1.0, mix(0.30, 1.0, smoothstep(-1.0, 0.45, vE.x)), vS));           // la cola se afina: forma de gota
          float r = length(e), fw = fwidth(r); if (r > 1.0 || vA < 0.004) discard;
          vec2 up = vec2(e.x * vR.y - e.y * -vR.x, -e.x * vR.x + e.y * vR.y);                                // orientación en pantalla
          float z = sqrt(max(1.0 - r * r, 0.0)), low = up.x * 0.30 - up.y;
          vec3 back = textureLod(tBg, gl_FragCoord.xy / uRes - up * 0.10, 0.0).rgb;
          vec3 col = back * mix(vec3(1.0), vC, 0.75) * 1.5 + vC * (0.20 + 0.95 * smoothstep(-0.35, 0.95, low));  // la luz atraviesa la gota y se junta abajo
          col *= 0.55 + 0.45 * smoothstep(0.0, 0.65, z);
          col += smoothstep(0.30, 0.08, length(up - vec2(-0.30, 0.42))) * 1.2;
          gl_FragColor = vec4(min(col, vec3(1.8)), vA * (1.0 - smoothstep(1.0 - max(fw * 1.5, 0.06), 1.0, r)) * (0.80 + 0.20 * (1.0 - z)));
        }`,
    }));
    mesh.frustumCulled = false; mesh.renderOrder = 7;
    scene.add(mesh);
    return mesh;
  })();
  C.setProgress(0.55);
  await pause();

  /* =====================================================================
     6. ESCENARIOS — frutas, hielo, piso, luces y túnel
     ===================================================================== */
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const camPos = new THREE.Vector3(), target = new THREE.Vector3(), viewProj = new THREE.Matrix4();
  const text = C.text;                                // caja del titular visible, en coordenadas de pantalla (-1..1), y su fuerza `k`
  const band = (x, a, b, s) => smooth(a - s, a + s, x) * (1 - smooth(b - s, b + s, x));
  /* Coloca una instancia. La encoge si va a chocar con la cámara, si tapa alguna lata
     o si cae detrás del texto: producto y titulares quedan siempre despejados. */
  const guards = [];
  function put(mesh, i, x, y, z, rx, ry, rz, sx, sy, sz, free) {
    const big = Math.max(sx, sy, sz);
    let k = smooth(0.35 + big, 1.0 + big, Math.hypot(x - camPos.x, y - camPos.y, z - camPos.z));
    if (!free) for (const g of guards) {
      const tt = ((x - camPos.x) * g.x + (y - camPos.y) * g.y + (z - camPos.z) * g.z) / g.l2;
      if (tt > 0 && tt < 0.97) {
        const qx = x - camPos.x - g.x * tt, qy = y - camPos.y - g.y * tt, qz = z - camPos.z - g.z * tt;
        const side = Math.hypot(qx, qz) / 0.40, up = Math.abs(qy) / 0.84;               // silueta de la lata: más alta que ancha
        k = Math.min(k, smooth(0.75, 1.15, Math.hypot(side, up) / (0.35 + 0.65 * tt) - big * 1.3));
      }
    }
    if (k > 0.001 && free !== 2) {
      const e = viewProj.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15];
      if (w > 0.05) {
        const nx = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w, ny = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w, py = big * camera.projectionMatrix.elements[5] / w, px = py / camera.aspect;
        k *= 1 - text.k * band(nx, text.x0 - px, text.x1 + px, 0.05) * band(ny, text.y0 - py, text.y1 + py, 0.08);
        for (const h of C.keep) if (ny + py > h.y0 - 0.06) k *= 1 - band(nx, h.x0 - px, h.x1 + px, 0.05) * smooth(h.y0 - py - 0.06, h.y0 - py + 0.02, ny);
      }
    }
    _p.set(x, y, z); _e.set(rx, ry, rz); _q.setFromEuler(_e); _s.set(sx * k, sy * k, sz * k);
    mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  function inst(geo, mat, n, gen, colors) {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    const data = [], col = new THREE.Color();
    for (let i = 0; i < n; i++) { data.push(gen(i)); if (colors) mesh.setColorAt(i, col.set(colors[i % colors.length])); }
    scene.add(mesh);
    return { mesh, data };
  }
  const backOut = (t) => { const c = 1.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const appear = (amt, stg) => { const k = clamp((amt - stg * 0.45) / 0.55, 0, 1); return k <= 0 ? 0 : backOut(k); };
  const orbGen = (r0, r1, y0, y1, s0, s1) => (i) => ({
    R: mix(r0, r1, Math.pow(rand(), 0.8)), y: rr(y0, y1), a: rand() * TAU, w: rr(0.03, 0.12) * (i % 2 ? 1 : -1), bob: rr(0.02, 0.09), sp: rr(0.3, 0.9),
    s: mix(s0, s1, Math.pow(rand(), 1.4)), stg: rand(), rx: rand() * TAU, ry: rand() * TAU, rz: rand() * TAU,
  });

  // ── Frambuesa: frutas en dos tonos, gotas de jugo y hojas
  const berryMat = new THREE.MeshPhysicalMaterial({ color: '#d8143f', vertexColors: true, roughness: 0.32, clearcoat: 0.65, clearcoatRoughness: 0.14, envMapIntensity: 0.95, emissive: '#6a0620', emissiveIntensity: 0.55 });
  const pinkMat = new THREE.MeshPhysicalMaterial({ color: '#ee3a63', vertexColors: true, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.16, envMapIntensity: 0.95, emissive: '#7c0c2c', emissiveIntensity: 0.6 });
  const juiceMat = new THREE.MeshPhysicalMaterial({ color: '#b30430', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25, emissive: '#8a0226', emissiveIntensity: 0.55 });
  const leafMat = new THREE.MeshPhysicalMaterial({ map: leafTexture(), roughness: 0.50, clearcoat: 0.3, clearcoatRoughness: 0.35, side: THREE.DoubleSide, envMapIntensity: 0.8 });
  const cap = (m, v) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(${v.toFixed(2)}));`); }; m.customProgramCacheKey = () => 'tope' + v; };
  cap(berryMat, 1.8); cap(pinkMat, 1.8); cap(juiceMat, 1.8); cap(leafMat, 0.75);
  const bGeo = berryGeo(Q.mobile ? 1 : 2), jGeo = new THREE.SphereGeometry(1, Q.mobile ? 18 : 28, Q.mobile ? 12 : 20), lGeo = leafGeo();
  const rasp = inst(bGeo, berryMat, Q.berry[0], orbGen(0.62, 2.9, -1.15, 1.25, 0.085, 0.16));
  const rasp2 = inst(bGeo, pinkMat, Q.berry[1], orbGen(0.7, 2.8, -1.1, 1.2, 0.09, 0.16));
  const juice = inst(jGeo, juiceMat, Q.berry[2], orbGen(0.50, 2.6, -1.3, 1.4, 0.012, 0.045));
  const leaves = inst(lGeo, leafMat, Q.berry[3], orbGen(0.75, 2.6, -1.0, 1.1, 0.13, 0.22));
  const berrySets = [rasp, rasp2, juice, leaves];

  // ── Manzana verde: enteras, partidas por la mitad y hojas
  const appleMat = new THREE.MeshPhysicalMaterial({ map: appleTexture(), roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.15, envMapIntensity: 0.95, emissive: '#1c3a02', emissiveIntensity: 0.35 });
  const stemMat = new THREE.MeshStandardMaterial({ color: '#5b3c1c', roughness: 0.75 });
  const fleshMat = new THREE.MeshPhysicalMaterial({ map: fleshTexture(), roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide, envMapIntensity: 0.8, emissive: '#5d6a3a', emissiveIntensity: 0.16 });
  cap(appleMat, 1.6); cap(fleshMat, 1.2);
  const aGeo = appleGeo(Q.mobile ? 28 : 48), half = halfAppleGeo(Q.mobile ? 16 : 28);
  const applesGen = orbGen(0.95, 3.1, -2.4, 4.4, 0.21, 0.31), halfGen = orbGen(0.80, 2.7, -2.4, 4.4, 0.20, 0.29);
  const apples = inst(aGeo, appleMat, Q.apple[0], applesGen);
  const stems = { mesh: inst(stemGeo(), stemMat, Q.apple[0], () => 0).mesh, data: apples.data };
  const halfSkin = inst(half.skin, appleMat, Q.apple[1], halfGen);
  const halfFlesh = { mesh: inst(half.flesh, fleshMat, Q.apple[1], () => 0).mesh, data: halfSkin.data };
  const gLeaves = inst(lGeo, leafMat, Q.apple[2], orbGen(0.7, 2.6, -2.4, 4.4, 0.13, 0.22));
  const appleSets = [apples, stems, halfSkin, halfFlesh, gLeaves];

  // ── Limón: rodajas y limones enteros
  const wheelTex = lemonWheelTexture(), skin = lemonSkin();
  const wheelMat = new THREE.MeshPhysicalMaterial({ map: wheelTex, roughness: 0.24, clearcoat: 0.9, clearcoatRoughness: 0.10, envMapIntensity: 0.9, emissive: '#ffffff', emissiveMap: wheelTex, emissiveIntensity: 0.22 });
  const lemonMat = new THREE.MeshPhysicalMaterial({ map: skin.map, bumpMap: skin.bump, bumpScale: 1.6, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.18, envMapIntensity: 0.95, emissive: '#5a3f00', emissiveIntensity: 0.35 });
  cap(wheelMat, 1.5); cap(lemonMat, 1.6);
  const wGeo = lemonWheelGeo(Q.mobile ? 40 : 72), leGeo = lemonGeo(Q.mobile ? 26 : 44);

  // ── Hielo: cubos y cristales
  const iceLit = { value: 1 };
  function iceMaterial(tint, glow, milk, back, ext, stretch, flat) {
    const m = new THREE.MeshPhysicalMaterial({ color: '#05070a', roughness: 0.07, metalness: 0, ior: 1.42, clearcoat: 0.6, clearcoatRoughness: 0.03, envMapIntensity: 1.2, flatShading: !!flat });
    m.defines.ICE_B = Q.mobile ? 2 : 3;
    const u = { uMirror, tBg: { value: rtBg.texture }, uRes, uTint: { value: new THREE.Color(tint) }, uGlow: { value: new THREE.Color(glow) }, uMilk: { value: milk }, uBack: { value: back }, uExt: { value: new THREE.Vector3(...ext) }, uStretch: { value: new THREE.Vector3(...stretch) }, uLit: iceLit };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = ICE_VERT.pars + sh.vertexShader.replace('#include <begin_vertex>', ICE_VERT.main);
      sh.fragmentShader = ICE_PARS + sh.fragmentShader
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 rip = vec3(vnoise3(vObj * 3.1 + vSeed), vnoise3(vObj * 3.1 + 5.0 + vSeed), vnoise3(vObj * 3.1 + 11.0)) - 0.5;
          normal = normalize(normal + (normalize(vAx) * rip.x + normalize(vAy) * rip.y + normalize(vAz) * rip.z) * ${flat ? '0.05' : '0.34'});`)
        .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n clearcoatNormal = normal;')
        .replace('#include <emissivemap_fragment>', ICE_FRAG)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(1.9));');
    };
    m.customProgramCacheKey = () => 'hielo' + (flat ? 'f' : '');
    return m;
  }
  const cubeGeo = (() => {
    const g = new RoundedBoxGeometry(1, 1, 1, Q.mobile ? 3 : 5, 0.15), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {              // cubo derretido: caras apenas hundidas
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = 1 - 0.07 * (1 - Math.min(1, (x * x + y * y + z * z) / 0.62)) + 0.02 * Math.sin(x * 7 + y * 5) * Math.cos(z * 6);
      p.setXYZ(i, x * w, y * w, z * w);
    }
    g.computeVertexNormals();
    return g;
  })();
  const shardGeo = new THREE.LatheGeometry([[0, -1], [0.2, -0.66], [0.25, -0.5], [0.23, 0.5], [0.17, 0.7], [0, 1]].map((p) => new THREE.Vector2(p[0], p[1])), 6);
  const one = [1, 1, 1], iceMat = iceMaterial('#e4f4ff', '#d3ecff', 1.0, 0.16, [0.5, 0.5, 0.5], one), shardMat = iceMaterial('#dcf1ff', '#d6eeff', 0.45, 0.12, [0.215, 1.8, 0.215], [1, 1.875, 1], true), cubeMat = iceMaterial('#f2f6ff', '#eaf0fa', 1.15, 0.66, [0.5, 0.5, 0.5], one);
  const ICE_L = 14;                                    // largo del tramo de hielo que se repite delante de la cámara
  const iceGen = (k) => () => {
    const a = rand() * TAU, d = 0.80 + Math.pow(rand(), 0.95) * 4.2;
    return { x: Math.cos(a) * d * 1.15, y: Math.sin(a) * d * 0.72, z: rand() * ICE_L, rx: rand() * TAU, ry: rand() * TAU, rz: rand() * TAU, s: rr(0.16, 0.36) * (d > 3 ? 1.7 : 1) * k, stg: rand(), w: rr(-0.22, 0.22) };
  };
  const iceC = inst(cubeGeo, iceMat, Q.ice[0], iceGen(1.15)), iceS = inst(shardGeo, shardMat, Q.ice[1], iceGen(1.0));
  const wheels = inst(wGeo, wheelMat, Q.lemon[0], iceGen(0.92)), lemons = inst(leGeo, lemonMat, Q.lemon[1], iceGen(0.80));
  const iceSets = [[iceC, 'ice', 1, 1], [iceS, 'ice', 0.8, 1.5], [wheels, 'lemon', 1, 1], [lemons, 'lemon', 1, 1]];

  /* ── Piezas protagonistas: rodean a cada lata, nítidas y sin taparla. Posición respecto de la lata:
        x a la derecha de la pantalla, y arriba, z hacia la cámara; luego tamaño y giros */
  const heroes = [];
  const hero = (key, can, geo, mat, list) => { const set = inst(geo, mat, list.length, (i) => { const [x, y, z, s, rx, ry, rz] = list[i]; return { x, y, z, s, rx, ry, rz, stg: (i * 0.37) % 1, w: i % 2 ? 1 : -1, ph: i * 1.7 }; }); heroes.push({ ...set, key, can }); };
  hero('berry', 'A', bGeo, berryMat, [[0.50, 0.33, 0.06, 0.112, 0.3, 0.4, 0.5], [0.46, -0.50, 0.20, 0.122, 0.5, 1.2, -0.6], [-0.41, -0.40, 0.10, 0.108, -0.4, 0.3, 0.7], [0.36, 0.62, -0.32, 0.100, 1.1, 0.2, 0.3], [-0.40, 0.50, -0.30, 0.098, 0.2, 2.0, -0.4]]);
  hero('berry', 'A', bGeo, pinkMat, [[0.74, -0.14, -0.20, 0.118, 0.2, 0.9, -0.5], [-0.44, 0.06, -0.24, 0.092, 0.8, 0.1, 0.6]]);
  hero('berry', 'A', lGeo, leafMat, [[0.60, 0.09, -0.04, 0.125, -0.5, 0.5, -1.1], [-0.47, -0.17, 0.02, 0.115, -0.4, -0.5, 1.0], [0.58, -0.68, 0.02, 0.120, -0.6, 0.3, -2.2]]);
  hero('berry', 'A', jGeo, juiceMat, [[0.40, 0.09, 0.20, 0.026, 0, 0, 0], [0.60, -0.32, 0.12, 0.020, 0, 0, 0], [-0.36, -0.20, 0.20, 0.024, 0, 0, 0], [-0.52, 0.26, 0.02, 0.017, 0, 0, 0], [0.82, 0.40, 0, 0.022, 0, 0, 0], [0.42, -0.24, 0.24, 0.014, 0, 0, 0], [-0.33, -0.58, 0.22, 0.019, 0, 0, 0]]);
  hero('lemon', 'O', wGeo, wheelMat, [[-0.50, 0.37, 0.02, 0.190, 0.35, 0.55, 0.2], [0.47, -0.33, 0.12, 0.175, -0.30, -0.60, 0.5], [-0.68, -0.27, -0.16, 0.185, 0.50, 0.30, 0.8], [0.42, 0.46, -0.32, 0.165, -0.40, 0.50, 0.1]]);
  hero('lemon', 'O', leGeo, lemonMat, [[-0.80, 0.10, -0.40, 0.150, 0.3, 0.2, 1.0]]);
  hero('ice', 'O', cubeGeo, iceMat, [[-0.44, 0.01, 0.20, 0.175, 0.5, 0.6, 0.2], [0.44, 0.07, 0.02, 0.155, 0.4, 0.9, 0.5], [-0.43, -0.58, 0.18, 0.200, 0.35, 0.5, -0.2], [0.40, -0.64, 0.06, 0.165, 0.6, 0.3, 0.4], [-0.33, 0.66, -0.26, 0.160, 0.3, 0.8, 0.6]]);
  const HA = [[0.66, 0.04, -0.14, 0.225, 0.25, 0.4, -0.25], [-0.52, -0.46, -0.16, 0.185, 0.35, 1.3, 0.30]], HH = [[0.55, -0.50, 0.12, 0.190, -0.15, 0.45, 0.35], [0.50, 0.54, -0.12, 0.175, 0.10, -0.40, -0.45], [-0.46, 0.44, -0.30, 0.160, 0.05, 0.50, 0.60]];
  hero('apple', 'B', aGeo, appleMat, HA); hero('apple', 'B', stems.mesh.geometry, stemMat, HA);
  hero('apple', 'B', half.skin, appleMat, HH); hero('apple', 'B', half.flesh, fleshMat, HH);
  hero('apple', 'B', lGeo, leafMat, [[0.42, 0.25, 0.08, 0.110, -0.5, 0.4, -0.9], [-0.40, 0.02, -0.06, 0.110, -0.4, -0.4, 0.9], [0.80, -0.26, -0.18, 0.120, -0.5, 0.2, -1.9]]);

  // ── Escenario metálico: piso que refleja, cubos de hielo y haces de luz
  const FLOOR_Y = -0.617;
  const CUBES = [                                      // x, z, tamaño, giro, altura extra (cubo apoyado sobre otro)
    [-1.14, 0.14, 0.24, 0.45], [-1.40, -0.12, 0.21, 1.25], [-1.16, -0.44, 0.25, 0.15], [1.15, 0.12, 0.23, 0.95], [1.43, -0.10, 0.25, 0.30], [1.18, -0.42, 0.20, 1.60],
    [-0.27, 0.52, 0.16, 0.70], [0.30, 0.55, 0.14, 0.25], [-0.72, 0.50, 0.19, 0.20], [0.74, 0.47, 0.18, 1.10], [-1.74, 0.22, 0.18, 0.60],
    [-0.28, -0.52, 0.24, 0.35], [0.30, -0.55, 0.23, 0.85], [-1.86, -0.40, 0.24, 0.25], [-1.27, 0.00, 0.18, 0.85, 0.222], [1.28, 0.02, 0.18, 0.25, 0.238],
    [-0.97, 0.36, 0.13, 1.30], [0.98, 0.40, 0.13, 0.55],
  ];
  const cubes = inst(cubeGeo, cubeMat, CUBES.length, (i) => ({ x: CUBES[i][0], z: CUBES[i][1], s: CUBES[i][2], ry: CUBES[i][3], up: CUBES[i][4] || 0, stg: (i % 7) / 7 }));

  const reflector = new Reflector(new THREE.PlaneGeometry(40, 40), {
    textureWidth: 512, textureHeight: 512, clipBias: 0.003, multisample: 0,
    shader: {
      uniforms: {
        color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tBg: { value: null }, uRes, uHorizon: { value: 0.5 },
        uOpacity: { value: 0 }, uFade: { value: 0.5 }, uPoolColor: { value: new THREE.Color() }, uPool: { value: null }, uSh: { value: null },
      },
      vertexShader: /* glsl */`
        uniform mat4 textureMatrix; varying vec4 vRef; varying vec3 vW;
        void main() { vRef = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform sampler2D tBg; uniform vec2 uRes; uniform float uHorizon; uniform float uOpacity; uniform float uFade;
        uniform vec3 uPool[3]; uniform vec3 uSh[3]; uniform vec3 uPoolColor;
        varying vec4 vRef; varying vec3 vW;
        ${NOISE}
        void main() {
          vec2 uv = vRef.xy / vRef.w;
          float dist = length(vW.xz);
          float dc = 9.0, pool = 0.0, sh = 0.0;
          for (int i = 0; i < 3; i++) {
            float ds = length(vW.xz - uSh[i].xy), dp = length(vW.xz - uPool[i].xy);
            dc = min(dc, mix(9.0, ds, step(0.01, uSh[i].z)));
            pool += exp(-dp * dp * 2.0) * uPool[i].z;
            sh = max(sh, exp(-pow(ds / 0.27, 4.0)) * uSh[i].z);
          }
          // Reflejo que se desenfoca al alejarse de la base de la lata
          float b = 0.0016 + 0.013 * smoothstep(0.18, 1.3, dc);
          float ja = hash12(gl_FragCoord.xy) * 6.2831;
          vec3 refl = vec3(0.0);
          for (int i = 0; i < 12; i++) {
            float fi = (float(i) + 0.5) / 12.0; ja += 2.39996;
            refl += min(textureLod(tDiffuse, uv + vec2(cos(ja), sin(ja) * 1.5) * sqrt(fi) * b, 0.0).rgb, vec3(1.1));
          }
          refl /= 12.0;
          vec2 suv = gl_FragCoord.xy / uRes;
          vec3 bg = vec3(0.0);
          for (int i = 0; i < 6; i++) bg += textureLod(tBg, vec2(mix(0.5, suv.x, 0.8) + (float(i) - 2.5) * 0.035, clamp(2.0 * uHorizon - suv.y + 0.04 + float(i) * 0.05, 0.02, 0.98)), 0.0).rgb / 6.0;
          vec3 base = vec3(0.010, 0.0105, 0.012) + bg * 0.28;
          vec3 col = (base + uPoolColor * pool * 0.72) * (1.0 - 0.88 * sh) + refl * mix(0.62, 0.62 * uFade, smoothstep(0.24, 1.5, dc));
          float edge = 1.0 - smoothstep(3.0, 11.0, dist);
          gl_FragColor = vec4(col, uOpacity * edge);
        }`,
    },
  });
  const mirrorPass = reflector.onBeforeRender;
  reflector.onBeforeRender = function (...a) { uMirror.value = 1; mirrorPass.apply(this, a); uMirror.value = 0; };
  const floor = reflector, FLU = floor.material.uniforms;
  FLU.tBg.value = rtBg.texture; FLU.uRes = uRes;      // Reflector clona los uniforms: se enlazan aquí
  FLU.uPool.value = CANS.map(() => new THREE.Vector3()); FLU.uSh.value = CANS.map(() => new THREE.Vector3());
  floor.material.transparent = true; floor.material.depthWrite = false;
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y; floor.renderOrder = -10;
  scene.add(floor);

  const coneMat = additive(new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 }, uColor: { value: new THREE.Color() }, uTime }, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW;
      void main() {
        vH = position.y / 5.0 + 0.5;
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uI; uniform vec3 uColor; uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW;
      ${NOISE}
      void main() {
        float f = pow(abs(dot(normalize(vN), normalize(vV))), 3.0);
        float n = fbm(vec2(atan(vW.x, vW.z) * 2.0 + uTime * 0.05, vW.y * 1.1 - uTime * 0.16));
        float a = f * smoothstep(0.0, 0.35, vH) * (0.5 + 0.7 * n) * uI * 0.075;
        gl_FragColor = vec4(uColor * a, a);
      }`,
  }));
  const coneGeo = new THREE.CylinderGeometry(0.10, 0.86, 5.0, 48, 1, true);
  const cones = CANS.map(() => { const c = new THREE.Mesh(coneGeo, coneMat); c.position.y = FLOOR_Y + 2.5; c.renderOrder = 3; c.layers.set(1); scene.add(c); return c; });

  // ── Túnel: aros de luz de los tres sabores; por dentro pasan frutas y hielo
  const neon = new THREE.ShaderMaterial({
    fog: true, uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vC;\n#include <fog_pars_vertex>\nvoid main() { vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = mat3(modelViewMatrix) * mat3(instanceMatrix) * normal; vP = mvPosition.xyz; vC = instanceColor; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vC;\n#include <fog_pars_fragment>\nvoid main() { float nv = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(vC * (0.10 + 0.90 * nv * nv) + dot(vC, vec3(0.12)) * pow(nv, 5.0), 1.0);\n#include <fog_fragment>\n}',
  });
  const tRings = inst(new THREE.TorusGeometry(2.0, 0.019, 12, 200), neon, Q.rings, () => ({ ox: rr(-0.10, 0.10), oy: rr(-0.08, 0.08), s: rr(1.02, 1.16), tilt: rr(-0.06, 0.06) }));
  const RC = [[3.6, 0.10, 0.30], [2.8, 0.06, 0.16], [3.4, 2.1, 0.22], [3.2, 0.24, 0.7], [1.0, 2.4, 0.30]];
  tRings.data.forEach((d, i) => tRings.mesh.setColorAt(i, new THREE.Color(...RC[[0, 1, 2, 1, 3, 1, 4, 1][i % 8]])));
  const tunGen = (s0, s1) => () => { const a = rand() * TAU, d = rr(0.95, 2.3); return { x: Math.cos(a) * d * 1.3, y: Math.sin(a) * d * 0.82, z0: rand() * 90, rx: rand() * TAU, ry: rand() * TAU, s: rr(s0, s1), w: rr(-1, 1) }; };
  const tun = [
    inst(bGeo, berryMat, Q.tun[0], tunGen(0.13, 0.24)), Object.assign(inst(wGeo, wheelMat, Q.tun[1], tunGen(0.20, 0.34)), { flat: true }),
    inst(aGeo, appleMat, Q.tun[2], tunGen(0.22, 0.34)), inst(cubeGeo, cubeMat, Q.tun[3], tunGen(0.18, 0.34)),
  ];
  C.setProgress(0.62);
  await pause();

  /* =====================================================================
     7. LUCES — se mueven con la cámara, como en un set de producto
     ===================================================================== */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x101010, 0.25);
  const key = new THREE.DirectionalLight(0xffffff, 2), front = new THREE.DirectionalLight(0xffffff, 0.6);
  const rimL = new THREE.DirectionalLight(0xff2030, 4), rimR = new THREE.DirectionalLight(0xff2030, 4);
  scene.add(hemi, key, key.target, front, front.target, rimL, rimL.target, rimR, rimR.target);

  /* =====================================================================
     8. REFLEJOS DE ESTUDIO — cada fondo + cajas de luz de borde suave
     ===================================================================== */
  const boxTex = (() => {
    const W = 64, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = Math.abs((x + 0.5) / W * 2 - 1), v = Math.abs((y + 0.5) / H * 2 - 1);
      const a = (1 - smooth(0.35, 1, u)) * (1 - smooth(0.6, 1, v)), i = (y * W + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = a * 255; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return new THREE.CanvasTexture(c);
  })();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envSphere = new THREE.SphereGeometry(40, 48, 24), envPlane = new THREE.PlaneGeometry(1, 1);
  const envCache = new Map();
  function makeEnv(idx) {
    const look = C.LOOKS[P.indexOf(idx)], es = new THREE.Scene(), trash = [];
    const sm = new THREE.MeshBasicMaterial({ map: bgTex[idx], side: THREE.BackSide, color: new THREE.Color(1, 1, 1).multiplyScalar(look.envBg) });
    trash.push(sm); es.add(new THREE.Mesh(envSphere, sm));
    const soft = (w, h, x, y, z, color, k) => {
      const m = additive(new THREE.MeshBasicMaterial({ map: boxTex, color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      trash.push(m);
      const p = new THREE.Mesh(envPlane, m); p.scale.set(w, h, 1); p.position.set(x, y, z); p.lookAt(0, 0, 0); es.add(p);
    };
    const [wl, wr, wt] = look.soft;
    soft(8, 22, -12.5, 1.5, 5, '#ffffff', wl);        // caja grande izquierda: brillo ancho sobre el cilindro
    soft(3.2, 20, 13, 1, 3.5, '#ffffff', wr);         // tira derecha: filo limpio
    soft(16, 10, 1, 15, 2, '#ffffff', wt);            // techo: tapa y hombro
    soft(4.5, 20, -11, 1, -8, look.rimL, 2.2 + look.rimI * 0.3);
    soft(4.5, 20, 11, 1, -8, look.rimR, 2.2 + look.rimI * 0.3);
    soft(12, 7, 0, -12, 7, look.rimL, 0.25);
    const rt = pmrem.fromScene(es, 0.012, 0.1, 100);
    trash.forEach((m) => m.dispose());
    return rt.texture;
  }
  const getEnv = (idx) => { let t = envCache.get(idx); if (!t) { t = makeEnv(idx); envCache.set(idx, t); } return t; };
  for (let i = 0; i < 8; i++) { getEnv(i); C.setProgress(0.62 + 0.18 * (i + 1) / 8); await pause(); }
  for (const t of [...bgTex, ...CANS.map(([c]) => c.map), appleMat.map, fleshMat.map, leafMat.map, wheelMat.map, lemonMat.map, lemonMat.bumpMap]) { renderer.initTexture(t); await pause(); }
  C.setProgress(0.86);

  let curEnv = -1;
  const envMats = [...CANS.flatMap(([c]) => [c.mat, c.crustMat]), lidMat, berryMat, pinkMat, juiceMat, leafMat, appleMat, fleshMat, wheelMat, lemonMat, iceMat, shardMat, cubeMat].map((m) => [m, m.envMapIntensity]);

  /* =====================================================================
     9. LOOK — mezcla de luz y color entre un mundo y el siguiente
     ===================================================================== */
  const COLS = ['fog', 'pA', 'pB', 'key', 'rimL', 'rimR', 'hazeCol', 'cone'];
  const NUMS = ['fogD', 'pAlpha', 'keyI', 'rimI', 'frontI', 'exp', 'bloom', 'gain', 'haze', 'rays', 'env', 'amt', 'bub', 'vig'];
  const LK = C.LOOKS.map((l) => { const o = {}; COLS.forEach((k) => { o[k] = new THREE.Color(l[k]); }); NUMS.forEach((k) => { o[k] = l[k]; }); return o; });
  const look = {}; COLS.forEach((k) => { look[k] = new THREE.Color(); });
  let trans = 0;
  function applyLook() {
    const wp = clamp(S.world.pos, 0, P.length - 1), i0 = Math.floor(wp), i1 = Math.min(i0 + 1, P.length - 1), f = wp - i0, fs = f * f * (3 - 2 * f);
    const a = LK[i0], b = LK[i1];
    COLS.forEach((k) => look[k].copy(a[k]).lerp(b[k], fs));
    NUMS.forEach((k) => { look[k] = a[k] + (b[k] - a[k]) * fs; });
    const bu = bgMat.uniforms;
    bu.tA.value = bgTex[P[i0]]; bu.tB.value = bgTex[P[i1]]; bu.uMix.value = P[i0] === P[i1] ? 0 : f;
    trans = P[i0] !== P[i1] ? Math.sin(Math.PI * f) : 0;
    const e = P[f < 0.5 ? i0 : i1];
    if (e !== curEnv) { scene.environment = getEnv(e); curEnv = e; }
  }

  /* =====================================================================
     10. PUNTERO Y TAMAÑO
     ===================================================================== */
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!Q.mobile && !C.reduced) {
    window.addEventListener('pointermove', (e) => {
      ptr.tx = (e.clientX / window.innerWidth) * 2 - 1;
      ptr.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }
  let reflScale = Q.refl;
  function resize() {
    const w = vw(), h = vh(), W = Math.round(w * dpr), H = Math.round(h * dpr);
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    rtScene.setSize(W, H);
    const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    rtHalf.setSize(hw, hh); rtDof.setSize(hw, hh); rtFill.setSize(hw, hh); rtTile.setSize(Math.ceil(hw / 8), Math.ceil(hh / 8)); rtTile2.setSize(Math.ceil(hw / 8), Math.ceil(hh / 8));
    rtDown.forEach((r, i) => r.setSize(Math.max(2, hw >> (i + 1)), Math.max(2, hh >> (i + 1))));
    rtUp.forEach((r, i) => r.setSize(Math.max(2, hw >> (i + 1)), Math.max(2, hh >> (i + 1))));
    halfMat.uniforms.uTexel.value.set(1 / W, 1 / H);
    dofMat.uniforms.uTexel.value.set(1 / hw, 1 / hh); fillMat.uniforms.uTexel.value.set(1 / hw, 1 / hh);
    dofMat.uniforms.uR.value = Math.min(20, hh * 0.028);
    finalMat.uniforms.uDofTexel.value.set(1 / hw, 1 / hh);
    uRes.value.set(W, H);
    bgMat.uniforms.uAspect.value = w / h;
    PU.uPR.value = Math.max(1, H / 900);
    reflector.getRenderTarget().setSize(Math.max(64, Math.round(W * reflScale)), Math.max(64, Math.round(H * reflScale)));
  }
  let rsT = 0, lastW = vw(), lastH = vh();
  const onSize = () => {
    const w = vw(), h = vh();
    if (w === lastW && Math.abs(h - lastH) < 2) return;
    lastW = w; lastH = h; resize();
  };
  window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(onSize, 120); });
  C.ScrollTrigger.addEventListener('refresh', onSize);    // el escenario recién toma su nuevo tamaño cuando se recalcula el scroll
  resize();

  /* =====================================================================
     11. CUADRO — aplica el estado de la línea de tiempo
     ===================================================================== */
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const prevPos = new THREE.Vector3(), prevFwd = new THREE.Vector3(0, 0, -1);
  let prevFlow = 0, blurS = 0, flowSpeed = 0, firstFrame = true, yawU = 0, yawPrev = 0;
  const hand = C.reduced ? 0 : 1;
  const D = (C.debug = { frames: 0, fps: 0, dpr, level: 0, renderer, scene, camera, floor, text, CANS, lights: { key, front, rimL, rimR, hemi } });

  function updateCamera(t, dt) {
    const c = S.cam, v = C.view;
    ptr.x += (ptr.tx - ptr.x) * Math.min(1, dt * 2.5);
    ptr.y += (ptr.ty - ptr.y) * Math.min(1, dt * 2.5);
    const th = c.theta + ptr.x * 0.05, ph = c.phi - ptr.y * 0.03;
    const r = c.r * v.k;
    target.set(c.tx, c.ty, c.tz);
    camPos.set(target.x + r * Math.sin(th) * Math.cos(ph), target.y + r * Math.sin(ph), target.z + r * Math.cos(th) * Math.cos(ph));
    const hh = 0.005 * Math.min(r, 5) * hand;
    camPos.x += (Math.sin(t * 0.63) + Math.sin(t * 1.37) * 0.5) * hh;
    camPos.y += (Math.sin(t * 0.81 + 1.0) + Math.sin(t * 1.73) * 0.4) * hh;
    camera.position.copy(camPos);
    camera.lookAt(target);
    camera.rotateZ(c.roll + Math.sin(t * 0.5) * 0.002 * hand);
    camera.fov = c.fov; camera.aspect = vw() / vh();
    camera.updateProjectionMatrix();
    // Encuadre: corre las latas hacia el espacio que deja libre el texto
    const e = camera.projectionMatrix.elements;
    e[8] = -2 * v.hs; e[9] = -2 * v.vs;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    camera.getWorldDirection(fwd);
    right.crossVectors(fwd, UP).normalize();
    return r;
  }

  function updateCan(can, st, t) {
    const g = can.group;
    g.visible = st.show > 0.002;
    if (!g.visible) { can.first = true; return; }
    g.position.set(st.x, st.y + Math.sin(t * 0.8 + can.seed) * 0.009 * st.bob * hand, st.z);
    // La etiqueta sigue a la cámara; `ry` es cuánto se aparta de frente
    const raw = Math.atan2(camPos.x - st.x, camPos.z - st.z);
    if (can.first) { can.az = raw; can.first = false; } else { let d = raw - can.az; d -= TAU * Math.round(d / TAU); can.az += d; }
    g.rotation.set(st.rx, can.az * st.face + st.ry + Math.sin(t * 0.33 + can.seed) * 0.03 * hand, st.rz);
    g.scale.setScalar(Math.max(0.0001, st.s * st.show));
    can.crust.rotation.y = -(g.rotation.y - can.az);                   // la escarcha del contorno siempre mira a la cámara
    const u = can.u;
    u.uMorph.value = st.morph; u.uFrost.value = st.frost;
    u.uSweep.value = S.light.sweep; u.uSweepI.value = S.light.sweepI;
    can.lid.visible = st.morph < 0.04; can.crust.visible = st.morph < 0.12;
    can.lid.scale.setScalar(1 - st.morph * 0.6);
  }

  const orbit = (set, t, amt, orb, spin) => {
    set.data.forEach((d, i) => {
      const a = d.a + d.w * t + orb * (0.55 + Math.abs(d.w) * 3) * Math.sign(d.w), s = d.s * appear(amt, d.stg);
      put(set.mesh, i, S.cam.tx + Math.cos(a) * d.R, d.y + Math.sin(t * d.sp + d.a) * d.bob, S.cam.tz + Math.sin(a) * d.R, d.rx + t * 0.16 * spin, d.ry + t * 0.2 * d.sp * spin, d.rz, s, s, s);
    });
    set.mesh.instanceMatrix.needsUpdate = true;
  };
  function updateSets(t) {
    const st = S.sets;
    guards.length = 0;
    for (const [, k] of CANS) { const o = S[k]; if (o.show > 0.05) { const x = o.x - camPos.x, y = o.y - camPos.y, z = o.z - camPos.z, l2 = x * x + y * y + z * z; if (l2 > 0.25) guards.push({ x, y, z, l2 }); } }
    iceLit.value = 0.25 + 0.75 * S.light.key;
    const bOn = st.berry > 0.001;
    berrySets.forEach((s) => { s.mesh.visible = bOn; if (bOn) orbit(s, t, st.berry, st.orbit, 1); });

    for (const [set, key, w, h] of iceSets) {
      const amt = st[key];
      set.mesh.visible = amt > 0.001;
      if (!set.mesh.visible) continue;
      set.data.forEach((d, i) => {
        const near = 1.9, dz = near - (((near + S.cam.tz - d.z) % ICE_L) + ICE_L) % ICE_L, s = d.s * appear(amt, d.stg) * smooth(near - ICE_L, near - ICE_L + 4, dz) * smooth(1.8, 0.8, dz);
        put(set.mesh, i, d.x, d.y + Math.sin(t * 0.3 + d.rx) * 0.04, S.cam.tz + dz, set === wheels ? Math.sin(d.rx + t * 0.3) * 0.8 : d.rx + t * d.w * 0.4, set === wheels ? Math.sin(d.ry + t * 0.26) * 0.8 : d.ry + t * d.w, d.rz + (set === wheels ? t * d.w * 0.5 : 0), s * w, s * h, s * w);
      });
      set.mesh.instanceMatrix.needsUpdate = true;
    }

    const wide = Q.mobile ? 0.88 : 1;
    for (const h of heroes) {
      const amt = st[h.key], o = S[h.can];
      h.mesh.visible = amt > 0.001 && o.show > 0.01;
      if (!h.mesh.visible) continue;
      const yaw = Math.atan2(camPos.x - o.x, camPos.z - o.z), c = Math.cos(yaw), n = Math.sin(yaw);
      h.data.forEach((d, i) => {
        const a = appear(amt, d.stg), far = 1 + (1 - Math.min(a, 1)) * 1.5, x = (d.x + Math.sin(t * 0.45 + d.ph) * 0.012) * wide * far, y = d.y * far + Math.sin(t * 0.7 + d.ph) * 0.018, s = d.s * a, g = st.orbit * 0.22 * d.w;
        put(h.mesh, i, o.x + c * x + n * d.z, o.y + y, o.z - n * x + c * d.z, d.rx + Math.sin(t * 0.31 + d.ph) * 0.10 + g, d.ry + Math.sin(t * 0.23 + d.ph) * 0.16 + g * 0.8, d.rz + t * 0.05 * d.w, s, s, s, true);
      });
      h.mesh.instanceMatrix.needsUpdate = true;
    }

    const aOn = st.apple > 0.001;
    appleSets.forEach((set) => {
      set.mesh.visible = aOn;
      if (!aOn) return;
      const span = 6.8, cy = S.B.y;
      set.data.forEach((d, i) => {
        let y = ((d.y + 2.4 + t * 0.05 * d.sp + st.rise * (0.55 + d.sp * 0.5)) % span + span) % span;
        const s = d.s * appear(st.apple, d.stg) * smooth(0, 0.7, y) * smooth(span, span - 0.7, y);
        y += cy - 3.4;
        const a = d.a + d.w * t * 0.7 + st.orbit * 0.4 * Math.sign(d.w);
        put(set.mesh, i, Math.cos(a) * d.R, y, Math.sin(a) * d.R, d.rx + t * 0.10 * d.sp, d.ry + t * 0.16 * d.sp, d.rz, s, s, s);
      });
      set.mesh.instanceMatrix.needsUpdate = true;
    });

    drops.mesh.visible = S.A.morph + S.B.morph + S.O.morph > 0.01;
    if (drops.mesh.visible) {
      drops.data.forEach((d, i) => {
        const o = S[CANS[i % 3][1]], m = smooth(0.25 + d.stg * 0.35, 0.65 + d.stg * 0.35, o.morph), a = d.a + t * d.w + S.world.pos * 1.4 * Math.sign(d.w), R = mix(0.25, d.R, m) * o.s, ce = Math.cos(d.e), s = d.s * m;
        const st2 = 1 + 0.18 * Math.sin(t * 2.2 + d.p);
        put(drops.mesh, i, o.x + Math.cos(a) * ce * R, o.y + Math.sin(d.e) * R + Math.sin(t * 0.9 + d.p) * 0.03, o.z + Math.sin(a) * ce * R, 0, 0, d.p, s * st2, s / st2, s, true);
      });
      drops.mesh.instanceMatrix.needsUpdate = true;
    }

    const cOn = st.cubes > 0.001;
    cubes.mesh.visible = cOn;
    if (cOn) {
      cubes.data.forEach((d, i) => { const s = d.s * appear(st.cubes, d.stg); put(cubes.mesh, i, d.x, FLOOR_Y + s * 0.485 + d.up * (s / d.s), d.z, 0, d.ry, 0, s, s, s, 2); });
      cubes.mesh.instanceMatrix.needsUpdate = true;
    }

    const jk = st.tunnel, jOn = jk > 0.001;
    tRings.mesh.visible = jOn;
    tun.forEach((s) => { s.mesh.visible = jOn; });
    if (jOn) {
      const flow = S.p.flow, L = 90, n = tRings.data.length, sp = L / n;
      const wrap = (z) => -((((z) % L) + L) % L);
      tRings.data.forEach((d, i) => {
        const z = wrap(i * sp - flow), s = d.s * jk * smooth(-L, -L + 22, z) * (1 + smooth(-7, 0, z) * 0.35);
        put(tRings.mesh, i, d.ox + Math.sin(i * 0.6) * 0.12, d.oy + Math.cos(i * 0.5) * 0.1, camPos.z + z, d.tilt, d.tilt * 0.5, 0, s, s, s, 2);
      });
      tRings.mesh.instanceMatrix.needsUpdate = true;
      tun.forEach((set) => {
        set.data.forEach((d, i) => {
          const z = wrap(d.z0 - flow * 1.06), s = d.s * jk * smooth(-L, -L + 22, z);
          if (set.flat) put(set.mesh, i, d.x, d.y, camPos.z + z, Math.sin(d.rx + t * 0.4) * 0.65, Math.sin(d.ry + t * 0.33) * 0.65, d.ry + t * d.w * 0.4, s, s, s);
          else put(set.mesh, i, d.x, d.y, camPos.z + z, d.rx + t * d.w * 0.5, d.ry + t * d.w * 0.4, 0, s, s, s);
        });
        set.mesh.instanceMatrix.needsUpdate = true;
      });
    }

    // Piso, sombras de contacto y haces de luz
    floor.visible = st.floor > 0.001;
    FLU.uOpacity.value = st.floor; FLU.uFade.value = st.shine;
    FLU.uPoolColor.value.copy(look.cone).multiplyScalar(0.16);
    CANS.forEach(([, k], i) => {
      const o = S[k];
      FLU.uPool.value[i].set(o.x, o.z, st.cones * o.show);
      FLU.uSh.value[i].set(o.x, o.z, o.show * clamp(1 - (o.y + FLOOR_Y * (1 - o.s)) * 3.2, 0, 1) * (1 - o.morph));
      cones[i].visible = st.cones > 0.001 && o.show > 0.01;
      cones[i].position.x = o.x; cones[i].position.z = o.z - 0.25;
    });
    const pitch = Math.asin(clamp(fwd.y, -1, 1));
    FLU.uHorizon.value = 0.5 + Math.tan(-pitch) / (2 * Math.tan((camera.fov * Math.PI) / 360)) - camera.projectionMatrix.elements[9] * 0.5;
    coneMat.uniforms.uI.value = st.cones; coneMat.uniforms.uColor.value.copy(look.cone);
    burst.visible = st.burst > 0.001 && st.burst < 0.999;
    BU.uB.value = st.burst;
    BU.uO1.value.set((S.A.x + 0.31 + S.O.x - 0.25) / 2, S.O.y + 0.47, S.O.z); BU.uO2.value.set((S.B.x - 0.31 + S.O.x + 0.25) / 2, S.O.y + 0.47, S.O.z);
    if (C.keep[0]) BU.uKeep.value.set(C.keep[0].x1, C.keep[0].y0);
  }

  function updateLights() {
    const kI = S.light.key;
    const place = (l, back, side, up) => { l.position.copy(target).addScaledVector(fwd, back).addScaledVector(right, side).addScaledVector(UP, up); l.target.position.copy(target); };
    key.color.copy(look.key); key.intensity = look.keyI * kI; place(key, -3, 2.4, 3.0);
    front.color.copy(look.key); front.intensity = look.frontI * kI; place(front, -4, -1.2, 0.6);
    rimL.color.copy(look.rimL); rimL.intensity = look.rimI * (0.6 + 0.4 * kI); place(rimL, 5.0, -2.2, 0.8);
    rimR.color.copy(look.rimR); rimR.intensity = look.rimI * (0.6 + 0.4 * kI); place(rimR, 5.0, 2.2, 0.8);
    hemi.intensity = 0.06 + 0.22 * kI;
    const ek = look.env * (0.16 + 0.84 * kI);
    for (const [m, b] of envMats) m.envMapIntensity = b * ek;
    for (const [c] of CANS) { c.u.uLabel.value = 0.02 + 0.36 * kI; c.u.uTint.value.setRGB(1, 1, 1).lerp(look.key, 0.5); }
  }

  function frame(time, deltaMs) {
    if (!running) return;
    const t = time, dt = Math.min((deltaMs || 16) / 1000, 0.1);
    uTime.value = t % 3600;
    applyLook();
    const r = updateCamera(t, dt);

    // Velocidad de cámara → desenfoque de movimiento
    const camVel = firstFrame ? 0 : camPos.distanceTo(prevPos) / dt;
    const angVel = firstFrame ? 0 : Math.acos(clamp(fwd.dot(prevFwd), -1, 1)) / dt;
    flowSpeed = firstFrame ? 0 : (S.p.flow - prevFlow) / dt;
    prevPos.copy(camPos); prevFwd.copy(fwd); prevFlow = S.p.flow; firstFrame = false;
    const auto = clamp(camVel * 0.004 + angVel * 0.02 + Math.abs(flowSpeed) * 0.0032 - 0.015, 0, 0.4) * hand;
    blurS += (Math.max(S.fx.mblur, auto) - blurS) * Math.min(1, dt * 6);

    for (const [c, k] of CANS) updateCan(c, S[k], t);
    updateSets(t); updateLights();

    // Fondo: giro continuo aunque la cámara dé la vuelta completa
    const yawRaw = Math.atan2(fwd.x, -fwd.z), pitch = Math.asin(clamp(fwd.y, -1, 1));
    let dy = yawRaw - yawPrev; dy -= TAU * Math.round(dy / TAU); yawU += dy; yawPrev = yawRaw;
    const bu = bgMat.uniforms;
    bu.uOff.value.set(yawU * 0.12, pitch * 0.12);
    bu.uRoll.value = S.cam.roll; bu.uZoom.value = 1.1 + clamp((6 - S.cam.r) / 6, -0.2, 0.95) * 0.16;
    bu.uGain.value = look.gain; bu.uHaze.value = look.haze; bu.uHazeCol.value.copy(look.hazeCol); bu.uRays.value = look.rays; bu.uDistort.value = S.fx.distort + trans * 0.6;

    const proj = (vh() * dpr) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const focus = r - S.fx.fo;
    PU.uProj.value = proj; PU.uCam.value.copy(camPos); PU.uFlow.value = S.p.flow; PU.uRise.value = S.p.rise; PU.uConverge.value = S.p.converge;
    PU.uFocus.value = focus; PU.uAperture.value = Math.min(S.fx.ap, 1.4); PU.uColA.value.copy(look.pA); PU.uColB.value.copy(look.pB);
    PU.uAlpha.value = look.pAlpha; PU.uAmt.value = look.amt * S.p.amt * partK; PU.uBub.value = look.bub;
    PU.uQuiet.value.set(text.x0, text.y0, text.x1, text.y1); PU.uQuietK.value = text.k;
    SU.uAlpha.value = S.sets.tunnel * clamp(0.25 + Math.abs(flowSpeed) * 0.05, 0, 1);
    SU.uStretch.value = clamp(0.5 + Math.abs(flowSpeed) * 0.05, 0, 3.6);
    streaks.visible = SU.uAlpha.value > 0.001;

    scene.fog.color.copy(look.fog); scene.fog.density = look.fogD;

    // ── Dibujo
    blit(bgMat, rtBg);
    renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, camera);
    halfMat.uniforms.uFocus.value = focus; halfMat.uniforms.uAp.value = S.fx.ap;
    blit(halfMat, rtHalf);
    blit(tileMat, rtTile); blit(spreadMat, rtTile2); blit(dofMat, rtDof); blit(fillMat, rtFill);
    const du = downMat.uniforms, uu = upMat.uniforms;
    for (let i = 0; i < LEVELS; i++) {
      const src = i ? rtDown[i - 1] : rtHalf;
      du.tSrc.value = src.texture; du.uTexel.value.set(1 / src.width, 1 / src.height); du.uFirst.value = i ? 0 : 1;
      blit(downMat, rtDown[i]);
    }
    for (let i = LEVELS - 2; i >= 0; i--) {
      const src = i === LEVELS - 2 ? rtDown[LEVELS - 1] : rtUp[i + 1];
      uu.tSrc.value = src.texture; uu.tAdd.value = rtDown[i].texture; uu.uTexel.value.set(1 / src.width, 1 / src.height); uu.uSpread.value = 0.62 + i * 0.06;
      blit(upMat, rtUp[i]);
    }
    const fu = finalMat.uniforms, flash = S.fx.flash * (C.reduced ? 0.55 : 1);
    fu.uFlash.value = flash; fu.uExp.value = look.exp * S.fx.exposure; fu.uBloom.value = look.bloom; fu.uBlur.value = blurS;
    fu.uAberr.value = trans * 0.23; fu.uVignette.value = look.vig * (1 - flash);
    fu.uText.value.set(text.x0 * 0.5 + 0.5, text.y0 * 0.5 + 0.5, text.x1 * 0.5 + 0.5, text.y1 * 0.5 + 0.5); fu.uTextK.value = text.k * text.dark; fu.uHud.value.set(...C.hud);
    blit(finalMat, null);

    // Fluidez: si el equipo no da, se recorta lo que no se nota; la nitidez no se toca
    D.frames++; perfFrames++;
    const now = performance.now();
    if (now - perfT > 1500) {
      const fps = (perfFrames * 1000) / (now - perfT);
      D.fps = Math.round(fps); perfFrames = 0; perfT = now;
      if (!document.hidden && C.loaded && dpr > BASE && fps < 48) setDensity(BASE);
      else if (!document.hidden && C.loaded) { slow = fps < 32 ? slow + 1 : 0; if (slow >= 2 && D.level < 3) { setLevel(D.level + 1); slow = 0; } }
    }
  }
  let perfFrames = 0, perfT = performance.now(), slow = 0, partK = 1;
  function setDensity(v) {
    dpr = D.dpr = v;
    const n = Q.msaa && v > BASE * 1.35 ? 2 : Q.msaa;
    if (rtScene.samples !== n) { rtScene.samples = n; rtScene.dispose(); }
    resize();
  }
  /* Nitidez extra: durante la carga se mide cuánto tarda el equipo en las dos escenas más pesadas.
     Si le sobra tiempo, se dibuja por encima de la resolución de la pantalla y se reduce: letras y bordes más finos. */
  async function extraSharp() {
    if (window.CINE_HD) { setDensity(window.CINE_HD); return; }
    if (Q.mobile || BASE >= 1.75) return;
    const gl = renderer.getContext();
    const cost = async (n) => {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) frame(0, 16);
      const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED || r === gl.WAIT_FAILED || performance.now() - t0 > 700) break; await pause(); }
      gl.deleteSync(s);
      return (performance.now() - t0) / n;
    };
    let worst = 0;
    for (const i of [4, 7]) {
      C.tl.time(C.SCENES[i].start + C.SCENES[i].dur * 0.56); C.compose();
      if ((await cost(1)) > 45) { worst = 99; break; }           // primera pasada: calienta; si ya tarda mucho, no se insiste
      worst = Math.max(worst, await cost(6));
    }
    C.tl.time(0); C.compose();
    const v = Math.min(1.5, BASE * Math.sqrt(9 / Math.max(worst, 0.5)), Math.sqrt(6e6 / (vw() * vh())));
    D.cost = worst;
    if (v > BASE * 1.18) setDensity(v);
  }
  function setLevel(l) {
    D.level = l;
    partK = [1, 0.6, 0.45, 0.35][l];
    reflScale = Q.refl * [1, 0.7, 0.5, 0.4][l];
    const taps = Math.round(Q.dofTaps * [1, 0.7, 0.5, 0.4][l]);
    if (dofMat.defines.TAPS !== taps) { dofMat.defines.TAPS = taps; dofMat.needsUpdate = true; }
    if (l >= 2 && rtScene.samples > 2) { rtScene.samples = 2; rtScene.dispose(); }
    // Último recurso, solo en pantallas de alta densidad: nunca por debajo de la nitidez de una pantalla normal
    if (l === 3) dpr = Math.max(Math.min(window.devicePixelRatio || 1, Q.dprMin), dpr * 0.8);
    D.dpr = dpr;
    resize();
  }

  /* =====================================================================
     12. ARRANQUE — compila todo durante la carga para no trabarse después
     ===================================================================== */
  const all = [...CANS.map(([c]) => c.group), ...berrySets.map((s) => s.mesh), ...iceSets.map((x) => x[0].mesh), ...appleSets.map((s) => s.mesh), ...heroes.map((s) => s.mesh), cubes.mesh, tRings.mesh, ...tun.map((s) => s.mesh), floor, ...cones, streaks, burst, drops.mesh];
  all.forEach((o) => { o.visible = true; });
  scene.environment = getEnv(0);
  C.setProgress(0.9);
  renderer.setRenderTarget(rtScene);
  try {
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
    else renderer.compile(scene, camera);
  } catch (e) { renderer.compile(scene, camera); }
  frame(0, 16);
  await extraSharp();
  frame(0, 16);
  if (C.mode !== 'pending') { running = false; renderer.dispose(); return; }
  gsap.ticker.add(frame);
  C.setProgress(0.99);
  C.engineReady();
}
