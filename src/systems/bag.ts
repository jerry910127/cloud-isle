import Phaser from 'phaser';
import { CLOTHES, ClothingDef, Slot, SLOTS } from '../data/clothes';
import { COLLECTIBLES, MAIL_ICON } from '../data/items';
import { NPCS, NpcId, SCENE_NAMES } from '../data/npcs';
import { state } from './state';
import { el } from './ui';

export type BagCategory = 'outfit' | 'special' | 'collect';

const CATEGORIES: { id: BagCategory; label: string; icon: string }[] = [
  {
    id: 'outfit', label: '個性裝扮',
    icon: '<path d="M12 6.5a2 2 0 1 1 2-2"/><path d="M12 6.5v2L3.5 15a1.6 1.6 0 0 0 1 2.9h15a1.6 1.6 0 0 0 1-2.9L12 8.5"/>',
  },
  {
    id: 'special', label: '特殊道具',
    icon: '<rect x="3.5" y="6" width="17" height="12.5" rx="2"/><path d="m4 7 8 6 8-6"/>',
  },
  {
    id: 'collect', label: '搜集品',
    icon: '<path d="M3 12c3-5 9-6 13-2l4-3v10l-4-3c-4 4-10 3-13-2z"/><path d="M7.5 11.5h.01" stroke-width="3"/>',
  },
];

const PAGE = 12; // 3 x 4

interface Entry {
  key: string;
  name: string;
  desc: string;
  icon: () => HTMLElement;
  count?: number;
  on?: boolean;
  onClick?: () => void;
}

export interface BagHooks {
  /** icon for a clothing item (the character card crops it from the player sprite) */
  clothingIcon: (c: ClothingDef) => HTMLElement;
  /** id currently worn in each slot */
  worn: () => Record<string, string>;
  /** wear (or take off, when `c` is already worn) a clothing item */
  toggleWear: (c: ClothingDef) => void;
}

const img = (scene: Phaser.Scene, key: string) => () => {
  const i = el('img', 'bag-icon');
  i.src = scene.textures.getBase64(key);
  i.alt = '';
  return i;
};

/**
 * Backpack: three categories (個性裝扮 / 特殊道具 / 搜集品) as tabs down the right edge,
 * a 3×4 item grid with page arrows, and a line describing the hovered or selected item.
 */
