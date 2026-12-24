/* =====================================================================
   DIRECTOR — recursos, luz de cada mundo, línea de tiempo, textos,
   botones y versión en imágenes para equipos sin 3D.
   El motor (engine.js) solo dibuja el estado `CINE.S` que se anima aquí.
   ===================================================================== */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const root = document.documentElement;
const DATA = window.CINE_DATA || { bg: {}, labels: {}, sides: {} };

const C = (window.CINE = { DATA, mode: 'pending', missing: [], intro: { v: 0 }, engineStarted: false, loaded: false });

try { history.scrollRestoration = 'manual'; } catch (e) { /* no disponible */ }
window.scrollTo(0, 0);

/* ------------------------------------------------------------------
   1. RECURSOS — los 8 fondos y las fotos de las 3 latas, incrustados
   ------------------------------------------------------------------ */
C.FILES = ['01_hero_black_red.png', '02_metallic_macro_texture.png', '03_pink_abstract_flavor_world.png', '04_ice_crystal_world.png',
  '05_white_flash_transition.png', '06_green_abstract_flavor_world.png', '07_silver_black_product_stage.png', '08_final_black_red.png'];
C.src = (f) => DATA.bg[f] || 'visual_assets_neutral/' + f;
// Color de reserva de cada fondo, por si uno no carga: [arriba, abajo, foco, x, y, radio]
C.PALETTE = [
  ['#05050a', '#140409', '#6a0818', 0.74, 0.38, 0.32], ['#1e2127', '#07080c', '#59606c', 0.50, 0.30, 0.34],
  ['#2a0a18', '#bf1f4c', '#c94a6e', 0.50, 0.45, 0.36], ['#0a131d', '#4b6b80', '#86a3b6', 0.50, 0.40, 0.32],
  ['#f6f8fb', '#d3dbe4', '#ffffff', 0.50, 0.50, 0.40], ['#03170e', '#1f6e3e', '#4f9a63', 0.68, 0.35, 0.30],
  ['#0b0d11', '#2b3038', '#585d68', 0.50, 0.30, 0.34], ['#000000', '#110105', '#4a0410', 0.50, 0.50, 0.36],
];

/* ------------------------------------------------------------------
   2. MUNDOS — recorrido de fondos y luz de cada uno
      `S.world.pos` es decimal: entre dos números ocurre la transición.
      soft: [caja de luz izquierda, tira derecha, techo]
   ------------------------------------------------------------------ */
C.PLAYLIST = [0, 1, 2, 3, 4, 5, 6, 0, 2, 3, 5, 6, 7];
const L = (o) => Object.assign({
  fog: '#050506', fogD: 0.03, pA: '#ffffff', pB: '#ffffff', pAlpha: 0.5, key: '#ffffff', keyI: 1.6, rimL: '#ffffff', rimR: '#ffffff', rimI: 3, frontI: 0.5,
  exp: 1, bloom: 0.5, gain: 1.1, haze: 0.5, hazeCol: '#ffffff', rays: 0, cone: '#ffffff', env: 1, envBg: 1, soft: [2.2, 3.0, 1.6], amt: 0.35, bub: 0, vig: 0.8,
}, o);
const HERO   = L({ fog: '#0b0306', pA: '#ff3548', pB: '#ffd9d4', pAlpha: 0.55, rimL: '#ff1a2e', rimR: '#ff3040', rimI: 5.0, keyI: 1.5, frontI: 0.7, gain: 1.35, haze: 0.7, hazeCol: '#ff2035', rays: 0.55, cone: '#ff6070', env: 1.0, envBg: 1.2, soft: [2.4, 3.2, 1.5], amt: 0.30 });
const METAL  = L({ fog: '#0e1015', pA: '#dfe6f2', pAlpha: 0.32, rimL: '#ff3a48', rimR: '#c4d2ff', rimI: 2.6, keyI: 1.7, frontI: 0.6, gain: 1.15, haze: 0.4, hazeCol: '#9aa6b8', env: 1.05, soft: [2.6, 3.4, 1.9], amt: 0.16, vig: 0.9 });
const PINK   = L({ fog: '#4a0c26', fogD: 0.045, pA: '#ff7ba6', pB: '#ffe3ec', pAlpha: 0.5, key: '#fff1f5', rimL: '#ff4d8c', rimR: '#ffb3cf', rimI: 3.4, keyI: 1.7, frontI: 0.65, gain: 1.05, haze: 0.6, hazeCol: '#ff5a92', rays: 0.35, cone: '#ff8db3', env: 1.05, envBg: 1.0, soft: [2.4, 3.0, 1.9], amt: 0.30, vig: 0.7 });
const ICE    = L({ fog: '#1d3240', fogD: 0.050, pA: '#d6efff', pB: '#ffffff', pAlpha: 0.6, key: '#f0f9ff', rimL: '#8fd0ff', rimR: '#ffffff', rimI: 3.0, keyI: 1.7, frontI: 0.6, gain: 1.30, haze: 0.8, hazeCol: '#7fc8ff', rays: 0.55, cone: '#cfeaff', env: 1.1, envBg: 1.1, soft: [2.5, 3.2, 2.0], amt: 0.45, vig: 0.7 });
const WHITE  = L({ fog: '#e6ebf0', fogD: 0.02, pAlpha: 0.4, keyI: 2.2, rimI: 3.0, frontI: 0.9, exp: 1.1, bloom: 0.5, gain: 1.12, haze: 0.3, env: 1.1, envBg: 0.8, soft: [2.4, 2.8, 2.0], amt: 0.2, vig: 0.1 });
const GREEN  = L({ fog: '#0c3a1c', fogD: 0.045, pA: '#c8ff9a', pB: '#f3ffe6', pAlpha: 0.5, key: '#fbfff2', rimL: '#8dff5a', rimR: '#dcffb8', rimI: 3.2, keyI: 1.7, frontI: 0.65, gain: 1.10, haze: 0.6, hazeCol: '#9cf06a', rays: 0.45, cone: '#9dffb8', env: 1.05, envBg: 1.0, soft: [2.4, 3.0, 1.9], amt: 0.42, bub: 1, vig: 0.7 });
const SILVER = L({ fog: '#0e1014', pA: '#e4e9f2', pAlpha: 0.30, rimL: '#ff2a3c', rimR: '#ff2a3c', rimI: 2.6, keyI: 1.6, frontI: 0.6, gain: 1.15, haze: 0.4, hazeCol: '#c8d0dc', rays: 0.3, cone: '#eef2fa', env: 1.05, soft: [2.5, 3.2, 2.0], amt: 0.14, vig: 0.85 });
const TUNNEL = L({ fog: '#0a0205', fogD: 0.030, pA: '#ff4052', pB: '#ffffff', pAlpha: 0.6, key: '#fff0ee', rimL: '#ff1a2e', rimR: '#ff4455', rimI: 5.0, keyI: 1.5, gain: 1.3, haze: 0.8, hazeCol: '#ff2035', rays: 0.0, cone: '#ff5060', env: 1.0, envBg: 1.3, amt: 0.5, bloom: 0.55 });
const FINAL  = L({ fog: '#050102', pA: '#ff3247', pB: '#ffc4bd', pAlpha: 0.75, rimL: '#ff1424', rimR: '#ff1424', rimI: 5.6, keyI: 1.45, frontI: 0.75, gain: 1.5, haze: 0.7, hazeCol: '#ff1020', rays: 0.45, cone: '#ff4a58', env: 1.0, envBg: 1.4, soft: [2.3, 3.0, 1.7], amt: 0.45, vig: 0.85 });
C.LOOKS = [HERO, METAL, PINK, ICE, WHITE, GREEN, SILVER, TUNNEL,
  { ...PINK, fogD: 0.03 }, { ...ICE, fogD: 0.03, amt: 0.3 }, { ...GREEN, fogD: 0.03, bub: 0 }, { ...SILVER, rimI: 3.0, cone: '#ffe6e8' }, FINAL];

