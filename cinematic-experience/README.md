# Si caes, traes: película 3D con scroll

Una película interactiva de Smirnoff Ice en 13 escenas. El scroll la mueve de principio a fin;
también se puede ver sola con el botón **Reproducir** (dura 86 segundos).

Todo va dentro de un solo archivo HTML de unos 8 MB: las tres latas, los 8 fondos, las letras y el
código. Funciona con doble clic, por correo y sin internet.

## Cómo verla

- **Con un link (celular o compu):** <https://christiangoldsteinr200-netizen.github.io/Automatic-Video-Generator-for-youtube/cinematic-experience/>
- **Como archivo:** `index.html` se descarga y se abre con doble clic. `npm run build` deja otra copia, con nombre para compartir, en `compartir/`.

| Control | Qué hace |
|---|---|
| Scroll o dedo | Avanza y retrocede |
| Reproducir / barra espaciadora | La película corre sola; se pausa al tocar el scroll |
| ← → (o AvPág y RePág) | Escena anterior y siguiente |
| Inicio y Fin | Primera y última escena |
| Barra de abajo | Salta a una escena |

## Las 13 escenas

| # | Escena | Fondo | Qué pasa |
|---|---|---|---|
| 1 | Inicio | `01_hero_black_red` | La lata Original aparece a contraluz y se ilumina |
| 2 | Bien helada | `02_metallic_macro_texture` | Primer plano de la etiqueta y las gotas |
| 3 | Tres sabores | `02_…` | La cámara retrocede y entran Raspberry y Green Apple |
| 4 | Raspberry | `03_pink_abstract_flavor_world` | Frambuesas, jugo y hojas alrededor de la lata |
| 5 | Original | `04_ice_crystal_world` | La lata cruza el hielo entre rodajas de limón y se escarcha |
| 6 | Llegaron | `05_white_flash_transition` | Destello blanco; el cambio de lata queda escondido |
| 7 | Green Apple | `06_green_abstract_flavor_world` | Manzanas y burbujas suben con la lata |
| 8 | La previa | `07_silver_black_product_stage` | Las tres en la mesa, con cubos de hielo y reflejo |
| 9 | La juntada | `01_…` | Túnel de luces con los tres colores |
| 10 | A tu gusto | rosa → hielo → verde → plata | Cada lata se vuelve líquido de su sabor y regresa |
| 11 | Para cada uno | `07_…` | Las tres de frente |
| 12 | El brindis | `07_…` → `08_final_black_red` | Chocan y salpican |
| 13 | Cierre | `08_final_black_red` | Las tres juntas y el nombre de la campaña |

## Cambiar algo

```bash
cd cinematic-experience
npm install
npm run build        # vuelve a crear index.html y compartir/…html
```

| Para cambiar… | Editar |
|---|---|
| Textos | `src/plantilla.html` |
| Tiempos, cámara, luces y orden de las escenas | `src/director.js` |
| Letras, botones y versión de celular | `src/estilos.css` |
| Dibujo 3D | `src/engine.js`, `src/shaders.js`, `src/shapes.js` |
| Fotos de las latas | `python3 tools/latas.py original.png raspberry.png green_apple.png` |
| Fondos | reemplazar los PNG de `visual_assets_neutral/` y correr `python3 tools/fondos.py` |

`index.html` y `compartir/` se generan: no se editan a mano. Los dos scripts de Python usan Pillow, y `latas.py` también NumPy.

## Cómo está hecha

- **Director** (`director.js`): una sola línea de tiempo de GSAP que mueve el scroll. Mide el titular de
  cada escena y acomoda las latas en el espacio libre, en cualquier pantalla. Al girar el celular o entrar
  a pantalla completa, sigue en el mismo momento.
- **Motor** (`engine.js`): Three.js. En cada cuadro lee el estado del director y lo dibuja: fondo, escena,
  enfoque de lente, brillo y revelado de color.
- **Latas:** la foto en alta se proyecta de frente sobre un volumen con su mismo contorno. Lo que la foto
  no muestra (los costados) sigue el color de cada fila y solo aparece cuando la lata gira.
- **Fondos:** los 8 PNG se usan como degradados suavizados, para que no se vean puntos ni bandas.

### Calidad y fluidez

Siempre se parte de la resolución de la pantalla. Durante la carga se mide el equipo: si sobra potencia,
dibuja hasta 1.5 veces más fino. Si se traba, primero se recortan partículas, reflejo y desenfoque; la
resolución solo baja en pantallas de alta densidad y como último recurso.

### Si algo falla

| Situación | Qué se ve |
|---|---|
| Equipo sin WebGL 2 o tarjeta gráfica que falla | La misma película con las fotos de las latas, sin 3D |
| Vista previa del correo, código bloqueado o navegador muy antiguo | Un afiche con las tres latas |
| "Reducir movimiento" activado en el sistema | Sin cámara en mano, destello más suave y saltos directos entre escenas |

Versiones fijas: `three@0.160.0`, `gsap@3.12.5`, `esbuild@0.24.2`. Letras: Anton e Inter.
