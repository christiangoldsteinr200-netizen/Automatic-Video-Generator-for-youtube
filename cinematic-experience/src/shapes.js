/* Modelos y texturas hechos por código: latas, frutos rojos, manzana verde y hojas. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const v2 = (p) => new THREE.Vector2(p[0], p[1]);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

/* ------------------------------------------------------------------ Lata */
/* Medidas sacadas de las fotos en alta: 1 unidad = 2981 píxeles de foto.
   La foto se proyecta de frente sobre este mismo contorno (ver CAN_MAP en shaders.js). */
export const PHOTO = { w: 1600, h: 3744, top: 180, px: 2981, mid: 2045 };
const Y = (row) => (PHOTO.mid - row) / PHOTO.px, R = (px) => px / PHOTO.px;
export const CAN_R = R(727);
const BASE = [[3850, 0.3], [3852, 300], [3866, 470], [3880, 505], [3887, 524], [3882, 543], [3868, 555], [3840, 588], [3805, 640], [3770, 684], [3730, 716], [3700, 726]];
const NECK = [[690, 727], [640, 724], [580, 712], [530, 688], [470, 648], [400, 604], [345, 578], [318, 571], [302, 574], [292, 582], [275, 587], [254, 587], [240, 581], [233, 571], [234, 562]];
const flow = (pts, n) => new THREE.SplineCurve(pts.map(([row, r]) => new THREE.Vector2(R(r), Y(row)))).getPoints(n).map((p) => { p.x = Math.max(1e-4, p.x); return p; });
const EDGE = [[235, 578], [262, 588], [296, 582], [312, 572], [340, 578], [400, 604], [470, 648], [530, 688], [580, 712], [640, 724], [700, 727], [3690, 727], [3730, 716], [3770, 684], [3805, 640], [3840, 588], [3868, 552], [3898, 540]];
const edge = (row) => { for (let i = 1; i < EDGE.length; i++) if (row <= EDGE[i][0]) { const a = EDGE[i - 1], b = EDGE[i]; return mix(a[1], b[1], Math.max(0, (row - a[0]) / (b[0] - a[0]))); } return 540; };

export function canBody(seg) {
  const pts = flow(BASE, 40);
  for (let i = 1; i < 56; i++) pts.push(new THREE.Vector2(CAN_R, Y(mix(3700, 690, i / 56))));
  pts.push(...flow(NECK, 48));
  // Cierre interior: queda tapado por la tapa y evita un hueco cuando la lata pasa a líquido
  pts.push(new THREE.Vector2(R(545), Y(330)));
  for (let i = 1; i <= 8; i++) pts.push(new THREE.Vector2(Math.max(1e-4, R(545) * (1 - i / 8)), Y(338)));
  return new THREE.LatheGeometry(pts, seg);
}

/* Escarcha que sobresale del contorno: dos láminas a los costados y la nieve sobre el borde de la tapa.
   Toman la silueta real de la foto; siempre miran a la cámara. */