/* ------------------------------------------------------------------
   3. ESCENAS — nombre para la barra y duración relativa
   ------------------------------------------------------------------ */
C.SCENES = [['Inicio', 1.5], ['Bien helada', 1.3], ['Tres sabores', 1.4], ['Raspberry', 1.4], ['Original', 1.5], ['Llegaron', 0.9], ['Green Apple', 1.4],
  ['La previa', 1.4], ['La juntada', 1.5], ['A tu gusto', 1.6], ['Para cada uno', 1.2], ['El brindis', 1.4], ['Cierre', 1.0]].map(([name, dur]) => ({ name, dur }));
let acc = 0;
for (const s of C.SCENES) { s.start = acc; acc += s.dur; }
C.TOTAL = acc;

/* ------------------------------------------------------------------
   4. ESTADO — todo lo que anima la línea de tiempo
      cam.fi: número de escena para el encuadre (ver `FRAME`)
      O: Original · A: Raspberry · B: Green Apple. `ry` = cuánto se aparta la etiqueta de la cámara
   ------------------------------------------------------------------ */
const can = (o) => Object.assign({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, show: 0, morph: 0, frost: 0, face: 1, bob: 1 }, o);
const S = (C.S = {
  cam: { tx: 0, ty: 0, tz: 0, r: 4.4, theta: 0.50, phi: 0.02, fov: 28, roll: 0.03, fi: 0 },
  world: { pos: 0 },
  fx: { flash: 0, mblur: 0, distort: 0, exposure: 1, letterbox: 1.4, ap: 0.4, fo: 0.2 },
  O: can({ show: 1, ry: -0.50, rz: 0.05 }),
  A: can({ x: -2.8, z: -1.5 }),
  B: can({ x: 2.8, z: -1.5 }),
  sets: { berry: 0, orbit: 0, ice: 0, lemon: 0, apple: 0, rise: 0, cubes: 0, floor: 0, shine: 0.55, cones: 0, tunnel: 0, burst: 0 },
  p: { flow: 0, rise: 0, converge: 0, amt: 1 },
  light: { key: 0.30, sweep: -1.3, sweepI: 0 },
});
C.text = { x0: -1, y0: -0.4, x1: 0, y1: 0.4, k: 0, dark: 0 };   // caja del titular visible (coordenadas de pantalla, -1 a 1)
C.hud = [0.13, 0.07, 0.16];                                      // alto de las franjas de controles: arriba, abajo (oscuro completo) y abajo (donde termina)
C.keep = [];                                                     // logo y botones: la fruta tampoco pasa por detrás
C.view = { k: 1, hs: 0, vs: 0 };                                 // encuadre: distancia y corrimiento de la imagen

/* ------------------------------------------------------------------
   5. EQUIPO Y CALIDAD — se parte siempre de la nitidez propia de la pantalla
   ------------------------------------------------------------------ */
C.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
C.mobile = matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 560;
const few = (navigator.hardwareConcurrency || 8) <= 4, dd = window.devicePixelRatio || 1;
const area = window.innerWidth * window.innerHeight, big = area > 2.4e6;
C.Q = C.mobile ? {
  mobile: true, photo: 0.75, dprMax: 2, dprMin: 1.5, bgW: 512, msaa: 0, dofTaps: 18, particles: few ? 1500 : 2400, streaks: 260, burst: 620,
  berry: [16, 8, 40, 7], apple: [16, 13, 8], ice: [34, 5], lemon: [18, 8], rings: 30, tun: [20, 14, 12, 16], refl: 0.5,
} : {
  mobile: false, photo: 1, dprMax: big ? 1.75 : 2, dprMin: big ? 1 : 1.25, bgW: 768, msaa: dd < 1.75 ? 4 : 0, dofTaps: 32, particles: 5200, streaks: 760, burst: 1600,
  berry: [30, 16, 80, 12], apple: [30, 24, 14], ice: [68, 10], lemon: [36, 15], rings: 44, tun: [40, 28, 24, 30], refl: 0.6,
};
C.hasWebGL = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
    return true;
  } catch (e) { return false; }
})();
C.placeholder = (i, w = 512, h = 288) => {
  const p = C.PALETTE[i], c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, p[0]); a.addColorStop(1, p[1]);
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  const r = g.createRadialGradient(p[3] * w, p[4] * h, 0, p[3] * w, p[4] * h, p[5] * w); r.addColorStop(0, p[2]); r.addColorStop(1, p[2] + '00');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
  return c;
};

/* ------------------------------------------------------------------
   6. CARGA
   ------------------------------------------------------------------ */
const loader = $('#loader'), got = DATA.got || 0;                    // got: lo que la barra ya avanzó mientras bajaba el archivo (ver plantilla.html)
C.setProgress = (p) => window.CINE_LOAD(got + (1 - got) * clamp(p, 0, 1));
C.images = []; C.labelImages = {};
let nDone = 0;
const jobs = C.FILES.map((f, i) => [C.src(f), f, (im) => { C.images[i] = im; }]).concat(Object.keys(DATA.labels).map((k) => [DATA.labels[k], 'etiqueta ' + k, (im) => { C.labelImages[k] = im; }]));
C.assetsReady = Promise.all(jobs.map(([src, name, keep]) => new Promise((res) => {
  const im = new Image(); keep(im);
  const done = (ok) => { if (!ok) C.missing.push(name); C.setProgress((++nDone / jobs.length) * 0.32); res(); };
  im.onload = () => (im.decode ? im.decode().then(() => done(true), () => done(true)) : done(true));
  im.onerror = () => done(false);
  im.src = src;
})));

