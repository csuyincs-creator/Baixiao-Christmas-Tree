# Starfall — an interactive Christmas tree

[English](README.md) · [简体中文](README.zh-CN.md)

A cinematic, gesture-controlled Christmas tree suspended in a living galaxy.
Turn it with a swipe of your hand, point at the glowing ornaments and gifts,
pinch to open them, and discover the stories hidden inside.

![Starfall running in the browser — screenshot](docs/hero.jpg)

## Original design brief

This project began with a written brief and a concept image, both kept in [`reference/`](reference/):

- [`reference/PROMPT.md`](reference/PROMPT.md) — the original brief, reproduced verbatim
- [`reference/concept.webp`](reference/concept.webp) — the concept image used as the visual reference

## Run it

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:5291** in Chrome, Edge or Safari and allow the camera.
Everything (hand-tracking model, WASM runtime, fonts, images) is served locally, so it works offline.

For an installation, build a static copy and serve the `dist/` folder from any web server
(camera access needs `localhost` or HTTPS):

```bash
npm run build && npm run preview
```

Press **Enter** (or the corner button) for fullscreen.

## Gestures

| Gesture | What it does |
| --- | --- |
| **Swipe** an open hand left / right | Turns the tree. Faster flicks spin it further; it glides to a stop. The return movement of your hand is ignored. |
| **Point** with your index finger | A small golden light follows your fingertip. Glowing orbs, charms and gifts light up and whisper a teaser when you point at them. |
| **Pinch** (thumb to index) — or keep pointing ~1.5 s | Opens the ornament you are pointing at. |
| **Fist** | Closes an open card. While exploring, it holds the tree still. |
| **Swipe** while a card is open | Flicks the card away. |
| **Two open hands** apart / together | Moves closer / steps back. Pointing up and down the tree while close pans the view. |
| **Flick an open palm upward** | Wakes the star at the summit. |
| **Raise both hands high** and hold | The finale. |

Safeguards against accidental input: One-Euro filtering on every tracked point,
3D finger-extension scoring with hysteresis, pose debouncing, a cursor that freezes
to its pre-pinch position, cooldowns on the star and finale, return-stroke suppression
for swipes, and occlusion-aware picking (ornaments behind the crown cannot be selected).

**Mouse & touch:** drag to turn, click to open, scroll or pinch to zoom, double-click the star.
**Keys:** `F` finale · `S` star · `H` gesture guide · `V` camera preview · `D` demo · `L` 中文 / English · `Esc` close · `←/→` nudge.

**Language:** every interface string, the gesture guide, hover teasers and all ten cards exist in Chinese and
English. Switch with the 中 / EN button, the `L` key, or `?lang=zh` / `?lang=en`; the choice is remembered.
Chinese card text lives in [`src/content/items.zh.js`](src/content/items.zh.js).

Without a camera (or after a quiet minute) Starfall runs a **demonstration**: it turns the tree,
seeks out ornaments with a ghost cursor, opens them, and now and then plays the finale.
Any touch, mouse movement or hand takes over.

## URL options

| Parameter | Effect |
| --- | --- |
| `?q=high` / `medium` / `low` | Force a quality tier (otherwise chosen from the GPU). |
| `?skipintro` | Skip the opening sequence. |
| `?nocam` | Don't ask for the camera (mouse / demo only). |
| `?debug` | Exposes `window.starfall` for testing (see below). |

## The film

A 44-second showcase was produced from this project (1920×1080, 60 fps, −14 LUFS, Chinese narration with
burned-in Chinese/English subtitles). The rendered film, the headless capture pipeline and the audio renders
are **not included** in this repository.

What is included is the in-app deterministic renderer (`src/film/`, open with `?film`) and the narration script
it imports (`film/lines.json`). The renderer drives a virtual clock and feeds a scripted parametric hand to the
**real** gesture recogniser, so every rotation, selection, card and the finale on screen is caused by the gesture
shown in the upper-right panel. Storyboard, camera keys and hand tracks live in `src/film/director.js`.

## Changing the discoveries

All interactive content lives in [`src/content/items.js`](src/content/items.js). Each entry is one
ornament on (or beneath) the tree plus its card:

