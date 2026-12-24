"""Prepara las tres latas a partir de las fotos en alta (PNG de 4096 px con fondo transparente).

    python3 tools/latas.py <original.png> <raspberry.png> <green_apple.png>

Lleva las tres al mismo marco (mismo contorno de metal y rótulos a la misma altura) y escribe:
  can_labels/original.webp · raspberry.webp · green_apple.webp   la foto a tamaño completo, con su escarcha
  can_labels/costados.json                                       color de cada costado, fila por fila (lo que la foto no muestra)
Las fotos originales no se guardan en el repositorio.
"""
import json, os, sys
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'can_labels')
CX, X0, X1, Y0, Y1 = 2049, 1249, 2849, 180, 3924                  # marco común, en píxeles de la foto (igual que en src/shapes.js)
W, H = X1 - X0, Y1 - Y0
# Contorno del metal, sin la escarcha que sobresale: (fila, semiancho)
GEO = [(235, 578), (262, 588), (296, 582), (312, 572), (340, 578), (400, 604), (470, 648), (530, 688), (580, 712), (640, 724), (700, 727),
       (3690, 727), (3730, 716), (3770, 684), (3805, 640), (3840, 588), (3868, 552), (3898, 540)]
# La foto de Green Apple es de una lata algo más angosta
GEO_GREEN = [(230, 536), (262, 539), (290, 536), (302, 529), (330, 548), (385, 588), (440, 630), (490, 668), (530, 686), (580, 689),
             (3700, 689), (3775, 689), (3800, 664), (3830, 622), (3860, 585), (3890, 560), (3914, 550)]
ROWS_GREEN = [(Y0, 178), (235, 230), (300, 292), (600, 535), (844, 846), (1764, 1766), (3592, 3613), (3700, 3752), (3770, 3798), (3868, 3888), (3898, 3914), (Y1, 3940)]


def curve(k, y):
    k = np.array(k, float)
    return np.interp(y, k[:, 0], k[:, 1])


def cubic(img, x, y):
    h, w, c = img.shape
    xi, yi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    fx, fy = (x - xi).astype(np.float32), (y - yi).astype(np.float32)
    k = lambda t: np.stack([((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t])
    wx, wy = k(fx), k(fy)
    out = np.zeros(x.shape + (c,), np.float32)
    for j in range(4):
        yy = np.clip(yi + j - 1, 0, h - 1)
        for i in range(4):
            out += img[yy, np.clip(xi + i - 1, 0, w - 1)] * (wx[i] * wy[j])[..., None]
    return out


def green(im):
    src = np.asarray(im).astype(np.float32)
    src[..., :3] *= src[..., 3:] / 255                               # premultiplicado, para que los bordes no se ensucien
    Y, X = np.arange(Y0, Y1, dtype=np.float64), np.arange(X0, X1, dtype=np.float64) - CX
    yg = curve(ROWS_GREEN, Y)
    ker = np.hanning(81); ker /= ker.sum()
    yg = np.convolve(np.pad(yg, 40, mode='reflect', reflect_type='odd'), ker, 'valid')
    rg, rp = curve(GEO, Y), curve(GEO_GREEN, yg)
    body = np.clip((Y - 600) / 240, 0, 1) * np.clip((3690 - Y) / 70, 0, 1); body = body * body * (3 - 2 * body)
    ax, R, P = np.abs(X)[None, :], rg[:, None], rp[:, None]
    # Cuerpo: el centro queda en su proporción y solo los costados se estiran hasta el borde
    q0, s = 0.70 * R, 1.012
    t = np.clip((ax - q0) / (R - q0), 0, 1); a0 = q0 * s; m0 = s * (R - q0); d = P - a0; m1 = 0.72 * d
    edge = a0 + m0 * t + (3 * d - 2 * m0 - m1) * t ** 2 + (-2 * d + m0 + m1) * t ** 3
    ins = ax * P / R * (1 - body[:, None]) + np.where(ax < q0, ax * s, edge) * body[:, None]
    xg = np.where(ax <= R, ins, P + (ax - R)) * np.sign(X)[None, :] + CX
    a = np.concatenate([cubic(src, xg[i:i + 300], np.repeat(yg[i:i + 300, None], W, 1)) for i in range(0, H, 300)])
    al = np.clip(a[..., 3:], 0, 255)
    return np.dstack([np.where(al > 2, a[..., :3] * 255 / np.maximum(al, 2), 0), al])


def bleed(a):
    """Extiende el color fuera del contorno: la malla nunca toma transparencia ni bordes sucios."""
    a = np.clip(a, 0, 255); al, rgb = a[..., 3], a[..., :3]
    solid = al > 250
    for y in range(H):
        xs = np.where(solid[y])[0]
        if xs.size < 40: continue
        l, r = xs[0] + 3, xs[-1] - 3
        rgb[y, :l] = rgb[y, l:l + 6].mean(0); rgb[y, r + 1:] = rgb[y, r - 5:r + 1].mean(0)
        hole = ~solid[y, l:r]
        if hole.any():
            idx = np.arange(l, r); ok = idx[~hole]
            for c in range(3): rgb[y, l:r, c] = np.interp(idx, ok, rgb[y, ok, c])
    ys = np.where(solid.sum(1) >= 40)[0]
    rgb[:ys[0] + 2] = rgb[ys[0] + 2]; rgb[ys[-1] - 2:] = rgb[ys[-1] - 2]
    return np.dstack([rgb, al]).round().astype(np.uint8)


def sides(a, skip):
    """Color medio de cada costado, saltando la franja y las letras que llegan hasta el borde."""
    lin = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    rgb = lin(a[..., :3].astype(np.float64) / 255); Y = np.arange(Y0, Y1); R = curve(GEO, Y); out = []
    for sg in (-1, 1):
        col = np.zeros((H, 3))
        for i in range(H):
            q = np.sort((W / 2 + sg * R[i] * np.array([0.90, 0.985])).astype(int)); col[i] = np.median(rgb[i, q[0]:q[1]], axis=0)
        ok = np.ones(H, bool)
        for y0, y1 in skip: ok[y0 - Y0:y1 - Y0] = False
        for c in range(3): col[:, c] = np.interp(Y, Y[ok], col[ok, c])
        k = np.exp(-0.5 * (np.arange(-150, 151) / 50.0) ** 2); k /= k.sum()
        for c in range(3): col[:, c] = np.convolve(np.pad(col[:, c], 150, mode='edge'), k, 'valid')
        out.append(col)
    pick = np.linspace(0, H - 1, 128).round().astype(int)
    return [[round(float(v), 3) for v in side[pick].reshape(-1)] for side in out]


side = {}
for path, name, dx, skip in zip(sys.argv[1:4], ['original', 'raspberry', 'green_apple'], [2, -1, None],
                                [[(1370, 1780), (2380, 3250)], [(1370, 1780), (2380, 3250)], [(830, 1800), (2300, 3420)]]):
    im = Image.open(path).convert('RGBA')
    a = bleed(green(im) if dx is None else np.asarray(im.crop((X0 + dx, Y0, X1 + dx, Y1))).astype(np.float32))
    f = f'{OUT}/{name}.webp'
    Image.fromarray(a, 'RGBA').save(f, quality=90, method=6, exact=True, alpha_quality=80)
    side[name] = sides(a, skip)
    print(name, a.shape[1::-1], f'{os.path.getsize(f) / 1e6:.2f} MB')
json.dump(side, open(f'{OUT}/costados.json', 'w'), separators=(',', ':'))
print('costados.json', os.path.getsize(f'{OUT}/costados.json'))
