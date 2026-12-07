"""Bake the rest of the roster using intact art, never cutout body pieces.

Bare-headed characters use re-registered full poses from their original
individual idle loops. Hatted versions have independent single-image poses:
an accent lives on the actual hat-specific portrait, never above it as a cutout.
Cat and Ghost use build-authored-idles.py and are deliberately not overwritten.
"""
from pathlib import Path
import json
from PIL import Image, ImageSequence

root = Path(__file__).resolve().parents[1]
portraits = root / "renderer/public/avatars/arcade-club"
src = portraits / "hats"
preview = root / "docs/art-direction/animations"
timing = json.loads((root / "renderer/src/components/avatars/arcade-authored-idles.json").read_text())
SIZE = 128
PHASE = [0, .24, .53, .84, 1, .65, .28, 0]
FLOAT = (0, -1, -2, -3, -3, -2, -1, 0)

# accent colour, rough target on the standard 128px portrait, colour family, floats
ACCENT = {
    "alien": ((161,255,192),(72,61),"green",False),
    "blaze": ((255,214,86),(82,57),"flame",True),
    "chill": ((199,243,249),(70,84),"green",False),
    "classic": ((251,210,131),(57,83),"trim",False),
    "cool": ((144,225,255),(69,59),"blue",False),
    "dog": ((255,215,156),(87,99),"flame",False),
    "ember": ((255,215,103),(63,41),"flame",False),
    "fierce": ((255,125,115),(42,85),"red",False),
    "goldbot": ((255,248,167),(60,63),"flame",False),
    "ice": ((194,249,255),(66,48),"blue",True),
    "inferno": ((255,170,68),(62,77),"flame",False),
    "nerd": ((199,242,255),(71,60),"trim",False),
    "phoenix": ((255,216,96),(89,83),"flame",False),
    "robot": ((108,239,255),(65,61),"blue",False),
    "snow": ((231,250,255),(83,80),"blue",False),
    "sun": ((255,245,152),(71,56),"flame",True),
    "torch": ((255,213,85),(61,44),"flame",True),
    "zombie": ((175,232,109),(58,71),"green",False),
}

def belongs(r,g,b,family):
    if family == "flame":
        return r > 150 and g > 57 and r > b + 40 and g > b + 13
    if family == "green":
        return g > 75 and g > r + 2 and g > b - 23
    if family == "blue":
        return b > 85 and b > r + 14 and g > r + 3
    if family == "red":
        return r > 110 and r > g + 21 and r > b + 14
    return min(r,g,b) > 112

def move(base,dy):
    if not dy:
        return base
    image = Image.new("RGBA",(SIZE,SIZE))
    image.paste(base,(0,dy))
    l,t,r,b = base.getbbox()
    assert image.getbbox() == (l,t+dy,r,b+dy), "whole sprite must stay within its frame"
    return image

def accent_frames(face, base):
    (tr,tg,tb),(ox,oy),family,floating = ACCENT[face]
    # Accent centres are selected from opaque, matching on-character pixels.
    # The same test preserves glasses, costume outlines, and transparent gaps.
    found = [(x,y) for y in range(max(0,oy-15),min(128,oy+16)) for x in range(max(0,ox-17),min(128,ox+18))
             if (p:=base.getpixel((x,y)))[3]>=220 and belongs(*p[:3],family)]
    if not found:
        found = [(x,y) for y in range(max(0,oy-12), min(128,oy+13)) for x in range(max(0,ox-14),min(128,ox+15))
                 if (p:=base.getpixel((x,y)))[3]>=220 and max(p[:3])>=135]
    x0,y0 = min(found,key=lambda xy:abs(xy[0]-ox)+abs(xy[1]-oy)) if found else (ox,oy)
    frames=[]
    for i,phase in enumerate(PHASE):
        art=base.copy()
        for x,y in found:
            dist = abs(x-(x0+(i-3)*2))+abs(y-y0)*1.5
            k = max(0.,1-dist/16)*phase*.66
            if k:
                r,g,b,a=base.getpixel((x,y))
                art.putpixel((x,y),(round(r+(tr-r)*k),round(g+(tg-g)*k),round(b+(tb-b)*k),a))
        art=move(art,FLOAT[i] if floating else 0)
        frames.append(art)
    return frames

def register_bare(face, base):
    with Image.open(portraits/(face+".webp")) as im:
        legacy=[frame.convert("RGBA") for frame in ImageSequence.Iterator(im)]
    x0,y0,x1,y1 = legacy[0].getbbox()
    l,t,r,b = base.getbbox()
    sx=(r-l)/(x1-x0)
    sy=(b-t)/(y1-y0)
    # Fixed camera derived once from the neutral pose, never independently
    # re-fit frames. First and last use the exact current-game neutral sprite.
    indices = [round((len(legacy)-1)*i/7) for i in range(8)]
    frames = [base]
    for i in indices[1:-1]:
        pose = legacy[i].transform((SIZE,SIZE),Image.Transform.AFFINE,
            (1/sx,0,x0-l/sx,0,1/sy,y0-t/sy),Image.Resampling.BICUBIC)
        bbox = pose.getchannel("A").point(lambda a:255 if a>=80 else 0).getbbox()
        if not bbox or min(bbox[0],bbox[1],SIZE-bbox[2],SIZE-bbox[3])<1:
            return accent_frames(face,base)
        frames.append(pose)
    return [*frames,base]

for face in ACCENT:
    for f in sorted((src/face).glob("*.png")):
        if "-" in f.stem:
            continue
        base = Image.open(f).convert("RGBA")
        frames = register_bare(face,base) if f.stem=="none" else accent_frames(face,base)
        seq=Image.new("RGBA",(SIZE*8,SIZE))
        for i,frame in enumerate(frames):
            seq.paste(frame,(i*SIZE,0))
        seq.save(f.with_name(f.stem+"-idle.png"),optimize=True)
        if f.stem=="beanie":
            frames[0].save(preview/face/"beanie-idle.webp",save_all=True,append_images=frames[1:],loop=0,
                           duration=timing[face]["durations"],lossless=True)
