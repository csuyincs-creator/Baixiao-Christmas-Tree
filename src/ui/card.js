import { cardText, t } from '../i18n.js';
import { filmNow } from '../film/vtime.js';

/*
 * Editorial content card. Filled from the item's `card` data, revealed with a
 * staged entrance (image unveils from its centre line, type rises in sequence).
 */
export class Card {
  constructor(layer) {
    this.layer = layer;
    this.el = layer.querySelector('#card');
    this.img = layer.querySelector('.card__img');
    this.credit = layer.querySelector('.card__credit');
    this.kicker = layer.querySelector('.card__kicker');
    this.title = layer.querySelector('.card__title');
    this.deck = layer.querySelector('.card__deck');
    this.facts = layer.querySelector('.card__facts');
    this.text = layer.querySelector('.card__text');
    this.closeBtn = layer.querySelector('.card__close');
    this.open = false;
    this.onClose = null;
    this.closeBtn.addEventListener('click', (e) => { e.stopPropagation(); this.onClose && this.onClose('button'); });
    layer.addEventListener('click', (e) => { if (e.target === layer && this.open) this.onClose && this.onClose('outside'); });
  }

  /** Preload so the reveal never waits on the network. */
  preload(items) {
    this.aspect = {};
    items.forEach((it) => {
      const i = new Image();
      i.onload = () => { this.aspect[it.def.card.image] = i.naturalWidth / i.naturalHeight; };
      i.src = it.def.card.image;
    });
  }

  /** Re-render text in place (language switched while open). */
  refresh(item) { this.fill(item); }

  fill(item) {
    const c = cardText(item.def);
    const number = item.index + 1;
    this.img.src = c.image;
    const ar = this.aspect?.[c.image] ?? 1.5;
    this.el.classList.toggle('portrait', c.layout ? c.layout === 'portrait' : ar < 1.2);
    this.img.style.objectPosition = c.focus || '50% 50%';
    this.img.alt = c.title;
    this.credit.textContent = c.credit || '';
    this.kicker.textContent = `${t('card.no')} ${String(number).padStart(2, '0')}${t('card.no') === '第' ? ' 件' : ''} · ${c.kicker}`;
    this.title.textContent = c.title;
    this.deck.textContent = c.deck;
    this.facts.innerHTML = '';
    for (const [k, v] of c.facts || []) {
      const row = document.createElement('div');
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      row.append(dt, dd);
      this.facts.append(row);
    }
    this.text.innerHTML = '';
    for (const p of c.body) {
      const el = document.createElement('p'); el.textContent = p;
      this.text.append(el);
    }
  }

  show(item) {
    this.fill(item);
    this.shownAt = filmNow(); this.hiddenAt = null; this.hideDir = null;
    this.layer.classList.remove('leave', 'leave-left', 'leave-right');
    this.layer.setAttribute('aria-hidden', 'false');
    void this.el.offsetWidth; // restart transitions
    this.layer.classList.add('open');
    this.open = true;
  }

  hide(direction) {
    if (!this.open) return Promise.resolve();
    this.open = false;
    this.hiddenAt = filmNow(); this.hideDir = direction || null;
    this.layer.classList.remove('open');
    this.layer.classList.add(direction === 'left' ? 'leave-left' : direction === 'right' ? 'leave-right' : 'leave');
    this.layer.setAttribute('aria-hidden', 'true');
    return new Promise((r) => setTimeout(() => { this.layer.classList.remove('leave', 'leave-left', 'leave-right'); r(); }, 700));
  }

  /** Screen rect of the close button (for gesture hover). */
  closeRect() { return this.closeBtn.getBoundingClientRect(); }
  setCloseHot(v) { this.closeBtn.classList.toggle('hot', v); }
}
