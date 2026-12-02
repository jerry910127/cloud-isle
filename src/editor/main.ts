import './editor.css';
import {
  SceneData, Pt, Rect, emptyScene, SCENE_W, SCENE_H, HOTSPOT_ACTIONS, HotspotAction,
} from '../data/sceneData';
import { NPCS } from '../data/npcs';
import { findPath } from '../systems/pathfind';

/* ================================================================
 * Scene editor: paint the walk grid over your own artwork, place
 * exits / hotspots / NPCs / spawn points / foreground layers, then
 * save into the project (dev server) or download the JSON.
 * ================================================================ */

type Tool = 'walk' | 'block' | 'rectWalk' | 'rectBlock' | 'select' | 'spawn' | 'exit' | 'hotspot' | 'npc' | 'layer' | 'test';
type Kind = 'exit' | 'hotspot' | 'npc' | 'layer' | 'spawn';
type Sel = { kind: Kind; i: number } | null;
type Drag =
  | { mode: 'paint' }
  | { mode: 'rect'; start: Pt; cur: Pt }
  | { mode: 'move'; last: Pt }
  | { mode: 'spot' }
  | { mode: 'resize' }
  | { mode: 'baseline' }
  | null;

const RESERVED = ['Boot', 'Plaza', 'Pier', 'Home', 'House'];
const BUILTIN_TARGETS = [
  { key: 'Plaza', title: '雲島廣場' },
  { key: 'Pier', title: '浪花碼頭' },
];

const TOOLS: { id: Tool; label: string; key: string; help: string }[] = [
  { id: 'walk', label: '可走筆刷', key: 'B', help: '在畫面上拖曳，把格子刷成可以走（綠色）。' },
  { id: 'block', label: '不可走筆刷', key: 'E', help: '在畫面上拖曳，把格子刷成不能走（紅色）。' },
  { id: 'rectWalk', label: '框選可走', key: 'R', help: '拖出一個矩形，整塊設為可以走。' },
  { id: 'rectBlock', label: '框選不可走', key: 'T', help: '拖出一個矩形，整塊設為不能走。' },
  { id: 'select', label: '選取／移動', key: 'V', help: '點物件選取，拖曳移動。拖圓點調整站立位置，拖右下角調整大小，拖粉紅線調整前景的遮擋線。Delete 刪除。' },
  { id: 'spawn', label: '出生點', key: 'S', help: '點一下放出生點。可以設定「從哪個場景來」時出現在這裡。' },
  { id: 'exit', label: '出口', key: 'X', help: '拖出出口範圍。玩家點這裡會先走到圓點位置，再切換到目標場景。' },
  { id: 'hotspot', label: '互動區', key: 'H', help: '拖出互動範圍，例如招牌、長椅、釣魚點。玩家走到圓點後觸發設定的動作。' },
  { id: 'npc', label: 'NPC', key: 'N', help: '先在右邊選 NPC，再點畫面放置（點的位置是腳底）。同一個 NPC 只會出現在一個場景。' },
  { id: 'layer', label: '前景圖層', key: 'L', help: '點畫面後選一張去背圖（例如樹、柱子）。角色站在粉紅遮擋線上方時會被這張圖擋住。' },
  { id: 'test', label: '測試走路', key: 'P', help: '依序點起點和終點，會畫出角色實際會走的路線。' },
];

/* ---------------- state ---------------- */

/** Saved scenes, read from the dev server (the editor doesn't import them, so saving never reloads it). */
let scenes: SceneData[] = [];

async function loadScenes(): Promise<boolean> {
  try {
    const res = await fetch('/__editor/scenes');
    if (!res.ok) throw new Error(String(res.status));
    scenes = await res.json();
    return true;
  } catch {
    return false;
  }
}


const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
let d: SceneData = clone(scenes[0] ?? emptyScene('Forest'));
let savedKey: string | null = scenes[0]?.key ?? null;
const images = new Map<string, HTMLImageElement>(); // path → image
const pending = new Map<string, string>(); // file name → data URL, uploaded but not saved yet
let tool: Tool = 'walk';
let brush = 1;
let sel: Sel = null;
let drag: Drag = null;
let hover: Pt | null = null;
let show = { walk: true, grid: true, objects: true };
let npcPick = 'tao';
let testA: Pt | null = null;
let testPath: Pt[] = [];
let dirty = false;
const undoStack: string[] = [];

function pushUndo() {
  undoStack.push(JSON.stringify(d));
  if (undoStack.length > 80) undoStack.shift();
  dirty = true;
}
function undo() {
  const prev = undoStack.pop();
  if (!prev) return;
  d = JSON.parse(prev);
  sel = null;
  renderAll();
}

/* ---------------- DOM ---------------- */

function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

const root = document.getElementById('editor')!;
const sceneSelect = h('select', { 'aria-label': '選擇場景' });
const btnNew = h('button', { class: 'btn' }, '新場景');
const btnImport = h('button', { class: 'btn' }, '匯入 JSON');
const btnDownload = h('button', { class: 'btn' }, '下載 JSON');
const btnSave = h('button', { class: 'btn primary' }, '存到專案');
const btnPlay = h('a', { class: 'btn', target: '_blank', rel: 'noopener' }, '在遊戲中開啟');
const header = h('header', {},
  h('div', { class: 'brand' }, '雲島場景編輯器'),
  h('label', { class: 'field inline' }, '場景', sceneSelect),
  btnNew, btnImport,
  h('div', { class: 'spacer' }),
  btnDownload, btnSave, btnPlay,
);

const toolbox = h('aside', { class: 'tools' });
const canvas = h('canvas', { width: String(SCENE_W), height: String(SCENE_H) });
const ctx = canvas.getContext('2d')!;
const stage = h('section', { class: 'stage' }, canvas);
const panel = h('aside', { class: 'panel' });
const status = h('footer', {}, '');
root.append(header, h('main', {}, toolbox, stage, panel), status);

