import Phaser from 'phaser';
import { CLOTHES, CLOTHES_BY_ID, ClothingDef, Outfit, Slot, SLOTS, rank } from '../data/clothes';
import { state, persist } from './state';
import { playerTexture, PLAYER_W, PLAYER_H } from './textures';
import { Walker } from './walker';
import { el } from './ui';
import * as ui from './ui';
import { bagPanel } from './bag';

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

/** Category tabs above the item grid; each holds the parts shown as tabs down its side. */
const GROUPS: { label: string; slots: Slot[] }[] = [
  { label: '服飾', slots: ['hair', 'hat', 'neck', 'body', 'shoes'] },
  { label: '造型', slots: ['hand', 'bg', 'skin'] },
];

/**
 * Character card: the character on its chosen background with the current outfit written
 * out beside it; the right side has a tab per part and lists that part's items.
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
  const stage = el('div', 'cc-stage');
  const figure = el('img', 'cc-figure');
  figure.alt = '你的角色';
  stage.append(figure);
  // what you're wearing, written out next to the character
  const current = el('div', 'cc-current');
  const top = el('div', 'cc-top');
  top.append(stage, current);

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
  card.append(nameRow, top, stats);

  // ----- right: items for the selected slot -----
  // category tabs on top, item grid with part tabs down its right edge, item info below
  const side = el('div', 'cc-side');
  const groupTabs = el('div', 'cc-groups');
  const shelf = el('div', 'cc-shelf');
  const grid = el('div', 'cc-grid');
  const tabs = el('div', 'cc-vtabs');
  shelf.append(grid, tabs);
  const sideHead = el('div', 'cc-side-head');
  const tryBar = el('div', 'cc-try');
  side.append(groupTabs, shelf, sideHead, tryBar);
  const groups = GROUPS
    .map((g) => ({ ...g, slots: g.slots.filter((x) => slots.some((s) => s.slot === x)) }))
    .filter((g) => g.slots.length);
  // the backpack (wardrobe mode) shows the three-category bag instead of the part shelf
  const wearNow = (c: ClothingDef) => {
    draft[c.slot] = c.id;
    state.outfit[c.slot] = c.id;
    persist();
    player.refreshLook();
    ui.setAvatar(scene.textures.getBase64(playerTexture(scene, state.outfit, 2)), state.name);
    render();
  };
  const bag = mode === 'wardrobe'
    ? bagPanel(scene, {
      clothingIcon: (c) => slotIcon(c.slot, { ...draft, [c.slot]: c.id }, 56),
      worn: () => draft,
      toggleWear: (c) => {
        if (draft[c.slot] !== c.id) return wearNow(c);
        // taking it off: only parts that have a "none" option can be left empty
        const none = CLOTHES.find((x) => x.slot === c.slot && x.style === 'none');
        if (none) wearNow(none);
        else ui.toast('這個部位一定要穿一件，換另一件就好。');
      },
    }, () => render())
    : null;
  root.append(card, bag ? bag.el : side);

  const tryingOn = () => SLOTS.map((s) => CLOTHES_BY_ID[draft[s.slot]]).filter((c) => c && !owns(c));

  const render = () => {
    stage.style.background = CLOTHES_BY_ID[draft.bg]?.css ?? '';
    figure.src = url(draft, 3);
    fillStats();

    current.innerHTML = '';
    current.append(el('div', 'cc-current-title', '當前樣式'));
    tabs.innerHTML = '';
    for (const s of slots) {
      const item = CLOTHES_BY_ID[draft[s.slot]];
      const active = bag ? bag.filter === s.slot : s.slot === slot;
      const row = el('button', active ? 'cc-row on' : 'cc-row');
      row.type = 'button';
      if (item && !owns(item)) row.classList.add('trying');
      row.append(el('span', 'cc-row-k', s.label), el('span', 'cc-row-v', item?.name ?? '—'));
      row.onclick = () => {
        slot = s.slot;
        if (bag) bag.show('outfit', s.slot);
        render();
      };
      current.append(row);
    }
    if (bag) {
      bag.refresh();
      return;
    }

    // category tabs, then the part tabs of the active category
    const group = groups.find((g) => g.slots.includes(slot)) ?? groups[0];
    groupTabs.innerHTML = '';
    for (const g of groups) {
      const t = el('button', g === group ? 'cc-group on' : 'cc-group', g.label);
      t.type = 'button';
      t.onclick = () => { if (g !== group) { slot = g.slots[0]; render(); } };
      groupTabs.append(t);
    }
    tabs.innerHTML = '';
    for (const x of group.slots) {
      const s = SLOTS.find((y) => y.slot === x)!;
      const t = el('button', x === slot ? 'cc-vtab on' : 'cc-vtab');
      t.type = 'button';
      t.title = s.label;
      t.setAttribute('aria-label', s.label);
      t.append(slotIcon(x, draft, 30), el('span', 'cc-vtab-label', s.label));
      t.onclick = () => { slot = x; render(); };
      tabs.append(t);
    }

    const label = SLOTS.find((s) => s.slot === slot)!.label;
    const info = (c?: ClothingDef) => {
      sideHead.textContent = c ? `${label}：${c.name}${owns(c) ? '' : `（${c.price} 金幣）`}` : '';
    };
    info(CLOTHES_BY_ID[draft[slot]]);

    grid.innerHTML = '';
    for (const c of CLOTHES.filter((x) => x.slot === slot && listed(x))) {
      const b = el('button', draft[slot] === c.id ? 'cc-tile on' : 'cc-tile');
      b.type = 'button';
      b.title = c.name;
      b.setAttribute('aria-label', c.name);
      const preview = { ...draft, [slot]: c.id };
      b.append(slotIcon(slot, preview, 60));
      if (draft[slot] === c.id) b.append(el('span', 'cc-badge on', '✓'));
      else if (!owns(c)) b.append(el('span', 'cc-badge price', String(c.price)));
      b.onmouseenter = () => info(c);
      b.onmouseleave = () => info(CLOTHES_BY_ID[draft[slot]]);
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
        ? '用上方的類別和右邊的部位分頁切換，點物品就能試穿，喜歡再買。'
        : '用上方的類別和右邊的部位分頁切換，點物品就能換上。想要更多服裝，去雲島廣場的雲裳服飾店逛逛。'));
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
