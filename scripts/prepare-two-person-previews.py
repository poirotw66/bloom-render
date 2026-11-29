"""Resize existing project assets for display; never change model input files."""
import json,sys
from pathlib import Path
from PIL import Image,ImageOps
public=Path('public')
for job in json.load(sys.stdin):
    target=public/job['image'];target.parent.mkdir(parents=True,exist_ok=True)
    with Image.open(public/job['source']) as im:
        thumb=ImageOps.fit(im.convert('RGB'),(job['width'],job['height']),method=Image.Resampling.LANCZOS)
        thumb.save(target,'WEBP',quality=88,method=6)