const fileInput = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', hidden: '' }) as HTMLInputElement;
const jsonInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: '' }) as HTMLInputElement;
root.append(fileInput, jsonInput);

function setStatus(msg: string, kind: 'info' | 'ok' | 'error' = 'info') {
  status.textContent = msg;
  status.className = kind;
}

/* ---------------- grid helpers ---------------- */

const cols = () => d.walk[0]?.length ?? 0;
const rows = () => d.walk.length;
const cellAt = (p: Pt) => ({ c: Math.floor(p.x / d.cell), r: Math.floor(p.y / d.cell) });
const walkable = (c: number, r: number) => d.walk[r]?.[c] === '1';

function setCell(c: number, r: number, v: '0' | '1') {
  if (r < 0 || r >= rows() || c < 0 || c >= cols()) return;
  const row = d.walk[r];
  if (row[c] === v) return;
  d.walk[r] = row.slice(0, c) + v + row.slice(c + 1);
}

function paint(p: Pt, v: '0' | '1') {
  const { c, r } = cellAt(p);
  const half = Math.floor((brush - 1) / 2);
  for (let dc = -half; dc < brush - half; dc++) for (let dr = -half; dr < brush - half; dr++) setCell(c + dc, r + dr, v);
}

function fillRect(a: Pt, b: Pt, v: '0' | '1') {
  const p = cellAt({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) });
  const q = cellAt({ x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) });
  for (let c = p.c; c <= q.c; c++) for (let r = p.r; r <= q.r; r++) setCell(c, r, v);
}

function resample(cell: number) {
  const old = clone(d);
  d.cell = cell;
  const nc = Math.ceil(d.width / cell);
  const nr = Math.ceil(d.height / cell);
  d.walk = Array.from({ length: nr }, (_, r) =>
    Array.from({ length: nc }, (_, c) => {
      const x = (c + 0.5) * cell;
      const y = (r + 0.5) * cell;
      return old.walk[Math.floor(y / old.cell)]?.[Math.floor(x / old.cell)] === '1' ? '1' : '0';
    }).join(''),
  );
}

