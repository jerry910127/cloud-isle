import Phaser from 'phaser';
import { CLOTHES, CLOTHES_BY_ID, ClothingDef, Outfit, Slot, SLOTS, rank } from '../data/clothes';
import { state, persist } from './state';
import { playerTexture, PLAYER_W, PLAYER_H } from './textures';
import { Walker } from './walker';
import { el } from './ui';
import * as ui from './ui';

export const owns = (c: ClothingDef) => c.price === 0 || state.clothes.includes(c.id);

/** Region of the 56x76 player sprite that best shows each slot (for slot icons). */
const CROP: Record<Slot, [number, number, number, number]> = {
  hair: [6, 14, 44, 26],
  hat: [4, 10, 48, 26],
  neck: [12, 38, 32, 18],
  body: [10, 42, 36, 32],
  shoes: [14, 66, 28, 12],
  hand: [26, 0, 30, 70],
  skin: [12, 20, 32, 26],
  bg: [0, 0, PLAYER_W, PLAYER_H],
};

export type CardMode = 'wardrobe' | 'shop';

/**
 * Character card: the character on its chosen background with a slot button for every
 * part around it; the right side lists the items for the selected slot.
 * - wardrobe: only clothes you own; clicking wears them.
 * - shop (雲裳服飾店): clothes for sale; owned ones are worn at once, the rest can be
 *   tried on and bought together.
 */
