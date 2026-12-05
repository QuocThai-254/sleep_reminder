# Character art (session 02)

The chibi is a set of raster illustrations generated from the owner-approved concept sheet and
animated in code (ADR-017). This page is the style guide, the sprite list, the metadata format and the
recipe to regenerate or extend the art. The concept sheet and the owner's reference photo are private:
they stay outside the repository and are never committed, uploaded or published.

## Look

- A young man of 20–25 drawn as a chibi about 2.5 heads tall, front view, relaxed and friendly.
- Face (must match the concept): dark brown-black hair with soft middle-parted curtain bangs and
  fluffy volume on top, browline glasses (black top rim, thin silver lower rim), warm light-tan skin,
  straight dark brows, brown eyes with two highlights, a calm gentle smile.
- Rendering: clean dark-brown outlines, soft cel shading with one shadow tone, pastel clothes, no
  floor and no floor shadow (the scenes draw contact shadows), no text or logos.
- Every pose shares one head size and one frame, so swaps never jump (see "Frame").

| Role | Colour |
| --- | --- |
| Skin (cheek / forehead) | `#fcc79c` / `#fdcba0` |
| Hair | `#5e463f`, shadows `#533d37` |
| Outlines and overlay ink | `#4b3434` |
| Casual jacket / collar | `#a69288` / `#848273` |
| T-shirt | `#faf2eb` |
| Jeans | `#5f7aa0` |
| Pajamas | `#9fc6eb` |
| Overlays: heart, blush, sparkle, z | `#ff8fb1`, `#ff8fae`, `#fff4b8`, `#8d78d6` |

The UI around the character uses the design tokens of `src/styles/base.css`.

## Sprites

All files are in `src/assets/character/` (WebP with alpha, 2 px per viewBox unit, ≤ 102 KB each,
2.2 MB in total). `sprites.json` describes them.

| Pose | Outfit | Full sprites (variant) | Patches |
| --- | --- | --- | --- |
| `stand` | all ten | `base` | `blink` (happy closed eyes) for every outfit; `look-screen-left`, `look-screen-right` for `casual-jacket` and `hoodie` |
| `stand` | `casual-jacket` | hero reactions: `wave`, `laugh`, `shy-blush`, `surprised`, `hug` | |
| `sleepy` | `pajamas` | `base` (drowsy, bed hair), `yawn` (rubbing one eye), `stretch` (arms up) | `blink` |
| `cook` | `chef` | `base`, `stir` (ladle on the other side; a full frame) | `blink` |
| `sit-laptop` | `pajamas` | `base` (cross-legged, laptop on the lap) | `blink`, `type` (hands moved) |
| `lie-sleep` | `pajamas` | `base` (asleep, head on a pillow, blanket to the chest) | |

The ten outfits (PROJECT AC5.1), in wardrobe order: `casual-jacket` (the concept outfit: white
T-shirt, grey-sage harrington jacket with a darker collar, blue jeans, white sneakers), `hoodie` (blue
hoodie, grey joggers), `office` (light blue shirt, navy tie, grey slacks, a watch), `streetwear`
(oversized black tee, beige cargo pants, cream cap), `sporty` (white tee, navy shorts, red headband,
running shoes), `beach` (Hawaiian shirt, striped shorts, sunglasses, flip-flops), `date-night`
(smart casual: a dusty-rose knit polo tucked into light stone chinos, slim brown belt, white leather
sneakers, a watch; no tie, no blazer, nothing in his hands), `suit` (navy suit, white shirt with an
open collar and no tie, pink pocket square, brown loafers, empty hands), `chef` (white chef coat, pink
neckerchief, blue apron, short toque) and `pajamas` (pastel blue set with moons and stars, slippers).
The suit and date-night sprites are edits of earlier stand sprites (the suit without its rose and tie;
date-night re-dressed from the office sprite), so their heads stay pixel-aligned with the others and
the blink patches and face anchors line up.

Wardrobe rule (ADR-018): outfits show in the `stand` pose; `sleepy`, `cook`, `sit-laptop` and
`lie-sleep` keep their own outfit. `thumbs/<outfit>.webp` are the wardrobe thumbnails, cut from the
stand sprites with the same crop for every outfit. The outfit labels and the character's accessible
name are in English and Vietnamese in `src/character/strings.ts` (the wardrobe sheet's own strings in
`src/ui/wardrobe/strings.ts`); `OUTFITS` keeps the English labels.

## Frame

- Character viewBox `0 0 400 600`, ground contact at (200, 590), every sprite centred on x = 200.
- `stand` and `sleepy`: soles on y = 590 (stand figure x ≈ 101–292, hair top y = 90; chef hat 55).
- `cook`: he stands behind the kitchen counter; the pot bottom is at y ≈ 431 (03 draws the counter
  edge at y = 428), pot anchor (197.5, 338); steam rises from the rim.
- `sit-laptop`: cross-legged on the bed, the crossed legs on y = 590 (the mattress front edge);
  bounds x 69–320, y 193–590.
