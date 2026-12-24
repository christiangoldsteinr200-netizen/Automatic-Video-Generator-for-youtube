/* Shaders: fondo, enfoque, brillo, revelado final y superficie de la lata. */

export const NOISE = /* glsl */`
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hash32(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(1.0, 0.0);
  return mix(mix(mix(hash13(i), hash13(i + e.xyy), f.x), mix(hash13(i + e.yxy), hash13(i + e.xxy), f.x), f.y),
             mix(mix(hash13(i + e.yyx), hash13(i + e.xyx), f.x), mix(hash13(i + e.yxx), hash13(i + e.xxx), f.x), f.y), f.z);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
  return s / 0.9375;
}
`;

export const FS_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/* Fondo: mezcla dos de los 8 PNG, con bruma y haces de luz que se mueven despacio */
export const BG_FRAG = /* glsl */`
uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform float uTime; uniform float uAspect; uniform float uZoom; uniform float uGain;
uniform float uHaze; uniform vec3 uHazeCol; uniform float uRays; uniform float uDistort; uniform float uRoll; uniform vec2 uOff;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 s = uAspect > 1.7778 ? vec2(1.0, 1.7778 / uAspect) : vec2(uAspect / 1.7778, 1.0);
  vec2 p = (vUv - 0.5) * s; p.x *= 1.7778;
  float c = cos(uRoll), n = sin(uRoll);
  vec2 q = mat2(c, -n, n, c) * p;
  vec2 uv = q / uZoom; uv.x /= 1.7778; uv += 0.5 + uOff;
  float t = uTime;
  if (uDistort > 0.001) uv += (vec2(fbm(q * 2.6 + t * 0.15), fbm(q * 2.6 + 9.0 - t * 0.13)) - 0.5) * 0.10 * uDistort;
  float d = fbm(q * 1.9 + 3.0);
  float m = smoothstep(d * 0.5, d * 0.5 + 0.5, uMix);
  vec3 col = mix(texture2D(tA, uv).rgb, texture2D(tB, uv).rgb, m) * uGain;
  // Bruma
  float h = fbm(q * 1.5 + vec2(t * 0.020, -t * 0.013) + uOff * 2.0 + fbm(q * 2.7 - t * 0.017) * 0.8);
  h = smoothstep(0.30, 0.82, h);
  col *= 1.0 - 0.30 * uHaze * (1.0 - h);
  col += uHazeCol * h * uHaze * 0.055;
  // Haces de luz desde arriba
  if (uRays > 0.001) {
    vec2 r = vec2(q.x, 0.66 - q.y);
    float a = atan(r.x, r.y);
    float k = vnoise(vec2(a * 7.0 + 4.0, t * 0.06)) * vnoise(vec2(a * 17.0 - 2.0, t * 0.045 + 5.0));
    col += uHazeCol * uRays * k * k * 1.6 * (1.0 - smoothstep(0.15, 1.35, length(r))) * (1.0 - smoothstep(0.35, 1.15, abs(a)));
  }
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;

/* Media resolución + círculo de confusión (negativo: delante del foco; 2: fondo) */
export const HALF_FRAG = /* glsl */`
uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uTexel; uniform float uNear; uniform float uFar; uniform float uFocus; uniform float uAp;
varying vec2 vUv;
float coc(float d) {
  if (d > 0.99999) return 2.0;
  float z = 2.0 * uNear * uFar / (uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear));
  return clamp(uAp * (z - uFocus) / z, -1.0, 1.0);
}
void main() {
  vec3 sum = vec3(0.0); float ws = 0.0, near = 2.0, far = -2.0;
  for (int i = 0; i < 4; i++) {
    vec2 uv = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * uTexel;
    vec3 c = min(texture2D(tColor, uv).rgb, vec3(24.0));
    float k = coc(texture2D(tDepth, uv).r), w = 1.0 / (1.0 + max(c.r, max(c.g, c.b)));
    sum += c * w; ws += w; near = min(near, k); far = max(far, k);
  }
  gl_FragColor = vec4(sum / ws, near);
}`;

/* Cuánto desenfoque hay en cada zona: reduce 8×8 y luego extiende a los vecinos */
export const TILE_FRAG = /* glsl */`
uniform sampler2D tHalf;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), lim = textureSize(tHalf, 0) - 1; float m = 0.0;
  #ifdef DILATE
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) m = max(m, texelFetch(tHalf, clamp(p + ivec2(x, y), ivec2(0), lim), 0).r);
  #else
    for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) { float a = texelFetch(tHalf, min(p * 8 + ivec2(x, y), lim), 0).a; m = max(m, a > 1.5 ? 0.0 : abs(a)); }
  #endif
  gl_FragColor = vec4(m, 0.0, 0.0, 1.0);
}`;

/* Desenfoque de lente: espiral de muestras; lo nítido no se mancha con lo borroso de atrás */
export const DOF_FRAG = /* glsl */`
uniform sampler2D tHalf; uniform sampler2D tTile; uniform vec2 uTexel; uniform float uR; varying vec2 vUv;
void main() {
  ivec2 lim = textureSize(tHalf, 0) - 1, p0 = ivec2(gl_FragCoord.xy);
  vec4 c0 = texelFetch(tHalf, clamp(p0, ivec2(0), lim), 0);
  float mx = min(texture2D(tTile, vUv).r * 1.15, 1.0);
  if (mx < 0.05) { gl_FragColor = vec4(c0.rgb, 0.0); return; }
  mx = max(mx, 1.6 / uR);
  // Giro ordenado en bloques de 4×4 píxeles; el pase siguiente promedia ese mismo bloque y no queda grano
  ivec2 b = p0 & 3; int o = (b.x ^ b.y), q = ((o & 1) << 3) | ((b.y & 1) << 2) | (o & 2) | ((b.y & 2) >> 1);
  float k0 = c0.a > 1.5 ? 0.0 : abs(c0.a), ang = float(q) * 0.39269908, cover = 0.0, tot = 1.0, soft = 0.9 / uR;
  vec3 sum = c0.rgb;
  const float N = float(TAPS);
  for (int i = 0; i < TAPS; i++) {
    float r = sqrt((float(i) + 0.5 + float(q) * 0.03) / N) * mx;
    ang += 2.39996323;
    vec4 s = texelFetch(tHalf, clamp(p0 + ivec2(floor(vec2(cos(ang), sin(ang)) * r * uR + 0.5)), ivec2(0), lim), 0);
    float k = s.a > 1.5 ? (c0.a > 1.5 ? 1.0 : k0) : abs(s.a);           // el fondo ya es suave: aporta siempre en su propia zona
    if (s.a > c0.a && s.a < 1.5) k = min(k, k0 * 2.0);
    float m = smoothstep(r - soft - 0.04 * mx, r + soft, k);
    sum += mix(sum / tot, s.rgb, m); tot += 1.0;
    cover += m * step(s.a, c0.a - 0.02) * smoothstep(0.06, 0.17, abs(s.a));      // lo que está casi en foco no se derrama sobre lo de atrás
  }
  gl_FragColor = vec4(sum / tot, max(smoothstep(0.03, 0.12, k0), smoothstep(0.0, 0.10, cover / N)));
}`;

export const FILL_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tSrc, vUv);
  vec3 s = c.rgb * 0.02; float w = 0.02, a = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 t = texture2D(tSrc, vUv + (vec2(float(i & 1), float(i >> 1)) * 2.0 - 0.5) * uTexel);
    float k = 0.02 + t.a; s += t.rgb * k; w += k; a += t.a * 0.25;
  }
  gl_FragColor = vec4(mix(c.rgb, s / w, smoothstep(0.0, 0.35, a)), min(c.a, a * 1.3));
}`;

