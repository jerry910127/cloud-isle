import Phaser from 'phaser';
import { CELL, FurnitureDef, FURNITURE_BY_ID } from '../data/furniture';
import { state, persist } from './state';

/**
 * Player-uploaded furniture. The rules here are the ones in docs/自製家具圖片規範.md —
 * keep both in sync.
 */
export const SPEC = {
  /** px per cell in the uploaded file (the game shows it at CELL = 48) */
  cellPx: 96,
  maxCells: 4,
  maxHeightPx: 384,
  maxBytes: 2 * 1024 * 1024,
  maxItems: 60,
};

export type CustomLayer = 'object' | 'floor';

export interface CustomRecord {
  id: string;
  name: string;
  w: number;
  h: number;
  layer: CustomLayer;
  /** extra height above the footprint, in file px */
  heightPx: number;
  /** original PNGs as data URLs */
  img0: string;
  img1?: string;
  created: number;
}

/** Uploaded furniture, in upload order. Also registered in FURNITURE_BY_ID. */
export const CUSTOM_FURNITURE: FurnitureDef[] = [];
const records = new Map<string, CustomRecord>();

// ---------- IndexedDB ----------

const DB = 'cloud-isle-assets';
const STORE = 'furniture';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); resolve(req.result); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

// ---------- registry ----------

function toDef(r: CustomRecord): FurnitureDef {
  return {
    id: r.id,
    name: r.name,
    kind: 'custom',
    w: r.w,
    h: r.h,
    height: Math.round(r.heightPx / 2),
    layer: r.layer,
    colors: { top: 0, front: 0, accent: 0 },
    price: 0,
    custom: { rotatable: !!r.img1 },
  };
}

function register(r: CustomRecord) {
  records.set(r.id, r);
  const def = toDef(r);
  const i = CUSTOM_FURNITURE.findIndex((d) => d.id === r.id);
  if (i >= 0) CUSTOM_FURNITURE[i] = def;
  else CUSTOM_FURNITURE.push(def);
  FURNITURE_BY_ID[r.id] = def;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('圖片讀取失敗'));
    img.src = src;
  });
}

/** Downscales a 96px-per-cell image to the game's 48px-per-cell texture. */
async function addTexture(textures: Phaser.Textures.TextureManager, key: string, src: string) {
  const img = await loadImage(src);
  const scale = CELL / SPEC.cellPx;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (textures.exists(key)) textures.remove(key);
  textures.addCanvas(key, canvas);
}

async function addTextures(textures: Phaser.Textures.TextureManager, r: CustomRecord) {
  await addTexture(textures, `${r.id}_0`, r.img0);
  if (r.img1) await addTexture(textures, `${r.id}_1`, r.img1);
}

/** Reads every uploaded item from IndexedDB and makes its textures. Never throws. */
export async function loadCustomFurniture(textures: Phaser.Textures.TextureManager) {
  let all: CustomRecord[] = [];
  try {
    all = await tx<CustomRecord[]>('readonly', (s) => s.getAll() as IDBRequest<CustomRecord[]>);
  } catch {
    return; // IndexedDB unavailable (private window etc.): no custom furniture
  }
  all.sort((a, b) => a.created - b.created);
  for (const r of all) {
    try {
      register(r);
      await addTextures(textures, r);
    } catch {
      /* skip a broken record */
    }
  }
}

export async function saveCustom(textures: Phaser.Textures.TextureManager, r: CustomRecord) {
  await tx('readwrite', (s) => s.put(r));
  register(r);
  await addTextures(textures, r);
}

/** Deletes an uploaded item and removes every placed copy of it. */
export async function deleteCustom(textures: Phaser.Textures.TextureManager, id: string) {
  await tx('readwrite', (s) => s.delete(id));
  records.delete(id);
  const i = CUSTOM_FURNITURE.findIndex((d) => d.id === id);
  if (i >= 0) CUSTOM_FURNITURE.splice(i, 1);
  delete FURNITURE_BY_ID[id];
  for (const k of [`${id}_0`, `${id}_1`]) if (textures.exists(k)) textures.remove(k);
  state.placed = state.placed.filter((p) => p.id !== id);
  state.yardPlaced = (state.yardPlaced ?? []).filter((p) => p.id !== id);
  persist();
}

export const customCount = () => CUSTOM_FURNITURE.length;

// ---------- checking uploads against the spec ----------

export interface CheckedImage {
  file: File;
  dataUrl: string;
  img: HTMLImageElement;
}

export async function readFile(file: File): Promise<CheckedImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(file);
  });
  const img = await loadImage(dataUrl);
  return { file, dataUrl, img };
}

export interface Check {
  ok: boolean;
  /** warnings don't block the upload */
  warn?: boolean;
  text: string;
}

/** Corners fully opaque usually means the background wasn't removed. */
function cornersTransparent(img: HTMLImageElement) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const pts = [[0, 0], [c.width - 1, 0], [0, c.height - 1], [c.width - 1, c.height - 1]];
  return pts.filter(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3] < 32).length >= 3;
}