C.finishLoading = () => {
  if (C.loaded) return;
  C.loaded = true;
  C.setProgress(1);
  gsap.timeline({ delay: 0.5 }).to(loader, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.0, ease: 'power4.inOut' }).set(loader, { display: 'none' });
  gsap.to(C.intro, { v: 1, duration: 2.0, ease: 'power2.inOut', delay: 0.6 });
  gsap.from('#cap0 .cap__inner', { y: 44, autoAlpha: 0, duration: 1.3, ease: 'power3.out', delay: 1.0 });
  gsap.from('.hud', { autoAlpha: 0, duration: 1.1, delay: 1.3, stagger: 0.12 });
  ScrollTrigger.refresh();
};
C.engineReady = () => {
  if (C.mode !== 'pending') return;
  C.mode = 'webgl';
  root.classList.replace('mode-pending', 'mode-webgl');
  C.finishLoading();
};
C.enterFallback = (reason) => {
  if (C.mode === 'css') return;
  C.mode = 'css'; C.fallbackReason = reason;
  root.classList.remove('mode-pending', 'mode-webgl');
  root.classList.add('mode-css');
  cssSetup();
  C.assetsReady.then(() => C.finishLoading());
};
C.assetsReady.then(() => setTimeout(() => { if (C.mode === 'pending') C.enterFallback('timeout'); }, 60000));

gsap.registerPlugin(ScrollTrigger);
Object.assign(C, { gsap, ScrollTrigger });
ScrollTrigger.config({ ignoreMobileResize: true, autoRefreshEvents: 'DOMContentLoaded,load' });

/* ------------------------------------------------------------------
   7. LÍNEA DE TIEMPO — la mueve el scroll
      tw(objeto, valores, escena, desde, hasta, curva): tiempos de 0 a 1 dentro de la escena
   ------------------------------------------------------------------ */
