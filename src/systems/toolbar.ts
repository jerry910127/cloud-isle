import Phaser from 'phaser';
import { state } from './state';
import { Walker } from './walker';
import { el, setAvatar } from './ui';
import * as ui from './ui';
import { questLog, nextHint, MAX_CARRY } from './quests';
import { FURNITURE_BY_ID } from '../data/furniture';
import { characterCard } from './characterCard';
import { profileCard } from './profile';
import { playerTexture } from './textures';
import { Slot } from '../data/clothes';
import { DATA_SCENES } from '../data/scenes';
import { bgm } from './bgm';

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

/** Public scenes shown on the parchment world map (x, y in % of the 1600x900 fused HD scroll). */
const BASE_PLACES: { name: string; scene?: string; x: number; y: number }[] = [
  { name: '摩爾城堡', scene: 'Plaza', x: 55, y: 22 },
  { name: '神秘湖碼頭', scene: 'Pier', x: 31, y: 71.5 },
  { name: '我的家園', scene: 'Home', x: 52, y: 81 },
  // Missing local SWF asset — kept as upcoming
  { name: '蘑菇洞', x: 38.5, y: 14.5 },
];

/** Built-in places plus scenes made in the scene editor (a matching name unlocks the pin). */
const PLACES = (() => {
  const places = BASE_PLACES.map((p) => ({ ...p }));
  for (const d of DATA_SCENES) {
    const same = places.find((p) => p.name === d.title || p.scene === d.key);
    if (same) {
      same.scene = d.key;
      if (d.map) Object.assign(same, { x: d.map.x, y: d.map.y });
    } else if (d.map) {
      places.push({ name: d.title, scene: d.key, x: d.map.x, y: d.map.y });
    }
  }
  return places;
})();

