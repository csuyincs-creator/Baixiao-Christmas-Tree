# Starfall — 一棵可交互的圣诞树

[English](README.md) · [简体中文](README.zh-CN.md)

一棵悬浮在活的星系里的、电影感的、手势控制的圣诞树。
挥手让它转动，用手指点亮发光的挂饰和礼物，捏合打开它们，
发现藏在里面的故事。

![在浏览器中运行的 Starfall 实机截图](docs/hero.jpg)

## 原始设计提示词

这个项目始于一份文字 brief 和一张概念图，两者都保留在 [`reference/`](reference/)：

- [`reference/PROMPT.md`](reference/PROMPT.md) —— 原始 brief，逐字保留
- [`reference/concept.webp`](reference/concept.webp) —— 作为视觉参考的概念图

## 运行

```bash
npm install
npm run dev
```

在 Chrome、Edge 或 Safari 打开 **http://127.0.0.1:5291**，并允许摄像头。
所有资源（手部追踪模型、WASM 运行时、字体、图片）都在本地提供，可离线运行。

用于装置展示时，构建一份静态副本，用任意 Web 服务器托管 `dist/` 目录
（摄像头权限需要 `localhost` 或 HTTPS）：

```bash
npm run build && npm run preview
```

按 **Enter**（或角落按钮）进入全屏。

## 手势

| 手势 | 作用 |
| --- | --- |
| **张开手**左右挥动 | 转动圣诞树。挥得越快转得越远，然后滑行着停下。手回摆的动作会被忽略。 |
| **食指指向** | 一束金色小光跟随指尖。指向发光的球体、挂饰和礼物时，它们会亮起并低语一句提示。 |
| **捏合**（拇指与食指）——或持续指向约 1.5 秒 | 打开正指向的挂饰。 |
| **握拳** | 关闭已打开的卡片。探索状态下，让树保持静止。 |
| **卡片打开时挥动** | 把卡片甩走。 |
| **双手张开**相离 / 相合 | 靠近 / 后退。靠近时上下指向可以平移视角。 |
| **张开手掌向上轻挑** | 唤醒树顶的星星。 |
| **双手高举**并保持 | 触发终章。 |

防止误触的机制：对每个追踪点做 One-Euro 滤波、带迟滞的 3D 手指伸展评分、
姿态去抖、捏合时把光标冻结在捏合前的位置、星星与终章的冷却时间、
挥手回摆抑制，以及考虑遮挡的拾取（树冠后的挂饰无法被选中）。

**鼠标与触控：** 拖拽转动，点击打开，滚轮或双指缩放，双击星星。
**按键：** `F` 终章 · `S` 星星 · `H` 手势指南 · `V` 摄像头预览 · `D` 演示 · `L` 中文 / English · `Esc` 关闭 · `←/→` 微调。

**语言：** 所有界面文案、手势指南、悬停提示和全部十张卡片都有中英两版。
用 中 / EN 按钮、`L` 键，或 `?lang=zh` / `?lang=en` 切换；选择会被记住。
中文卡片文案在 [`src/content/items.zh.js`](src/content/items.zh.js)。

没有摄像头（或安静一分钟后），Starfall 会运行**演示模式**：它自己转动圣诞树，
用一个幽灵光标寻找挂饰、打开它们，并时不时播放终章。
任何触摸、鼠标移动或手部动作都会接管。

## URL 参数

| 参数 | 作用 |
| --- | --- |
| `?q=high` / `medium` / `low` | 强制画质档位（否则根据 GPU 自动选择）。 |
| `?skipintro` | 跳过开场。 |
| `?nocam` | 不请求摄像头（仅鼠标 / 演示）。 |
| `?debug` | 暴露 `window.starfall` 用于测试（见下）。 |

## 影片

一段 44 秒的展示片由本项目产出（1920×1080、60 fps、−14 LUFS、中文旁白，
烧录中英字幕）。成片、无头截帧管线和音频渲染**不包含**在本仓库中。

仓库包含的是应用内的确定性渲染器（`src/film/`，用 `?film` 打开）以及它引用的
旁白脚本（`film/lines.json`）。渲染器驱动一个虚拟时钟，把脚本化的参数化手部数据
送给**真实的**手势识别器，所以画面上的每一次旋转、选择、卡片和终章，都是由
右上角面板里显示的手势触发的。分镜、镜头关键帧和手部轨迹都在 `src/film/director.js`。

## 修改发现内容

所有交互内容都在 [`src/content/items.js`](src/content/items.js)。每一项是树上一个
（或树下的）挂饰，以及它的卡片：

