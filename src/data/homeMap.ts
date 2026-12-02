/**
 * Player-built home plot: a grid of terrain tiles plus a wall layer.
 * Stored in the save as strings (one char per cell) so it stays small.
 */

export interface TerrainDef {
  ch: string;
  name: string;
  walk: boolean;
  /** swatch for the editor panel */
  css: string;
}

export const TERRAIN: TerrainDef[] = [
  { ch: 'g', name: '草地', walk: true, css: 'radial-gradient(circle at 30% 40%, #8cc45a 0 2px, transparent 3px), #9ed36a' },
  { ch: 's', name: '沙地', walk: true, css: 'radial-gradient(circle at 60% 30%, #e3cc94 0 2px, transparent 3px), #f1dfb0' },
  { ch: 'w', name: '木地板', walk: true, css: 'repeating-linear-gradient(#e0bd93 0 10px, #c9a275 10px 11px)' },
  { ch: 't', name: '磁磚地板', walk: true, css: 'conic-gradient(#f4f1ea 0 25%, #e3ddd0 0 50%, #f4f1ea 0 75%, #e3ddd0 0) 0 0 / 20px 20px' },
  { ch: 'p', name: '石板路', walk: true, css: 'radial-gradient(ellipse at 35% 40%, #c9bfae 0 6px, transparent 7px), radial-gradient(ellipse at 72% 70%, #c9bfae 0 5px, transparent 6px), #ddd4c4' },
  { ch: 'f', name: '花圃', walk: true, css: 'radial-gradient(circle at 30% 35%, #f29a8e 0 3px, transparent 4px), radial-gradient(circle at 70% 65%, #f2c14e 0 3px, transparent 4px), #7fbf55' },
  { ch: 'a', name: '水池', walk: false, css: 'linear-gradient(#e9f6fa 0 3px, #7cc4d8 3px)' },
];

export interface WallDef {
  ch: string;
  name: string;
  /** blocks walking */
  solid: boolean;
  css: string;
}

export const WALLS: WallDef[] = [
  { ch: 'W', name: '木牆', solid: true, css: 'linear-gradient(#c99a6b 0 40%, #f3e3c3 40% 90%, #c99a6b 90%)' },
  { ch: 'H', name: '樹籬', solid: true, css: 'radial-gradient(circle at 30% 30%, #6cbf5e 0 6px, transparent 7px), #4f9a4a' },
  { ch: 'D', name: '門', solid: false, css: 'linear-gradient(90deg, #c99a6b 0 18%, #8b5e3c 18% 82%, #c99a6b 82%)' },
  { ch: '.', name: '拆除', solid: false, css: 'repeating-linear-gradient(45deg, #fff 0 6px, #f3d5cf 6px 12px)' },
];

export const TERRAIN_BY_CH: Record<string, TerrainDef> = Object.fromEntries(TERRAIN.map((t) => [t.ch, t]));
export const WALL_BY_CH: Record<string, WallDef> = Object.fromEntries(WALLS.map((w) => [w.ch, w]));

export interface HomeMap {
  v: 1;
  cols: number;
  rows: number;
  /** one string per row, one terrain char per cell */
  terrain: string[];
  /** one string per row: '.' none, 'W' wall, 'H' hedge, 'D' door */
  walls: string[];
  /** where the player arrives and leaves */
  entrance: { c: number; r: number };
  /** yard only: the house exterior (solid, not paintable); its door leads into 小屋 */
  building?: { c: number; r: number; w: number; h: number; doorC: number };
}

export type PlotKind = 'yard' | 'house';

/** Which ground / wall types each place offers in the build panel. */
export const PALETTE: Record<PlotKind, { terrain: string[]; walls: string[] }> = {
  yard: { terrain: ['g', 's', 'p', 'f', 'a'], walls: ['H', 'D', '.'] },
  house: { terrain: ['w', 't'], walls: ['W', 'D', '.'] },
};

/** The cell in front of the house door (yard). */
export function houseDoorStep(m: HomeMap) {
  const b = m.building;
  return b ? { c: b.doorC, r: b.r + b.h } : null;
}

export function inBuilding(m: HomeMap, c: number, r: number) {
  const b = m.building;
  return !!b && c >= b.c && c < b.c + b.w && r >= b.r && r < b.r + b.h;
}

export const HOME_COLS = 22;
export const HOME_ROWS = 13;

/** Offset applied to furniture saved before the home became a plot (old 16x8 room). */
export const OLD_ROOM_OFFSET = { c: 1, r: 1 };

/**
 * Starter home: the old 16x8 room (now cols 1–16, rows 1–8) inside wooden walls,
 * a door at the bottom, a path to the entrance, and a small garden with a pond.
 */
