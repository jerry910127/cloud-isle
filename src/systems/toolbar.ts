import Phaser from 'phaser';
import { FURNITURE } from '../data/furniture';
import { state } from './state';
import { Walker } from './walker';
import { el, setAvatar } from './ui';
import * as ui from './ui';
import { questLog, nextHint, MAX_CARRY } from './quests';
import { FURNITURE_BY_ID } from '../data/furniture';
import { characterCard } from './characterCard';
import { playerTexture } from './textures';
import { Slot } from '../data/clothes';
import { DATA_SCENES } from '../data/scenes';

/**
 * Bottom function bar shared by every scene.
 * Public scenes and the home are separate: 地圖 moves between public scenes,
 * 回家 / 出門 moves between the current scene and the home.
 */

export interface ToolbarContext {
  scene: Phaser.Scene;
  player: Walker;
  isHome: boolean;
  /** home only: toggles decoration mode, returns the new state */
  toggleEdit?: () => boolean;
}

/** Public scenes shown on the world map. `scene` undefined = not built yet. */
const BASE_PLACES: { name: string; scene?: string; x: number; y: number }[] = [
  { name: '雲島廣場', scene: 'Plaza', x: 50, y: 52 },
  { name: '浪花碼頭', scene: 'Pier', x: 78, y: 70 },
  { name: '松果森林', x: 24, y: 34 },
  { name: '星星山丘', x: 66, y: 24 },
];

/** Built-in places plus scenes made in the scene editor (a matching name unlocks the pin). */
const PLACES = (() => {
  const places = BASE_PLACES.map((p) => ({ ...p }));
  for (const d of DATA_SCENES) {
    const same = places.find((p) => p.name === d.title || p.scene === d.key);
    if (same) {
      same.scene = d.key;
      if (d.map) Object.assign(same, { x: d.map.x, y: (d.map.y / 100) * 80 });
    } else if (d.map) {
      places.push({ name: d.title, scene: d.key, x: d.map.x, y: (d.map.y / 100) * 80 });
    }
  }
  return places;
})();

const ICONS: Record<string, string> = {
  map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
  emote: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1.8 2 5.2 2 7 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="3"/>',
  bag: '<path d="M5 8.5h14l-1.2 11.5H6.2z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  out: '<path d="M14 4H6v16h8"/><path d="M11 12h10M17 8l4 4-4 4"/>',
  edit: '<path d="m14.5 4.5 5 5-2.5 2.5-5-5z"/><path d="m12 7-8 8v5h5l8-8"/>',
  letter: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 6.5L20.5 7"/>',
  send: '<path d="M4 11.5 20 4l-6.5 16-2.5-6.5z"/><path d="M11 13.5 20 4"/>',
};

const icon = (name: string) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

const EMOTES = ['♥', '♪', '!', '?', '^_^', 'Zzz', '+1', '…'];

let ctx: ToolbarContext | null = null;
let bar: HTMLElement;
let homeBtn: HTMLButtonElement;
let editBtn: HTMLButtonElement;
let mapBtn: HTMLButtonElement;
let emotePop: HTMLElement;

function toolButton(name: string, label: string, onClick: () => void) {
  const b = el('button', 'tool');
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.innerHTML = `${icon(name)}<span class="tool-label"></span>`;
  b.querySelector('.tool-label')!.textContent = label;
  b.onclick = onClick;
  return b;
}

function setTool(b: HTMLButtonElement, name: string, label: string) {
  b.innerHTML = `${icon(name)}<span class="tool-label"></span>`;
  b.querySelector('.tool-label')!.textContent = label;
  b.setAttribute('aria-label', label);
}