export function canCrust() {
  const pos = [], nor = [], idx = [];
  for (const s of [-1, 1]) {
    const base = pos.length / 3, N = 110;
    for (let i = 0; i <= N; i++) {
      const row = mix(238, 3884, i / N), r = edge(row);
      pos.push(s * R(r - 14), Y(row), 0, s * R(Math.min(799, r + 90)), Y(row), 0);
      for (let k = 0; k < 2; k++) nor.push(s * 0.985, 0.08, 0.15);
    }
    for (let i = 0; i < N; i++) { const a = base + i * 2; if (s > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const base = pos.length / 3, N = 72, rows = [242, 212, 182];
  for (let j = 0; j < rows.length; j++) for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU, r = R(566 - j * 5);
    pos.push(Math.sin(a) * r, Y(rows[j]), Math.cos(a) * r); nor.push(Math.sin(a) * 0.6, 0.62, Math.cos(a) * 0.6);
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx);
  return g;
}

export function canLid(seg) {
  const ring = new THREE.LatheGeometry([
    [236, 577], [231, 570], [232, 561], [240, 553], [262, 549], [310, 544], [338, 538], [354, 527], [360, 513], [356, 500], [340, 491], [326, 482], [321, 466], [320, 440], [320, 200], [320, 0.3],
  ].map(([row, r]) => new THREE.Vector2(R(r), Y(row))), seg);

  // Anilla: placa redondeada con hueco para el dedo, más remache y marca de apertura
  const s = new THREE.Shape(), w = 0.038, l = 0.062;
  s.moveTo(-w, -l + w); s.absarc(0, -l + w, w, Math.PI, TAU, false); s.lineTo(w * 0.92, l - w * 0.8);
  s.absarc(0, l - w * 0.92, w * 0.92, 0, Math.PI, false); s.lineTo(-w, -l + w);
  const hole = new THREE.Path(); hole.absellipse(0, 0.024, w * 0.60, w * 0.66, 0, TAU, true);
  s.holes.push(hole);
  const top = Y(320), tab = new THREE.ExtrudeGeometry(s, { depth: 0.0035, bevelEnabled: true, bevelThickness: 0.0028, bevelSize: 0.0028, bevelSegments: 3, curveSegments: 24 });
  tab.rotateX(-Math.PI / 2); tab.rotateY(0.45); tab.translate(0.006, top + 0.007, 0.015);
  const rivet = new THREE.SphereGeometry(0.012, 20, 10, 0, TAU, 0, Math.PI / 2); rivet.scale(1, 0.55, 1); rivet.translate(0, top + 0.011, 0);
  const mouth = new THREE.TorusGeometry(0.049, 0.0016, 6, 48); mouth.rotateX(-Math.PI / 2); mouth.scale(0.86, 1, 1.1); mouth.translate(-0.032, top + 0.0003, -0.076);

  return mergeGeometries([ring, tab, rivet, mouth].map((g) => (g.index ? g.toNonIndexed() : g)));
}

/* --------------------------------------------------------- Frutos rojos */
// Frambuesa / mora: granos en hileras trabadas sobre un cuerpo ovalado, con sombra entre grano y grano
export function berryGeo(detail) {
  const RI = detail > 1 ? 5 : 3, SG = detail > 1 ? 11 : 7, rnd = seeded(77);
  const pos = [], nor = [], col = [], idx = [];
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), out = new THREE.Vector3(), p = new THREE.Vector3(), v = new THREE.Vector3();
  const rows = 8;
  for (let j = 0; j < rows; j++) {
    const lat = mix(1.18, -1.42, j / (rows - 1)), rr = Math.cos(lat), y = Math.sin(lat), taper = 0.90 + 0.12 * y;     // ancha arriba, en punta abajo
    const n = Math.max(1, Math.round((TAU * rr * taper * 0.80) / 0.335));
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) * 0.5) / n) * TAU + (rnd() - 0.5) * 0.15, dy = (rnd() - 0.5) * 0.12;
      p.set(Math.cos(a) * rr * taper, y * 1.12 + dy, Math.sin(a) * rr * taper).multiplyScalar(0.80 + (rnd() - 0.5) * 0.05);
      out.set(Math.cos(a) * rr, y * 0.92, Math.sin(a) * rr).normalize();
      q.setFromUnitVectors(up, out);
      const rad = 0.208 * (0.88 + 0.26 * rnd()), tone = 0.80 + 0.34 * rnd(), base = pos.length / 3;
      const put = (th, ph) => {
        v.set(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
        const ao = mix(0.12, 1, smooth(-0.30, 0.66, Math.cos(th))) * tone, N = v.clone().applyQuaternion(q);
        v.y *= 1.10; v.applyQuaternion(q).multiplyScalar(rad).add(p);
        pos.push(v.x, v.y, v.z); nor.push(N.x, N.y, N.z); col.push(ao, ao, ao);
      };
      put(0, 0);
      for (let r = 1; r <= RI; r++) for (let k = 0; k < SG; k++) put((r / RI) * 1.95, (k / SG) * TAU);
      for (let k = 0; k < SG; k++) idx.push(base, base + 1 + ((k + 1) % SG), base + 1 + k);
      for (let r = 1; r < RI; r++) for (let k = 0; k < SG; k++) {
        const a0 = base + 1 + (r - 1) * SG + k, a1 = base + 1 + (r - 1) * SG + ((k + 1) % SG), b0 = a0 + SG, b1 = a1 + SG;
        idx.push(a0, a1, b0, a1, b1, b0);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/* ----------------------------------------------------------------- Hoja */
export function leafGeo() {
  const g = new THREE.PlaneGeometry(1, 2, 6, 22), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 2, t = (p.getY(i) + 1) / 2;                     // x en [-1, 1], t de la base a la punta
    const w = 0.50 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.85) * (1 + 0.035 * Math.sin(t * 46) * Math.abs(x));
    const bend = Math.sin(t * 1.9) * 0.34, fold = Math.abs(x) * w * 0.42;
    p.setXYZ(i, x * w, (t - 0.5) * 1.9, bend + fold + Math.sin(t * 13 + x * 2) * 0.022 * Math.abs(x));
  }
  g.computeVertexNormals();
  return g;
}
export function leafTexture() {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, H, 0, 0);
  gr.addColorStop(0, '#2c6b1d'); gr.addColorStop(0.5, '#3f8f26'); gr.addColorStop(1, '#57a532');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.lineCap = 'round';
  for (let i = 0; i < 11; i++) {
    const y = H * (0.94 - i * 0.082);
    for (const s of [-1, 1]) {
      g.strokeStyle = 'rgba(20,60,12,.45)'; g.lineWidth = 5; g.beginPath(); g.moveTo(W / 2, y + 3); g.quadraticCurveTo(W / 2 + s * 60, y - 26, W / 2 + s * 128, y - 74); g.stroke();
      g.strokeStyle = 'rgba(176,220,120,.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, y); g.quadraticCurveTo(W / 2 + s * 60, y - 29, W / 2 + s * 128, y - 77); g.stroke();
    }
  }
  g.strokeStyle = 'rgba(196,232,140,.95)'; g.lineWidth = 6; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 0); g.stroke();
  return tex(c);
}