```js
{
  id: 'cluster',
  kind: 'orb',                                   // 'orb' | 'gift' | 'charm'
  place: { on: 'tree', t: 0.57, az: 0.15 },     // 树上的高度 0–1，角度用弧度
  look: { interior: 'nebula', size: 0.3, tint: '#ff5a7a', glow: '#ff8fa8' },
  card: {
    kicker: 'A nebula sealed in glass',          // 同时也是悬停时显示的提示
    title: 'The Christmas Tree Cluster',
    deck: 'One-line stand-first…',
    facts: [['Catalogue', 'NGC 2264'], …],
    body: ['Paragraph…', 'Paragraph…'],
    image: 'images/christmas-tree-cluster.jpg',  // 文件放在 /public/images
    focus: '50% 30%',                            // 用于裁剪的 CSS object-position
    credit: 'ESO · CC BY 4.0',
  },
}
```

- **orb** —— `look.interior`：`nebula`、`aurora`、`snow` 或 `silver`；会碎成闪光的碎片。
- **gift** —— `look.size: [w, h, d]`，`paper`：`navy-stars`、`ivory-stripes`、`velvet`、`emerald-lattice`，以及 `ribbon` 颜色。
  用 `place: { on: 'ground', r, az }` 把它放到树下（`az ≈ 1.57` 面向观众）。
- **charm** —— `look.constellation`：`bethlehem` 或 `gemini`；会爆开成对应的星座。

卡片会自动选择版式：宽图放在文字上方，长图（绘画、竖幅照片）独占一栏。
可以用 `card.layout: 'portrait' | 'landscape'` 覆盖。

## 项目地图

```
src/
  main.js               渲染器、状态机（intro → explore → reveal → card → closing、终章）、
                        拾取、输入仲裁（手 / 鼠标 / 触控 / 演示）、相机
  scene/tree.js         程序化冷杉：轮生枝条、针叶、约 250 万真实针叶三角面、
                        烘焙的彩灯辉光、着色器里的风与旋转滞后
  scene/decorations.js  彩灯、球饰（7 种材质）、星形挂饰、冰凌、串珠花环；
                        挂绳是摆锤，树被转动时会摆动
  scene/interactives.js 球体 / 礼物 / 挂饰，以及它们的揭示编排
  scene/star.js         多面树顶星、光晕、光柱、冲击波
  scene/environment.js  星云天空、旋涡星系、闪粉地面、薄雾、反射环境
  scene/particles.js    星尘旋涡、浮尘、雪、流星、爆发系统
  fx/post.js            MSAA HDR → 泛光 → 电影调色（景深模糊、暗角、颗粒）→ ACES
  gesture/              MediaPipe 追踪器、识别器、用于测试的合成手
  ui/                   光标叠层、编辑式卡片
```

## 无摄像头测试

加 `?debug` 后，可以在浏览器控制台里用合成手驱动整条管线：

```js
const s = starfall.screenOf('earthrise');
await starfall.sim.play([
  { hands: [{ pose: 'point', x: .3, y: .3 }], ms: 300 },
  { hands: [{ pose: 'point', x: s.x / innerWidth, y: s.y / innerHeight }], ms: 500 },
  { hands: [{ pose: 'pinch', x: s.x / innerWidth, y: s.y / innerHeight }], ms: 200, lerp: false },
]);
starfall.app.state;   // 'reveal'
```

姿态：`open`、`point`、`pinch`、`fist`；传入两只手可以缩放或触发终章。

## 图片版权

| 卡片 | 图片 | 许可 |
| --- | --- | --- |
| The Christmas Tree Cluster | ESO — NGC 2264 and the Christmas Tree cluster | CC BY 4.0 |
| Northern Lights | Ximonic (Simo Räsänen) — Aurora above Storfjorden and the Lyngen Alps | CC BY-SA 3.0 |
| The Star of Bethlehem | Giotto di Bondone — Adoration of the Magi, Scrovegni Chapel | 公有领域 |
| Snow Crystals | Wilson A. Bentley — snow crystal photomicrographs | 公有领域 |
| The Christmas Truce | Frederic Villiers — the Christmas Truce | 公有领域 |
| The Glassblowers of Lauscha | Krebs Glas Lauscha — Blowing glass ornament | CC BY 3.0 |
| The Geminids | KPNO/NOIRLab/NSF/AURA/R. Sparks — Geminids over Kitt Peak | CC BY 4.0 |
| Earthrise | NASA / Bill Anders — AS08-14-2383 | 公有领域 |
| The Tree at Windsor | J. L. Williams — The Christmas Tree at Windsor Castle (1848) | 公有领域 |
| Silent Night | Autograph of “Stille Nacht” by Joseph Mohr | 公有领域 |

全部来自 Wikimedia Commons；来源 URL 见 [`public/images/CREDITS.json`](public/images/CREDITS.json)。
手部追踪：[MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)（Apache 2.0）。

## 许可证

[GNU Affero General Public License v3.0](LICENSE)。