const normRect = (a: Pt, b: Pt): Rect => ({
  x: Math.round(Math.min(a.x, b.x)), y: Math.round(Math.min(a.y, b.y)),
  w: Math.round(Math.abs(a.x - b.x)), h: Math.round(Math.abs(a.y - b.y)),
});
const inRect = (p: Pt, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const near = (a: Pt, b: Pt, dist: number) => Math.hypot(a.x - b.x, a.y - b.y) <= dist;
const clampPt = (p: Pt): Pt => ({ x: Math.round(Math.max(0, Math.min(d.width, p.x))), y: Math.round(Math.max(0, Math.min(d.height, p.y))) });

/* ---------------- images ---------------- */

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;

function imageFor(path: string): HTMLImageElement | null {
  if (!path) return null;
  let img = images.get(path);
  if (!img) {
    img = new Image();
    const name = path.split('/').pop()!;
    img.src = pending.get(name) ?? assetUrl(path);
    img.onload = () => draw();
    img.onerror = () => setStatus(`讀不到圖片：${path}`, 'error');
    images.set(path, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

function safeName(file: File, base: string) {
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z]/g, '');
  return `${base}.${ext === 'jpeg' ? 'jpg' : ext}`;
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function addImage(file: File, base: string): Promise<string> {
  const name = safeName(file, base);
  const url = await readFile(file);
  pending.set(name, url);
  const path = `scenes/${d.key}/${name}`;
  const img = new Image();
  img.src = url;
  img.onload = () => draw();
  images.set(path, img);
  return path;
}

/** Turns an already-loaded image into a data URL (used when a scene is saved under a new key). */
function imageToDataUrl(img: HTMLImageElement, name: string): string {
  if (img.src.startsWith('data:')) return img.src;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  return c.toDataURL(name.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
}

/* ---------------- drawing ---------------- */

const COLORS = {
  walk: 'rgba(95, 174, 90, 0.28)',
  block: 'rgba(232, 93, 63, 0.38)',
  grid: 'rgba(255, 255, 255, 0.35)',
  exit: '#2f6f8f',
  hotspot: '#e8913f',
  npc: '#7a4fd6',
  spawn: '#1f9d6b',
  layer: '#d6409f',
  sel: '#ffd23f',
};

function label(text: string, x: number, y: number, bg: string) {
  ctx.font = 'bold 12px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = bg;
  ctx.fillRect(x, y - 16, w, 17);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, x + 5, y - 4);
}

function spotMarker(r: Rect, spot: Pt, color: string) {
  ctx.strokeStyle = color;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(r.x + r.w / 2, r.y + r.h / 2);
  ctx.lineTo(spot.x, spot.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(spot.x, spot.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 1;
}

function draw() {
  ctx.clearRect(0, 0, d.width, d.height);

  // background
  const bg = imageFor(d.background);
  if (bg) ctx.drawImage(bg, 0, 0, d.width, d.height);
  else {
    for (let y = 0; y < d.height; y += 20) for (let x = 0; x < d.width; x += 20) {
      ctx.fillStyle = (x / 20 + y / 20) % 2 ? '#e9e4da' : '#f5f1ea';
      ctx.fillRect(x, y, 20, 20);
    }
    ctx.fillStyle = '#8a7b66';
    ctx.font = 'bold 18px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('還沒有背景圖：在右邊「場景設定」上傳 960 × 560 的場景圖', d.width / 2, d.height / 2);
    ctx.textAlign = 'start';
  }

  // foreground layers
  d.layers.forEach((l) => {
    const img = imageFor(l.image);
    if (img) ctx.drawImage(img, l.x, l.y);
  });

  // walk grid
  if (show.walk) {
    for (let r = 0; r < rows(); r++) for (let c = 0; c < cols(); c++) {
      ctx.fillStyle = walkable(c, r) ? COLORS.walk : COLORS.block;
      ctx.fillRect(c * d.cell, r * d.cell, d.cell, d.cell);
    }
  }
  if (show.grid) {
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    for (let c = 0; c <= cols(); c++) { ctx.moveTo(c * d.cell + 0.5, 0); ctx.lineTo(c * d.cell + 0.5, d.height); }
    for (let r = 0; r <= rows(); r++) { ctx.moveTo(0, r * d.cell + 0.5); ctx.lineTo(d.width, r * d.cell + 0.5); }
    ctx.stroke();
  }

  if (show.objects) {
    d.layers.forEach((l, i) => {
      const img = imageFor(l.image);
      const w = img?.naturalWidth ?? 80;
      const hgt = img?.naturalHeight ?? 80;
      ctx.strokeStyle = COLORS.layer;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(l.x, l.y, w, hgt);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(l.x - 10, l.baseline);
      ctx.lineTo(l.x + w + 10, l.baseline);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      label(`前景 ${i + 1}`, l.x, l.y, COLORS.layer);
    });

    for (const e of d.exits) {
      ctx.fillStyle = 'rgba(47, 111, 143, 0.25)';
      ctx.fillRect(e.x, e.y, e.w, e.h);
      ctx.strokeStyle = COLORS.exit;
      ctx.lineWidth = 2;
      ctx.strokeRect(e.x, e.y, e.w, e.h);
      ctx.lineWidth = 1;
      label(`出口 → ${targetTitle(e.target)}`, e.x, e.y, COLORS.exit);
      spotMarker(e, e.spot, COLORS.exit);
    }
    for (const hs of d.hotspots) {
      ctx.fillStyle = 'rgba(232, 145, 63, 0.22)';
      ctx.fillRect(hs.x, hs.y, hs.w, hs.h);
      ctx.strokeStyle = COLORS.hotspot;
      ctx.lineWidth = 2;
      ctx.strokeRect(hs.x, hs.y, hs.w, hs.h);
      ctx.lineWidth = 1;
      label(hs.name || '互動區', hs.x, hs.y, COLORS.hotspot);
      spotMarker(hs, hs.spot, COLORS.hotspot);
    }
    for (const n of d.npcs) {
      ctx.fillStyle = COLORS.npc;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(n.x, n.y - 28, 14, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.ellipse(n.x, n.y, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      label(NPCS[n.id as keyof typeof NPCS]?.name ?? n.id, n.x - 16, n.y - 58, COLORS.npc);
    }
    for (const s of d.spawns) {
      ctx.fillStyle = COLORS.spawn;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - 9, s.y - 16);
      ctx.lineTo(s.x + 9, s.y - 16);
      ctx.closePath();
      ctx.fill();
      label(s.from ? `從${targetTitle(s.from)}來` : '出生點', s.x - 10, s.y - 18, COLORS.spawn);
    }
  }

  // selection
  const box = selBox();
  if (box) {
    ctx.strokeStyle = COLORS.sel;
    ctx.lineWidth = 3;
    ctx.strokeRect(box.x - 3, box.y - 3, box.w + 6, box.h + 6);
    ctx.lineWidth = 1;
    if (sel && (sel.kind === 'exit' || sel.kind === 'hotspot')) {
      ctx.fillStyle = COLORS.sel;
      ctx.fillRect(box.x + box.w - 6, box.y + box.h - 6, 12, 12);
    }
  }

  // drag preview
  if (drag?.mode === 'rect') {
    const r = normRect(drag.start, drag.cur);
    ctx.strokeStyle = tool === 'rectBlock' ? '#e85d3f' : tool === 'rectWalk' ? '#3f9a3a' : tool === 'exit' ? COLORS.exit : COLORS.hotspot;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
  }

  // brush preview
  if (hover && (tool === 'walk' || tool === 'block')) {
    const { c, r } = cellAt(hover);
    const half = Math.floor((brush - 1) / 2);
    ctx.strokeStyle = tool === 'walk' ? '#3f9a3a' : '#c23c22';
    ctx.lineWidth = 2;
    ctx.strokeRect((c - half) * d.cell, (r - half) * d.cell, brush * d.cell, brush * d.cell);
    ctx.lineWidth = 1;
  }

  // walk test
  if (testA) {
    ctx.fillStyle = '#1f3b4d';
    ctx.beginPath();
    ctx.arc(testA.x, testA.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  if (testPath.length > 1) {
    ctx.strokeStyle = '#1f3b4d';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    testPath.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.lineWidth = 1;
    const end = testPath[testPath.length - 1];
    ctx.fillStyle = '#e85d3f';
    ctx.beginPath();
    ctx.arc(end.x, end.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function targetTitle(key: string) {
  return BUILTIN_TARGETS.find((t) => t.key === key)?.title ?? scenes.find((s) => s.key === key)?.title ?? key;
}

/* ---------------- selection & hit testing ---------------- */

function layerRect(i: number): Rect {
  const l = d.layers[i];
  const img = imageFor(l.image);
  return { x: l.x, y: l.y, w: img?.naturalWidth ?? 80, h: img?.naturalHeight ?? 80 };
}

function selBox(): Rect | null {
  if (!sel) return null;
  switch (sel.kind) {
    case 'exit': return d.exits[sel.i] ?? null;
    case 'hotspot': return d.hotspots[sel.i] ?? null;
    case 'layer': return d.layers[sel.i] ? layerRect(sel.i) : null;
    case 'npc': { const n = d.npcs[sel.i]; return n ? { x: n.x - 15, y: n.y - 57, w: 30, h: 62 } : null; }
    case 'spawn': { const s = d.spawns[sel.i]; return s ? { x: s.x - 10, y: s.y - 17, w: 20, h: 18 } : null; }
  }
}

function hitTest(p: Pt): { sel: Sel; mode: 'move' | 'spot' | 'resize' | 'baseline' } | null {
  // handles of the current selection first
  if (sel) {
    if (sel.kind === 'exit' || sel.kind === 'hotspot') {
      const o = sel.kind === 'exit' ? d.exits[sel.i] : d.hotspots[sel.i];
      if (o && near(p, o.spot, 9)) return { sel, mode: 'spot' };
      if (o && near(p, { x: o.x + o.w, y: o.y + o.h }, 10)) return { sel, mode: 'resize' };
    }
    if (sel.kind === 'layer') {
      const r = layerRect(sel.i);
      if (Math.abs(p.y - d.layers[sel.i].baseline) < 6 && p.x > r.x - 12 && p.x < r.x + r.w + 12) return { sel, mode: 'baseline' };
    }
  }
  for (let i = d.npcs.length - 1; i >= 0; i--) {
    const n = d.npcs[i];
    if (inRect(p, { x: n.x - 15, y: n.y - 57, w: 30, h: 62 })) return { sel: { kind: 'npc', i }, mode: 'move' };
  }
  for (let i = d.spawns.length - 1; i >= 0; i--) {
    if (near(p, { x: d.spawns[i].x, y: d.spawns[i].y - 8 }, 13)) return { sel: { kind: 'spawn', i }, mode: 'move' };
  }
  for (let i = d.exits.length - 1; i >= 0; i--) {
    if (near(p, d.exits[i].spot, 8)) return { sel: { kind: 'exit', i }, mode: 'spot' };
    if (inRect(p, d.exits[i])) return { sel: { kind: 'exit', i }, mode: 'move' };
  }
  for (let i = d.hotspots.length - 1; i >= 0; i--) {
    if (near(p, d.hotspots[i].spot, 8)) return { sel: { kind: 'hotspot', i }, mode: 'spot' };
    if (inRect(p, d.hotspots[i])) return { sel: { kind: 'hotspot', i }, mode: 'move' };
  }
  for (let i = d.layers.length - 1; i >= 0; i--) {
    if (Math.abs(p.y - d.layers[i].baseline) < 6 && inRect(p, { ...layerRect(i), x: layerRect(i).x - 12, w: layerRect(i).w + 24 })) {
      return { sel: { kind: 'layer', i }, mode: 'baseline' };
    }
    if (inRect(p, layerRect(i))) return { sel: { kind: 'layer', i }, mode: 'move' };
  }
  return null;
}

function moveSelected(dx: number, dy: number) {
  if (!sel) return;
  const shift = (o: { x: number; y: number }) => { o.x = Math.round(o.x + dx); o.y = Math.round(o.y + dy); };
  switch (sel.kind) {
    case 'exit': case 'hotspot': {
      const o = sel.kind === 'exit' ? d.exits[sel.i] : d.hotspots[sel.i];
      shift(o); shift(o.spot);
      break;
    }
    case 'layer': { const l = d.layers[sel.i]; shift(l); l.baseline = Math.round(l.baseline + dy); break; }
    case 'npc': shift(d.npcs[sel.i]); break;
    case 'spawn': shift(d.spawns[sel.i]); break;
  }
}

function deleteSelected() {
  if (!sel) return;
  pushUndo();
  const list = { exit: d.exits, hotspot: d.hotspots, npc: d.npcs, layer: d.layers, spawn: d.spawns }[sel.kind] as unknown[];
  list.splice(sel.i, 1);
  sel = null;
  renderAll();
}

/* ---------------- pointer input ---------------- */

function toScene(e: PointerEvent): Pt {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * d.width, y: ((e.clientY - r.top) / r.height) * d.height };
}

let pendingLayerAt: Pt | null = null;
/** snapshot taken when a drag starts; only becomes an undo step once something moves */
let dragUndo: string | null = null;

canvas.addEventListener('pointerdown', (e) => {
  const p = toScene(e);
  canvas.setPointerCapture(e.pointerId);
  switch (tool) {
    case 'walk': case 'block':
      pushUndo();
      paint(p, tool === 'walk' ? '1' : '0');
      drag = { mode: 'paint' };
      break;
    case 'rectWalk': case 'rectBlock': case 'exit': case 'hotspot':
      drag = { mode: 'rect', start: p, cur: p };
      break;
    case 'spawn': {
      pushUndo();
      const pt = clampPt(p);
      const from = d.spawns.some((s) => s.from === '') ? (BUILTIN_TARGETS.concat(scenes.map((s) => ({ key: s.key, title: s.title }))).find((t) => t.key !== d.key && !d.spawns.some((s) => s.from === t.key))?.key ?? '') : '';
      d.spawns.push({ from, ...pt });
      sel = { kind: 'spawn', i: d.spawns.length - 1 };
      tool = 'select';
      renderAll();
      break;
    }
    case 'npc': {
      pushUndo();
      d.npcs = d.npcs.filter((n) => n.id !== npcPick);
      d.npcs.push({ id: npcPick, ...clampPt(p), flip: false });
      sel = { kind: 'npc', i: d.npcs.length - 1 };
      renderAll();
      break;
    }
    case 'layer':
      pendingLayerAt = clampPt(p);
      fileInput.dataset.purpose = 'layer';
      fileInput.click();
      break;
    case 'test': {
      if (!testA || testPath.length) {
        testA = p;
        testPath = [];
        setStatus('測試走路：再點一下終點。');
      } else {
        const a = cellAt(testA);
        const b = cellAt(p);
        const path = findPath(cols(), rows(), (c, r) => !walkable(c, r), a, b);
        testPath = [{ x: (a.c + 0.5) * d.cell, y: (a.r + 0.5) * d.cell }, ...path.map((q) => ({ x: (q.c + 0.5) * d.cell, y: (q.r + 0.5) * d.cell }))];
        const last = path[path.length - 1] ?? a;
        setStatus(last.c === b.c && last.r === b.r ? `可以走到，路線共 ${path.length} 步。` : '走不到終點，角色會停在最接近的可走格子（紅點）。', last.c === b.c && last.r === b.r ? 'ok' : 'error');
        if (!walkable(a.c, a.r)) setStatus('起點本身是不可走的格子，請把起點放在綠色區域。', 'error');
      }
      draw();
      break;
    }
    case 'select': {
      const hit = hitTest(p);
      sel = hit?.sel ?? null;
      if (hit) {
        dragUndo = JSON.stringify(d);
        drag = hit.mode === 'move' ? { mode: 'move', last: p } : { mode: hit.mode };
      }
      renderAll();
      break;
    }
  }
  draw();
});

canvas.addEventListener('pointermove', (e) => {
  const p = toScene(e);
  hover = p;
  const { c, r } = cellAt(p);
  if (!drag) setStatusCoords(p, c, r);
  if (dragUndo && drag && drag.mode !== 'paint' && drag.mode !== 'rect') {
    undoStack.push(dragUndo);
    dirty = true;
    dragUndo = null;
  }
  if (drag?.mode === 'paint') paint(p, tool === 'walk' ? '1' : '0');
  else if (drag?.mode === 'rect') drag.cur = p;
  else if (drag?.mode === 'move') { moveSelected(p.x - drag.last.x, p.y - drag.last.y); drag.last = p; }
  else if (drag?.mode === 'spot' && sel && (sel.kind === 'exit' || sel.kind === 'hotspot')) {
    const o = sel.kind === 'exit' ? d.exits[sel.i] : d.hotspots[sel.i];
    o.spot = clampPt(p);
  } else if (drag?.mode === 'resize' && sel && (sel.kind === 'exit' || sel.kind === 'hotspot')) {
    const o = sel.kind === 'exit' ? d.exits[sel.i] : d.hotspots[sel.i];
    o.w = Math.max(8, Math.round(p.x - o.x));
    o.h = Math.max(8, Math.round(p.y - o.y));
  } else if (drag?.mode === 'baseline' && sel?.kind === 'layer') {
    d.layers[sel.i].baseline = Math.round(p.y);
  }
  draw();
});

function setStatusCoords(p: Pt, c: number, r: number) {
  const tip = TOOLS.find((t) => t.id === tool)!.help;
  setStatus(`x ${Math.round(p.x)}, y ${Math.round(p.y)}　格子 (${c}, ${r}) ${walkable(c, r) ? '可走' : '不可走'}　｜　${tip}`);
}

canvas.addEventListener('pointerleave', () => { hover = null; draw(); });

canvas.addEventListener('pointerup', () => {
  if (drag?.mode === 'rect') {
    const r = normRect(drag.start, drag.cur);
    if (tool === 'rectWalk' || tool === 'rectBlock') {
      pushUndo();
      fillRect(drag.start, drag.cur, tool === 'rectWalk' ? '1' : '0');
    } else if (r.w >= 8 && r.h >= 8) {
      pushUndo();
      const spot = clampPt({ x: r.x + r.w / 2, y: r.y + r.h + 24 });
      if (tool === 'exit') {
        const target = BUILTIN_TARGETS.find((t) => t.key !== d.key)?.key ?? 'Plaza';
        d.exits.push({ ...r, label: targetTitle(target), target, spot });
        sel = { kind: 'exit', i: d.exits.length - 1 };
      } else {
        d.hotspots.push({ ...r, name: `互動區 ${d.hotspots.length + 1}`, action: 'say', text: '', spot });
        sel = { kind: 'hotspot', i: d.hotspots.length - 1 };
      }
      tool = 'select';
    }
  }
  drag = null;
  dragUndo = null;
  renderAll();
});

/* ---------------- keyboard ---------------- */

document.addEventListener('keydown', (e) => {
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void saveToProject(); return; }
  if (typing) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); deleteSelected(); return; }
  if (e.key === 'Escape') { sel = null; testA = null; testPath = []; renderAll(); return; }
  if (e.key === '[') { brush = Math.max(1, brush - 1); renderAll(); return; }
  if (e.key === ']') { brush = Math.min(9, brush + 1); renderAll(); return; }
  const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
  if (t) { tool = t.id; renderAll(); }
});

/* ---------------- files ---------------- */

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  if (fileInput.dataset.purpose === 'background') {
    pushUndo();
    d.background = await addImage(file, 'bg');
    const img = images.get(d.background)!;
    img.onload = () => {
      if (img.naturalWidth !== d.width || img.naturalHeight !== d.height) {
        setStatus(`背景圖是 ${img.naturalWidth} × ${img.naturalHeight}，遊戲會縮放成 ${d.width} × ${d.height}。建議直接畫成這個尺寸。`, 'error');
      } else setStatus('背景圖已載入。', 'ok');
      draw();
    };
  } else if (fileInput.dataset.purpose === 'layer' && pendingLayerAt) {
    pushUndo();
    const path = await addImage(file, `layer${d.layers.length + 1}-${Date.now().toString(36).slice(-4)}`);
    const img = images.get(path)!;
    const at = pendingLayerAt;
    pendingLayerAt = null;
    const place = () => {
      d.layers.push({ image: path, x: at.x, y: at.y, baseline: Math.round(at.y + img.naturalHeight - 8) });
      sel = { kind: 'layer', i: d.layers.length - 1 };
      tool = 'select';
      renderAll();
    };
    if (img.complete && img.naturalWidth) place();
    else img.onload = place;
  }
  renderAll();
});

jsonInput.addEventListener('change', async () => {
  const file = jsonInput.files?.[0];
  jsonInput.value = '';
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text()) as SceneData;
    if (parsed.version !== 1 || !Array.isArray(parsed.walk)) throw new Error('不是場景編輯器的檔案');
    pushUndo();
    d = { ...emptyScene(parsed.key || 'Imported'), ...parsed };
    sel = null;
    savedKey = null;
    setStatus(`已匯入 ${file.name}。圖片會從 public/${d.background || '…'} 讀取。`, 'ok');
    renderAll();
  } catch (err) {
    setStatus(`匯入失敗：${(err as Error).message}`, 'error');
  }
});

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function validate(): string | null {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(d.key)) return '場景代號只能用英文字母開頭，加上英數字或底線（最多 32 字）。';
  if (RESERVED.includes(d.key)) return `「${d.key}」是內建場景的代號，請換一個。`;
  if (!d.title.trim()) return '請填場景名稱。';
  if (!d.walk.some((row) => row.includes('1'))) return '還沒有任何可走的格子。';
  for (const s of d.spawns) {
    const { c, r } = cellAt(s);
    if (!walkable(c, r)) return `出生點（${s.from ? `從${targetTitle(s.from)}來` : '預設'}）放在不可走的格子上。`;
  }
  return null;
}

/** Collects every image the scene uses under public/scenes/<key>/ so a renamed scene keeps its art. */
function collectFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  const relink = (path: string): string => {
    if (!path) return path;
    const name = path.split('/').pop()!;
    const target = `scenes/${d.key}/${name}`;
    const data = pending.get(name);
    if (data) files[name] = data;
    else if (path !== target) {
      const img = images.get(path);
      if (img && img.naturalWidth) {
        const png = name.replace(/\.svg$/i, '.png');
        files[png] = imageToDataUrl(img, png);
        images.set(`scenes/${d.key}/${png}`, img);
        return `scenes/${d.key}/${png}`;
      }
    }
    if (data) images.set(target, images.get(path)!);
    return target;
  };
  d.background = relink(d.background);
  d.layers.forEach((l) => { l.image = relink(l.image); });
  return files;
}

async function saveToProject() {
  const err = validate();
  if (err) { setStatus(err, 'error'); return; }
  try {
    const files = collectFiles();
    const res = await fetch('/__editor/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: d, files }),
    });
    const out = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    if (!out.ok) throw new Error(out.error || '存檔失敗');
    pending.clear();
    savedKey = d.key;
    await loadScenes();
    dirty = false;
    setStatus(`已存到專案：src/data/scenes/${d.key}.json（圖片在 public/scenes/${d.key}/）。遊戲會自動重新載入。`, 'ok');
    renderAll();
  } catch (e) {
    setStatus(`存不進專案（${(e as Error).message}）。如果不是用 npm run dev 開的，請改用「下載 JSON」。`, 'error');
  }
}