const SC = C.SCENES, TAU = Math.PI * 2;
const tl = (C.tl = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' } }));
const at = (i, a) => SC[i].start + a * SC[i].dur;
const tw = (target, vars, i, a, b, ease) => tl.to(target, Object.assign({ duration: Math.max(0.0001, (b - a) * SC[i].dur), ease: ease || 'sine.inOut' }, vars), at(i, a));
const set = (target, vars, i, a) => tl.set(target, vars, at(i, a));
const { cam, O, A, B, fx, sets, p, light, world } = S;
const sweep = (i, a, b, k = 1) => {                              // barrido de luz de estudio sobre las latas
  set(light, { sweep: -1.25, sweepI: 0 }, i, a - 0.01);
  tw(light, { sweepI: k }, i, a, a + 0.12); tw(light, { sweep: 1.25 }, i, a, b, 'none'); tw(light, { sweepI: 0 }, i, b - 0.12, b);
};

// ── 1 Inicio: contraluz rojo; la luz sube y la etiqueta se lee
tw(cam, { r: 3.3 }, 0, 0.0, 1.0, 'power2.inOut');
tw(cam, { theta: 0.16, phi: 0.06, roll: 0 }, 0, 0.0, 1.0);
tw(O, { ry: 0.10, rz: 0.02 }, 0, 0, 1);
tw(light, { key: 1 }, 0, 0.04, 0.55);
tw(fx, { letterbox: 1 }, 0, 0, 0.6);
sweep(0, 0.30, 0.86);

// ── 2 Bien helada: primer plano de la etiqueta y las gotas
tw(world, { pos: 1 }, 1, 0.0, 0.5);
tw(cam, { ty: 0.135, tz: 0.22 }, 1, 0.0, 0.55, 'power2.inOut');
tw(cam, { r: 0.95 }, 1, 0.0, 0.56, 'power3.inOut'); tw(cam, { r: 0.86 }, 1, 0.56, 1.0, 'none');
tw(cam, { fov: 27 }, 1, 0.0, 0.6);
tw(cam, { theta: -0.14 }, 1, 0.1, 1.0); tw(cam, { phi: -0.03 }, 1, 0.0, 1.0); tw(cam, { roll: -0.045 }, 1, 0.3, 1.0);
tw(O, { ry: 0.02, rz: 0 }, 1, 0, 0.6);
tw(fx, { ap: 1.7, fo: 0 }, 1, 0.1, 0.55);
tw(p, { amt: 0.35 }, 1, 0.1, 0.5);
sweep(1, 0.34, 0.98, 0.55);

// ── 3 Tres sabores: la cámara retrocede y entran las otras dos
tw(cam, { ty: 0, tz: 0 }, 2, 0.0, 0.38, 'power2.inOut');
tw(cam, { r: 3.9 }, 2, 0.0, 0.44, 'power3.inOut'); tw(cam, { r: 3.7 }, 2, 0.44, 1.0, 'none');
tw(cam, { fov: 29, phi: 0.05, roll: 0 }, 2, 0.0, 0.42);
tw(cam, { theta: 0.16 }, 2, 0.05, 1.0);
tw(fx, { ap: 0.45, fo: 0.1 }, 2, 0, 0.35);
tw(p, { amt: 1 }, 2, 0.2, 0.6);
tw(O, { z: 0.14, ry: 0.03 }, 2, 0.05, 0.50, 'power2.inOut');
set(A, { show: 1, x: -2.9, y: 0, z: -1.4, ry: -2.2, rz: 0.35 }, 2, 0.04); set(B, { show: 1, x: 2.9, y: 0, z: -1.4, ry: 2.2, rz: -0.35 }, 2, 0.04);
tw(A, { x: -0.525, z: -0.08 }, 2, 0.05, 0.46, 'power3.out'); tw(A, { ry: 0.10, rz: 0.04 }, 2, 0.05, 0.56, 'power2.out');
tw(B, { x: 0.525, z: -0.08 }, 2, 0.10, 0.50, 'power3.out'); tw(B, { ry: -0.10, rz: -0.04 }, 2, 0.10, 0.60, 'power2.out');

// ── 4 Raspberry: frambuesas y gotas de jugo alrededor de la lata
tw(world, { pos: 2 }, 3, 0.0, 0.40);
tw(sets, { berry: 1 }, 3, 0.04, 0.50, 'power1.out');
tw(sets, { orbit: 1.5 }, 3, 0, 1, 'none');
tw(cam, { theta: -0.50 }, 3, 0, 1); tw(cam, { r: 3.0 }, 3, 0, 0.6); tw(cam, { phi: 0.13 }, 3, 0, 0.6); tw(cam, { phi: 0.04 }, 3, 0.6, 1);
tw(cam, { roll: 0.045 }, 3, 0, 0.5); tw(cam, { roll: 0 }, 3, 0.5, 1); tw(cam, { fov: 31 }, 3, 0, 1);
tw(fx, { ap: 0.95, fo: 0.2 }, 3, 0, 0.5);
tw(A, { x: 0, y: 0.02, z: 0, rz: 0.12, ry: 0.14 }, 3, 0.02, 0.44, 'power2.inOut'); tw(A, { ry: -0.12, rz: 0.07 }, 3, 0.45, 1);
tw(O, { x: 3.0, y: -0.5, z: -4.5, rz: -0.4, ry: 1.4 }, 3, 0.0, 0.36, 'power2.in'); set(O, { show: 0 }, 3, 0.37);
tw(B, { x: 3.6, y: 0.9, z: -5, rz: -0.6, ry: 1.8 }, 3, 0.0, 0.34, 'power2.in'); set(B, { show: 0 }, 3, 0.35);

// ── 5 Original: la lata cruza el hielo entre rodajas de limón y se escarcha
tw(world, { pos: 3 }, 4, 0, 0.36);
tw(sets, { berry: 0 }, 4, 0, 0.24); tw(sets, { ice: 1, lemon: 1 }, 4, 0, 0.36);
tw(A, { x: 2.7, y: 0.5, z: 0.8, rz: -0.5, ry: 1.3 }, 4, 0.0, 0.25, 'power2.in'); set(A, { show: 0 }, 4, 0.26);
set(O, { show: 1, x: -3.0, y: 0.4, z: 0, rx: 0, rz: 0.4, ry: -1.8 }, 4, 0.02);
tw(O, { x: 0 }, 4, 0.06, 0.42, 'power3.out'); tw(O, { y: 0 }, 4, 0.06, 0.42, 'power2.out');
tw(O, { z: -20 }, 4, 0.02, 1.0, 'power1.inOut'); tw(cam, { tz: -20 }, 4, 0.02, 1.0, 'power1.inOut');
tw(cam, { theta: 0.20 }, 4, 0, 0.5); tw(cam, { theta: 0.02 }, 4, 0.5, 1);
tw(cam, { r: 2.95, phi: 0.02 }, 4, 0, 0.5); tw(cam, { roll: -0.05 }, 4, 0.05, 0.45); tw(cam, { roll: 0.03 }, 4, 0.5, 1); tw(cam, { fov: 33 }, 4, 0, 1);
tw(O, { frost: 0.75 }, 4, 0.22, 0.66);
tw(O, { rx: 0.10, rz: -0.10, ry: -0.10 }, 4, 0.06, 0.50, 'power2.out'); tw(O, { rx: 0.03, rz: -0.04, ry: 0.10 }, 4, 0.5, 1);
tw(fx, { ap: 0.8 }, 4, 0, 0.4);

// ── 6 Llegaron: destello blanco; el cambio de lata ocurre escondido en el blanco
tw(world, { pos: 4 }, 5, 0, 0.30, 'power1.in');
set(world, { pos: 5 }, 5, 0.5);
tw(fx, { flash: 1 }, 5, 0.04, 0.32, 'power2.in'); tw(fx, { flash: 0 }, 5, 0.72, 1.0, 'power1.inOut');
tw(fx, { mblur: 0.7 }, 5, 0, 0.32, 'power2.in'); tw(fx, { mblur: 0 }, 5, 0.5, 0.9, 'power2.out');
tw(O, { z: -24 }, 5, 0, 0.42, 'power2.in'); tw(cam, { tz: -24 }, 5, 0, 0.42, 'power2.in');
tw(cam, { r: 1.5, fov: 50 }, 5, 0, 0.42, 'power2.in');
set(cam, { tx: 0, ty: 0, tz: 0, r: 4.6, theta: -0.90, phi: -0.04, fov: 36, roll: 0.05 }, 5, 0.5);
set(O, { show: 0, frost: 0, rx: 0, rz: 0, z: 0 }, 5, 0.5);
set(B, { show: 1, x: 0, y: -0.15, z: 0, rx: 0, ry: -0.5, rz: 0.12 }, 5, 0.5);
set(sets, { ice: 0, lemon: 0 }, 5, 0.5);
tw(sets, { apple: 1 }, 5, 0.52, 1.0, 'power1.out');

// ── 7 Green Apple: manzanas enteras y partidas suben con las burbujas
tw(cam, { theta: 0.45 }, 6, 0, 1); tw(cam, { r: 3.0 }, 6, 0, 0.5, 'power2.out'); tw(cam, { fov: 31 }, 6, 0, 0.5);
tw(cam, { phi: 0.09, ty: 0.55 }, 6, 0, 1); tw(B, { y: 0.55 }, 6, 0, 1);
tw(cam, { roll: -0.03 }, 6, 0, 0.5); tw(cam, { roll: 0 }, 6, 0.5, 1);
tw(B, { ry: 0.12, rz: -0.09 }, 6, 0, 0.5); tw(B, { ry: -0.10, rz: -0.05 }, 6, 0.5, 1);
tw(sets, { rise: 2.6 }, 6, 0, 1, 'none'); tw(sets, { orbit: 2.6 }, 6, 0, 1, 'none'); tw(p, { rise: 3 }, 6, 0, 1, 'none');
tw(fx, { ap: 0.9 }, 6, 0, 0.5);

// ── 8 La previa: las tres latas en la mesa, entre cubos de hielo
tw(world, { pos: 6 }, 7, 0, 0.36);
tw(sets, { apple: 0 }, 7, 0, 0.26); tw(sets, { floor: 1 }, 7, 0.10, 0.42); tw(sets, { cubes: 1 }, 7, 0.16, 0.58, 'power1.out'); tw(sets, { cones: 0.8 }, 7, 0.30, 0.65);
set(A, { show: 1, x: -3.0, y: 0.40, z: -0.3, rx: 0, rz: 0.25, ry: -1.6 }, 7, 0.0); set(O, { show: 1, x: -2.2, y: 1.7, z: -0.6, rx: 0, rz: -0.3, ry: 1.4 }, 7, 0.0);
tw(A, { x: -0.535, z: -0.06 }, 7, 0.04, 0.42, 'power3.out'); tw(A, { y: 0, rz: 0 }, 7, 0.10, 0.42, 'power2.in'); tw(A, { ry: 0.12 }, 7, 0.04, 0.54, 'power2.out');
tw(O, { x: 0, z: 0.14 }, 7, 0.10, 0.48, 'power3.out'); tw(O, { y: 0, rz: 0 }, 7, 0.16, 0.48, 'power2.in'); tw(O, { ry: 0.02 }, 7, 0.10, 0.60, 'power2.out');
tw(B, { x: 0.535, z: -0.06 }, 7, 0, 0.40, 'power2.inOut'); tw(B, { y: 0, rz: 0 }, 7, 0, 0.40, 'power2.in'); tw(B, { ry: -0.12 }, 7, 0, 0.5);
[A, O, B].forEach((o) => tw(o, { bob: 0 }, 7, 0.2, 0.42));
tw(cam, { ty: 0.02 }, 7, 0, 0.42); tw(cam, { theta: -0.14 }, 7, 0, 1); tw(cam, { phi: 0.085 }, 7, 0, 0.6);
tw(cam, { r: 3.9 }, 7, 0, 0.5); tw(cam, { r: 3.7 }, 7, 0.5, 1, 'none'); tw(cam, { fov: 29 }, 7, 0, 0.6);
tw(fx, { ap: 0.55, fo: 0.1 }, 7, 0, 0.5);
tw(p, { amt: 0.8 }, 7, 0, 0.5);

// ── 9 La juntada: túnel de luz; dos latas escoltan el titular y la tercera llega desde el fondo
tw(world, { pos: 7 }, 8, 0, 0.30);
tw(sets, { floor: 0, cubes: 0, cones: 0 }, 8, 0, 0.18); tw(sets, { tunnel: 1 }, 8, 0.04, 0.26); tw(sets, { tunnel: 0 }, 8, 0.86, 1.0);
[A, O, B].forEach((o) => tw(o, { bob: 1 }, 8, 0, 0.2));
const wing = (k) => (window.innerWidth < window.innerHeight ? [0.62, 0.95] : [1.60, 0.02])[k];   // pantalla parada: vuelan arriba; pantalla ancha: a los costados
tw(O, { z: 7, y: -0.3, rz: 0.2 }, 8, 0.02, 0.22, 'power2.in'); set(O, { x: 0, y: 0.05, z: -90, rz: 0, ry: 0 }, 8, 0.30);
tw(A, { x: () => -wing(0), y: () => wing(1), z: -2.6, rz: 0.22, ry: 0.22 }, 8, 0.02, 0.34, 'power2.inOut'); tw(B, { x: () => wing(0), y: () => -wing(1) * 0.1, z: -2.6, rz: -0.22, ry: -0.22 }, 8, 0.02, 0.34, 'power2.inOut');
tw(A, { y: () => wing(1) - 0.12, rz: 0.08 }, 8, 0.34, 0.62); tw(B, { y: () => -wing(1) * 0.1 + 0.10, rz: -0.08 }, 8, 0.34, 0.62);
tw(O, { z: -4.36, y: 0 }, 8, 0.70, 1.0, 'power3.out');
tw(A, { x: -0.535, y: 0, z: -4.58, rz: 0, ry: 0.10 }, 8, 0.80, 1.0, 'power2.inOut'); tw(B, { x: 0.535, y: 0, z: -4.58, rz: 0, ry: -0.10 }, 8, 0.80, 1.0, 'power2.inOut');
tw(cam, { tx: 0, ty: 0, tz: -6, r: 6, theta: 0, phi: 0 }, 8, 0, 0.32, 'power2.inOut');
tw(cam, { fov: 52 }, 8, 0.10, 0.42, 'power2.in'); tw(cam, { fov: 33 }, 8, 0.70, 1.0, 'power2.inOut');
tw(cam, { roll: 0.12 }, 8, 0.12, 0.55); tw(cam, { roll: 0 }, 8, 0.55, 1.0);
tw(p, { flow: 120, amt: 1 }, 8, 0.04, 0.96, 'power1.inOut');
tw(fx, { ap: 0.25, fo: 3.35 }, 8, 0, 0.34); tw(fx, { fo: 1.6 }, 8, 0.74, 1.0); tw(fx, { fo: 0.1 }, 9, 0, 0.20);

// ── 10 A tu gusto: cada lata se hace líquido de su sabor y vuelve
tw(world, { pos: 11 }, 9, 0, 1, 'none');
tw(cam, { tz: -4.5, r: 3.7 }, 9, 0, 0.20); tw(cam, { tz: 0 }, 9, 0.24, 0.95);
tw(cam, { theta: TAU }, 9, 0.08, 1.0); tw(cam, { phi: 0.16 }, 9, 0.12, 0.50); tw(cam, { phi: 0.05 }, 9, 0.52, 1.0);
tw(cam, { roll: 0.06 }, 9, 0.15, 0.5); tw(cam, { roll: 0 }, 9, 0.5, 0.95); tw(cam, { fov: 30 }, 9, 0, 0.5);
[[A, 0.08, -0.46, 0.27, 0.22, 0.98], [O, 0.12, 0.02, -0.36, 0.40, 0.92], [B, 0.16, 0.50, 0.24, -0.34, 0.90]].forEach(([o, a, x, y, z, s0], k) => {
  tw(o, { morph: 1 }, 9, a, a + 0.24, 'power1.inOut'); tw(o, { morph: 0 }, 9, 0.62 + k * 0.04, 0.86 + k * 0.04, 'power1.inOut');
  tw(o, { x, y, s: s0 }, 9, a, 0.42);
  tw(o, { x: [-0.535, 0, 0.535][k], s: 1, rz: 0, ry: [0.08, 0, -0.08][k] }, 9, 0.60, 0.97); tw(o, { y: 0 }, 9, 0.58, 0.80);
  tw(o, { z: z - 2.0 }, 9, 0.24, 0.60, 'sine.in'); tw(o, { z: [-0.06, 0.12, -0.06][k] }, 9, 0.60, 0.96, 'sine.out');
});
tw(fx, { ap: 0.5 }, 9, 0, 0.5); tw(fx, { distort: 0.4 }, 9, 0.1, 0.4); tw(fx, { distort: 0 }, 9, 0.6, 0.9);
tw(p, { amt: 0.7 }, 9, 0.2, 0.7);

// ── 11 Una para cada uno: simetría sobre la mesa
tw(sets, { floor: 1 }, 10, 0, 0.32); tw(sets, { cones: 0.8 }, 10, 0.05, 0.42);
[A, O, B].forEach((o) => tw(o, { bob: 0 }, 10, 0, 0.2));
tw(cam, { r: 4.7 }, 10, 0, 0.4); tw(cam, { r: 4.5 }, 10, 0.4, 1, 'none'); tw(cam, { phi: 0.06, fov: 28 }, 10, 0, 0.5);
tw(A, { ry: 0.05 }, 10, 0, 1); tw(B, { ry: -0.05 }, 10, 0, 1);
sweep(10, 0.30, 0.94, 0.8);

// ── 12 El brindis: se levantan, chocan y salpican
tw(world, { pos: 11.45 }, 11, 0.0, 0.5); tw(world, { pos: 12 }, 11, 0.5, 1.0);
tw(sets, { cones: 0.4 }, 11, 0.1, 0.6);
[A, O, B].forEach((o) => tw(o, { bob: 0.6 }, 11, 0, 0.2));
tw(O, { y: 0.16, z: 0 }, 11, 0.02, 0.24, 'power2.out'); tw(O, { y: 0.26 }, 11, 0.24, 0.36, 'power3.in');
tw(A, { x: -0.80, y: 0.14, z: 0, rz: 0.12 }, 11, 0.02, 0.24, 'power2.out'); tw(B, { x: 0.80, y: 0.14, z: 0, rz: -0.12 }, 11, 0.02, 0.24, 'power2.out');
tw(A, { x: -0.556, y: 0.24, rz: -0.14 }, 11, 0.24, 0.36, 'power3.in'); tw(B, { x: 0.556, y: 0.24, rz: 0.14 }, 11, 0.24, 0.36, 'power3.in');
tw(A, { x: -0.60, rz: -0.07 }, 11, 0.36, 0.58, 'power2.out'); tw(B, { x: 0.60, rz: 0.07 }, 11, 0.36, 0.58, 'power2.out'); tw(O, { y: 0.24 }, 11, 0.36, 0.58, 'power2.out');
tw(sets, { burst: 0.46 }, 11, 0.355, 1.0, 'power3.out'); tw(sets, { burst: 1 }, 12, 0.0, 0.40, 'power1.in');
tw(cam, { ty: 0.25, theta: TAU - 0.10, r: 3.9, phi: 0.02 }, 11, 0, 0.36); tw(cam, { r: 4.1, theta: TAU }, 11, 0.36, 1.0);
tw(fx, { ap: 0.6 }, 11, 0, 0.5); tw(p, { amt: 0.9 }, 11, 0.3, 0.8);

// ── 13 Cierre: las tres juntas y el nombre de la campaña
set(world, { pos: 12 }, 12, 0.0);
tw(A, { x: -0.525, y: 0, z: -0.06, rz: 0, ry: 0.08, bob: 0 }, 12, 0.0, 0.50, 'power2.inOut'); tw(B, { x: 0.525, y: 0, z: -0.06, rz: 0, ry: -0.08, bob: 0 }, 12, 0.0, 0.50, 'power2.inOut');
tw(O, { y: 0, z: 0.14, bob: 0 }, 12, 0.0, 0.50, 'power2.inOut');
tw(cam, { ty: 0, theta: TAU, phi: 0.05, r: 5.2, fov: 29, roll: 0 }, 12, 0, 0.56, 'power2.inOut');
tw(p, { converge: 1 }, 12, 0.0, 0.75, 'power1.inOut');
tw(sets, { cones: 0.25, shine: 0.10 }, 12, 0, 0.5); tw(fx, { letterbox: 1.4 }, 12, 0, 0.5);

/* Texto de cada escena: [entra, sale, cuánto tarda en entrar]. Primero se acomodan las latas y después aparece */
const CUE = SC.map((_, i) => ({ 2: [0.31, 0.80, 0.18], 3: [0.20, 0.80, 0.20], 7: [0.31, 0.80, 0.18], 9: [0.25, 0.80, 0.20], 5: [0.26, 0.64, 0.22], 8: [0.33, 0.70, 0.18], 11: [0.365, 0.84, 0.12], 12: [0.44, 9, 0.18] })[i] || [0.16, 0.80, 0.22]);

/* Encuadre: mide el titular de cada escena y acomoda las latas en el espacio libre, en cualquier pantalla.
   [lado del texto, ancho y alto que ocupan las latas, distancia y lente con que se pensó la escena, fondo oscuro tras el texto, corrimiento vertical] */
const FRAME = [['l', 0.60, 1.24, 3.3, 28, 0.35], ['l', 0.47, 0, 0.9, 27, 0.45], ['r', 1.72, 1.40, 3.75, 29, 0.40], ['l', 0.70, 1.38, 3.0, 31, 0.62], ['r', 0.70, 1.38, 2.95, 32, 0.62],
  ['c', 0, 0, 1, 50, 0], ['l', 0.70, 1.38, 3.0, 31, 0.62], ['r', 1.74, 1.42, 3.75, 29, 0.35], ['c', 0, 0, 1, 52, 0.70], ['l', 1.72, 1.52, 3.7, 30, 0.55], ['t', 1.72, 1.36, 4.6, 28, 0.30],
  ['r', 1.86, 1.66, 4.0, 29, 0.45, -0.035], ['b', 1.80, 1.36, 5.2, 29, 0.40]];
const darks = FRAME.map((f) => f[5]), fit = FRAME.map(() => ({ k: 1, hs: 0, vs: 0 })), boxes = FRAME.map(() => ({ x0: 0, y0: 0, x1: 0, y1: 0 }));
FRAME.forEach((_, i) => { if (i === 6) set(cam, { fi: 6 }, 5, 0.5); else if (i) tw(cam, { fi: i }, i, 0, i === 5 ? 0.3 : 0.44); });
function measure() {
  const film = $('#film'), W = film.clientWidth, H = film.clientHeight, tall = W < H, low = !tall && H <= 520, pad = W * 0.03, fr = film.getBoundingClientRect().top;
  const top = $('.hud--top').getBoundingClientRect().bottom - fr + 6, foot = $('#track').getBoundingClientRect().top - fr + 4;
  C.keep = ['.brand', '.ctl'].map((q) => { const b = $(q).getBoundingClientRect(); return { x0: (b.left / W) * 2 - 1, x1: (b.right / W) * 2 - 1, y0: 1 - ((b.bottom - fr) / H) * 2 }; });
  C.hud = [(top + 9) / H, (H - ($('.legal').getBoundingClientRect().top - fr) + 2) / H, (H - foot + 44) / H];
  $$('.cap').forEach((cap, i) => {
    const e = cap.querySelector('.cap__inner'), l = e.offsetLeft, t = e.offsetTop, r = l + e.offsetWidth, b = t + e.offsetHeight;
    boxes[i] = { x0: (l / W) * 2 - 1, x1: (r / W) * 2 - 1, y0: 1 - (b / H) * 2, y1: 1 - (t / H) * 2 };
    const [side0, gw, gh, dist, fov, , dy = 0] = FRAME[i], side = low && (side0 === 't' || side0 === 'b') ? 'l' : side0;
    // Primer plano en pantalla parada: la lata ocupa todo, así que la franja del texto se oscurece de lado a lado
    darks[i] = FRAME[i][5];
    if (tall && !gh && side === 'l') { Object.assign(boxes[i], { x0: -1, x1: 1, y0: -1 }); darks[i] = 1.42; }
    if (side === 'c') {
      fit[i] = { k: tall ? 1.25 : i === 8 ? Math.max(1, ((4.1 * H) / W + 3.4) / 6) : 1, hs: 0, vs: 0 };      // en tablets la cámara se aleja lo justo para que entren las dos latas
      if (tall && i === 8) {                                        // La juntada en pantalla parada: las dos latas vuelan por encima del titular
        const y1 = t - H * 0.015, s = (y1 - top) / 2.20;
        fit[i] = { k: clamp((H / s / (2 * Math.tan((26 * Math.PI) / 180)) + 3.4) / 6, 1.1, 2.2), hs: 0, vs: 0.5 - ((top + y1) / 2 + 0.43 * s) / H };
        darks[i] = 1.15;
      }
      return;
    }
    let x0 = pad, x1 = W - pad, y0 = top, y1 = foot;
    if (side === 't') y0 = b + H * 0.02;
    else if (side === 'b' || tall) y1 = t - H * 0.02;
    else if (side === 'l') { x0 = r + pad; if (!gh) x1 = W * 1.04; } else x1 = l - pad;
    const s = Math.min((x1 - x0) / gw, gh ? (y1 - y0) / gh : 1e9), cx = clamp(clamp((x0 + x1) / 2, W * 0.29, W * 0.71), x0 + gw * s / 2, Math.max(x0 + gw * s / 2, x1 - gw * s / 2));
    fit[i] = { k: clamp(H / s / (2 * Math.tan((fov * Math.PI) / 360)) / dist, 0.86, 3.4), hs: cx / W - 0.5, vs: gh ? 0.5 - (y0 + y1) / 2 / H + dy : tall ? 0.5 - (y0 + y1) / 2 / H : 0 };
  });
}
ScrollTrigger.addEventListener('refresh', measure);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
C.compose = () => {
  const fi = clamp(cam.fi, 0, FRAME.length - 1), i0 = Math.floor(fi), i1 = Math.min(i0 + 1, FRAME.length - 1), f = fi - i0, a = fit[i0], b = fit[i1];
  for (const k of ['k', 'hs', 'vs']) C.view[k] = a[k] + (b[k] - a[k]) * f;
  const t = tl.time(); let i = 0;
  for (let k = 0; k < SC.length; k++) if (t >= SC[k].start - 1e-6) i = k;
  const u = (t - SC[i].start) / SC[i].dur;
  Object.assign(C.text, boxes[i]);
  const [cin, cout] = CUE[i];
  C.text.k = FRAME[i][5] ? (i ? ss(cin - 0.14, cin + 0.05, u) : 1) * (1 - ss(cout + 0.03, cout + 0.18, u)) : 0;
  C.text.dark = darks[i];
};

// Textos: entran por líneas y salen antes del cambio de escena
$$('.cap').forEach((cap) => {
  const i = +cap.dataset.i, lines = cap.querySelectorAll('.ln > span'), subs = cap.querySelectorAll('.cap__sub, .cap__btn');
  const [inA, outA, inD] = CUE[i], d = SC[i].dur;
  if (i > 0) {
    tl.fromTo(cap, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01 }, at(i, inA));
    tl.fromTo(lines, { yPercent: 118 }, { yPercent: 0, duration: inD * d, stagger: 0.05, ease: 'power3.out' }, at(i, inA));
    tl.fromTo(subs, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: inD * 0.8 * d, stagger: 0.05, ease: 'power2.out' }, at(i, inA + inD * 0.4));
  }
  if (i < SC.length - 1) {
    tl.to(lines, { yPercent: -118, duration: 0.15 * d, stagger: 0.03, ease: 'power2.in' }, at(i, outA));
    tl.to(subs, { autoAlpha: 0, duration: 0.10 * d }, at(i, outA));
    tl.to(cap, { autoAlpha: 0, duration: 0.01 }, at(i, Math.min(0.99, outA + 0.19)));
  }
});
tl.to('#hint', { autoAlpha: 0, duration: 0.18 }, 0.06);
tl.to({}, { duration: 0.001 }, C.TOTAL);

