"""Pasa los 8 fondos PNG a WebP sin pérdida (mismos píxeles, menos peso) para incrustarlos en el archivo final.
   Los PNG originales no se tocan.   python3 tools/fondos.py
"""
from pathlib import Path
from PIL import Image, ImageChops

raiz = Path(__file__).resolve().parent.parent
salida = raiz / 'src' / 'fondos'
salida.mkdir(exist_ok=True)
antes = despues = 0
for png in sorted((raiz / 'visual_assets_neutral').glob('*.png')):
    im = Image.open(png)
    assert not {'icc_profile', 'gamma'} & set(im.info), f'{png.name} trae perfil de color'
    im = im.convert('RGB')
    webp = salida / (png.stem + '.webp')
    im.save(webp, lossless=True, quality=100, method=6)
    assert ImageChops.difference(im, Image.open(webp).convert('RGB')).getbbox() is None, f'{png.name} cambió'
    antes += png.stat().st_size; despues += webp.stat().st_size
print(f'8 fondos idénticos: {antes / 1e6:.2f} MB -> {despues / 1e6:.2f} MB')