export function mountToolbar() {
  if (bar) return;
  bar = el('div', 'toolbar');

  mapBtn = toolButton('map', '地圖', openMap);

  const chat = el('form', 'chat');
  const input = el('input', 'chat-input');
  input.type = 'text';
  input.maxLength = 40;
  input.placeholder = '說點什麼…（Enter 送出）';
  input.setAttribute('aria-label', '聊天訊息');
  const send = el('button', 'chat-send');
  send.type = 'submit';
  send.setAttribute('aria-label', '送出');
  send.innerHTML = icon('send');
  chat.append(input, send);
  chat.onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (text && ctx) ctx.player.say(text);
    input.value = '';
    input.blur();
  };

  const emoteBtn = toolButton('emote', '表情', () => {
    emotePop.hidden = !emotePop.hidden;
  });
  emotePop = el('div', 'emote-pop');
  emotePop.hidden = true;
  for (const e of EMOTES) {
    const b = el('button', 'emote', e);
    b.type = 'button';
    b.onclick = () => {
      ctx?.player.say(e, true, 2500);
      emotePop.hidden = true;
    };
    emotePop.append(b);
  }
  const emoteWrap = el('div', 'emote-wrap');
  emoteWrap.append(emoteBtn, emotePop);

  const bagBtn = toolButton('bag', '背包', openBag);
  const questBtn = toolButton('letter', '任務', openQuests);
  homeBtn = toolButton('home', '回家', toggleHome);
  editBtn = toolButton('edit', '裝修', () => {
    if (!ctx?.toggleEdit) return;
    const on = ctx.toggleEdit();
    editBtn.classList.toggle('on', on);
    setTool(editBtn, 'edit', on ? '完成' : '裝修');
  });
  editBtn.hidden = true;

  bar.append(mapBtn, chat, emoteWrap, bagBtn, questBtn, homeBtn, editBtn);
  document.getElementById('ui')!.append(bar);

  // close the emote popover when clicking elsewhere
  document.addEventListener('pointerdown', (e) => {
    if (!emoteWrap.contains(e.target as Node)) emotePop.hidden = true;
  });
}

/** Called by each scene in create(). */
export function attachToolbar(c: ToolbarContext) {
  mountToolbar();
  ctx = c;
  setAvatar(c.scene.textures.getBase64(playerTexture(c.scene, state.outfit, 2)), state.name, () => openCharacterCard());
  setTool(homeBtn, c.isHome ? 'out' : 'home', c.isHome ? '出門' : '回家');
  editBtn.hidden = !c.isHome;
  editBtn.classList.remove('on');
  setTool(editBtn, 'edit', '裝修');
  c.scene.events.once('shutdown', () => {
    if (ctx === c) ctx = null;
    closeModal();
  });
}

/** True while the player is typing in a DOM field, so game hotkeys stay quiet. */
export function typing() {
  const a = document.activeElement;
  return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement;
}

export function travel(target: string) {
  const c = ctx;
  if (!c) return;
  const s = c.scene;
  if (s.scene.key === target) return;
  if (!s.scene.get(target)) {
    ui.toast('這個地方還沒開放。');
    return;
  }
  closeModal();
  s.input.enabled = false;
  s.cameras.main.fadeOut(250, 31, 59, 77);
  s.cameras.main.once('camerafadeoutcomplete', () => s.scene.start(target, { from: s.scene.key }));
}

function toggleHome() {
  if (!ctx) return;
  travel(ctx.isHome ? state.lastScene : 'Home');
}

// ---------- modals ----------

let modalClose: (() => void) | null = null;

function closeModal() {
  modalClose?.();
}

function openModal(title: string, body: HTMLElement, size?: 'wide') {
  closeModal();
  const backdrop = el('div', 'modal-backdrop');
  const modal = el('div', size === 'wide' ? 'modal wide' : 'modal');
  const head = el('div', 'modal-head');
  const x = el('button', 'icon-btn', '✕');
  x.setAttribute('aria-label', '關閉');
  head.append(el('div', 'modal-title', title), x);
  modal.append(head, body);
  backdrop.append(modal);
  document.getElementById('ui')!.append(backdrop);

  const scene = ctx?.scene;
  if (scene) scene.input.enabled = false;
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
  const close = () => {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    if (scene && scene.sys.isActive()) scene.input.enabled = true;
    modalClose = null;
  };
  x.onclick = close;
  backdrop.onclick = (e) => e.target === backdrop && close();
  document.addEventListener('keydown', onKey);
  modalClose = close;
  return close;
}

/** Character card (dress-up). Also opened by clicking a wardrobe at home. */
export function openWardrobe() {
  openCharacterCard();
}