/* Brillo: solo lo que supera el blanco, en 5 tamaños */
export const DOWN_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
vec3 pick(vec2 o) {
  vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb;
  if (uFirst < 0.5) return c;
  c = min(c, vec3(10.0));
  float l = max(c.r, max(c.g, c.b)), s = clamp(l - 0.75, 0.0, 0.9); s = s * s / 1.8;
  return c * max(s, l - 1.2) / max(l, 1e-4);
}
vec4 w4(vec3 a, vec3 b, vec3 c, vec3 d, float w) {
  vec3 m = (a + b + c + d) * 0.25;
  float k = uFirst > 0.5 ? w / (1.0 + max(m.r, max(m.g, m.b))) : w;
  return vec4(m * k, k);
}
void main() {
  vec3 A = pick(vec2(-2.0, 2.0)), B = pick(vec2(0.0, 2.0)), C = pick(vec2(2.0, 2.0)), D = pick(vec2(-1.0, 1.0)), E = pick(vec2(1.0, 1.0));
  vec3 F = pick(vec2(-2.0, 0.0)), G = pick(vec2(0.0)), H = pick(vec2(2.0, 0.0)), I = pick(vec2(-1.0)), J = pick(vec2(1.0, -1.0));
  vec3 K = pick(vec2(-2.0)), L = pick(vec2(0.0, -2.0)), M = pick(vec2(2.0, -2.0));
  vec4 s = w4(D, E, I, J, 0.5) + w4(A, B, F, G, 0.125) + w4(B, C, G, H, 0.125) + w4(F, G, K, L, 0.125) + w4(G, H, L, M, 0.125);
  gl_FragColor = vec4(s.rgb / s.a, 1.0);
}`;

export const UP_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uTexel; uniform float uSpread; varying vec2 vUv;
void main() {
  vec4 o = uTexel.xyxy * vec4(1.0, 1.0, -1.0, 0.0);
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += (texture2D(tSrc, vUv - o.xw).rgb + texture2D(tSrc, vUv + o.xw).rgb + texture2D(tSrc, vUv - o.wy).rgb + texture2D(tSrc, vUv + o.wy).rgb) * 2.0;
  c += texture2D(tSrc, vUv - o.xy).rgb + texture2D(tSrc, vUv - o.zy).rgb + texture2D(tSrc, vUv + o.zy).rgb + texture2D(tSrc, vUv + o.xy).rgb;
  gl_FragColor = vec4(mix(texture2D(tAdd, vUv).rgb, c / 16.0, uSpread), 1.0);
}`;