export function defaultHome(): HomeMap {
  const cols = HOME_COLS;
  const rows = HOME_ROWS;
  const t: string[][] = Array.from({ length: rows }, () => Array(cols).fill('g'));
  const w: string[][] = Array.from({ length: rows }, () => Array(cols).fill('.'));

  // house: walls around cols 0–17, rows 0–9, wood floor inside
  for (let r = 0; r <= 9; r++) {
    for (let c = 0; c <= 17; c++) {
      const edge = r === 0 || r === 9 || c === 0 || c === 17;
      if (edge) w[r][c] = 'W';
      else t[r][c] = 'w';
    }
  }
  const doorC = 8;
  w[9][doorC] = 'D';
  t[9][doorC] = 'w';
  // path from the door to the entrance
  for (let r = 10; r < rows; r++) t[r][doorC] = 'p';
  // garden: pond with a sandy rim, flowers, hedge
  for (let r = 1; r <= 5; r++) for (let c = 18; c <= 21; c++) t[r][c] = 's';
  for (let r = 2; r <= 4; r++) for (let c = 19; c <= 20; c++) t[r][c] = 'a';
  for (const [c, r] of [[18, 10], [19, 10], [20, 10], [21, 10], [18, 11], [21, 11]]) t[r][c] = 'f';
  for (let c = 0; c <= 5; c++) w[rows - 1][c] = 'H';

  return {
    v: 1,
    cols,
    rows,
    terrain: t.map((row) => row.join('')),
    walls: w.map((row) => row.join('')),
    entrance: { c: doorC, r: rows - 1 },
  };
}

export const HOUSE_COLS = 18;
export const HOUSE_ROWS = 10;

/** 小屋: the old 16x8 room (cols 1–16, rows 1–8) inside wooden walls, door at the bottom. */
export function defaultHouse(): HomeMap {
  const cols = HOUSE_COLS;
  const rows = HOUSE_ROWS;
  const t: string[][] = Array.from({ length: rows }, () => Array(cols).fill('w'));
  const w: string[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (r === 0 || r === rows - 1 || c === 0 || c === cols - 1 ? 'W' : '.')),
  );
  const doorC = 8;
  w[rows - 1][doorC] = 'D';
  return {
    v: 1, cols, rows,
    terrain: t.map((row) => row.join('')),
    walls: w.map((row) => row.join('')),
    entrance: { c: doorC, r: rows - 1 },
  };
}

/** 家園: an outdoor garden with the house in the middle-top, a path to the gate, a pond and flowers. */
export function defaultYard(): HomeMap {
  const cols = HOME_COLS;
  const rows = HOME_ROWS;
  const t: string[][] = Array.from({ length: rows }, () => Array(cols).fill('g'));
  const w: string[][] = Array.from({ length: rows }, () => Array(cols).fill('.'));
  const building = { c: 7, r: 1, w: 8, h: 4, doorC: 11 };
  // path from the house door down to the gate
  for (let r = building.r + building.h; r < rows; r++) t[r][building.doorC] = 'p';
  for (let c = building.doorC - 1; c <= building.doorC + 1; c++) t[building.r + building.h][c] = 'p';
  // pond with a sandy rim on the right
  for (let r = 1; r <= 5; r++) for (let c = 17; c <= 20; c++) t[r][c] = 's';
  for (let r = 2; r <= 4; r++) for (let c = 18; c <= 19; c++) t[r][c] = 'a';
  // flower beds
  for (const [c, r] of [[2, 7], [3, 7], [4, 7], [2, 8], [3, 8], [4, 8], [16, 9], [17, 9], [18, 9]]) t[r][c] = 'f';
  // hedge along the bottom, leaving the gate open
  for (let c = 0; c < cols; c++) if (Math.abs(c - building.doorC) > 1) w[rows - 1][c] = 'H';
  return {
    v: 1, cols, rows,
    terrain: t.map((row) => row.join('')),
    walls: w.map((row) => row.join('')),
    entrance: { c: building.doorC, r: rows - 1 },
    building,
  };
}

/** Cuts the house part (cols 0–17, rows 0–9) out of an old combined plot. */
export function cropOldPlot(old: HomeMap): HomeMap {
  const cols = Math.min(HOUSE_COLS, old.cols);
  const rows = Math.min(HOUSE_ROWS, old.rows);
  const terrain = old.terrain.slice(0, rows).map((row) => row.slice(0, cols).replace(/[gsfpa]/g, 'w'));
  const walls = old.walls.slice(0, rows).map((row) => row.slice(0, cols).replace(/H/g, 'W'));
  // keep a door on the bottom wall so the house can be left
  const bottom = walls[rows - 1].split('');
  let doorC = bottom.indexOf('D');
  if (doorC < 0) {
    doorC = Math.floor(cols / 2);
    bottom[doorC] = 'D';
    walls[rows - 1] = bottom.join('');
  }
  return { v: 1, cols, rows, terrain, walls, entrance: { c: doorC, r: rows - 1 } };
}
