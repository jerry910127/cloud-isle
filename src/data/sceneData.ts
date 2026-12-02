/**
 * Scene file format written by the scene editor (editor.html) and read by DataScene.
 * Files live in src/data/scenes/<key>.json; images in public/scenes/<key>/.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Click area that sends the player to another scene. */
export interface SceneExit extends Rect {
  label: string;
  target: string;
  /** where the player walks to before leaving */
  spot: Pt;
}

export type HotspotAction = 'say' | 'toast' | 'shop' | 'fish' | 'clothes' | 'collect' | 'chime';

/** Click area that does something once the player walks to `spot`. */
export interface SceneHotspot extends Rect {
  name: string;
  action: HotspotAction;
  text: string;
  spot: Pt;
}

export interface SceneNpc {
  id: string;
  x: number;
  y: number;
  flip: boolean;
}

/** A cut-out image drawn over the background; the player is hidden behind it when standing above `baseline`. */
export interface SceneLayer {
  image: string;
  x: number;
  y: number;
  baseline: number;
}

/** A sprite-sheet animation exported from a Flash SWF or custom frames. */
export interface SceneAnim {
  image: string;
  x: number;
  y: number;
  fw: number;
  fh: number;
  frames: number;
  baseline: number;
  /** 'loop' = always plays; 'toggle' = frame 1 on hover; 'hover' = play forward/reverse on hover; 'click' = play once on hover/click */
  mode: 'loop' | 'toggle' | 'hover' | 'click';
  fps?: number;
  hit?: Rect;
  spot?: Pt;
  action?: HotspotAction;
  text?: string;
}

/** Where the player appears; `from` is the scene they came from ('' = default). */
export interface SceneSpawn {
  from: string;
  x: number;
  y: number;
}

export interface SceneData {
  version: 1;
  key: string;
  title: string;
  /** path under public/, e.g. "scenes/Forest/bg.png" */
  background: string;
  /** optional live Flash SWF path under public/, rendered via Ruffle behind transparent Phaser canvas */
  swf?: string;
  width: number;
  height: number;
  /** walk grid cell size in px */
  cell: number;
  /** one string per row, '1' = walkable, '0' = blocked */
  walk: string[];
  spawns: SceneSpawn[];
  exits: SceneExit[];
  hotspots: SceneHotspot[];
  npcs: SceneNpc[];
  layers: SceneLayer[];
  anims?: SceneAnim[];
  /** position on the world map in percent (0–100) */
  map?: Pt;
}

export const SCENE_W = 960;
export const SCENE_H = 560;

export const HOTSPOT_ACTIONS: { value: HotspotAction; label: string }[] = [
  { value: 'say', label: '角色說話' },
  { value: 'toast', label: '畫面提示' },
  { value: 'shop', label: '打開家具舖' },
  { value: 'clothes', label: '打開服飾店' },
  { value: 'fish', label: '釣魚' },
];

export function emptyScene(key: string, cell = 24): SceneData {
  const cols = Math.ceil(SCENE_W / cell);
  const rows = Math.ceil(SCENE_H / cell);
  return {
    version: 1,
    key,
    title: '新場景',
    background: '',
    width: SCENE_W,
    height: SCENE_H,
    cell,
    walk: Array.from({ length: rows }, () => '0'.repeat(cols)),
    spawns: [{ from: '', x: SCENE_W / 2, y: SCENE_H - 80 }],
    exits: [],
    hotspots: [],
    npcs: [],
    layers: [],
  };
}

export const isWalkable = (d: SceneData, x: number, y: number) => {
  const c = Math.floor(x / d.cell);
  const r = Math.floor(y / d.cell);
  return d.walk[r]?.[c] === '1';
};