/* Revelado: enfoque + brillo + zonas de texto + color (Khronos Neutral, que respeta el color de la marca) + sRGB */
export const FINAL_FRAG = /* glsl */`
uniform sampler2D tScene; uniform sampler2D tDof; uniform sampler2D tBloom; uniform vec2 uRes; uniform vec2 uDofTexel; uniform float uTime;
uniform float uBloom; uniform float uExp; uniform float uFlash; uniform float uAberr; uniform float uBlur; uniform float uVignette;
uniform vec4 uText; uniform float uTextK; uniform vec3 uHud;
varying vec2 vUv;
${NOISE}
vec3 grab(vec2 uv) { vec4 d = texture2D(tDof, uv); return mix(texture2D(tScene, uv).rgb, d.rgb, d.a); }
#ifdef AA
/* Suavizado de bordes donde no hay MSAA (celulares y pantallas de alta densidad). Solo actúa donde termina
   un objeto, es decir donde salta la profundidad: las letras de la etiqueta quedan tal cual. */
uniform sampler2D tDepth; uniform float uZ;
vec3 lim(vec2 p) { vec3 c = min(texture2D(tScene, p).rgb, vec3(24.0)); return c / (1.0 + max(c.r, max(c.g, c.b))); }   // brillos comprimidos: el borde se promedia como se ve
float lum(vec3 c) { return sqrt(dot(c, vec3(0.30, 0.59, 0.11))); }
vec3 fine(vec2 uv) {
  vec4 d = texture2D(tDof, uv);
  if (d.a > 0.99) return d.rgb;
  vec3 src = texture2D(tScene, uv).rgb;
  vec2 t = 1.0 / uRes, s = vec2(t.x, -t.y);
  float a = lum(lim(uv - t)), b = lum(lim(uv + s)), e = lum(lim(uv - s)), f = lum(lim(uv + t)), l = lum(lim(uv));
  float lo = min(l, min(min(a, b), min(e, f))), hi = max(l, max(max(a, b), max(e, f)));
  if (hi - lo > max(0.04, hi * 0.10)) {
    vec4 z = 1.0 - uZ * vec4(texture2D(tDepth, uv - t).r, texture2D(tDepth, uv + s).r, texture2D(tDepth, uv - s).r, texture2D(tDepth, uv + t).r);
    float zh = max(max(z.x, z.y), max(z.z, z.w)), zl = min(min(z.x, z.y), min(z.z, z.w));
    if (zh - zl > zh * 0.008) {
      vec2 dir = vec2(e + f - a - b, a + e - b - f);
      dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + e + f) * 0.03125, 0.0078)), -8.0, 8.0) * t;
      vec3 p = 0.5 * (lim(uv - dir / 6.0) + lim(uv + dir / 6.0)), q = 0.5 * p + 0.25 * (lim(uv - dir * 0.5) + lim(uv + dir * 0.5));
      float m = lum(q);
      if (m >= lo && m <= hi) p = q;
      src = p / max(1.0 - max(p.r, max(p.g, p.b)), 0.04);
    }
  }
  return mix(src, d.rgb, d.a);
}
#else
#define fine grab
#endif
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= o;
  float p = max(c.r, max(c.g, c.b));
  if (p < 0.76) return c;
  float n = 1.0 - 0.0576 / (p + 0.24 - 0.76);
  c *= n / p;
  return mix(c, vec3(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0));
}
void main() {
  vec2 uv = vUv, d = uv - 0.5;
  float asp = uRes.x / uRes.y, r2 = dot(d * vec2(asp, 1.0), d * vec2(asp, 1.0));
  vec3 col;
  if (uBlur > 0.012) {
    col = vec3(0.0); float ws = 0.0, j = hash12(gl_FragCoord.xy + fract(uTime) * 61.0);
    for (int i = 0; i < 12; i++) { float f = (float(i) + j) / 12.0; float w = 1.0 - 0.5 * f; col += min(grab(uv - d * f * uBlur * 0.34), vec3(9.0)) * w; ws += w; }
    col /= ws;
  } else {
    vec2 ca = d * dot(d, d) * uAberr * 0.012;
    col = fine(uv);
    if (uAberr > 0.02) { col.r = fine(uv + ca).r; col.b = fine(uv - ca).b; }
  }
  col += texture2D(tBloom, uv).rgb * uBloom;
  col *= uExp;

  // Oscurecido suave detrás del texto (sigue la caja real del titular) y detrás de los controles
  vec2 tp = max(max(uText.xy - uv, uv - uText.zw), 0.0) * vec2(asp, 1.0);
  tp /= vec2(0.26, 0.20);
  col *= 1.0 - 0.64 * uTextK * exp(-dot(tp, tp));
  float hud = max(0.62 * smoothstep(1.0 - uHud.x, 1.0 - uHud.x * 0.25, uv.y), 0.80 * (1.0 - smoothstep(uHud.y, uHud.z, uv.y)));
  col *= 1.0 - (1.0 - uFlash) * hud;
  col *= 1.0 - uVignette * smoothstep(0.10, 1.15, r2) * 0.80;

  col = neutral(max(col, 0.0));
  col = mix(col, vec3(1.0), clamp(uFlash * (1.0 + 0.25 * (1.0 - r2)), 0.0, 1.0));
  col = mix(col * 12.92, 1.055 * pow(max(col, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  // Tramado fino: evita las bandas en los degradados oscuros
  vec2 g = gl_FragCoord.xy + fract(uTime * 0.37) * 97.0;
  float n = hash12(g) + hash12(g + 47.3) - 1.0;
  col += n * (1.0 / 255.0) * (1.0 + 1.4 * (1.0 - uFlash));
  gl_FragColor = vec4(col, 1.0);
}`;