const st = (C.st = ScrollTrigger.create({
  trigger: '#film', start: 'top top', end: () => '+=' + Math.round(C.TOTAL * window.innerHeight * (C.mobile ? 0.72 : 0.8)),
  pin: true, anticipatePin: 1, scrub: C.reduced ? true : C.mobile ? 0.7 : 1.0, animation: tl, invalidateOnRefresh: true,
}));

/* ------------------------------------------------------------------
   8. BARRA, REPRODUCIR Y TECLADO
   ------------------------------------------------------------------ */
const segs = SC.map((s, i) => {
  const b = document.createElement('button');
  b.className = 'seg'; b.type = 'button'; b.style.flexGrow = s.dur;
  b.setAttribute('aria-label', `Ir a ${s.name}`);
  b.innerHTML = `<i></i><span>${s.name}</span>`;
  b.addEventListener('click', () => C.goTo(i));
  $('#track').appendChild(b);
  b._f = b.firstChild; b._v = -1;
  return b;
});
const HOLD = 0.56;                                              // punto de cada escena donde el texto y la lata se ven completos
const stopAt = (i) => (i <= 0 ? 0 : i >= SC.length - 1 ? C.TOTAL : at(i, HOLD));
const topOf = (i) => st.start + (st.end - st.start) * (stopAt(i) / C.TOTAL);
let trip = null, playing = false;
const travel = (y, dur, ease, done) => {
  if (trip) trip.kill();
  const o = { y: window.scrollY };
  trip = gsap.to(o, { y, duration: dur, ease, onUpdate: () => window.scrollTo(0, o.y), onComplete: () => { trip = null; if (done) done(); } });
};
C.goTo = (i) => {
  stop();
  i = clamp(i, 0, SC.length - 1);
  const y = topOf(i), n = Math.abs(y - window.scrollY) / window.innerHeight;
  if (C.reduced) window.scrollTo(0, y); else travel(y, clamp(0.9 + n * 0.55, 1.2, 3.2), 'power2.inOut');
};
const btn = $('#play');
const paint = () => {
  btn.classList.toggle('is-on', playing);
  btn.querySelector('.play__t').textContent = playing ? 'Pausar' : 'Reproducir';
  btn.setAttribute('aria-pressed', String(playing));
};
const SECONDS = 86;                                             // duración de la película completa
function play() {
  let y0 = window.scrollY;
  if (y0 > st.end - 4) { window.scrollTo(0, 0); y0 = 0; }
  playing = true; paint();
  travel(st.end, Math.max(2, ((st.end - y0) / (st.end - st.start)) * SECONDS), 'none', () => { playing = false; paint(); });
}
function stop() { if (trip) { trip.kill(); trip = null; } if (playing) { playing = false; paint(); } }
C.play = play; C.stop = stop;
btn.addEventListener('click', () => (playing ? stop() : play()));
$('#replay').addEventListener('click', () => { window.scrollTo(0, 0); gsap.delayedCall(0.6, play); });
// La rueda o el dedo toman el control. Tocar un botón no cuenta, salvo que el toque se vuelva un deslizamiento (la barra de escenas está donde arranca el pulgar)
let touchY = 0;
window.addEventListener('wheel', () => { if (trip) stop(); }, { passive: true });
window.addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; if (trip && !(e.target.closest && e.target.closest('button'))) stop(); }, { passive: true });
window.addEventListener('touchmove', (e) => { if (trip && Math.abs(e.touches[0].clientY - touchY) > 10) stop(); }, { passive: true });
const now = () => { let k = 0; const t = st.progress * C.TOTAL; for (let i = 0; i < SC.length; i++) if (t >= at(i, i ? HOLD : 0) - 0.02) k = i; return k; };
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const onBtn = e.target.closest && e.target.closest('button');
  const next = ['ArrowRight', 'PageDown'], prev = ['ArrowLeft', 'PageUp'];
  if (next.includes(e.key)) { e.preventDefault(); C.goTo((trip && !playing ? goal : now()) + 1); }
  else if (prev.includes(e.key)) { e.preventDefault(); const k = trip && !playing ? goal : now(); C.goTo(st.progress * C.TOTAL > stopAt(k) + 0.25 && !trip ? k : k - 1); }
  else if (e.key === 'Home') { e.preventDefault(); C.goTo(0); }
  else if (e.key === 'End') { e.preventDefault(); C.goTo(SC.length - 1); }
  else if (e.key === ' ' && !onBtn) { e.preventDefault(); if (playing) stop(); else play(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') stop();
});
let goal = 0;
const go0 = C.goTo;
C.goTo = (i) => { goal = clamp(i, 0, SC.length - 1); go0(goal); };
/* Al girar el celular, entrar a pantalla completa o cambiar la ventana, la película sigue en el mismo momento.
   ScrollTrigger no recalcula en pantalla completa ni con cambios chicos de alto, así que se hace aquí */
