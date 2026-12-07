"""Bake complete frames for the approved Cat and Ghost idles (Pillow)."""
from pathlib import Path
from PIL import Image
import json

root = Path(__file__).resolve().parents[1]
art = root / "renderer/public/avatars/arcade-club/hats"
src = root / "docs/art-direction/full-frame-idles/cat-blink-master.png"
preview = root / "docs/art-direction/animations"
timing = json.loads((root / "renderer/src/components/avatars/arcade-authored-idles.json").read_text())
size = 128
boxes = ((42, 54, 56, 66), (65, 54, 79, 66))
# The approved eyelid pose is for the bare-head Cat. Hat illustrations
# alter the eye shapes; use their intact rest frames until individually authored.
master = Image.open(src).convert("RGBA")
poses = [master.crop((i*size, 0, (i+1)*size, size)) for i in range(4)]

def cat_pose(base, pose):
    frame = base.copy()
    for l,t,r,b in boxes:
        frame.paste(poses[pose].crop((l,t,r,b)), (l,t))
    frame.putalpha(base.getchannel("A"))
    return frame

def ghost_pose(base, dy):
    frame = Image.new("RGBA",(size,size))
    frame.paste(base, (0,dy))
    l,t,r,b = base.getbbox()
    assert frame.getbbox() == (l,t+dy,r,b+dy)
    assert frame.crop(frame.getbbox()).tobytes() == base.crop(base.getbbox()).tobytes()
    return frame

for face in ("cat","ghost"):
    for src_path in sorted((art/face).glob("*.png")):
        hat = src_path.stem
        if "-" in hat:
            continue
        base = Image.open(src_path).convert("RGBA")
        if face == "cat":
            if hat == "none":
                middle = [cat_pose(base,j) for j in (1,2,3)]
                frames = [base,base,*middle,base,base,base]
            else:
                frames = [base] * 8
        else:
            frames = [ghost_pose(base,y) for y in (0,-1,-2,-3,-4,-3,-2,-1)]
        strip = Image.new("RGBA",(size*len(frames),size))
        for i,frame in enumerate(frames):
            strip.paste(frame, (i*size,0))
        strip.save(src_path.with_name(hat+"-idle.png"), optimize=True)
        if hat == "beanie":
            frames[0].save(preview/face/"beanie-idle.webp", save_all=True,
                           append_images=frames[1:], duration=timing[face]["durations"],
                           loop=0, lossless=True)