export function checkImages(
  w: number,
  h: number,
  layer: CustomLayer,
  front: CheckedImage | null,
  turned: CheckedImage | null,
): { checks: Check[]; heightPx: number; ok: boolean } {
  const C = SPEC.cellPx;
  const checks: Check[] = [];
  let heightPx = 0;
  if (!front) return { checks: [{ ok: false, text: '還沒選正面圖' }], heightPx, ok: false };

  const fw = front.img.naturalWidth;
  const fh = front.img.naturalHeight;
  checks.push({ ok: front.file.type === 'image/png', text: `檔案格式是 PNG（目前：${front.file.type || '未知'}）` });
  checks.push({ ok: front.file.size <= SPEC.maxBytes, text: `檔案 2 MB 以內（目前：${(front.file.size / 1024 / 1024).toFixed(2)} MB）` });
  checks.push({ ok: fw === w * C, text: `寬度 = 寬 ${w} × 96 = ${w * C} px（目前：${fw} px）` });
  heightPx = fh - h * C;
  if (layer === 'floor') {
    checks.push({ ok: heightPx === 0, text: `地毯的高度 = 深 ${h} × 96 = ${h * C} px（目前：${fh} px）` });
  } else {
    checks.push({
      ok: heightPx >= 0 && heightPx <= SPEC.maxHeightPx,
      text: `高度在 ${h * C}～${h * C + SPEC.maxHeightPx} px 之間（深 ${h} × 96 + 0～384；目前：${fh} px）`,
    });
  }
  checks.push({ ok: cornersTransparent(front.img), warn: true, text: '背景是透明的（四個角落應該要透明）' });

  if (turned) {
    const tw = turned.img.naturalWidth;
    const th = turned.img.naturalHeight;
    checks.push({ ok: turned.file.type === 'image/png' && turned.file.size <= SPEC.maxBytes, text: '轉向圖是 2 MB 以內的 PNG' });
    checks.push({
      ok: tw === h * C && th === w * C + heightPx,
      text: `轉向圖 = ${h * C} × ${w * C + Math.max(0, heightPx)} px（目前：${tw} × ${th}）`,
    });
  }

  const ok = checks.every((c) => c.ok || c.warn);
  return { checks, heightPx, ok };
}

/** Reads `名稱__2x1__物件(__轉).png`. */
export function parseFileName(name: string) {
  const base = name.replace(/\.png$/i, '');
  const parts = base.split('__');
  const out: { name?: string; w?: number; h?: number; layer?: CustomLayer; turned?: boolean } = {};
  if (parts[0]) out.name = parts[0].slice(0, 12);
  const size = parts[1]?.match(/^(\d)x(\d)$/i);
  if (size) { out.w = +size[1]; out.h = +size[2]; }
  const t = parts[2]?.toLowerCase();
  if (t === '物件' || t === 'obj') out.layer = 'object';
  if (t === '地毯' || t === 'rug') out.layer = 'floor';
  out.turned = parts[3] === '轉' || parts[3]?.toLowerCase() === 'r';
  return out;
}

/** A guide PNG at the exact size for this footprint: footprint zone, height zone, anchor. */
export function templatePng(w: number, h: number, heightPx: number, turned = false): string {
  const C = SPEC.cellPx;
  const cw = turned ? h : w;
  const ch = turned ? w : h;
  const W = cw * C;
  const H = ch * C + heightPx;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  // height zone
  if (heightPx > 0) {
    g.fillStyle = 'rgba(242, 193, 78, 0.18)';
    g.fillRect(0, 0, W, heightPx);
    g.setLineDash([8, 6]);
    g.strokeStyle = 'rgba(217, 161, 47, 0.9)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, W - 2, heightPx - 2);
    g.setLineDash([]);
  }
  // footprint cells
  g.fillStyle = 'rgba(47, 111, 143, 0.14)';
  g.fillRect(0, heightPx, W, ch * C);
  g.strokeStyle = 'rgba(47, 111, 143, 0.7)';
  g.lineWidth = 2;
  for (let x = 0; x <= cw; x++) {
    g.beginPath();
    g.moveTo(Math.min(x * C, W - 1), heightPx);
    g.lineTo(Math.min(x * C, W - 1), H);
    g.stroke();
  }
  for (let y = 0; y <= ch; y++) {
    g.beginPath();
    g.moveTo(0, Math.min(heightPx + y * C, H - 1));
    g.lineTo(W, Math.min(heightPx + y * C, H - 1));
    g.stroke();
  }
  // anchor
  g.fillStyle = 'rgba(232, 93, 63, 0.95)';
  g.beginPath();
  g.arc(6, H - 6, 6, 0, Math.PI * 2);
  g.fill();
  g.font = 'bold 14px sans-serif';
  g.fillStyle = 'rgba(59, 42, 32, 0.8)';
  if (heightPx >= 24) g.fillText('高度區', 8, 20);
  g.fillText(`佔地 ${cw}×${ch}`, 8, heightPx + 20);
  g.fillText('錨點', 16, H - 10);
  return c.toDataURL('image/png');
}