export function openCharacterCard(slot?: Slot) {
  if (!ctx) return;
  openModal('角色卡', characterCard(ctx.scene, ctx.player, slot), 'wide');
}

/** 雲裳服飾店: the only place to buy clothes. */
export function openClothesShop() {
  if (!ctx) return;
  openModal('雲裳服飾店', characterCard(ctx.scene, ctx.player, 'body', 'shop'), 'wide');
}

function openBag() {
  if (!ctx) return;
  const c = ctx;
  const body = el('div', 'bag');
  body.append(el('div', 'shop-note', c.isHome
    ? '這些家具在背包裡，按「裝修」就能擺進家園。想換衣服，點左上角的頭像打開角色卡。'
    : '這些家具在背包裡，回到家園按「裝修」就能擺。想換衣服，點左上角的頭像打開角色卡。'));
  const grid = el('div', 'shop-grid');
  const items = FURNITURE.filter((d) => (state.inventory[d.id] ?? 0) > 0);
  if (!items.length) grid.append(el('div', 'empty', '背包裡沒有家具。可以去雲島廣場的雲朵家具舖逛逛。'));
  for (const d of items) {
    const card = el('div', 'shop-card');
    const img = el('img');
    img.src = c.scene.textures.getBase64(`${d.id}_0`);
    img.alt = '';
    card.append(img, el('div', 'card-name', d.name), el('div', 'card-sub', `×${state.inventory[d.id]}`));
    grid.append(card);
  }
  body.append(grid);
  openModal('背包', body);
}

function openMap() {
  if (!ctx) return;
  const here = ctx.scene.scene.key;
  const body = el('div', 'world-map');
  body.innerHTML = `
    <svg viewBox="0 0 100 80" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <rect width="100" height="80" fill="#7cc4d8"/>
      <path d="M12 40C10 22 30 12 52 14s40 6 40 26-14 34-40 34S14 58 12 40z" fill="#9ed36a" stroke="#e9f6fa" stroke-width="1.2"/>
      <path d="M18 38c4-10 12-14 18-10s-2 16-10 16-10-2-8-6z" fill="#6cbf5e"/>
      <path d="M60 30l6-10 6 10z" fill="#b9c98a"/>
      <path d="M78 64h14" stroke="#c9a275" stroke-width="2.5"/>
      <ellipse cx="50" cy="54" rx="10" ry="5" fill="#e8dcc0"/>
    </svg>`;
  for (const p of PLACES) {
    const pin = el('button', 'pin');
    pin.type = 'button';
    pin.style.left = `${p.x}%`;
    pin.style.top = `${(p.y / 80) * 100}%`;
    pin.append(el('span', 'pin-dot'), el('span', 'pin-name', p.name));
    if (!p.scene) {
      pin.classList.add('locked');
      pin.append(el('span', 'pin-sub', '即將開放'));
      pin.disabled = true;
    } else if (p.scene === here) {
      pin.classList.add('here');
      pin.append(el('span', 'pin-sub', '你在這裡'));
    } else {
      pin.onclick = () => travel(p.scene!);
    }
    body.append(pin);
  }
  openModal('雲島地圖', body);
}

function openQuests() {
  if (!ctx) return;
  const body = el('div');
  const rows = questLog();
  const list = el('div', 'quest-list');
  if (!rows.length) list.append(el('div', 'empty', nextHint()));
  for (const r of rows) {
    const q = el('div', 'quest');
    const main = el('div', 'quest-main');
    main.append(el('div', 'quest-title', r.title), el('div', 'quest-sub', `把${r.item}送去${r.where}給${r.to}`));
    const reward = el('div', 'quest-reward');
    reward.append(el('span', 'coin-dot'), el('span', '', `${r.coins}`));
    if (r.rewardItem && FURNITURE_BY_ID[r.rewardItem]) reward.append(el('span', '', `＋${FURNITURE_BY_ID[r.rewardItem].name}`));
    q.append(el('div', 'quest-icon', '✉'), main, reward);
    list.append(q);
  }
  body.append(list, el('div', 'quest-stats', `郵包 ${rows.length}/${MAX_CARRY}　·　已送達 ${state.quests.delivered} 封`));
  openModal('郵差任務', body);
}