/* =====================================================================
   SUPERFICIE DE LA LATA — la foto en alta, proyectada de frente sobre el volumen.
   La foto ya trae gotas, escarcha y luz de estudio; aquí se suman relieve, reflejos
   y las luces de cada escena para que responda al movimiento.
   ===================================================================== */
export const CAN_PARS = /* glsl */`
uniform float uTime; uniform float uMorph; uniform float uFrost; uniform float uSweep; uniform float uSweepI; uniform float uLabel; uniform vec3 uTint;
uniform vec3 uAbs; uniform vec3 uLight; uniform sampler2D tBg; uniform sampler2D tSide; uniform vec2 uRes; uniform float uMirror;
varying vec3 vObj; varying vec3 vAxisV; varying vec3 vLiq;
${NOISE}
const vec2 PXS = vec2(2981.0 / 1600.0, 2981.0 / 3744.0);      // unidades de la lata → coordenadas de la foto
float lumi(vec3 c) { return dot(c, vec3(0.30, 0.55, 0.15)); }
/* Una capa de gotas sobre una cuadrícula de n celdas por vuelta (solo en los costados, donde no hay foto).
   m: cobertura · o: posición dentro de la gota (-1..1) · sh: sombra de contacto */
void gotas(vec2 st, float n, float seed, float dens, float r0, float r1, float fw, inout float m, inout vec2 o, inout float sh) {
  float vis = 1.0 - smoothstep(0.10, 0.30, fw * n);
  if (vis <= 0.0) return;
  vec2 g = st * n, id = floor(g), f = fract(g);
  id.x = mod(id.x, n);
  vec3 h = hash32(id + seed);
  if (h.z > dens) return;
  float e = h.z / dens, r = mix(r0, r1, e * e);
  vec2 c = mix(vec2(r * 1.3), vec2(1.0 - r * 1.3), h.xy), d = (f - c) / r;
  float a = atan(d.y, d.x), wob = 1.0 + 0.09 * sin(a * 2.0 + h.x * 6.3) + 0.05 * sin(a * 3.0 + h.y * 6.3);
  d.y *= 1.0 - 0.16 * h.x;
  sh = max(sh, vis * (1.0 - smoothstep(0.80, 1.34, length(d + vec2(-0.06, 0.24)) / wob)));
  float L = length(d) / wob, k = vis * (1.0 - smoothstep(1.0 - max(fw * n / r * 1.6, 0.04), 1.0, L));
  if (k > 0.0) { m = k; o = d / wob; }
}
`;