/* ---------------- panels ---------------- */

function field(labelText: string, input: HTMLElement, hint?: string) {
  const f = h('label', { class: 'field' }, h('span', {}, labelText), input);
  if (hint) f.append(h('small', {}, hint));
  return f;
}

function textInput(value: string, onChange: (v: string) => void, attrs: Record<string, string> = {}) {
  const i = h('input', { type: 'text', ...attrs }) as HTMLInputElement;
  i.value = value;
  i.addEventListener('change', () => { pushUndo(); onChange(i.value); renderAll(); });
  return i;
}

function numInput(value: number, onChange: (v: number) => void) {
  const i = h('input', { type: 'number', step: '1' }) as HTMLInputElement;
  i.value = String(Math.round(value));
  i.addEventListener('change', () => { pushUndo(); onChange(Number(i.value) || 0); renderAll(); });
  return i;
}

function selectInput(options: { value: string; label: string }[], value: string, onChange: (v: string) => void) {
  const s = h('select') as HTMLSelectElement;
  for (const o of options) s.append(new Option(o.label, o.value, false, o.value === value));
  s.addEventListener('change', () => { pushUndo(); onChange(s.value); renderAll(); });
  return s;
}

function pair(a: HTMLElement, b: HTMLElement) {
  return h('div', { class: 'pair' }, a, b);
}

