"""Makes the phone versions of the pictures: public/art/x.webp -> public/art/s/x.webp.

Run it from gibisbig/ after adding or changing a picture: python3 scripts/small-art.py  (needs Pillow)
"""
from pathlib import Path

from PIL import Image

ART = Path('public/art')
(ART / 's').mkdir(exist_ok=True)
for f in sorted(ART.glob('*.webp')):
    im = Image.open(f)
    im.load()
    if f.stem.startswith('bg_'): scale, quality = 0.75, 62
    elif f.stem.startswith('pack_'): scale, quality = 0.875, 60
    elif f.stem.startswith('x_'): scale, quality = 0.55, 74
    elif im.mode == 'RGB' and im.width >= 900: scale, quality = 0.6, 68
    else: scale, quality = 0.5, 76
    small = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    small.save(ART / 's' / f.name, quality=quality, alpha_quality=85, method=6, icc_profile=im.info.get('icc_profile'))