export const CAN_MAP = /* glsl */`
  float cy = vObj.y, rad = max(length(vObj.xz), 1e-4), face = vObj.z >= -1e-4 ? 1.0 : -1.0;       // la cara se repite delante y detrás
  float lq = uMorph < 0.001 ? 0.0 : smoothstep(0.0, 1.0, clamp(uMorph * 3.6 - 0.6 * vnoise3(vObj * 7.0), 0.0, 1.0));      // la etiqueta se vuelve líquido
  vec2 dX = vec2(face * dFdx(vObj.x), dFdx(cy)) * PXS, dY = vec2(face * dFdy(vObj.x), dFdy(cy)) * PXS;
  vec2 puv = vec2(0.5 + face * vObj.x * PXS.x, 0.50187 + cy * PXS.y);
  vec4 ph = textureGrad(map, puv, dX, dY);
  float crustA = 1.0;
  #ifdef CRUST
    crustA = clamp((ph.a - 0.45 - uMorph * 6.0) / max(fwidth(ph.a), 0.02) + 0.5, 0.0, 1.0);
    if (crustA < 0.04) discard;
  #endif
  vec3 lab = ph.rgb / max(ph.a, 0.04);
  float pxl = max(length(dX * vec2(1600.0, 3744.0)), length(dY * vec2(1600.0, 3744.0)));          // píxeles de foto por píxel de pantalla

  // Relieve de gotas y escarcha, sacado de la propia foto (los bordes de las letras no cuentan)
  vec2 rel = vec2(0.0);
  if (uMirror < 0.5) {                                                                             // en el reflejo del piso, que va desenfocado, no hace falta
    vec2 stepUv = vec2(max(pxl, 1.6)) / vec2(1600.0, 3744.0);
    float lod = log2(max(sqrt(length(dX * vec2(1600.0, 3744.0)) * length(dY * vec2(1600.0, 3744.0))) * float(textureSize(map, 0).x) / 1600.0, 1.0));
    vec4 p0 = textureLod(map, puv, lod), pa = textureLod(map, puv + vec2(stepUv.x, 0.0), lod), pb = textureLod(map, puv + vec2(0.0, stepUv.y), lod);
    float l0 = lumi(p0.rgb / max(p0.a, 0.04));
    rel = vec2(lumi(pa.rgb / max(pa.a, 0.04)) - l0, lumi(pb.rgb / max(pb.a, 0.04)) - l0);
    rel *= exp(-dot(rel, rel) * 60.0);
  }

  // Costados: la foto no los muestra. Solo aparecen cuando la lata gira; siguen el color de cada fila
  float synth = 0.0, dropM = 0.0, dropS = 0.0; vec2 dropO = vec2(0.0), st = vec2(atan(vObj.x, vObj.z) / 6.2831853 + 0.5, cy / 1.5324);
  float fw = max(length(vec2(dFdx(st.y), dFdy(st.y))), 1e-5);
  #ifndef CRUST
    vec3 Vv = normalize(vViewPosition);
    float ct = abs(vObj.z) / rad;
    synth = smoothstep(1.9, 3.4, max(dot(normalize(vNormal), Vv), 0.0) / max(ct, 0.02));
    if (synth > 0.001) {
      float phi = atan(abs(vObj.x), abs(vObj.z)), h = smoothstep(1.05, 2.0916, phi), lado = step(vObj.x * face, 0.0), v = 0.50187 + cy * PXS.y;
      vec3 cl = texture2D(tSide, vec2(0.25, v)).rgb, cr = texture2D(tSide, vec2(0.75, v)).rgb, sd = mix(mix(cr, cl, lado), mix(cl, cr, lado), h);
      float n1 = vnoise(st * 620.0), n2 = vnoise(st * 260.0 + 7.0), n3 = fbm(st * 26.0);
      sd *= 0.86 + 0.28 * n3;
      sd = mix(sd, vec3(0.74, 0.76, 0.80), smoothstep(0.60, 0.82, n1 * 0.55 + n2 * 0.35 + n3 * 0.25) * 0.65);              // moteado del aerosol
      float ends = smoothstep(0.36, 0.60, abs(cy + 0.01));
      sd = mix(sd, vec3(0.86, 0.88, 0.91), smoothstep(0.62, 0.95, ends * 0.62 + n3 * 0.5 + n1 * 0.14) * 0.85);              // escarcha
      gotas(st, 91.0, 3.7, 0.55, 0.10, 0.30, fw, dropM, dropO, dropS);
      gotas(st, 43.0, 17.1, 0.45, 0.12, 0.31, fw, dropM, dropO, dropS);
      gotas(st, 21.0, 41.9, 0.34, 0.12, 0.30, fw, dropM, dropO, dropS);
      sd *= 1.0 - 0.36 * dropS * (1.0 - dropM);
      sd *= mix(1.0, 0.74 + 0.66 * smoothstep(0.75, -0.80, dropO.y) - 0.22 * smoothstep(0.72, 1.0, length(dropO)), dropM);
      lab = mix(lab, sd, synth); rel *= 1.0 - synth; dropM *= synth;
    }
  #endif

  float mx = max(lab.r, max(lab.g, lab.b)), mn = min(lab.r, min(lab.g, lab.b)), sat = (mx - mn) / max(mx, 1e-3);
  float alu = (1.0 - smoothstep(0.10, 0.30, sat)) * smoothstep(0.10, 0.40, mx);                       // metal, escarcha y blanco
  vec3 base = lab;
  float canMetal = 0.0, canRough = 0.42;

  // Escarcha que avanza (escena del hielo): entra por los extremos y deja libre el centro de la etiqueta
  float frost = 0.0;
  if (uFrost > 0.002) {
    float fe = smoothstep(0.16, 0.60, abs(cy + 0.02)), f1 = fbm(st * vec2(19.0, 19.0)), f2 = vnoise(st * 260.0), f3 = vnoise(st * 640.0 + 9.0);
    frost = uFrost * smoothstep(0.84, 1.16, fe * 0.64 + f1 * 0.62 + f2 * 0.20) * (0.55 + 0.45 * f3) * (1.0 - lq);
    base = mix(base, vec3(0.84, 0.90, 0.96), frost * 0.82);
    rel += (vec2(vnoise(st * 640.0 + vec2(0.7, 9.0)), vnoise(st * 640.0 + vec2(0.0, 9.7))) - f3) * 0.35 * frost;
    canRough = mix(canRough, 0.80, frost);
  }

  // Líquido
  base = mix(base, vec3(0.012), lq); canRough = mix(canRough, 0.05, lq); alu *= 1.0 - lq;
  diffuseColor.rgb = base;
  vec3 canGlow = base * uTint * uLabel * (1.0 - lq);
`;