function sceneTargets(includeSelf = false) {
  return [
    ...BUILTIN_TARGETS,
    ...scenes.filter((s) => includeSelf || s.key !== d.key).map((s) => ({ key: s.key, title: s.title })),
  ].filter((t, i, a) => a.findIndex((x) => x.key === t.key) === i && (includeSelf || t.key !== d.key));
}

function renderTools() {
  toolbox.innerHTML = '';
  for (const t of TOOLS) {
    const b = h('button', { class: t.id === tool ? 'tool on' : 'tool', title: `${t.label}（${t.key}）` }, h('span', {}, t.label), h('kbd', {}, t.key));
    b.onclick = () => { tool = t.id; testA = null; testPath = []; renderAll(); };
    toolbox.append(b);
  }
  const brushRow = h('div', { class: 'brush' }, h('span', {}, `筆刷 ${brush}×${brush}`));
  const minus = h('button', { class: 'mini', 'aria-label': '筆刷變小' }, '−');
  const plus = h('button', { class: 'mini', 'aria-label': '筆刷變大' }, '+');
  minus.onclick = () => { brush = Math.max(1, brush - 1); renderAll(); };
  plus.onclick = () => { brush = Math.min(9, brush + 1); renderAll(); };
  brushRow.append(minus, plus);
  toolbox.append(brushRow);

  const views = h('div', { class: 'views' });
  for (const [k, text] of [['walk', '顯示可走範圍'], ['grid', '顯示格線'], ['objects', '顯示物件']] as const) {
    const cb = h('input', { type: 'checkbox' }) as HTMLInputElement;
    cb.checked = show[k];
    cb.onchange = () => { show = { ...show, [k]: cb.checked }; draw(); };
    views.append(h('label', {}, cb, text));
  }
  const undoBtn = h('button', { class: 'btn small' }, '復原（Ctrl+Z）');
  undoBtn.onclick = undo;
  toolbox.append(views, undoBtn);
}