/** Colorful hand-crafted storybook icons for the floating bottom dock. */
const ICONS: Record<string, string> = {
  map:
    '<path d="M5 6.5c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2v11c0 1.1-.9 2-2 2H7c-1.1 0-2-.9-2-2z" fill="#f5dfb0" stroke="#6b3f17" stroke-width="1.7"/>' +
    '<path d="M8 9.5c2-1.2 4 1.2 6 0M8 14c1.8-.8 3.6.8 5.2-.2" fill="none" stroke="#8a5a2b" stroke-width="1.5" stroke-linecap="round"/>' +
    '<circle cx="15.2" cy="14" r="1.6" fill="#d9534f"/>' +
    '<path d="M4 6.5h16" stroke="#c9934c" stroke-width="2.2" stroke-linecap="round"/>',
  emote:
    '<circle cx="12" cy="12" r="9" fill="#ffe169" stroke="#8a5118" stroke-width="1.7"/>' +
    '<circle cx="8.8" cy="10.2" r="1.3" fill="#4a2b10"/><circle cx="15.2" cy="10.2" r="1.3" fill="#4a2b10"/>' +
    '<circle cx="6.8" cy="12.8" r="1.4" fill="#f5988a" opacity="0.8"/><circle cx="17.2" cy="12.8" r="1.4" fill="#f5988a" opacity="0.8"/>' +
    '<path d="M8.8 14.4c1.5 1.8 4.9 1.8 6.4 0" fill="none" stroke="#4a2b10" stroke-width="1.7" stroke-linecap="round"/>',
  phrase:
    '<path d="M4 11.2C4 7.2 7.6 4.5 12 4.5s8 2.7 8 6.7c0 3.9-3.6 6.7-8 6.7-1.1 0-2.2-.2-3.2-.5L5.2 19.5l1-3.1C4.8 15.1 4 13.3 4 11.2z" fill="#f27d52" stroke="#7a3214" stroke-width="1.6" stroke-linejoin="round"/>' +
    '<circle cx="8.8" cy="11.2" r="1.2" fill="#fffaf0"/><circle cx="12" cy="11.2" r="1.2" fill="#fffaf0"/><circle cx="15.2" cy="11.2" r="1.2" fill="#fffaf0"/>',
  bag:
    '<rect x="4" y="9" width="16" height="10.5" rx="2.5" fill="#b86b32" stroke="#5e3010" stroke-width="1.7"/>' +
    '<path d="M4 11c0-3 3.2-5 8-5s8 2 8 5v1.2H4z" fill="#d4843e" stroke="#5e3010" stroke-width="1.7"/>' +
    '<rect x="10" y="10.5" width="4" height="4" rx="1" fill="#ffd966" stroke="#6b3f14" stroke-width="1.4"/>',
  letter:
    '<rect x="3.5" y="6" width="17" height="12.5" rx="2.2" fill="#fff6e0" stroke="#7a481c" stroke-width="1.7"/>' +
    '<path d="M4.2 7.2 12 13.2l7.8-6" fill="none" stroke="#b5783a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="12" cy="13.2" r="2.1" fill="#e0533c"/>',
  card:
    '<rect x="5" y="4" width="14" height="16.5" rx="2.4" fill="#fff8e8" stroke="#6b3f17" stroke-width="1.7"/>' +
    '<circle cx="12" cy="9.8" r="2.6" fill="#f4b952" stroke="#7a481c" stroke-width="1.3"/>' +
    '<path d="M8.2 16.5c.7-2 2.2-3 3.8-3s3.1 1 3.8 3" fill="#6bb5d4" stroke="#366c85" stroke-width="1.3" stroke-linecap="round"/>',
  home:
    '<path d="M5.5 11.5V19.5h13V11.5" fill="#fff4d8" stroke="#6b3f17" stroke-width="1.7" stroke-linejoin="round"/>' +
    '<path d="M3.5 12 12 4.5 20.5 12z" fill="#e56242" stroke="#6b3f17" stroke-width="1.7" stroke-linejoin="round"/>' +
    '<rect x="10" y="14" width="4" height="5.5" rx="1" fill="#8f5529" stroke="#5e3010" stroke-width="1.3"/>',
  out:
    '<rect x="4.5" y="4.5" width="9.5" height="15" rx="1.8" fill="#d99a54" stroke="#6b3f17" stroke-width="1.7"/>' +
    '<path d="M11 12h9M16.5 8.5 20 12l-3.5 3.5" fill="none" stroke="#2f7e9c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  edit:
    '<path d="m14.5 4.8 4.7 4.7-9.2 9.2H5.3V14z" fill="#f4c152" stroke="#6b3f17" stroke-width="1.7" stroke-linejoin="round"/>' +
    '<path d="m12.8 6.5 4.7 4.7" stroke="#e05c3e" stroke-width="2"/>',
  music:
    '<path d="M9.5 16.5V6.8l9-2.2v9.6" fill="none" stroke="#4a2b10" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M9.5 10l9-2.2" fill="none" stroke="#4a2b10" stroke-width="1.8" stroke-linecap="round"/>' +
    '<ellipse cx="7.4" cy="17.2" rx="3" ry="2.2" transform="rotate(-15 7.4 17.2)" fill="#4cb5c9" stroke="#4a2b10" stroke-width="1.6"/>' +
    '<ellipse cx="16.4" cy="14.8" rx="3" ry="2.2" transform="rotate(-15 16.4 14.8)" fill="#f2994a" stroke="#4a2b10" stroke-width="1.6"/>',
  musicOff:
    '<path d="M9.5 16.5V6.8l9-2.2v9.6" fill="none" stroke="#8f7a64" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<ellipse cx="7.4" cy="17.2" rx="3" ry="2.2" transform="rotate(-15 7.4 17.2)" fill="#cfc2b0" stroke="#8f7a64" stroke-width="1.6"/>' +
    '<ellipse cx="16.4" cy="14.8" rx="3" ry="2.2" transform="rotate(-15 16.4 14.8)" fill="#cfc2b0" stroke="#8f7a64" stroke-width="1.6"/>' +
    '<path d="M4.5 5 19.5 19" fill="none" stroke="#d64f3a" stroke-width="2.4" stroke-linecap="round"/>',
  send:
    '<path d="M17.5 6.5v5a2.5 2.5 0 0 1-2.5 2.5H7.5M10.5 10.8 7 14l3.5 3.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
};

