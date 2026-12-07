# Character-specific hats and animation sheets

The roster includes Ice and Snow as normal equippable faces. Each of the twenty characters has twenty bespoke hat portraits: 400 combinations. Hats are integrated with the character's hair, ears, antenna, crystals, or other head features in the source art. The picker retains the existing unlock conditions.

## Artwork

The original character PNGs were identity references for the built-in image generation tool. Each source atlas has five columns and four rows, in this order:

1. Beanie, Baseball Cap, Headband, Cowboy, Laurels
2. Crown, Ninja, Keycap Crown, Aviator Goggles, Scholar
3. Beret, Alpine, Nordic, Pith, Grandmaster
4. Top Hat, Wizard, Viking, Halo, Samurai

The full production prompt is in `hat-atlas-prompt.txt`. Each call also names the character and describes its distinctive anatomy and clothing. Sources are retained in `sources/`. The early six-character review sheet under `previews/` is a concept; the production atlases preserve the pixel treatment more closely.

`node tools/extract-hat-atlas.cjs CHARACTER SOURCE.png` finds complete figures by their alpha components rather than assuming exact cell boundaries. Detached halos and flames follow their nearest character. These preliminary cuts are written under `docs/art-direction/cuts/`. They are inputs to body registration, not final display assets.

`node tools/register-avatar-bodies.cjs [CHARACTER ...]` registers each cut against the original character's lower torso and feet. Hat shape never controls the body alignment. A shared camera leaves headroom for the tallest hat, including when the character is bare-headed. The original body is reused under each bespoke head; hanging headwear is retained beside the neck. Both the body scale and ground anchor stay fixed across selections.

Original unmodified character PNGs are retained in `unhatted/`, so registration is repeatable and never compounds earlier resizing. `tools/avatar-registered-rigs.json` records the fitted transforms, shared camera and derived motion anchors. Source-space anchors remain in `tools/avatar-rigs.json`.

Production stills: `renderer/public/avatars/arcade-club/hats/CHARACTER/HAT.png`. `none.png` and the character's normal portrait use the same registered body and camera.

## Animation

The first animation pass uses character-specific cutout rigs, preserving the bespoke head and hat together. It does not generate each frame independently. Head, torso, arms, and feet move from common anchors for that character. Floating characters bob; applicable faces blink; glasses stay visible. Victory includes raised arms and small confetti effects; defeat is a short slump and recovery.

Four states are exported for every combination: **idle, typing, victory, defeat**. Each sheet has eight 128px frames in a horizontal row, giving 1,600 hatted sheets and 12,800 frame slots. Bare-headed characters use the same pipeline, adding 80 sheets (640 frames) for 1,680 sheets in total. They are transparent indexed PNGs; palette compression keeps them smaller for the shipped app.

This is a rigged first pass. Large changes in perspective, new gestures, cloth deformation, or more expressive facial acting should use separately authored key poses. The rigs and timing files can be refined without regenerating all 400 character identities.

- Source rig anchors: `tools/avatar-rigs.json`; registered playback anchors: `tools/avatar-registered-rigs.json`.
- Frame durations: `renderer/src/components/avatars/arcade-timings.json`.
- Builder: `node tools/build-avatar-animations.cjs` (all characters), or pass character slugs to rebuild a subset.
- Sheets: `renderer/public/avatars/arcade-club/hats/CHARACTER/HAT-STATE.png` (1024 × 128).
- Standalone review loops: `docs/art-direction/animations/CHARACTER/beanie-STATE.webp` (four per character). WebP may merge identical adjacent frames while preserving the complete timing.

`AvatarComposite` accepts `activity="idle" | "typing" | "victory" | "defeat"` and `onAnimationEnd`. Existing `victory` / `onVictoryEnd` calls continue working. Idle and typing loop; victory and defeat play once. Playback shares the existing avatar clock and respects hover, off, pinned frames, and reduced-motion preferences. Static portraits remain the fallback if a sheet fails to load. The development avatar workbench exposes all four states for hatted characters.

The sheets cover the 400 hat combinations and 20 bare-headed variants. All use the same playback path, without an extra animation-only scale. A face-specific animation phase is retained when hats change, avoiding idle-motion jumps. The companion uses its existing keystroke tracking to select typing, returns to idle after the typing grace period, and selects defeat from the existing lost-match coaching message. Existing victory signals select victory.


## Rebuild order

1. Extract source atlases with `node tools/extract-hat-atlas.cjs CHARACTER docs/art-direction/sources/CHARACTER-hats.png`.
2. Register the body and shared camera with `node tools/register-avatar-bodies.cjs CHARACTER`.
3. Rebuild both hat and bare-headed animation sheets with `node tools/build-avatar-animations.cjs CHARACTER`.

Registration can run without arguments to process every character. Tests compare the actual bare/hatted lower-body pixels and the neutral animation silhouettes, so crop or animation-scale drift is caught automatically.

### Authored Cat and Ghost idles

Cat's bare-head blink uses the approved registered eyelid poses in
`full-frame-idles/cat-blink-master.png`. Hatted Cats hold their complete still
portraits for idle until their distinct faces get individually drawn closed eyes.
Ghost's body, jacket, and hat translate as one complete frame, with no sliced
layers. The other animation states are unchanged.

Rebuild these idles with `python3 tools/build-authored-idles.py` (Pillow).
Their per-character timing is in `arcade-authored-idles.json` and does not affect
the other idles. The rigged exporter skips these two idles.

### Complete-frame roster idles

`python3 tools/build-roster-idles.py` (Pillow) bakes the remaining 18 characters.
Bareheaded variants reuse the individually designed full-pose idle drawings,
re-registered to one fixed camera and bookended with the exact current still.
Hatted variants keep their exact outfit silhouette and animate a
character-specific glint, screen, or flame accent; floating types also move as
one complete image. The separate Cat/Ghost generator remains authoritative.
Typing, victory and defeat keep their existing animations.