function renderPanel() {
  panel.innerHTML = '';

  // tool help
  const t = TOOLS.find((x) => x.id === tool)!;
  const help = h('section', { class: 'card help' }, h('h3', {}, t.label), h('p', {}, t.help));
  if (tool === 'npc') {
    help.append(field('要放的 NPC', selectInput(
      Object.values(NPCS).map((n) => ({ value: n.id, label: `${n.title}${n.name}` })), npcPick, (v) => { npcPick = v; undoStack.pop(); },
    )));
  }
  panel.append(help);

  // selection
  if (sel) panel.append(renderSelection());

  // scene settings
  const s = h('section', { class: 'card' }, h('h3', {}, '場景設定'));
  s.append(
    field('場景代號', textInput(d.key, (v) => { d.key = v.trim(); }), '英文，存檔的檔名，例如 Forest'),
    field('場景名稱', textInput(d.title, (v) => { d.title = v; }), '玩家看到的名字，例如 松果森林'),
    field('格子大小', selectInput([16, 24, 32, 48].map((n) => ({ value: String(n), label: `${n} px（${Math.ceil(d.width / n)} × ${Math.ceil(d.height / n)} 格）` })), String(d.cell), (v) => resample(Number(v)))),
  );
  const bgBtn = h('button', { class: 'btn' }, d.background ? '更換背景圖' : '上傳背景圖');
  bgBtn.onclick = () => { fileInput.dataset.purpose = 'background'; fileInput.click(); };
  s.append(h('div', { class: 'field' }, h('span', {}, '背景圖'), bgBtn, h('small', {}, d.background ? d.background : `建議 ${d.width} × ${d.height}，PNG / JPG / WebP / SVG`)));

  const onMap = h('input', { type: 'checkbox' }) as HTMLInputElement;
  onMap.checked = !!d.map;
  onMap.onchange = () => { pushUndo(); d.map = onMap.checked ? { x: 50, y: 50 } : undefined; renderAll(); };
  s.append(h('label', { class: 'check' }, onMap, '顯示在雲島地圖上'));
  if (d.map) {
    const m = d.map;
    s.append(pair(field('地圖 X（%）', numInput(m.x, (v) => { m.x = Math.max(0, Math.min(100, v)); })), field('地圖 Y（%）', numInput(m.y, (v) => { m.y = Math.max(0, Math.min(100, v)); }))));
  }

  const bulk = h('div', { class: 'row' });
  const allWalk = h('button', { class: 'btn small' }, '全部可走');
  const allBlock = h('button', { class: 'btn small' }, '全部不可走');
  const invert = h('button', { class: 'btn small' }, '反轉');
  allWalk.onclick = () => { pushUndo(); d.walk = d.walk.map((r) => '1'.repeat(r.length)); renderAll(); };
  allBlock.onclick = () => { pushUndo(); d.walk = d.walk.map((r) => '0'.repeat(r.length)); renderAll(); };
  invert.onclick = () => { pushUndo(); d.walk = d.walk.map((r) => [...r].map((c) => (c === '1' ? '0' : '1')).join('')); renderAll(); };
  bulk.append(allWalk, allBlock, invert);
  s.append(h('div', { class: 'field' }, h('span', {}, '整張網格'), bulk));
  panel.append(s);

  // object list
  const list = h('section', { class: 'card' }, h('h3', {}, '場景物件'));
  const ul = h('ul', { class: 'objects' });
  const add = (kind: Kind, i: number, text: string, color: string) => {
    const li = h('li', { class: sel && sel.kind === kind && sel.i === i ? 'on' : '' }, h('i', { style: `background:${color}` }), text);
    li.onclick = () => { sel = { kind, i }; tool = 'select'; renderAll(); };
    ul.append(li);
  };
  d.spawns.forEach((x, i) => add('spawn', i, x.from ? `出生點：從${targetTitle(x.from)}來` : '出生點：預設', COLORS.spawn));
  d.exits.forEach((x, i) => add('exit', i, `出口 → ${targetTitle(x.target)}`, COLORS.exit));
  d.hotspots.forEach((x, i) => add('hotspot', i, `互動區：${x.name}`, COLORS.hotspot));
  d.npcs.forEach((x, i) => add('npc', i, `NPC：${NPCS[x.id as keyof typeof NPCS]?.name ?? x.id}`, COLORS.npc));
  d.layers.forEach((x, i) => add('layer', i, `前景 ${i + 1}：${x.image.split('/').pop()}`, COLORS.layer));
  if (!ul.children.length) ul.append(h('li', { class: 'empty' }, '還沒有物件'));
  list.append(ul);
  panel.append(list);
}