const icon = (name: string) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${ICONS[name]}</svg>`;

const EMOTES = ['♥', '♪', '!', '?', '^_^', 'Zzz', '+1', '…'];
const QUICK_PHRASES = [
  '你好呀！',
  '一起去逛逛吧～',
  '這裡的風景好漂亮！',
  '走，去碼頭釣魚囉！',
  '歡迎來我家坐坐～',
  '謝謝你！',
];

let ctx: ToolbarContext | null = null;
let bar: HTMLElement;
let homeBtn: HTMLButtonElement;
let editBtn: HTMLButtonElement;
let mapBtn: HTMLButtonElement;
let musicBtn: HTMLButtonElement;
let emotePop: HTMLElement;
let phrasePop: HTMLElement;
let logPop: HTMLElement;
let audioPop: HTMLElement;
const chatHistory: string[] = [];

function toolButton(name: string, label: string, onClick: () => void, extraClass = '') {
  const b = el('button', extraClass ? `tool ${extraClass}` : 'tool');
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

function closePopovers(except?: HTMLElement) {
  for (const pop of [emotePop, phrasePop, logPop, audioPop]) {
    if (pop && pop !== except) pop.hidden = true;
  }
}

function recordChat(text: string) {
  chatHistory.push(text);
  if (chatHistory.length > 12) chatHistory.shift();
  renderChatLog();
}

function renderChatLog() {
  if (!logPop) return;
  logPop.innerHTML = '';
  const head = el('div', 'chat-log-head', '最近對話');
  logPop.append(head);
  if (!chatHistory.length) {
    logPop.append(el('div', 'chat-log-empty', '還沒有說過話，在下方打字試試吧～'));
    return;
  }
  const list = el('div', 'chat-log-list');
  for (const line of chatHistory) {
    list.append(el('div', 'chat-log-item', `${state.name}：${line}`));
  }
  logPop.append(list);
}

export function mountToolbar() {
  if (bar) return;
  bar = el('div', 'toolbar');
  const tray = el('div', 'toolbar-tray');

  // Left: Rolled parchment map medallion
  mapBtn = toolButton('map', '莊園地圖', () => {
    closePopovers();
    openMap();
  }, 'tool-map');

  // Chat input + mini history ear tab perched on top
  const chatWrap = el('div', 'chat-wrap');
  const logTab = el('button', 'chat-log-tab');
  logTab.type = 'button';
  logTab.setAttribute('aria-label', '對話紀錄');
  logTab.innerHTML = '<svg viewBox="0 0 16 10" width="12" height="8" aria-hidden="true"><path d="M3 8 8 2.5 13 8z" fill="#7a4214"/></svg>';
  logPop = el('div', 'chat-log-pop');
  logPop.hidden = true;
  renderChatLog();
  logTab.onclick = () => {
    const next = !logPop.hidden;
    closePopovers(logPop);
    logPop.hidden = next;
    if (!logPop.hidden) renderChatLog();
  };

  const chat = el('form', 'chat');
  const input = el('input', 'chat-input');
  input.type = 'text';
  input.maxLength = 40;
  input.placeholder = '說點什麼…';
  input.setAttribute('aria-label', '聊天訊息');
  const send = el('button', 'chat-send');
  send.type = 'submit';
  send.setAttribute('aria-label', '送出');
  send.innerHTML = icon('send');
  chat.append(input, send);
  chat.onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (text && ctx) {
      ctx.player.say(text);
      recordChat(text);
    }
    input.value = '';
    input.blur();
  };
  chatWrap.append(logTab, logPop, chat);

  // Emotes medallion + popover
  const emoteBtn = toolButton('emote', '表情', () => {
    const next = !emotePop.hidden;
    closePopovers(emotePop);
    emotePop.hidden = next;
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
  const emoteWrap = el('div', 'pop-wrap');
  emoteWrap.append(emoteBtn, emotePop);

  // Quick phrases medallion + popover
  const phraseBtn = toolButton('phrase', '快捷語', () => {
    const next = !phrasePop.hidden;
    closePopovers(phrasePop);
    phrasePop.hidden = next;
  });
  phrasePop = el('div', 'phrase-pop');
  phrasePop.hidden = true;
  for (const line of QUICK_PHRASES) {
    const b = el('button', 'phrase-btn', line);
    b.type = 'button';
    b.onclick = () => {
      if (ctx) {
        ctx.player.say(line);
        recordChat(line);
      }
      phrasePop.hidden = true;
    };
    phrasePop.append(b);
  }
  const phraseWrap = el('div', 'pop-wrap');
  phraseWrap.append(phraseBtn, phrasePop);

  const bagBtn = toolButton('bag', '百寶箱', () => {
    closePopovers();
    openCharacterCard(undefined, '背包');
  });
  const questBtn = toolButton('letter', '郵差任務', () => {
    closePopovers();
    openQuests();
  });
  const cardBtn = toolButton('card', '角色卡', () => {
    closePopovers();
    openProfile();
  });
  homeBtn = toolButton('home', '我的家園', () => {
    closePopovers();
    toggleHome();
  });
  editBtn = toolButton('edit', '裝修', () => {
    if (!ctx?.toggleEdit) return;
    closePopovers();
    const on = ctx.toggleEdit();
    editBtn.classList.toggle('on', on);
    setTool(editBtn, 'edit', on ? '完成' : '裝修');
  });
  editBtn.hidden = true;

  // Music medallion + compact volume popover
  musicBtn = toolButton('music', '背景音樂', () => {
    const next = !audioPop.hidden;
    closePopovers(audioPop);
    audioPop.hidden = next;
    if (!audioPop.hidden) syncAudioUI();
  });
  audioPop = el('div', 'audio-pop');
  audioPop.hidden = true;

  const audioTrack = el('div', 'audio-track');
  const audioStatus = el('span', 'audio-status');
  const audioHead = el('div', 'audio-head');
  audioHead.append(audioTrack, audioStatus);

  const muteBtn = el('button', 'audio-mute-btn');
  muteBtn.type = 'button';
  muteBtn.onclick = () => bgm.toggleMute();

  const volRange = el('input', 'audio-range');
  volRange.type = 'range';
  volRange.min = '0';
  volRange.max = '100';
  volRange.step = '1';
  volRange.setAttribute('aria-label', '音樂音量');
  volRange.oninput = () => bgm.setVolume(Number(volRange.value) / 100);

  const volPct = el('span', 'audio-pct');
  const volRow = el('div', 'audio-row');
  volRow.append(muteBtn, volRange, volPct);

  const fxBtn = el('button', 'audio-fx-btn');
  fxBtn.type = 'button';
  fxBtn.onclick = () => bgm.setFxEnabled(!bgm.isFxEnabled());

  audioPop.append(audioHead, volRow, fxBtn);
  const audioWrap = el('div', 'pop-wrap');
  audioWrap.append(musicBtn, audioPop);

  const syncAudioUI = () => {
    const muted = bgm.isMuted();
    const pct = Math.round(bgm.getVolume() * 100);
    const blocked = bgm.isAutoplayBlocked();
    setTool(musicBtn, muted ? 'musicOff' : 'music', muted ? '音樂（已靜音）' : '背景音樂');
    musicBtn.classList.toggle('muted', muted);
    audioTrack.textContent = `♪ ${bgm.currentTrackName()}`;
    audioStatus.textContent = muted ? '已靜音' : blocked ? '點畫面播放' : '播放中';
    audioStatus.classList.toggle('muted', muted);
    muteBtn.textContent = muted ? '開啟' : '靜音';
    muteBtn.classList.toggle('off', muted);
    volRange.value = String(muted ? 0 : pct);
    volPct.textContent = `${muted ? 0 : pct}%`;
    const fxOn = bgm.isFxEnabled();
    fxBtn.textContent = `環境音效（鳥鳴／水聲）：${fxOn ? '開' : '關'}`;
    fxBtn.classList.toggle('on', fxOn && !muted);
  };
  bgm.onChange(syncAudioUI);
  syncAudioUI();

  const actions = el('div', 'toolbar-actions');
  actions.append(emoteWrap, phraseWrap, bagBtn, questBtn, cardBtn, homeBtn, editBtn, audioWrap);

  tray.append(mapBtn, chatWrap, actions);
  bar.append(tray);
  document.getElementById('ui')!.append(bar);

  // close popovers when clicking elsewhere
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Node;
    if (!emoteWrap.contains(t)) emotePop.hidden = true;
    if (!phraseWrap.contains(t)) phrasePop.hidden = true;
    if (!chatWrap.contains(t)) logPop.hidden = true;
    if (!audioWrap.contains(t)) audioPop.hidden = true;
  });
}

/** Called by each scene in create(). */
export function attachToolbar(c: ToolbarContext) {
  mountToolbar();
  ctx = c;
  bgm.playForScene(c.scene.scene.key);
  setAvatar(c.scene.textures.getBase64(playerTexture(c.scene, state.outfit, 2)), state.name, () => openProfile());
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

function openModal(title: string, body: HTMLElement, size?: 'wide' | 'narrow') {
  closeModal();
  const backdrop = el('div', 'modal-backdrop');
  const modal = el('div', size ? `modal ${size}` : 'modal');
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

/** 角色卡 (個人資料小卡): opened from the top-left avatar and the toolbar. */
export function openProfile() {
  if (!ctx) return;
  openModal('角色卡', profileCard(ctx.scene, () => openCharacterCard(undefined, '背包')), 'narrow');
}

export function openCharacterCard(slot?: Slot, title = '角色卡') {
  if (!ctx) return;
  openModal(title, characterCard(ctx.scene, ctx.player, slot), 'wide');
}

/** 雲裳服飾店: the only place to buy clothes. */
export function openClothesShop() {
  if (!ctx) return;
  openModal('雲裳服飾店', characterCard(ctx.scene, ctx.player, 'body', 'shop'), 'wide');
}

function openMap() {
  if (!ctx) return;
  closeModal();
  const here = ctx.scene.scene.key;
  const scene = ctx.scene;

  const backdrop = el('div', 'modal-backdrop map-backdrop');
  const scroll = el('div', 'scroll-map');

  const img = el('img', 'scroll-map-img');
  img.src = `${import.meta.env.BASE_URL}ui/world-map.webp?v=4`;
  img.alt = '摩爾莊園地圖';
  img.draggable = false;
  scroll.append(img);

  // Hand-drawn X close button in the top-right corner of the parchment
  const closeBtn = el('button', 'scroll-map-close');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '關閉地圖');
  closeBtn.innerHTML =
    '<svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">' +
    '<path d="M7 7 Q18 17 29 29 M29 7 Q19 18 7 29" fill="none" stroke="#4a3016" stroke-width="5.2" stroke-linecap="round"/>' +
    '</svg>';
  scroll.append(closeBtn);

  for (const p of PLACES) {
    const pin = el('button', 'pin scroll-pin');
    pin.type = 'button';
    pin.style.left = `${p.x}%`;
    pin.style.top = `${p.y}%`;
    pin.setAttribute('aria-label', p.name);

    const isHere = p.scene === here || (p.scene === 'Home' && here === 'House');
    if (isHere) {
      const marker = el('span', 'here-pin');
      marker.innerHTML =
        '<svg viewBox="0 0 24 28" width="20" height="24" aria-hidden="true">' +
        '<path d="M12 2C6.8 2 3 6 3 11c0 6.5 9 15 9 15s9-8.5 9-15c0-5-3.8-9-9-9z" fill="#e85d3f" stroke="#ffffff" stroke-width="2.2"/>' +
        '<circle cx="12" cy="10.5" r="3.2" fill="#ffffff"/>' +
        '</svg>';
      pin.append(marker);
    }

    pin.append(el('span', 'pin-name', p.name));
    if (!p.scene) {
      pin.classList.add('locked');
      pin.append(el('span', 'pin-sub', '即將開放'));
      pin.disabled = true;
    } else if (isHere) {
      pin.classList.add('here');
      pin.append(el('span', 'pin-sub', '你在這裡'));
    } else {
      pin.onclick = () => travel(p.scene!);
    }
    scroll.append(pin);
  }

  backdrop.append(scroll);
  document.getElementById('ui')!.append(backdrop);

  scene.input.enabled = false;
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
  const close = () => {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    if (scene.sys.isActive()) scene.input.enabled = true;
    modalClose = null;
  };
  closeBtn.onclick = close;
  backdrop.onclick = (e) => e.target === backdrop && close();
  document.addEventListener('keydown', onKey);
  modalClose = close;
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