- `lie-sleep`: drawn at about 0.70 of the stand scale; headboard side on the left; pillow x 21–200,
  blanket x 74–379, contact line y = 590 (the mattress front edge).
- No floor shadows: the scenes add them. Night tints are a CSS filter on the scene slot (03).

## Metadata (`sprites.json`)

```jsonc
{
  "version": 1,
  "viewBox": [0, 0, 400, 600],
  "ground": [200, 590],
  "pxPerUnit": 2,
  "sprites": [
    {
      "id": "stand-casual-jacket",       // `${pose}-${outfit}` or `${pose}-${outfit}-${variant}`
      "pose": "stand",
      "outfit": "casual-jacket",
      "variant": "base",                 // base | hero/frame variant | patch kind
      "layer": "full",                   // full | patch (patches add "base": "<full sprite id>")
      "file": "stand-casual-jacket.webp",
      "size": [392, 1010],               // pixels = place × pxPerUnit
      "place": { "x": 98, "y": 88, "width": 196, "height": 505 },   // viewBox units
      "anchors": {                       // full sprites only, viewBox units
        "headTop": [200, 90],
        "eyes": [[166, 216.5], [234, 214]],     // screen-left first
        "cheeks": [[157, 239.5], [243, 237]],
        "mouth": [200.5, 247.5],
        "hands": [[125, 384], [272, 384]],      // his right hand (screen left) first
        "pot": [197.5, 338],                    // cook only
        "laptop": [150, 470]                    // sit-laptop only
      },
      "zones": { "body": [[x, y], …], "feet": […], "head": […], "face": […],
                 "hand-right": […], "hand-left": […] }   // hit-zone polygons
    }
  ],
  "thumbnails": { "place": { "x": 94, "y": 48, "width": 212, "height": 546 },
                  "size": [121, 312], "file": "thumbs/<outfit>.webp" }
}
```

`src/character/sprites.test.ts` checks that every listed file exists and every committed file is
listed, that every sprite sits in the viewBox on the ground line, that every full sprite has all
anchors and six zones, that every pose × outfit resolves, and that patches lie inside their base.

## How the code uses the art

- `src/character/controller.ts` stacks the sprites as SVG `<image>` layers inside the root
  `<svg data-testid="character">`. The SVG sits in an HTML wrapper, the body (`.sr-char-body`), which
  carries the idle body motion; the body and the looping idle overlays sit side by side in the rig
  (`.sr-char-rig`), which mirrors the pose, motion and pause state for CSS. A sprite is decoded
  (`HTMLImageElement.decode`) before it shows, so swaps never flicker; the hit-zone polygons
  (`data-zone`) come from the metadata at once.
- Loading (AC9.2): nothing loads before the first `setPose`/`setOutfit`, and a cold start decodes
  only the sprite on screen (`fetchpriority="high"`). After its first frame is painted, the rest of
  that pose and outfit (`warmUpList`: idle frames and patches first, then the hero reactions) and
  then the ten wardrobe thumbnails (`src/character/outfits.ts`, display order, once per app run)
  load one image at a time in idle moments (`requestIdleCallback`, at the latest after 2 s) with low
  priority. A pose or outfit change stops this queue; the next one starts with the new sprite's own
  images and then the thumbnails still missing. Until an image is decoded its effect is skipped (a
  blink) or a generic version plays (a reaction); the decoded thumbnails are kept, so the wardrobe
  opens with its pictures from memory. The first sprite on screen sets the performance mark
  `sr:character-shown`, for startup measurements on a device
  (`performance.getEntriesByName('sr:character-shown')[0].startTime`).
- Idle per pose: breathing and a small sway (CSS `scale`/`rotate`, stepped in sub-pixel increments)
  on the HTML body, not on the SVG: Chrome cannot composite `scale`/`rotate` on an SVG element, and a
  main-thread animation there draws a main frame on every vsync. Pausing removes the body's animation
  (it starts again at rest): a paused transform animation would keep the body on a layer that the
  browser draws again at a new scale a moment later, so the hidden app would still change.
  Blinks and glances (patches); drowsy yawns, stretches and dozes; stirring (base/stir frames) with
  steam; typing bursts (patch); floating z's. The steam and the z's loop for minutes, so they are HTML
  boxes over the SVG (`.sr-char-ambient`, placed in % of the viewBox) that animate only `transform`
  and `opacity`: an animated SVG child costs a layout on every frame the page draws (60 layouts/s in
  the sleep and cook scenes before; 1/s now). They stay outside the body: inside a scaled box, even a
  static one, they made every frame expensive to draw in the dark bedroom (QA-016: sleep at 4× CPU
  throttling with the e2e trace on fell to a median of 50–54 fps; 58–60 with the overlays outside).
