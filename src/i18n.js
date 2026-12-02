import { ZH } from './content/items.zh.js';

/*
 * Chinese / English switching for every visible string and every card.
 * Language comes from ?lang=zh|en, then a saved choice, then the browser.
 */
const STR = {
  en: {
    'title.word': 'Starfall',
    'title.sub': 'a Christmas tree suspended in a living galaxy',
    'greet.small': 'and to all, a',
    'greet.big': 'Merry Christmas',
    'hint.rotate': 'Swipe an open hand to turn',
    'hint.point': 'Point to explore',
    'hint.select': 'Pinch or hold to open',
    hold: 'Hold for the finale',
    'guide.kicker': 'The language of the tree',
    'guide.swipe.b': 'Swipe', 'guide.swipe.s': 'an open hand left or right to turn the tree. Flick faster to spin it.',
    'guide.point.b': 'Point', 'guide.point.s': 'with your index finger — a small light follows it across the branches.',
    'guide.pinch.b': 'Pinch', 'guide.pinch.s': 'thumb to index, or keep pointing for a moment, to open a glowing ornament or gift.',
    'guide.fist.b': 'Fist', 'guide.fist.s': 'closes a card. While exploring, it gently holds the tree still.',
    'guide.two.b': 'Two open hands', 'guide.two.s': 'apart or together to move closer or step back.',
    'guide.flick.b': 'Flick upward', 'guide.flick.s': 'to wake the star at the summit.',
    'guide.raise.b': 'Raise both hands', 'guide.raise.s': 'high and hold — for the finale.',
    'guide.mouse': 'Mouse & touch: drag to turn · click to open · scroll or pinch to zoom · double-click the star · F for the finale · L for 中文',
    'card.hint': 'Close your hand — or swipe — to return to the tree',
    'card.no': 'No.',
    'st.starting': 'Starting camera',
    'st.perm': 'Waiting for camera permission',
    'st.loading': 'Loading hand tracking',
    'st.show': 'Show your hand to the camera',
    'st.hand': 'Hand tracking',
    'st.two': 'Two hands',
    'st.declined': 'Camera declined — mouse, touch & demo mode',
    'st.nocam': 'No camera — mouse, touch & demo mode',
    'st.off': 'Camera off — mouse, touch & demo mode',
    'st.demo': 'Demonstration — move, touch or show a hand to take over',
    'st.quiet': 'Mouse & touch · demo after a quiet moment',
    'doc.title': 'Starfall — An Interactive Christmas Tree',
  },
  zh: {
    'title.word': '星落',
    'title.sub': '悬浮在流动星河里的一棵圣诞树',
    'greet.small': '愿星光与你同在',
    'greet.big': '圣诞快乐',
    'hint.rotate': '左右挥手 · 旋转圣诞树',
    'hint.point': '食指指向 · 探索装饰',
    'hint.select': '捏合或停留 · 开启盲盒',
    hold: '保持姿势 · 星河即将绽放',
    'guide.kicker': '与圣诞树对话的手势',
    'guide.swipe.b': '左右挥手', 'guide.swipe.s': '张开手掌左右挥动，旋转圣诞树；挥得越快，转得越远。',
    'guide.point.b': '食指指向', 'guide.point.s': '一束金色微光会跟随你的指尖，在枝叶间游走。',
    'guide.pinch.b': '双指捏合', 'guide.pinch.s': '拇指与食指相碰，或保持指向片刻，即可打开发光的装饰与礼物。',
    'guide.fist.b': '握紧拳头', 'guide.fist.s': '关闭内容卡片；浏览时，握拳可让圣诞树缓缓停下。',
    'guide.two.b': '双手张合', 'guide.two.s': '双手分开靠近圣诞树，并拢则退后远观。',
    'guide.flick.b': '向上轻扬', 'guide.flick.s': '手掌向上一扬，唤醒树顶的星星。',
    'guide.raise.b': '双手托举', 'guide.raise.s': '双手高举并保持片刻，星河随之绽放。',
    'guide.mouse': '鼠标与触屏：拖动旋转 · 点击开启 · 滚轮或双指缩放 · 双击星星 · F 键观看终章 · L 切换 English',
    'card.hint': '握拳或挥手，回到圣诞树',
    'card.no': '第',
    'st.starting': '正在启动摄像头',
    'st.perm': '等待摄像头授权',
    'st.loading': '正在加载手势识别',
    'st.show': '请把手放到摄像头前',
    'st.hand': '手势识别中',
    'st.two': '双手识别中',
    'st.declined': '未获摄像头授权 —— 可用鼠标、触屏与演示模式',
    'st.nocam': '未检测到摄像头 —— 可用鼠标、触屏与演示模式',
    'st.off': '摄像头已关闭 —— 可用鼠标、触屏与演示模式',
    'st.demo': '演示模式 —— 移动鼠标、触屏或举起手即可接管',
    'st.quiet': '鼠标与触屏 · 稍后进入演示',
    'doc.title': '星落 —— 一棵可以用手势探索的圣诞树',
  },
};

function initialLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'zh' || q === 'en') return q;
  try { const s = localStorage.getItem('starfall.lang'); if (s === 'zh' || s === 'en') return s; } catch (e) { /* private mode */ }
  return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
}

let lang = initialLang();
const listeners = [];

export const getLang = () => lang;
export const t = (k) => STR[lang][k] ?? STR.en[k] ?? k;
export function onLang(fn) { listeners.push(fn); }

/** Card text for an item in the current language (image settings always from items.js). */
export function cardText(def) {
  const base = def.card;
  if (lang !== 'zh' || !ZH[def.id]) return base;
  return { ...base, ...ZH[def.id] };
}

export function applyLang() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('doc.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  const btn = document.querySelector('[data-act="lang"] span');
  if (btn) btn.textContent = lang === 'zh' ? 'EN' : '中';
}

export function setLang(l) {
  lang = l === 'zh' ? 'zh' : 'en';
  try { localStorage.setItem('starfall.lang', lang); } catch (e) { /* ignore */ }
  applyLang();
  listeners.forEach((f) => f(lang));
}
export const toggleLang = () => setLang(lang === 'zh' ? 'en' : 'zh');