/* -------------------------------------------------------- Manzana verde */
const PROFILE = new THREE.SplineCurve([
  [0.0001, -0.700], [0.07, -0.718], [0.15, -0.772], [0.26, -0.815], [0.38, -0.808], [0.52, -0.742], [0.66, -0.628], [0.79, -0.468], [0.895, -0.265],
  [0.970, -0.035], [1.0, 0.185], [0.962, 0.395], [0.872, 0.565], [0.748, 0.690], [0.610, 0.768], [0.475, 0.792], [0.352, 0.758], [0.242, 0.678],
  [0.150, 0.585], [0.075, 0.520], [0.0001, 0.500],
].map(v2)).getPoints(46).map((p) => { p.x = Math.max(0.0001, p.x); return p; });

function lobed(g, amt) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + amt * Math.cos(a * 5) * (0.35 + 0.65 * smooth(0.2, -0.8, y)) + 0.012 * Math.sin(a * 2 + 1.1);
    p.setXYZ(i, x * k, y * (1 + 0.012 * Math.cos(a * 5 + 0.6)), z * k);
  }
  g.computeVertexNormals();
}
export function appleGeo(seg) {
  const g = new THREE.LatheGeometry(PROFILE, seg), N = PROFILE.length;
  lobed(g, 0.026);
  const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j < N; j++) {                                           // une las normales en la costura
    a.fromBufferAttribute(n, j); b.fromBufferAttribute(n, seg * N + j); a.add(b).normalize();
    n.setXYZ(j, a.x, a.y, a.z); n.setXYZ(seg * N + j, a.x, a.y, a.z);
  }
  return g;
}
export function stemGeo() {
  const g = new THREE.CylinderGeometry(0.048, 0.030, 0.62, 10, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 0.31) / 0.62; p.setXYZ(i, p.getX(i) + t * t * 0.13, 0.56 + t * 0.58, p.getZ(i) + t * 0.03); }
  g.computeVertexNormals();
  return g;
}
// Media manzana: cáscara por detrás y el corte completo por delante, con corazón y semillas
export function halfAppleGeo(seg) {
  const N = PROFILE.length, skin = new THREE.LatheGeometry(PROFILE, seg, Math.PI / 2, Math.PI);
  const pos = [], uv = [], idx = [], K = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1], M = K.length;
  for (let j = 0; j < N; j++) for (const k of K) { const x = PROFILE[j].x * k; pos.push(x, PROFILE[j].y, 0); uv.push(Math.abs(x) * 0.96, (PROFILE[j].y + 1) / 2); }
  for (let j = 0; j < N - 1; j++) for (let k = 0; k < M - 1; k++) { const a = j * M + k, b = a + 1, c = a + M, d = c + 1; idx.push(a, b, c, b, d, c); }
  const flesh = new THREE.BufferGeometry();
  flesh.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  flesh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  flesh.setIndex(idx); flesh.computeVertexNormals();
  return { skin, flesh };
}
export function appleTexture() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rnd = seeded(4242), gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#8a8f34'); gr.addColorStop(0.07, '#9fbf3a'); gr.addColorStop(0.16, '#86c02a'); gr.addColorStop(0.5, '#74b81f'); gr.addColorStop(0.86, '#8cc63a'); gr.addColorStop(1, '#a9b85a');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {                                         // vetas claras de arriba abajo
    const x = rnd() * W, y = rnd() * H * 0.6, h = 60 + rnd() * 260, w = 2 + rnd() * 12;
    g.fillStyle = rnd() < 0.6 ? `rgba(190,225,95,${0.03 + rnd() * 0.07})` : `rgba(60,130,20,${0.03 + rnd() * 0.06})`;
    for (const o of [-W, 0, W]) { g.beginPath(); g.ellipse(x + o, y + h / 2, w, h / 2, (rnd() - 0.5) * 0.06, 0, TAU); g.fill(); }
  }
  for (const [x, y, rx, ry] of [[250, 190, 190, 150], [760, 260, 150, 170]]) for (const o of [-W, 0, W]) {   // lado que recibió más sol
    const b = g.createRadialGradient(0, 0, 0, 0, 0, 1); b.addColorStop(0, 'rgba(214,214,70,.42)'); b.addColorStop(1, 'rgba(214,214,70,0)');
    g.save(); g.translate(x + o, y); g.scale(rx, ry); g.fillStyle = b; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  for (let i = 0; i < 1300; i++) {                                        // puntitos de la cáscara
    const x = rnd() * W, y = 20 + rnd() * (H - 40), r = 0.8 + rnd() * 1.5;
    g.fillStyle = `rgba(232,246,176,${0.28 + rnd() * 0.42})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  const t = tex(c); t.wrapS = THREE.RepeatWrapping;
  return t;
}
export function fleshTexture() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), rnd = seeded(99), X = (r) => r * 0.96 * N, Y = (y) => (1 - (y + 1) / 2) * N;
  g.fillStyle = '#f6f3d6'; g.fillRect(0, 0, N, N);
  const path = (k) => { g.beginPath(); PROFILE.forEach((p, i) => { const x = X(p.x * k), y = Y(p.y * k); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); };
  for (const [w, col] of [[74, 'rgba(214,228,150,.20)'], [44, 'rgba(198,220,120,.28)'], [22, 'rgba(170,208,84,.42)'], [9, '#79b52a']]) { g.lineWidth = w; g.strokeStyle = col; path(1); g.stroke(); }
  for (let i = 0; i < 1400; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,244,.35)' : 'rgba(206,206,150,.20)'; g.beginPath(); g.arc(rnd() * N, rnd() * N, 0.6 + rnd() * 1.6, 0, TAU); g.fill(); }
  g.lineWidth = 3; g.strokeStyle = 'rgba(176,190,108,.75)'; g.beginPath(); g.ellipse(0, Y(-0.02), N * 0.235, N * 0.205, 0, -Math.PI / 2, Math.PI / 2); g.stroke();
  g.fillStyle = 'rgba(216,214,158,.85)'; g.beginPath(); g.ellipse(N * 0.085, Y(-0.02), N * 0.060, N * 0.118, 0.08, 0, TAU); g.fill();
  g.fillStyle = '#54301a'; g.beginPath(); g.ellipse(N * 0.083, Y(-0.05), N * 0.030, N * 0.070, 0.10, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,214,170,.55)'; g.beginPath(); g.ellipse(N * 0.075, Y(0.0), N * 0.007, N * 0.030, 0.12, 0, TAU); g.fill();
  return tex(c);
}

/* --------------------------------------------------------------- Limón */
export function lemonWheelGeo(seg) {
  const g = new THREE.LatheGeometry([[0.0001, -0.085], [0.5, -0.088], [0.88, -0.085], [0.955, -0.072], [0.990, -0.040], [1.0, 0], [0.990, 0.040], [0.955, 0.072], [0.88, 0.085], [0.5, 0.088], [0.0001, 0.085]].map(v2), seg);
  g.rotateX(Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.496 + 0.5, p.getY(i) * 0.496 + 0.5);
  return g;
}
export function lemonGeo(seg) {
  const pts = new THREE.SplineCurve([[0.0001, -1.30], [0.10, -1.27], [0.17, -1.18], [0.30, -1.04], [0.52, -0.86], [0.74, -0.60], [0.89, -0.28], [0.94, 0.05], [0.88, 0.38], [0.72, 0.68], [0.50, 0.90], [0.30, 1.05], [0.20, 1.17], [0.13, 1.25], [0.0001, 1.27]].map(v2)).getPoints(40).map((p) => { p.x = Math.max(1e-4, p.x); return p; });
  return new THREE.LatheGeometry(pts, seg);
}
export function lemonWheelTexture() {
  const N = 1024, H = N / 2, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), rnd = seeded(515), disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(H, H, r * H, 0, TAU); g.fill(); };
  g.fillStyle = '#f2b705'; g.fillRect(0, 0, N, N);
  disc(1.0, '#f5c211'); disc(0.955, '#fbd94a'); disc(0.935, '#fdf3c9'); disc(0.90, '#fffbe8');
  const S = 10;
  for (let i = 0; i < S; i++) {
    const a0 = (i / S) * TAU + 0.05 + (rnd() - 0.5) * 0.05, a1 = ((i + 1) / S) * TAU - 0.05 + (rnd() - 0.5) * 0.05, am = (a0 + a1) / 2, P = (a, r) => [H + Math.cos(a) * r * H, H + Math.sin(a) * r * H];
    g.save(); g.beginPath();                                              // gajo con esquinas redondas
    g.moveTo(...P(am, 0.075)); g.quadraticCurveTo(...P(a0 + 0.02, 0.20), ...P(a0, 0.40)); g.lineTo(...P(a0, 0.76)); g.quadraticCurveTo(...P(a0, 0.865), ...P(a0 + 0.13, 0.862));
    g.arc(H, H, 0.862 * H, a0 + 0.13, a1 - 0.13); g.quadraticCurveTo(...P(a1, 0.865), ...P(a1, 0.76)); g.lineTo(...P(a1, 0.40)); g.quadraticCurveTo(...P(a1 - 0.02, 0.20), ...P(am, 0.075)); g.closePath(); g.clip();
    const gr = g.createRadialGradient(H, H, 0.05 * H, H, H, 0.88 * H); gr.addColorStop(0, '#fff0a0'); gr.addColorStop(0.45, '#fbdc4c'); gr.addColorStop(1, '#f2c21c');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
    for (let k = 0; k < 190; k++) {                                       // pulpa: gotitas alargadas hacia el centro
      const a = mix(a0, a1, rnd()), r = 0.12 + Math.pow(rnd(), 0.7) * 0.72, len = 0.05 + rnd() * 0.12, w = 2.5 + rnd() * 6.5, [x, y] = P(a, r);
      g.save(); g.translate(x, y); g.rotate(mix(a, am, 0.25));
      g.fillStyle = rnd() < 0.55 ? `rgba(255,250,200,${0.10 + rnd() * 0.24})` : `rgba(214,150,0,${0.07 + rnd() * 0.15})`;
      g.beginPath(); g.ellipse(0, 0, len * H, w, 0, 0, TAU); g.fill(); g.restore();
    }
    g.restore();
    if (i % 4 === 1) { const [x, y] = P(am, 0.30); g.save(); g.translate(x, y); g.rotate(am); g.fillStyle = '#efe0ae'; g.beginPath(); g.ellipse(0, 0, 30, 13, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(160,120,40,.35)'; g.beginPath(); g.ellipse(4, 4, 24, 7, 0, 0, TAU); g.fill(); g.restore(); }
  }
  return tex(c);
}
export function lemonSkin() {
  const W = 512, H = 512, c = document.createElement('canvas'), d = document.createElement('canvas'); c.width = d.width = W; c.height = d.height = H;
  const g = c.getContext('2d'), h = d.getContext('2d'), rnd = seeded(818), gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#b9bd2b'); gr.addColorStop(0.10, '#eecb1d'); gr.addColorStop(0.5, '#fbd31f'); gr.addColorStop(0.90, '#f3c617'); gr.addColorStop(1, '#c9b32a');
  g.fillStyle = gr; g.fillRect(0, 0, W, H); h.fillStyle = '#c8c8c8'; h.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {                                        // poros de la cáscara
    const x = rnd() * W, y = rnd() * H, r = 1.2 + rnd() * 2.6;
    g.fillStyle = `rgba(190,130,0,${0.05 + rnd() * 0.13})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    h.fillStyle = `rgba(40,40,40,${0.2 + rnd() * 0.5})`; h.beginPath(); h.arc(x, y, r, 0, TAU); h.fill();
  }
  const map = tex(c), bump = new THREE.CanvasTexture(d); map.wrapS = bump.wrapS = THREE.RepeatWrapping;
  return { map, bump };
}

function tex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