let held = 0, sizeT = 0, sizeW = window.innerWidth, sizeH = window.innerHeight;
const sameView = () => window.innerWidth === sizeW && (C.mobile ? Math.abs(window.innerHeight - sizeH) < sizeH * 0.25 : window.innerHeight === sizeH);   // en celular no cuenta la barra del navegador
window.addEventListener('resize', () => {
  if (sameView()) return;
  if (trip) trip.pause();
  clearTimeout(sizeT); sizeT = setTimeout(() => ScrollTrigger.refresh(), 200);
});
ScrollTrigger.addEventListener('refresh', () => {
  sizeW = window.innerWidth; sizeH = window.innerHeight;
  if (!C.loaded) return;
  st.scroll(st.start + (st.end - st.start) * held); ScrollTrigger.update();
  const lag = st.getTween && st.getTween(); if (lag) lag.progress(1);
  if (playing) play(); else if (trip) C.goTo(goal);
});
const full = $('#full');
if (document.documentElement.requestFullscreen && !C.mobile) {
  full.hidden = false;
  full.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}));
  document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; full.classList.toggle('is-on', on); full.setAttribute('aria-label', on ? 'Salir de pantalla completa' : 'Pantalla completa'); });
}

const black = $('#fxblack'), flashEl = $('#flash');
let last = -1, light_ = false, lbLast = '', bkLast = '';
gsap.ticker.add(() => {
  if (sameView() && !ScrollTrigger.isRefreshing) held = st.progress;
  C.compose();
  const t = tl.time();
  let idx = 0;
  for (let i = 0; i < SC.length; i++) {
    if (t >= SC[i].start - 1e-6) idx = i;
    const v = Math.round(clamp((t - SC[i].start) / SC[i].dur, 0, 1) * 500) / 500;
    if (v !== segs[i]._v) { segs[i]._v = v; segs[i]._f.style.transform = `scaleX(${v})`; }
  }
  if (idx !== last) { last = idx; segs.forEach((b, i) => { b.classList.toggle('is-active', i === idx); if (i === idx) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); }
  const lit = S.fx.flash > 0.55;
  if (lit !== light_) { light_ = lit; root.classList.toggle('is-light', lit); }
  const lb = S.fx.letterbox.toFixed(3), bk = (1 - C.intro.v).toFixed(3);
  if (lb !== lbLast) { lbLast = lb; root.style.setProperty('--lb', lb); }
  if (bk !== bkLast) { bkLast = bk; black.style.opacity = bk; }
  if (C.mode === 'css') { cssFrame(); flashEl.style.opacity = S.fx.flash.toFixed(3); }
});

/* ------------------------------------------------------------------
   9. VERSIÓN EN IMÁGENES — equipos sin WebGL 2
   ------------------------------------------------------------------ */
let layers = null, cans = null;
function cssSetup() {
  if (layers) return;
  const box = $('#bgcss');
  layers = C.FILES.map((f, i) => {
    const d = document.createElement('div');
    d.className = 'bgl'; d.style.backgroundImage = `url("${C.src(f)}")`; d.style.backgroundColor = C.PALETTE[i][1];
    box.appendChild(d);
    return d;
  });
  cans = {};
  for (const [k, name] of [['O', 'original'], ['A', 'raspberry'], ['B', 'green_apple']]) { cans[k] = $('.ccan--' + k.toLowerCase()); if (DATA.labels[name]) cans[k].style.backgroundImage = `url("${DATA.labels[name]}")`; }
}
function cssFrame() {
  const P = C.PLAYLIST, c = S.cam, w = window.innerWidth, h = window.innerHeight, { hs, vs } = C.view;
  const wp = clamp(S.world.pos, 0, P.length - 1), i0 = Math.floor(wp), i1 = Math.min(i0 + 1, P.length - 1), f = wp - i0, a = P[i0], b = P[i1];
  const tf = `translate3d(${(Math.sin(c.theta) * 4).toFixed(2)}%, ${(-c.phi * 5).toFixed(2)}%, 0) rotate(${(c.roll * 0.6).toFixed(4)}rad) scale(1.1)`;
  layers.forEach((el, k) => {
    const o = k === a && b === a ? 1 : k === a ? 1 : k === b ? f * f * (3 - 2 * f) : 0;
    if (el._o !== o) { el.style.opacity = o.toFixed(3); el._o = o; }
    if (o > 0) { el.style.transform = tf; el.style.zIndex = k === b && b !== a ? 2 : 1; }
  });
  const r = c.r * C.view.k;
  const px = c.tx + r * Math.sin(c.theta) * Math.cos(c.phi), py = c.ty + r * Math.sin(c.phi), pz = c.tz + r * Math.cos(c.theta) * Math.cos(c.phi);
  const F = [(c.tx - px) / r, (c.ty - py) / r, (c.tz - pz) / r], rl = Math.hypot(F[2], F[0]) || 1, R = [-F[2] / rl, 0, F[0] / rl];
  const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]], foc = h / 2 / Math.tan((c.fov * Math.PI) / 360);
  for (const k of ['A', 'B', 'O']) {
    const o = S[k], el = cans[k], v = [o.x - px, o.y - py, o.z - pz], zc = v[0] * F[0] + v[1] * F[1] + v[2] * F[2];
    if (o.show < 0.01 || zc < 0.25) { el.style.opacity = 0; continue; }
    const sc = (foc / zc) * o.s, W = 0.5367 * sc, H = 1.256 * sc;                        // la foto mide 1600 × 3744 a 2981 px por unidad
    const x = w / 2 + hs * w + ((v[0] * R[0] + v[2] * R[2]) / zc) * foc, y = h / 2 - vs * h - ((v[0] * U[0] + v[1] * U[1] + v[2] * U[2]) / zc) * foc;
    el.style.opacity = clamp(o.show * 1.5, 0, 1) * (1 - o.morph * 0.6);
    el.style.width = W.toFixed(1) + 'px'; el.style.height = H.toFixed(1) + 'px';
    el.style.transform = `translate3d(${(x - W / 2).toFixed(1)}px, ${(y - H / 2).toFixed(1)}px, 0) rotate(${(-o.rz + c.roll).toFixed(4)}rad)`;
    el.style.zIndex = Math.round(1000 - zc * 10);
  }
}
window.addEventListener('load', () => ScrollTrigger.refresh());