export function characterCard(scene: Phaser.Scene, player: Walker, startSlot: Slot = 'body', mode: CardMode = 'wardrobe'): HTMLElement {
  let draft: Outfit = { ...state.outfit };
  const forSale = (c: ClothingDef) => c.price > 0;
  const listed = (c: ClothingDef) => (mode === 'shop' ? forSale(c) : owns(c));
  // the shop only shows slots that have something to sell
  const slots = SLOTS.filter((s) => mode === 'wardrobe' || CLOTHES.some((c) => c.slot === s.slot && forSale(c)));
  let slot: Slot = slots.some((s) => s.slot === startSlot) ? startSlot : slots[0].slot;
  const urls = new Map<string, string>();
  const url = (outfit: Outfit, scale: number) => {
    const key = playerTexture(scene, outfit, scale);
    let u = urls.get(key);
    if (!u) {
      u = scene.textures.getBase64(key);
      urls.set(key, u);
    }
    return u;
  };

  /** A cropped icon of one slot: the character wearing `outfit`, zoomed to that slot. */
  const slotIcon = (s: Slot, outfit: Outfit, box = 40) => {
    const icon = el('span', 'slot-icon');
    if (s === 'bg') {
      icon.style.background = CLOTHES_BY_ID[outfit.bg]?.css ?? '';
      icon.classList.add('bg');
      return icon;
    }
    // hats would hide the hairstyle
    if (s === 'hair') outfit = { ...outfit, hat: 'hat-none' };
    // balloons and rods would poke into the other slots' icons
    if (s !== 'hand') outfit = { ...outfit, hand: 'hand-none' };
    const [x, y, w, h] = CROP[s];
    const k = box / Math.max(w, h);
    icon.style.backgroundImage = `url(${url(outfit, 3)})`;
    icon.style.backgroundSize = `${PLAYER_W * k}px ${PLAYER_H * k}px`;
    icon.style.backgroundPosition = `${-x * k + (box - w * k) / 2}px ${-y * k + (box - h * k) / 2}px`;
    return icon;
  };

  const root = el('div', 'charcard');

  // ----- left: the card -----
  const card = el('div', 'cc-card');
  const left = el('div', 'cc-slots');
  const right = el('div', 'cc-slots');
  const stage = el('div', 'cc-stage');
  const figure = el('img', 'cc-figure');
  figure.alt = '你的角色';
  stage.append(figure);
  const ring = el('div', 'cc-ring');
  ring.append(left, stage, right);

  const nameRow = el('div', 'cc-name');
  const nameInput = el('input', 'cc-name-input');
  nameInput.maxLength = 10;
  nameInput.value = state.name;
  nameInput.setAttribute('aria-label', '角色名字');
  nameInput.onchange = () => {
    state.name = nameInput.value.trim() || '小郵差';
    nameInput.value = state.name;
    persist();
    ui.setAvatar(scene.textures.getBase64(playerTexture(scene, state.outfit, 2)), state.name);
  };
  nameRow.append(nameInput, el('span', 'cc-rank', rank(state.quests.delivered)));

  const stats = el('div', 'cc-stats');
  const fillStats = () => {
    stats.innerHTML = '';
    const owned = CLOTHES.filter((c) => c.price > 0 && owns(c)).length;
    const total = CLOTHES.filter((c) => c.price > 0).length;
    for (const [k, v] of [
      ['金幣', String(state.coins)],
      ['已送達', `${state.quests.delivered} 封`],
      ['收藏服裝', `${owned}/${total}`],
    ]) {
      const s = el('div', 'cc-stat');
      s.append(el('span', 'cc-stat-v', v), el('span', 'cc-stat-k', k));
      stats.append(s);
    }
  };
  card.append(ring, nameRow, stats);

  // ----- right: items for the selected slot -----
  const side = el('div', 'cc-side');
  const sideHead = el('div', 'cc-side-head');
  const grid = el('div', 'cc-grid');
  const tryBar = el('div', 'cc-try');
  side.append(sideHead, grid, tryBar);
  root.append(card, side);

  const tryingOn = () => SLOTS.map((s) => CLOTHES_BY_ID[draft[s.slot]]).filter((c) => c && !owns(c));

  const render = () => {
    stage.style.background = CLOTHES_BY_ID[draft.bg]?.css ?? '';
    figure.src = url(draft, 3);
    fillStats();

    left.innerHTML = '';
    right.innerHTML = '';
    for (const s of slots) {
      const b = el('button', s.slot === slot ? 'cc-slot on' : 'cc-slot');
      b.type = 'button';
      const item = CLOTHES_BY_ID[draft[s.slot]];
      if (item && !owns(item)) b.classList.add('trying');
      b.title = `${s.label}：${item?.name ?? ''}`;
      b.append(slotIcon(s.slot, draft), el('span', 'cc-slot-label', s.label));
      b.onclick = () => { slot = s.slot; render(); };
      (s.side === 'left' ? left : right).append(b);
    }

    const label = SLOTS.find((s) => s.slot === slot)!.label;
    sideHead.textContent = `${label}　·　${CLOTHES_BY_ID[draft[slot]]?.name ?? ''}`;

    grid.innerHTML = '';
    for (const c of CLOTHES.filter((x) => x.slot === slot && listed(x))) {
      const b = el('button', draft[slot] === c.id ? 'cc-item on' : 'cc-item');
      b.type = 'button';
      const preview = { ...draft, [slot]: c.id };
      b.append(
        slot === 'bg' ? slotIcon('bg', preview, 56) : slotIcon(slot, preview, 56),
        el('span', 'card-name', c.name),
        owns(c)
          ? el('span', 'wear-tag owned', draft[slot] === c.id ? '使用中' : '已擁有')
          : el('span', 'wear-tag price', `${c.price} 金幣`),
      );
      b.onclick = () => {
        draft[slot] = c.id;
        if (owns(c)) {
          state.outfit[slot] = c.id;
          persist();
          player.refreshLook();
          ui.setAvatar(scene.textures.getBase64(playerTexture(scene, state.outfit, 2)), state.name);
        }
        render();
      };
      grid.append(b);
    }

    tryBar.innerHTML = '';
    const trying = tryingOn();
    if (!trying.length) {
      tryBar.append(el('span', 'cc-try-text', mode === 'shop'
        ? '點左邊的欄位切換部位，點右邊的衣服就能試穿，喜歡再買。'
        : '點左邊的欄位切換部位，點右邊的衣服就能換上。想要更多服裝，去雲島廣場的雲裳服飾店逛逛。'));
      return;
    }
    const sum = trying.reduce((a, c) => a + c.price, 0);
    tryBar.append(el('span', 'cc-try-text', `試穿中：${trying.map((c) => c.name).join('、')}`));
    const buy = el('button', 'btn small-solid', state.coins >= sum ? `購買（${sum} 金幣）` : `金幣不夠（${sum}）`);
    buy.disabled = state.coins < sum;
    buy.onclick = () => {
      if (state.coins < sum) return;
      state.coins -= sum;
      for (const c of trying) state.clothes.push(c.id);
      state.outfit = { ...draft };
      persist();
      ui.setCoins(state.coins);
      player.refreshLook();
      ui.setAvatar(scene.textures.getBase64(playerTexture(scene, state.outfit, 2)), state.name);
      ui.toast(`買了${trying.map((c) => c.name).join('、')}！`);
      render();
    };
    const undo = el('button', 'btn small', '不買了');
    undo.onclick = () => {
      for (const s of SLOTS) if (!owns(CLOTHES_BY_ID[draft[s.slot]])) draft[s.slot] = state.outfit[s.slot];
      render();
    };
    tryBar.append(buy, undo);
  };

  render();
  return root;
}
