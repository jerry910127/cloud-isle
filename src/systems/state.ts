export interface Placed {
  uid: number;
  id: string;
  x: number;
  y: number;
  rot: 0 | 1;
}

import { DEFAULT_OUTFIT, Outfit, normalizeOutfit } from '../data/clothes';
import { FURNITURE_BY_ID, footprint } from '../data/furniture';
import { HomeMap, OLD_ROOM_OFFSET, defaultHouse, defaultYard, cropOldPlot } from '../data/homeMap';

export interface ActiveQuest {
  /** story quest id, or `odd-<n>` for everyday letters */
  id: string;
  title: string;
  to: string;
  item: string;
  coins: number;
  rewardItem?: string;
}

export interface SaveData {
  v: 1;
  coins: number;
  inventory: Record<string, number>;
  placed: Placed[];
  nextUid: number;
  seenIntro: boolean;
  /** last public scene the player was in, so "出門" goes back there */
  lastScene: string;
  quests: { active: ActiveQuest[]; done: string[]; delivered: number };
  outfit: Outfit;
  /** clothing bought with coins (free items are always owned) */
  clothes: string[];
  /** 搜集品: collectible id → how many you have */
  collection: Record<string, number>;
  /** name shown on the character card */
  name: string;
  /** 8-digit islander number shown on the profile card */
  islanderId: string;
  /** day the player first arrived, YYYY-MM-DD */
  joined: string;
  /** old combined home plot (house + garden); split into house / yard on load */
  home?: HomeMap;
  /** 小屋 interior; furniture inside it is `placed` */
  house?: HomeMap;
  /** 家園 outdoor plot and the furniture placed there */
  yard?: HomeMap;
  yardPlaced: Placed[];
}

const KEY = 'cloud-isle-save-v1';

const newIslanderId = () => String(Math.floor(10_000_000 + Math.random() * 90_000_000));
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function defaults(): SaveData {
  return {
    v: 1,
    coins: 200,
    inventory: { table: 1, chair: 2, sofa: 1, plant: 2, lamp: 1, shelf: 1 },
    placed: [
      { uid: 1, id: 'bed', x: 1, y: 1, rot: 0 },
      { uid: 2, id: 'rug', x: 6, y: 3, rot: 0 },
    ],
    nextUid: 3,
    seenIntro: false,
    lastScene: 'Plaza',
    quests: { active: [], done: [], delivered: 0 },
    outfit: { ...DEFAULT_OUTFIT },
    clothes: [],
    collection: {},
    name: '小郵差',
    islanderId: newIslanderId(),
    joined: today(),
    yardPlaced: [],
  };
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && d.v === 1) {
        const s: SaveData = { ...defaults(), ...d };
        s.outfit = normalizeOutfit(d.outfit);
        s.clothes = (s.clothes ?? []).map((id) => (id === 'acc-scarf' ? 'neck-scarf' : id));
        // saves from before the profile card: keep the generated number and date
        if (!d.islanderId || !d.joined) localStorage.setItem(KEY, JSON.stringify(s));
        return s;
      }
    }
  } catch {
    /* storage unavailable or corrupt: start fresh */
  }
  return defaults();
}

export const state: SaveData = load();

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore: game still works without saving */
  }
}

export function resetSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  location.reload();
}

// handy from the dev console
(window as unknown as { resetSave: () => void }).resetSave = resetSave;

/**
 * 小屋 interior. Built on first use: from the house part of an old combined plot
 * (furniture outside it goes back to the backpack), or as the starter room
 * (old room furniture shifted into it).
 */
export function ensureHouse(): HomeMap {
  if (!state.house) {
    if (state.home) {
      const house = cropOldPlot(state.home);
      state.placed = state.placed.filter((p) => {
        const def = FURNITURE_BY_ID[p.id];
        const fp = def ? footprint(def, p.rot) : { w: 1, h: 1 };
        const inside = p.x >= 1 && p.y >= 1 && p.x + fp.w <= house.cols - 1 && p.y + fp.h <= house.rows - 1;
        if (!inside) state.inventory[p.id] = (state.inventory[p.id] ?? 0) + 1;
        return inside;
      });
      state.house = house;
      delete state.home;
    } else {
      state.house = defaultHouse();
      for (const p of state.placed) {
        p.x += OLD_ROOM_OFFSET.c;
        p.y += OLD_ROOM_OFFSET.r;
      }
    }
    persist();
  }
  return state.house;
}

/** 家園 outdoor plot. */
export function ensureYard(): HomeMap {
  if (!state.yard) {
    state.yard = defaultYard();
    persist();
  }
  if (!state.yardPlaced) state.yardPlaced = [];
  return state.yard;
}
