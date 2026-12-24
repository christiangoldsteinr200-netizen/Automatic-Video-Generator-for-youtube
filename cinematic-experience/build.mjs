// Junta todo en un solo archivo que funciona con doble clic, por correo y sin internet.
//   npm install && npm run build   →   index.html y compartir/Si_caes_traes_Smirnoff_Ice.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const at = (...p) => join(here, ...p);
const text = (...p) => readFileSync(at(...p), 'utf8');
const uri = (mime, ...p) => `data:${mime};base64,${readFileSync(at(...p)).toString('base64')}`;   // los archivos van tal cual, sin recomprimir
const fill = (s, key, value) => { if (s.split(key).length !== 2) throw new Error(`Falta (o se repite) ${key} en la plantilla`); return s.replace(key, () => value); };

const js = await build({
  entryPoints: [at('src/main.js')], bundle: true, minify: true, write: false, format: 'iife', target: ['es2020', 'safari14'], charset: 'utf8', legalComments: 'inline',
});
const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

const bg = Object.fromEntries(readdirSync(at('visual_assets_neutral')).filter((f) => f.endsWith('.png')).sort().map((f) => {
  const w = `src/fondos/${f.replace('.png', '.webp')}`;                                                // copia sin pérdida: mismos píxeles, menos peso (tools/fondos.py)
  return [f, existsSync(at(w)) ? uri('image/webp', w) : uri('image/png', 'visual_assets_neutral', f)];
}));
const labels = Object.fromEntries(['original', 'raspberry', 'green_apple'].map((n) => [n, uri('image/webp', `can_labels/${n}.webp`)]));
const sides = JSON.parse(text('can_labels/costados.json'));

let css = text('src/estilos.css');
css = fill(css, '{{FONT_ANTON}}', uri('font/woff2', 'fonts/anton-latin.woff2'));
css = fill(css, '{{FONT_INTER}}', uri('font/woff2', 'fonts/inter-latin-var.woff2'));

let html = text('src/plantilla.html');
html = fill(html, '/*{{CSS}}*/', css);
html = fill(html, '{{POSTER}}', existsSync(at('src/portada.jpg')) ? uri('image/jpeg', 'src/portada.jpg') : 'data:,');
// las imágenes van en partes: cada una avisa al llegar y así la barra de carga avanza mientras baja el archivo
const CUT = 180000, parts = [];
for (const [group, files] of Object.entries({ bg, labels })) for (const [key, u] of Object.entries(files)) for (let i = 0; i < u.length; i += CUT) parts.push([group, key, u.slice(i, i + CUT)]);
let got = html.length;
const total = got + code.length + parts.reduce((n, p) => n + p[2].length, 0);
html = fill(html, '{{DATA}}', `<script>CINE_DATA.sides = ${JSON.stringify(sides)};</script>\n` + parts.map(([group, key, s]) => `<script>CINE_PART(${((got += s.length) / total).toFixed(4)}, '${group}', '${key}', '${s}')</script>`).join('\n'));
html = fill(html, '{{JS}}', code);

mkdirSync(at('compartir'), { recursive: true });
writeFileSync(at('index.html'), html);
writeFileSync(at('compartir/Si_caes_traes_Smirnoff_Ice.html'), html);
console.log(`index.html  ${(html.length / 1e6).toFixed(2)} MB  (código ${(code.length / 1e3).toFixed(0)} KB, ${Object.keys(bg).length} fondos)`);