export const CAN_NORMAL = /* glsl */`
  vec3 ccN = normal, geoN = normal, ax = normalize(cross(normalize(vAxisV), geoN)), au = cross(geoN, ax);
  float near = 1.0 - smoothstep(3.0, 9.0, pxl);
  vec3 bump = (ax * rel.x + au * rel.y) * (1.0 - lq);
  ccN = normalize(geoN - bump * mix(0.45, 2.4, near));
  normal = normalize(geoN - bump * mix(0.35, 1.4, near));
  if (dropM > 0.001) ccN = normalize(mix(ccN, normalize(ax * dropO.x + au * dropO.y + geoN * sqrt(max(0.10, 1.0 - 0.88 * dot(dropO, dropO)))), dropM));
  // Barrido de luz de estudio sobre el cilindro
  if (uSweepI > 0.002) {
    float sw = exp(-pow((ccN.x - uSweep) * 7.5, 2.0)) + 0.30 * exp(-pow((ccN.x - uSweep + 0.28) * 15.0, 2.0));
    canGlow += (vec3(0.10) + lab * 0.55) * sw * uSweepI * (0.55 + 0.75 * alu) * (1.0 - lq);
  }
  if (lq > 0.001) {
    vec3 V = normalize(vViewPosition), r1 = refract(-V, geoN, 0.75);
    float ct1 = clamp(-dot(r1, geoN), 0.0, 1.0), t = 2.0 * ct1, nv = clamp(dot(geoN, V), 0.0, 1.0);
    vec3 n2 = normalize(geoN + r1 * t), r2 = refract(r1, -n2, 1.333);
    if (dot(r2, r2) < 0.01) r2 = reflect(r1, -n2);
    vec2 suv = gl_FragCoord.xy / uRes;
    vec3 lit = textureLod(tBg, suv + r2.xy * vec2(0.16, 0.26), 0.0).rgb * 1.3;
    lit = mix(lit, vec3(lumi(lit)), 0.72);                                                 // casi sin color: así cada sabor conserva el suyo en cualquier fondo
    vec3 dw = inverseTransformDirection(r2, viewMatrix);
    #ifdef USE_ENVMAP
      lit += min(textureCubeUV(envMap, dw, 0.06).rgb, vec3(4.0)) * envMapIntensity * 0.55;
    #endif
    lit += vec3(1.0) * (0.40 + 0.86 * smoothstep(-0.45, 0.90, dw.y));                      // mesa de luz detrás del líquido
    // Burbujas de gas a dos profundidades
    float bub = 0.0;
    for (int k = 0; k < 2; k++) {
      vec3 q = vLiq + r1 * (0.10 + 0.22 * float(k));
      q = q * (15.0 + 9.0 * float(k)); q.y -= uTime * (0.9 + 0.5 * float(k));
      vec3 id = floor(q), f = fract(q) - 0.5; float h = hash13(id + 3.0), hr = hash13(id + 11.0);
      vec3 o = (vec3(hash13(id + 5.0), hash13(id + 7.0), hash13(id + 9.0)) - 0.5) * 0.5;
      float rr = 0.07 + 0.15 * hr, dd = length(f - o) / rr;
      bub += step(0.55, h) * (smoothstep(0.55, 0.95, dd) * (1.0 - smoothstep(0.95, 1.10, dd)) * 0.55 + (1.0 - smoothstep(0.0, 0.45, length(f - o - vec3(-0.3, 0.35, 0.0) * rr) / rr)) * 1.1);
    }
    vec3 qs = vLiq * 4.2 + r1 * 1.4 + vec3(0.0, uTime * 0.30, uTime * 0.2);
    float sw = vnoise3(qs), s2 = vnoise3(qs * 1.9 + sw * 2.4), web = pow(1.0 - abs(2.0 * s2 - 1.0), 9.0) * smoothstep(0.25, 0.75, sw);
    vec3 liq = lit * exp(-uAbs * t * (0.72 + 0.5 * sw)) + uLight * (0.03 + 0.10 * pow(1.0 - nv, 2.0) + web * 0.34 * smoothstep(0.15, 0.6, nv)) + mix(vec3(1.0), uLight, 0.45) * bub * 0.42;
    canGlow = mix(canGlow, liq, lq);
  }
`;

