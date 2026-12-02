import Phaser from 'phaser';

/** Thin DOM overlay for HUD, panels and toasts (crisp CJK text, easy layout). */

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

let mounted = false;
export function mount() {
  if (mounted) return;
  mounted = true;
  const root = $('#ui');
  root.innerHTML = '';

  const tl = el('div', 'hud hud-tl');
  const avatar = el('button', 'avatar');
  avatar.type = 'button';
  avatar.setAttribute('aria-label', '打開角色卡');
  avatar.append(el('img', 'avatar-img'), el('span', 'avatar-name'));
  avatar.onclick = () => onAvatar?.();
  tl.append(avatar, el('div', 'loc'));
  const tr = el('div', 'hud hud-tr');
  const coins = el('div', 'coins');
  coins.append(el('span', 'coin-dot'), el('span', 'coin-val', '0'));
  tr.append(coins);

  const panel = el('div', 'panel');
  panel.hidden = true;
  panel.append(el('div', 'panel-head'), el('div', 'panel-items'));

  const bar = el('div', 'action-bar');
  bar.hidden = true;

  root.append(tl, tr, panel, bar, el('div', 'toasts'));
}

let onAvatar: (() => void) | undefined;
/** Top-left avatar chip that opens the character card. */
export function setAvatar(src: string, name: string, onClick?: () => void) {
  $<HTMLImageElement>('.avatar-img').src = src;
  $('.avatar-name').textContent = name;
  if (onClick) onAvatar = onClick;
}

export function setLocation(name: string) {
  $('.loc').textContent = name;
}

export function setCoins(n: number) {
  $('.coin-val').textContent = String(n);
}

export interface InvItem {
  id: string;
  name: string;
  count: number;
  img: string;
}

export function showInventory(items: InvItem[], onPick: (id: string) => void, picked?: string) {
  const panel = $('.panel');
  panel.hidden = false;
  $('.panel-head').textContent = '點選家具放進房間　R 旋轉　Esc 或右鍵取消';
  const list = $('.panel-items');
  list.innerHTML = '';
  if (!items.length) {
    list.append(el('div', 'empty', '背包裡沒有家具了。點房間裡的家具可以移動、旋轉或收起；想要更多家具，可以去雲島廣場的雲朵家具舖。'));
    return;
  }
  for (const it of items) {
    const card = el('button', 'card');
    if (it.id === picked) card.classList.add('picked');
    const img = el('img');
    img.src = it.img;
    img.alt = '';
    card.append(img, el('span', 'card-name', it.name), el('span', 'card-count', `×${it.count}`));
    card.onclick = () => onPick(it.id);
    list.append(card);
  }
}

export function hideInventory() {
  $('.panel').hidden = true;
}

export interface Action {
  label: string;
  onClick: () => void;
  danger?: boolean;
}

export function showActionBar(x: number, y: number, actions: Action[]) {
  const bar = $('.action-bar');
  bar.innerHTML = '';
  for (const a of actions) {
    const b = el('button', a.danger ? 'btn small danger' : 'btn small', a.label);
    b.onclick = (e) => {
      e.stopPropagation();
      a.onClick();
    };
    bar.append(b);
  }
  bar.hidden = false;
  bar.style.left = `${x}px`;
  bar.style.top = `${y}px`;
}

export function hideActionBar() {
  $('.action-bar').hidden = true;
}

export function toast(msg: string, ms = 2200) {
  const t = el('div', 'toast', msg);
  $('.toasts').append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

export function worldToScreen(scene: Phaser.Scene, x: number, y: number) {
  const r = scene.game.canvas.getBoundingClientRect();
  return {
    x: r.left + (x * r.width) / scene.scale.width,
    y: r.top + (y * r.height) / scene.scale.height,
  };
}