- Reactions (`src/character/reactions.ts`): every reaction lasts at most 2.5 s, can be interrupted
  and marks the root with `data-reaction`. Whole-figure hero variants show when they are decoded;
  otherwise a generic version uses figure motion, patches and vector overlays (`src/character/fx.ts`:
  sparkles, hearts, blush, puffed cheeks, sweat, "!", dizzy stars and swirl eyes, notes, anger mark,
  puffs, speed lines, burst, dust, z's, mumble bubble, steam, milk tea, pillow).
- Reduced motion: no idle body motion, a quarter of the reaction movement, overlays fade in place.
- Paused (app hidden): every CSS animation pauses (the body's breathing is removed), idle timers and
  the idle overlays stop, a running reaction ends.

## Regenerating or adding sprites

1. **Generate** with an image model, always attaching the approved concept as the reference image.
   Portrait 1024 × 1536 (lie-sleep 1536 × 1024), full body, front view, the whole figure inside the
   canvas with empty margin, the same framing as the existing sprites, solid pure green `#00FF00`
   background, no floor, no shadow, no text. Base prompt:

   > The same chibi young man as in the reference image: same face, dark brown hair with soft
   > middle-parted curtain bangs and fluffy volume, browline glasses with a black top rim and a thin
   > silver lower rim, warm light-tan skin, straight dark brows, calm gentle smile, about 2.5 heads
   > tall, clean dark-brown outlines and soft cel shading. Full-body front view, standing relaxed and
   > facing the viewer, arms down, feet together. Outfit: *(outfit)*, styled for a man aged 20–25.
   > Solid pure green #00FF00 background, no floor, no shadow, no text.

   Pose and hero variants replace the pose sentence (for example "sitting cross-legged facing the
   viewer, a laptop on his lap, typing", "stirring a pot with a ladle, the pot held in front of his
   chest", "asleep on his back under a pink blanket up to the chest, head on a white pillow on the
   left", "waving with one hand raised and an open smile", "arms wide open for a hug, happy closed
   eyes"). Eye patches and frames are **edits** of the base image: "close his eyes into happy upward
   curves behind the glasses; change nothing else", "his eyes glance to the left; change nothing
   else", "move his hands on the keyboard; change nothing else". If a result comes back on white,
   edit it with "replace the background with solid pure green #00FF00; change nothing else".
   Reject results that change the face, crop the figure (hats included) or add logos.
2. **Process outside the repository.** Copy `docs/art/pipeline/` to a scratch folder, run
   `npm install sharp@0.35.5` there, put the generated PNGs in `<root>/gen/` and set
   `SR_ART_ROOT=<root>`:
   - `node pipeline.mjs [names]` keys the green to alpha (despill, 1 px soft edge, island removal),
     matches each face to the base sprite (`sprites.config.json`: `stand` = face match and soles on
     the ground, `contact` = face-matched head size with the ground contact, `fit` = lie-sleep width)
     and writes 800 × 1200 frames and trimmed WebPs to `<root>/out/`.
   - `node patches.mjs` places each edit with its base's transform, keeps only the changed region
     (`patches.config.json`) and writes feathered patches; a ring difference of 3–5 means aligned.
   - `node meta.mjs <repository>/src/assets/character` copies the final files and writes
     `sprites.json`; the face and hand anchors of each sprite are listed in `meta.mjs`.
   - Then `npx prettier --write src/assets/character/sprites.json` in the repository, and check
     the result with `node sheet.mjs out.png <names> --meta <repository>/src/assets/character/sprites.json`
     (anchors and zones drawn over the frames).
3. **Check** in the repository: `npm run test` (metadata consistency), `npm run check:size` (each
   image ≤ 350 KB, all images ≤ 6 MB), and look at every changed sprite in the local preview.
   Keep the source PNGs and the private references out of the repository.

## App icon

`public/icons/icon-192.png`, `icon-512.png` (rounded pastel square) and `icon-maskable-512.png`
(full bleed, the face, moon and star inside the 80 % safe circle; the script checks the moon and star)
are composed from the committed `stand-casual-jacket` sprite with a small moon and star. Regenerate them
from the repository root with `SR_SHARP=<folder of a sharp install> node docs/art/pipeline/make-icons.mjs`.

`--android <folder>` writes the Android adaptive-icon layers instead (864 × 864, transparent):
`ic_launcher_foreground.png` (the maskable composition scaled by 528 / 409.6 so its safe circle becomes
Android's 66-of-108 dp circle; shoulders run to the bottom edge) and `ic_launcher_monochrome.png` (a
white stencil for themed icons: hair and face filled, glasses, eyes, mouth and outlines cut out, a gap
around the moon). Session 05 commits them under `android/app/src/main/res/` and draws the background
(gradient `#ffe6ef` → `#ffd3c0` with a soft glow) and the status-bar glyph as vectors from this script.

When the icon art changes: run the script with `--android <temporary folder>` (never into `android/`,
which belongs to session 05) and send 05 the two layers together with the new `icon-192.png` (its
Android 7 launcher icon). Tell 05 too when the gradient or glow colours change, so its vector
background follows.