export function bagPanel(scene: Phaser.Scene, hooks: BagHooks, onFilter?: () => void) {
  let cat: BagCategory = 'outfit';
  let page = 0;
  let picked: string | null = null;
  /** 個性裝扮 only: show just one part (set by clicking a row in 當前樣式) */
  let filter: Slot | null = null;

  const root = el('div', 'bag2');
  const box = el('div', 'bag2-box');
  const grid = el('div', 'bag2-grid');
  const pager = el('div', 'bag2-pager');
  const left = el('button', 'bag2-arrow', '◀');
  left.setAttribute('aria-label', '上一頁');
  const pageText = el('span', 'bag2-page');
  const right = el('button', 'bag2-arrow', '▶');
  right.setAttribute('aria-label', '下一頁');
  pager.append(left, pageText, right);
  const filterBar = el('div', 'bag2-filter');
  box.append(filterBar, grid, pager);
  const tabs = el('div', 'bag2-tabs');
  const shelf = el('div', 'bag2-shelf');
  shelf.append(box, tabs);
  const info = el('div', 'bag2-info');
  root.append(shelf, info);

  const entries = (): Entry[] => {
    if (cat === 'outfit') {
      const worn = hooks.worn();
      const order = SLOTS.map((s) => s.slot);
      return CLOTHES
        .filter((c) => (c.price === 0 || state.clothes.includes(c.id)) && (filter
          // one part: everything for it, including "不戴" and skin tones
          ? c.slot === filter
          : c.slot !== 'skin' && c.style !== 'none'))
        .sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot))
        .map((c) => {
          const label = SLOTS.find((s) => s.slot === c.slot)!.label;
          const on = worn[c.slot] === c.id;
          return {
            key: c.id,
            name: c.name,
            desc: `${label}${on ? '　·　穿著中，再點一下可以脫下' : '　·　點一下穿上'}`,
            icon: () => hooks.clothingIcon(c),
            on,
            onClick: () => hooks.toggleWear(c),
          };
        });
    }
    if (cat === 'special') {
      return state.quests.active.map((a) => {
        const to = NPCS[a.to as NpcId];
        return {
          key: a.id,
          name: a.title,
          desc: to ? `送去${SCENE_NAMES[to.scene] ?? ''}給${to.name}` : a.item,
          icon: img(scene, MAIL_ICON[a.item] ?? 'item_letter'),
          count: 1,
        };
      });
    }
    return COLLECTIBLES.filter((c) => (state.collection[c.id] ?? 0) > 0).map((c) => ({
      key: c.id,
      name: c.name,
      desc: c.desc,
      icon: img(scene, `item_${c.id}`),
      count: state.collection[c.id],
    }));
  };

  const empty: Record<BagCategory, string> = {
    outfit: '還沒有服裝。',
    special: '郵包是空的。去郵局找鷺伯領信件，要送的信會放在這裡。',
    collect: '還沒有搜集品。去浪花碼頭釣魚，釣到的東西會收在這裡。',
  };

  const describe = (e?: Entry) => {
    info.innerHTML = '';
    if (!e) {
      info.append(el('span', 'bag2-info-desc', CATEGORIES.find((c) => c.id === cat)!.label));
      return;
    }
    info.append(el('span', 'bag2-info-name', e.name), el('span', 'bag2-info-desc', e.desc));
  };

  const render = () => {
    tabs.innerHTML = '';
    for (const c of CATEGORIES) {
      const t = el('button', c.id === cat ? 'bag2-tab on' : 'bag2-tab');
      t.type = 'button';
      t.title = c.label;
      t.setAttribute('aria-label', c.label);
      t.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${c.icon}</svg>`;
      t.append(el('span', 'bag2-tab-label', c.label));
      t.onclick = () => { cat = c.id; page = 0; picked = null; filter = null; render(); onFilter?.(); };
      tabs.append(t);
    }

    filterBar.innerHTML = '';
    filterBar.hidden = !(cat === 'outfit' && filter);
    if (cat === 'outfit' && filter) {
      const label = SLOTS.find((s) => s.slot === filter)!.label;
      const clear = el('button', 'bag2-filter-clear', '顯示全部');
      clear.type = 'button';
      clear.onclick = () => { filter = null; page = 0; picked = null; render(); onFilter?.(); };
      filterBar.append(el('span', 'bag2-filter-text', `只顯示：${label}`), clear);
    }

    const list = entries();
    const pages = Math.max(1, Math.ceil(list.length / PAGE));
    page = Math.min(page, pages - 1);
    pageText.textContent = `${page + 1}/${pages}`;
    left.disabled = page === 0;
    right.disabled = page >= pages - 1;

    grid.innerHTML = '';
    const shown = list.slice(page * PAGE, page * PAGE + PAGE);
    for (let i = 0; i < PAGE; i++) {
      const e = shown[i];
      if (!e) {
        grid.append(el('div', 'bag2-cell empty'));
        continue;
      }
      const cell = el('button', 'bag2-cell');
      cell.type = 'button';
      cell.title = e.name;
      cell.setAttribute('aria-label', e.name);
      if (e.on) cell.classList.add('on');
      if (e.key === picked) cell.classList.add('picked');
      cell.append(e.icon());
      if (e.on) cell.append(el('span', 'bag2-badge on', '✓'));
      else if (e.count !== undefined) cell.append(el('span', 'bag2-badge', String(e.count)));
      cell.onmouseenter = () => describe(e);
      cell.onmouseleave = () => describe(list.find((x) => x.key === picked));
      cell.onclick = () => {
        picked = e.key;
        e.onClick?.();
        render();
      };
      grid.append(cell);
    }
    if (!list.length) grid.append(el('div', 'bag2-empty', empty[cat]));
    describe(list.find((x) => x.key === picked));
  };

  left.onclick = () => { page--; render(); };
  right.onclick = () => { page++; render(); };

  render();
  return {
    el: root,
    refresh: render,
    /** The part the 個性裝扮 grid is narrowed to, if any. */
    get filter() { return cat === 'outfit' ? filter : null; },
    /** Switch category; for 個性裝扮, `slot` narrows the grid to one part. */
    show(c: BagCategory, slot?: Slot) {
      if (cat !== c || filter !== (slot ?? null)) { page = 0; picked = null; }
      cat = c;
      filter = c === 'outfit' ? slot ?? null : null;
      render();
    },
  };
}