/* =====================================================================
   HIELO — la luz entra al cubo, rebota por dentro y sale. Así aparecen las caras de atrás,
   los filos brillantes y el centro lechoso de un hielo de verdad.
   ===================================================================== */
export const ICE_VERT = {
  pars: 'varying vec3 vObj; varying vec3 vAx; varying vec3 vAy; varying vec3 vAz; varying float vSeed; uniform vec3 uStretch;\n',
  main: /* glsl */`#include <begin_vertex>
    vObj = position * uStretch; vSeed = float(gl_InstanceID % 61) * 0.618;
    mat3 rot = mat3(viewMatrix) * mat3(instanceMatrix);
    vAx = normalize(rot[0]); vAy = normalize(rot[1]); vAz = normalize(rot[2]);`,
};
export const ICE_PARS = /* glsl */`
uniform sampler2D tBg; uniform vec2 uRes; uniform vec3 uTint; uniform vec3 uGlow; uniform float uMilk; uniform vec3 uExt; uniform float uLit; uniform float uBack; uniform float uMirror;
varying vec3 vObj; varying vec3 vAx; varying vec3 vAy; varying vec3 vAz; varying float vSeed;
${NOISE}
vec3 soft3(vec3 c) { return c / (1.0 + 0.42 * max(c.r, max(c.g, c.b))); }
`;
export const ICE_FRAG = /* glsl */`
  {
    vec3 V = normalize(vViewPosition), ax = normalize(vAx), ay = normalize(vAy), az = normalize(vAz);
    vec3 rd = -vec3(dot(ax, V), dot(ay, V), dot(az, V)), nl = normalize(vec3(dot(ax, normal), dot(ay, normal), dot(az, normal)));
    vec3 p = clamp(vObj, -uExt * 0.985, uExt * 0.985), r = refract(rd, nl, 0.765);
    if (dot(r, r) < 0.01) r = rd;
    vec2 suv = gl_FragCoord.xy / uRes;
    vec3 sum = vec3(0.0); float T = 1.0, milk = 0.0, seg = 0.0;
    for (int i = 0; i < ICE_B; i++) {
      bool fin = i == ICE_B - 1 || uMirror > 0.5;                                    // en el reflejo del piso basta un rebote
      vec3 sg = vec3(r.x < 0.0 ? -1.0 : 1.0, r.y < 0.0 ? -1.0 : 1.0, r.z < 0.0 ? -1.0 : 1.0), t3 = (sg * uExt - p) / (sg * max(abs(r), 1e-4));
      float t = max(min(t3.x, min(t3.y, t3.z)), 0.0);
      if (i == 0) {
        // Centro lechoso: burbujas finas atrapadas, más densas al medio
        for (int k = 0; k < 5; k++) {
          vec3 s = p + r * t * (float(k) + 0.5) * 0.2, e = s / uExt;
          float n = vnoise3(s * vec3(9.0, 4.0, 9.0) / uExt.x * 0.5 + vSeed * 9.0), fine = vnoise3(s * 34.0 + vSeed * 5.0);
          milk += (1.0 - smoothstep(0.05, 0.95, length(e))) * (0.35 + 0.65 * smoothstep(0.25, 0.75, n)) * (0.75 + 0.5 * smoothstep(0.45, 0.95, fine));
        }
        milk *= 0.20 * t / uExt.x; seg = t / uExt.x;
      }
      p += r * t;
      vec3 a = abs(p) / uExt, nn = normalize(sign(p) * pow(a, vec3(7.0)) + 1e-5);
      vec3 w = vec3(vnoise3(p * 3.6 / uExt.x * 0.5 + vSeed * 3.0), vnoise3(p * 3.2 / uExt.x * 0.5 + 7.0 + vSeed), vnoise3(p * 3.4 / uExt.x * 0.5 + 13.0)) - 0.5;
      nn = normalize(nn + w * 0.34);
      vec3 o = refract(r, -nn, 1.306);
      float c = clamp(dot(r, nn), 0.0, 1.0), f = dot(o, o) < 0.01 ? 1.0 : 0.02 + 0.98 * pow(1.0 - c, 5.0);
      if (f < 0.98 || fin) {
        vec3 dl = f < 0.98 ? o : r, dv = ax * dl.x + ay * dl.y + az * dl.z;
        vec3 bg = textureLod(tBg, suv + dv.xy * vec2(0.20, 0.30), 0.0).rgb * uTint;
        #ifdef USE_ENVMAP
          vec3 dw = inverseTransformDirection(dv, viewMatrix);
          bg = bg * 0.80 + soft3(textureCubeUV(envMap, dw, 0.12).rgb) * envMapIntensity * 0.58;
          bg += uGlow * uLit * (0.05 + 0.62 * smoothstep(-0.30, 0.95, dw.y));            // luz de estudio que atraviesa el cubo desde arriba
          bg += uGlow * uLit * uBack * (0.30 + 0.70 * smoothstep(-0.55, 0.50, dv.y * 0.8 - dv.x * 0.6));     // y desde una pantalla puesta detrás
        #endif
        sum += bg * T * (fin ? 1.0 : 1.0 - f); T *= f;
      }
      if (T < 0.04 || fin) break;
      r = reflect(r, -nn);
    }
    float ndv = clamp(dot(normal, V), 0.0, 1.0), fr = pow(1.0 - ndv, 3.0);
    vec3 e = abs(vObj) / uExt; float mx = max(e.x, max(e.y, e.z)), mn = min(e.x, min(e.y, e.z)), md = e.x + e.y + e.z - mx - mn;
    float rim = smoothstep(0.80, 0.98, md);                                        // aristas gastadas: atrapan la luz
    float frost = smoothstep(0.50, 0.86, vnoise3(vObj * 11.0 + vSeed * 4.0) * 0.6 + vnoise3(vObj * 41.0) * 0.4) * (0.25 + 0.75 * rim);
    float m = (1.0 - exp(-milk * uMilk * 1.9)) * uLit;
    vec3 body = sum * exp(-vec3(0.17, 0.07, 0.03) * seg);
    body = mix(body, uGlow * (0.62 + 0.20 * ndv) + sum * 0.25, m * 0.78);
    body += uGlow * uLit * (rim * 0.22 + frost * 0.24 + fr * 0.16);
    totalEmissiveRadiance += body;
  }
`;