function renderSelection(): HTMLElement {
  const c = h('section', { class: 'card selected' });
  const del = h('button', { class: 'btn small danger' }, '刪除（Delete）');
  del.onclick = deleteSelected;
  if (!sel) return c;

  switch (sel.kind) {
    case 'exit': {
      const e = d.exits[sel.i];
      c.append(h('h3', {}, '出口'),
        field('前往場景', selectInput(sceneTargets().map((t) => ({ value: t.key, label: t.title })), e.target, (v) => { e.target = v; e.label = targetTitle(v); })),
        pair(field('站立 X', numInput(e.spot.x, (v) => { e.spot.x = v; })), field('站立 Y', numInput(e.spot.y, (v) => { e.spot.y = v; }))),
        h('small', { class: 'note' }, '圓點是玩家走過去的位置，要放在綠色可走格子上。出口不會畫任何東西，記得在背景圖上畫路標或小路。'));
      if (!walkable(cellAt(e.spot).c, cellAt(e.spot).r)) c.append(h('p', { class: 'warn' }, '⚠ 站立位置在不可走的格子上，玩家會停在最近的格子再離開。'));
      break;
    }
    case 'hotspot': {
      const hs = d.hotspots[sel.i];
      c.append(h('h3', {}, '互動區'),
        field('名稱', textInput(hs.name, (v) => { hs.name = v; })),
        field('動作', selectInput(HOTSPOT_ACTIONS.map((a) => ({ value: a.value, label: a.label })), hs.action, (v) => { hs.action = v as HotspotAction; })));
      if (hs.action === 'say' || hs.action === 'toast') c.append(field(hs.action === 'say' ? '角色說的話' : '提示文字', textInput(hs.text, (v) => { hs.text = v; }, { maxlength: '60' })));
      c.append(pair(field('站立 X', numInput(hs.spot.x, (v) => { hs.spot.x = v; })), field('站立 Y', numInput(hs.spot.y, (v) => { hs.spot.y = v; }))));
      if (!walkable(cellAt(hs.spot).c, cellAt(hs.spot).r)) c.append(h('p', { class: 'warn' }, '⚠ 站立位置在不可走的格子上。'));
      break;
    }
    case 'npc': {
      const n = d.npcs[sel.i];
      const flip = h('input', { type: 'checkbox' }) as HTMLInputElement;
      flip.checked = n.flip;
      flip.onchange = () => { pushUndo(); n.flip = flip.checked; renderAll(); };
      c.append(h('h3', {}, 'NPC'),
        field('角色', selectInput(Object.values(NPCS).map((x) => ({ value: x.id, label: `${x.title}${x.name}` })), n.id, (v) => {
          d.npcs = d.npcs.filter((o, i) => i === sel!.i || o.id !== v);
          n.id = v;
          sel = { kind: 'npc', i: d.npcs.indexOf(n) };
        })),
        pair(field('腳底 X', numInput(n.x, (v) => { n.x = v; })), field('腳底 Y', numInput(n.y, (v) => { n.y = v; }))),
        h('label', { class: 'check' }, flip, '面向左邊'),
        h('small', { class: 'note' }, '放在這裡的 NPC 會從原本的場景搬過來。'));
      break;
    }
    case 'layer': {
      const l = d.layers[sel.i];
      c.append(h('h3', {}, `前景圖層 ${sel.i + 1}`),
        h('small', { class: 'note' }, l.image),
        pair(field('X', numInput(l.x, (v) => { l.x = v; })), field('Y', numInput(l.y, (v) => { l.y = v; }))),
        field('遮擋線 Y', numInput(l.baseline, (v) => { l.baseline = v; }), '角色腳底在這條線上方時，會被這張圖擋住。通常設在樹幹或柱子的底部。'));
      break;
    }
    case 'spawn': {
      const s = d.spawns[sel.i];
      c.append(h('h3', {}, '出生點'),
        field('從哪裡來時出現在這', selectInput([{ value: '', label: '預設（地圖、回家後出門）' }, ...sceneTargets().map((t) => ({ value: t.key, label: `從${t.title}來` }))], s.from, (v) => { s.from = v; })),
        pair(field('X', numInput(s.x, (v) => { s.x = v; })), field('Y', numInput(s.y, (v) => { s.y = v; }))));
      if (!walkable(cellAt(s).c, cellAt(s).r)) c.append(h('p', { class: 'warn' }, '⚠ 出生點在不可走的格子上，存檔前請移到綠色區域。'));
      break;
    }
  }
  c.append(del);
  return c;
}