```js
{
  id: 'cluster',
  kind: 'orb',                                   // 'orb' | 'gift' | 'charm'
  place: { on: 'tree', t: 0.57, az: 0.15 },     // height 0–1 on the tree, angle in radians
  look: { interior: 'nebula', size: 0.3, tint: '#ff5a7a', glow: '#ff8fa8' },
  card: {
    kicker: 'A nebula sealed in glass',          // also the teaser shown on hover
    title: 'The Christmas Tree Cluster',
    deck: 'One-line stand-first…',
    facts: [['Catalogue', 'NGC 2264'], …],
    body: ['Paragraph…', 'Paragraph…'],
    image: 'images/christmas-tree-cluster.jpg',  // put files in /public/images
    focus: '50% 30%',                            // CSS object-position for cropping
    credit: 'ESO · CC BY 4.0',
  },
}
```

- **orb** — `look.interior`: `nebula`, `aurora`, `snow` or `silver`; shatters into glittering shards.
- **gift** — `look.size: [w, h, d]`, `paper`: `navy-stars`, `ivory-stripes`, `velvet`, `emerald-lattice`, `ribbon` colour.
  Use `place: { on: 'ground', r, az }` to set it beneath the tree (`az ≈ 1.57` faces the viewer).
- **charm** — `look.constellation`: `bethlehem` or `gemini`; bursts into that constellation.

Cards pick a layout automatically: wide images sit above the text, tall images (paintings,
portrait photographs) get a column of their own. Override with `card.layout: 'portrait' | 'landscape'`.

## Project map

```
src/
  main.js               renderer, state machine (intro → explore → reveal → card → closing, finale),
                        picking, input arbitration (hand / mouse / touch / demo), camera
  scene/tree.js         procedural fir: whorled branches, fronds, ~2.5M real needle triangles,
                        baked fairy-light glow, wind and spin-lag in the shader
  scene/decorations.js  fairy lights, baubles (7 materials), star charms, icicles, bead garlands;
                        hangers are pendulums that swing when the tree is spun
  scene/interactives.js orbs / gifts / charms and their reveal choreography
  scene/star.js         faceted topper, flares, light shafts, shockwave
  scene/environment.js  nebula sky, spiral galaxy, glitter floor, mist, reflection environment
  scene/particles.js    stardust spirals, motes, snow, shooting stars, burst system
  fx/post.js            MSAA HDR → bloom → cinematic grade (focus blur, vignette, grain) → ACES
  gesture/              MediaPipe tracker, recogniser, synthetic hands for tests
  ui/                   cursor overlay, editorial card
```

## Testing without a webcam

With `?debug`, synthetic hands can drive the whole pipeline in the browser console:

```js
const s = starfall.screenOf('earthrise');
await starfall.sim.play([
  { hands: [{ pose: 'point', x: .3, y: .3 }], ms: 300 },
  { hands: [{ pose: 'point', x: s.x / innerWidth, y: s.y / innerHeight }], ms: 500 },
  { hands: [{ pose: 'pinch', x: s.x / innerWidth, y: s.y / innerHeight }], ms: 200, lerp: false },
]);
starfall.app.state;   // 'reveal'
```

Poses: `open`, `point`, `pinch`, `fist`; pass two hands for zoom or the finale.

## Image credits

| Card | Image | Licence |
| --- | --- | --- |
| The Christmas Tree Cluster | ESO — NGC 2264 and the Christmas Tree cluster | CC BY 4.0 |
| Northern Lights | Ximonic (Simo Räsänen) — Aurora above Storfjorden and the Lyngen Alps | CC BY-SA 3.0 |
| The Star of Bethlehem | Giotto di Bondone — Adoration of the Magi, Scrovegni Chapel | Public domain |
| Snow Crystals | Wilson A. Bentley — snow crystal photomicrographs | Public domain |
| The Christmas Truce | Frederic Villiers — the Christmas Truce | Public domain |
| The Glassblowers of Lauscha | Krebs Glas Lauscha — Blowing glass ornament | CC BY 3.0 |
| The Geminids | KPNO/NOIRLab/NSF/AURA/R. Sparks — Geminids over Kitt Peak | CC BY 4.0 |
| Earthrise | NASA / Bill Anders — AS08-14-2383 | Public domain |
| The Tree at Windsor | J. L. Williams — The Christmas Tree at Windsor Castle (1848) | Public domain |
| Silent Night | Autograph of “Stille Nacht” by Joseph Mohr | Public domain |

All via Wikimedia Commons; source URLs are in [`public/images/CREDITS.json`](public/images/CREDITS.json).
Hand tracking: [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (Apache 2.0).

## License

[GNU Affero General Public License v3.0](LICENSE).
