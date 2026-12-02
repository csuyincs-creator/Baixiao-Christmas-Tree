/**
 * STARFALL — discoverable content.
 *
 * Every entry becomes one interactive decoration on (or beneath) the tree and one card.
 * To add or replace a discovery, edit this list only:
 *
 *   id        unique key
 *   kind      'orb'  — a hand-blown glass orb with a tiny world inside; shatters into stardust
 *             'gift' — a wrapped box; unties its ribbon, lifts its lid, pours out light
 *             'charm'— a golden star charm; bursts into a constellation
 *   place     { on: 'tree', t: 0–1 height on the tree, az: radians around it }
 *             { on: 'ground', r: distance from the trunk, az: radians (π/2 faces the viewer) }
 *   look      appearance parameters for that kind (see scene/interactives.js)
 *   card      title, kicker, deck (stand-first), facts, body paragraphs, image, credit
 *
 * Images live in /public/images and are credited on the card.
 */
export const ITEMS = [
  {
    id: 'cluster',
    kind: 'orb',
    place: { on: 'tree', t: 0.57, az: 0.15 },
    look: { interior: 'nebula', size: 0.3, tint: '#ff5a7a', glow: '#ff8fa8' },
    card: {
      kicker: 'A nebula sealed in glass',
      title: 'The Christmas Tree Cluster',
      deck: 'Some two and a half thousand light-years away, the sky keeps a tree of its own.',
      facts: [
        ['Catalogue', 'NGC 2264'],
        ['Constellation', 'Monoceros, the Unicorn'],
        ['Distance', '≈ 2,500 light-years'],
      ],
      body: [
        'In the faint constellation of Monoceros, a loose crowd of young stars traces a rough triangle against glowing gas. Turn the picture so that south is up and the shape becomes unmistakable: a fir tree, with the bright star S Monocerotis at its base and the dark spire of the Cone Nebula at its tip. Astronomers have called it the Christmas Tree Cluster ever since.',
        'William Herschel catalogued the cluster in 1784, and found the Cone Nebula on 26 December 1785 — the day after Christmas. The stars here are only a few million years old. Their ultraviolet light makes the surrounding hydrogen glow a deep red, while dust scatters starlight into soft blue veils.',
      ],
      image: 'images/christmas-tree-cluster.jpg',
      focus: '50% 30%',
      credit: 'NGC 2264 — ESO · CC BY 4.0',
    },
  },
  {
    id: 'aurora',
    kind: 'orb',
    place: { on: 'tree', t: 0.29, az: 0.95 },
    look: { interior: 'aurora', size: 0.31, tint: '#5dffb0', glow: '#7dffc4' },
    card: {
      kicker: 'Light from the edge of space',
      title: 'Northern Lights',
      deck: 'On the longest nights of the year, the Arctic sky catches fire in perfect silence.',
      facts: [
        ['Altitude', '100 – 300 km'],
        ['Green glow', 'Oxygen, 557.7 nm'],
        ['Pictured', 'Lyngen Alps, Norway'],
      ],
      body: [
        'Auroras begin on the Sun. Charged particles streaming out in the solar wind are caught by Earth’s magnetic field and steered toward the poles, where they plunge into the upper atmosphere and set its atoms glowing — green and red from oxygen, violet and blue from nitrogen.',
        'Around the winter solstice, northern Norway lives through the polar night, when the Sun does not rise for weeks. The darkness makes it one of the finest places on Earth to watch the curtains ripple above snow, fjord and mountain — as in this photograph, taken by moonlight above Storfjorden.',
      ],
      image: 'images/aurora-lyngen.jpg',
      focus: '50% 40%',
      credit: 'Aurora above the Lyngen Alps — Ximonic (Simo Räsänen) · CC BY-SA 3.0',
    },
  },
  {
    id: 'bethlehem',
    kind: 'charm',
    place: { on: 'tree', t: 0.72, az: 1.8 },
    look: { size: 0.27, constellation: 'bethlehem', glow: '#ffd28a' },
    card: {
      kicker: 'A golden star charm',
      title: 'The Star of Bethlehem',
      deck: 'Painters, poets and astronomers have all tried to name the light the Magi followed.',
      facts: [
        ['Fresco', 'Giotto, c. 1305'],
        ['Inspiration', 'Halley’s Comet, 1301'],
        ['Namesake', 'ESA’s Giotto probe, 1986'],
      ],
      body: [
        'Around 1305, Giotto di Bondone painted the Adoration of the Magi on the walls of the Scrovegni Chapel in Padua. Above the stable he set not a tidy point of light but a blazing comet — very likely Halley’s Comet, which had swept through the sky in 1301.',
        'Astronomers have offered their own candidates. In the early 1600s Johannes Kepler suggested a series of close meetings between Jupiter and Saturn in 7 BC; others have proposed a nova or a comet recorded in China. When the European Space Agency sent a probe to Halley’s Comet in 1986, it named the spacecraft Giotto.',
      ],
      image: 'images/giotto-adoration.jpg',
      focus: '50% 22%',
      credit: 'Giotto di Bondone, Adoration of the Magi, Scrovegni Chapel · Public domain',
    },
  },
  {
    id: 'snow',
    kind: 'orb',
    place: { on: 'tree', t: 0.44, az: 2.6 },
    look: { interior: 'snow', size: 0.3, tint: '#bfe2ff', glow: '#d8efff' },
    card: {
      kicker: 'A frosted glass orb',
      title: 'Snow Crystals',
      deck: 'A Vermont farmer spent nearly half a century proving that no two snowflakes are alike.',
      facts: [
        ['First photograph', '15 January 1885'],
        ['Crystals recorded', 'More than 5,000'],
        ['Symmetry', 'Six-fold, from ice’s lattice'],
      ],
      body: [
        'Wilson A. Bentley of Jericho, Vermont, fixed a bellows camera to a microscope and, on 15 January 1885, made the first known photograph of a single snow crystal. Working in an unheated shed, he caught falling flakes on black velvet and moved them with a fine straw before they could melt.',
        'Over the next 46 winters he photographed more than five thousand crystals and never found two the same. Each one grows six arms because of the hexagonal way water molecules lock into ice; as the crystal tumbles through changing temperature and humidity, all six arms grow in step, yet no two journeys are ever identical.',
      ],
      image: 'images/bentley-snowflakes.jpg',
      focus: '50% 35%',
      credit: 'Wilson A. Bentley, snow crystal photomicrographs · Public domain',
    },
  },
  {
    id: 'truce',
    kind: 'gift',
    place: { on: 'tree', t: 0.2, az: 3.35 },
    look: { size: [0.42, 0.38, 0.42], paper: 'velvet', ribbon: '#d8b46a' },
    card: {
      kicker: 'A gift hung from a low branch',
      title: 'The Christmas Truce',
      deck: 'In the winter of 1914, along stretches of the Western Front, the guns fell quiet.',
      facts: [
        ['When', '24 – 25 December 1914'],
        ['Where', 'Flanders, near Ypres'],
        ['Drawing', 'Frederic Villiers'],
      ],
      body: [
        'On Christmas Eve 1914, German soldiers near Ypres set small trees lit with candles along their parapets, and carols drifted across no man’s land. British troops answered with songs of their own. By morning, men from both sides had climbed out to meet — trading cigarettes, buttons and food, burying their dead, and in places kicking a football across the frozen mud.',
        'The truce was unofficial and uneven; in some sectors the fighting never stopped, and commanders made sure it was not repeated on the same scale. Yet for a few hours, tens of thousands of soldiers chose to share Christmas with the men they had been ordered to fight.',
      ],
      image: 'images/christmas-truce.jpg',
      focus: '50% 30%',
      credit: 'Frederic Villiers, the Christmas Truce · Public domain',
    },
  },
  {
    id: 'lauscha',
    kind: 'orb',
    place: { on: 'tree', t: 0.6, az: 4.1 },
    look: { interior: 'silver', size: 0.29, tint: '#ffd9a0', glow: '#ffe2b0' },
    card: {
      kicker: 'A silvered, hand-blown orb',
      title: 'The Glassblowers of Lauscha',
      deck: 'The glass bauble was born in a small Thuringian village, in the heat of a gas flame.',
      facts: [
        ['Glassworks founded', '1597'],
        ['First baubles', 'c. 1847'],
        ['Region', 'Thuringia, Germany'],
      ],
      body: [
        'Glassmakers settled in the forested valley of Lauscha at the end of the sixteenth century. In the 1840s, the village’s craftsmen began blowing glass fruit and nuts to hang on Christmas trees — a bright substitute for the real thing. Hans Greiner is traditionally credited with the first glass baubles, around 1847.',
        'Each ornament is still shaped at the lamp from a glowing tube, coated inside with a silver solution so it shines like a mirror, then lacquered and painted by hand. By the 1880s Lauscha ornaments were crossing the Atlantic, and the glass bauble became the ornament we imagine first.',
      ],
      image: 'images/lauscha-glass.jpg',
      focus: '50% 45%',
      credit: 'Glassblowing in Lauscha — Krebs Glas Lauscha · CC BY 3.0',
    },
  },
  {
    id: 'geminids',
    kind: 'charm',
    place: { on: 'tree', t: 0.38, az: 4.9 },
    look: { size: 0.26, constellation: 'gemini', glow: '#bcd4ff' },
    card: {
      kicker: 'A charm full of falling stars',
      title: 'The Geminids',
      deck: 'Every December, the sky sheds the dust of a rock that wanders too close to the Sun.',
      facts: [
        ['Peak', '13 – 14 December'],
        ['Rate', 'Up to ~150 meteors / hour'],
        ['Parent', 'Asteroid 3200 Phaethon'],
      ],
      body: [
        'The Geminids are the richest meteor shower of the year, and among the few born not from a comet but from a rocky asteroid. 3200 Phaethon swings closer to the Sun than Mercury does, and the debris it leaves along its orbit meets the Earth each December.',
        'The grains strike the upper atmosphere at about 35 kilometres per second — slow for a meteor — so Geminids often glide in long, bright, unhurried streaks, all appearing to radiate from a point near the star Castor in Gemini. Under a dark sky on the peak night, more than two a minute can fall.',
      ],
      image: 'images/geminids.jpg',
      focus: '50% 55%',
      credit: 'Geminids over Kitt Peak — KPNO/NOIRLab/NSF/AURA/R. Sparks · CC BY 4.0',
    },
  },
  {
    id: 'earthrise',
    kind: 'gift',
    place: { on: 'ground', r: 5.0, az: 1.6 },
    look: { size: [1.05, 0.78, 0.95], paper: 'navy-stars', ribbon: '#e0bd73' },
    card: {
      kicker: 'A gift beneath the tree',
      title: 'Earthrise',
      deck: 'Christmas Eve, 1968: the first people to leave Earth looked back and watched it rise.',
      facts: [
        ['Date', '24 December 1968'],
        ['Crew', 'Borman, Lovell, Anders'],
        ['Frame', 'AS08-14-2383'],
      ],
      body: [
        'Apollo 8 carried the first humans into orbit around the Moon. On its fourth pass, as the spacecraft rolled, a blue and white Earth appeared above the grey lunar horizon. Bill Anders reached for a camera loaded with colour film and took the photograph that would become one of the most reproduced images ever made.',
        'That evening, in a broadcast followed by one of the largest audiences in history, the crew took turns reading the opening lines of Genesis, and Frank Borman closed with a Christmas blessing for everyone “on the good Earth.” Seen from a quarter of a million miles away, home looked small, fragile, and shared.',
      ],
      image: 'images/earthrise.jpg',
      focus: '50% 50%',
      credit: 'Earthrise, Apollo 8 — NASA / Bill Anders · Public domain',
    },
  },
  {
    id: 'windsor',
    kind: 'gift',
    place: { on: 'ground', r: 5.35, az: 1.12 },
    look: { size: [0.78, 1.0, 0.78], paper: 'ivory-stripes', ribbon: '#8c1426' },
    card: {
      kicker: 'A gift beneath the tree',
      title: 'The Tree at Windsor',
      deck: 'One engraving, published in December 1848, set a fashion that spread around the world.',
      facts: [
        ['Published', 'December 1848'],
        ['Journal', 'Illustrated London News'],
        ['Reprinted', 'Godey’s Lady’s Book, 1850'],
      ],
      body: [
        'Decorated evergreens were long a German custom. Prince Albert brought the tradition of his childhood in Coburg to the English court, and in December 1848 the Illustrated London News printed an engraving of the royal family gathered around a tabletop tree hung with candles, sweets and small gifts.',
        'The picture caught the public imagination. Two years later the American magazine Godey’s Lady’s Book reprinted it — quietly removing the Queen’s tiara and the Prince’s sash so the family looked American. Within a generation, the candlelit tree had become the heart of Christmas in homes across Britain and the United States.',
      ],
      image: 'images/windsor-tree-1848.jpg',
      focus: '50% 30%',
      credit: 'J. L. Williams, The Christmas Tree at Windsor Castle, 1848 · Public domain',
    },
  },
  {
    id: 'stillenacht',
    kind: 'gift',
    place: { on: 'ground', r: 5.3, az: 2.08 },
    look: { size: [0.82, 0.58, 1.12], paper: 'emerald-lattice', ribbon: '#efe1c0' },
    card: {
      kicker: 'A gift beneath the tree',
      title: 'Silent Night',
      deck: 'Written for two voices and a guitar on Christmas Eve 1818, it is now sung in hundreds of languages.',
      facts: [
        ['First sung', '24 December 1818'],
        ['Place', 'Oberndorf bei Salzburg'],
        ['Translations', 'More than 300'],
      ],
      body: [
        'Joseph Mohr, a young assistant priest, had written the six verses of “Stille Nacht” two years earlier. On Christmas Eve 1818 he asked Franz Xaver Gruber, a schoolteacher and organist in the next village, to set them for two solo voices, choir and guitar. They sang it together that night at the church of St Nicholas in Oberndorf.',
        'Travelling families of Tyrolean singers carried the carol across Europe and on to America. It has since been translated into more than three hundred languages and dialects. The manuscript shown here is an early copy in Joseph Mohr’s own hand.',
      ],
      image: 'images/stille-nacht-autograph.jpg',
      focus: '50% 40%',
      credit: 'Autograph of “Stille Nacht” by Joseph Mohr · Public domain',
    },
  },
];