function renderHeader() {
  sceneSelect.innerHTML = '';
  const keys = new Set(scenes.map((s) => s.key));
  for (const s of scenes) sceneSelect.append(new Option(`${s.title}（${s.key}）`, s.key, false, s.key === savedKey && s.key === d.key));
  if (!keys.has(d.key) || savedKey !== d.key) sceneSelect.append(new Option(`${d.title}（${d.key}，未存檔）`, '__current', false, true));
  btnPlay.setAttribute('href', `${import.meta.env.BASE_URL}?scene=${encodeURIComponent(savedKey ?? '')}`);
  btnPlay.classList.toggle('disabled', !savedKey);
  document.title = `${dirty ? '● ' : ''}${d.title} · 雲島場景編輯器`;
}

function renderAll() {
  renderHeader();
  renderTools();
  renderPanel();
  draw();
}

/* ---------------- header actions ---------------- */

sceneSelect.addEventListener('change', () => {
  const next = scenes.find((s) => s.key === sceneSelect.value);
  if (!next) return;
  if (dirty && !confirm('目前的修改還沒存檔，確定要切換場景嗎？')) { renderHeader(); return; }
  d = clone(next);
  savedKey = next.key;
  sel = null;
  undoStack.length = 0;
  dirty = false;
  renderAll();
});

btnNew.onclick = () => {
  if (dirty && !confirm('目前的修改還沒存檔，確定要開新場景嗎？')) return;
  let n = 1;
  while (scenes.some((s) => s.key === `Scene${n}`)) n++;
  d = emptyScene(`Scene${n}`);
  savedKey = null;
  sel = null;
  undoStack.length = 0;
  dirty = false;
  tool = 'walk';
  setStatus('新場景：先在右邊上傳背景圖，再用筆刷把可以走的地方刷成綠色。');
  renderAll();
};
btnImport.onclick = () => jsonInput.click();
btnDownload.onclick = () => {
  const err = validate();
  if (err) setStatus(`提醒：${err}（仍然可以下載）`, 'error');
  download(`${d.key}.json`, JSON.stringify(d, null, 2));
};
btnSave.onclick = () => void saveToProject();

window.addEventListener('beforeunload', (e) => {
  if (dirty) e.preventDefault();
});

void (async () => {
  const ok = await loadScenes();
  if (scenes.length) {
    d = clone(scenes[0]);
    savedKey = scenes[0].key;
  }
  renderAll();
  if (!ok) setStatus('讀不到場景清單：請用 npm run dev 啟動後，再開 /editor.html。仍可編輯並「下載 JSON」。', 'error');
  else setStatus(scenes.length ? `已開啟「${d.title}」。` : '還沒有任何場景：上傳背景圖開始吧。');
})();
