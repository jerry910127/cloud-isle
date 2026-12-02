export const CELL = 48;

export type FurnitureKind =
  | 'bed' | 'table' | 'chair' | 'sofa' | 'plant' | 'lamp' | 'rug' | 'shelf'
  | 'roundtable' | 'aquarium' | 'wardrobe'
  /** player-uploaded image, see docs/自製家具圖片規範.md */
  | 'custom';

export interface FurnitureDef {
  id: string;
  name: string;
  kind: FurnitureKind;
  /** footprint in cells at rotation 0 */
  w: number;
  h: number;
  /** visual height in px above the footprint */
  height: number;
  /** 'floor' items (rugs) sit under everything and don't block walking */
  layer: 'floor' | 'object';
  colors: { top: number; front: number; accent: number };
  price: number;
  /** set on player-uploaded furniture: free and unlimited, can rotate only with a rotated image */
  custom?: { rotatable: boolean };
}

export const FURNITURE: FurnitureDef[] = [
  { id: 'bed', name: '單人床', kind: 'bed', w: 2, h: 3, height: 18, layer: 'object',
    colors: { top: 0x9b6b43, front: 0x7a5232, accent: 0x7fb3d5 }, price: 120 },
  { id: 'table', name: '原木方桌', kind: 'table', w: 2, h: 2, height: 24, layer: 'object',
    colors: { top: 0xd9a066, front: 0xa8743f, accent: 0xf4f1ea }, price: 60 },
  { id: 'chair', name: '小木椅', kind: 'chair', w: 1, h: 1, height: 16, layer: 'object',
    colors: { top: 0xe0b07a, front: 0x9a6332, accent: 0xc98b4f }, price: 25 },
  { id: 'sofa', name: '雲朵沙發', kind: 'sofa', w: 3, h: 1, height: 22, layer: 'object',
    colors: { top: 0xf0a8a0, front: 0xd4847c, accent: 0xf7c9c3 }, price: 150 },
  { id: 'plant', name: '圓葉盆栽', kind: 'plant', w: 1, h: 1, height: 40, layer: 'object',
    colors: { top: 0xc8693e, front: 0xa5512c, accent: 0x5fae5a }, price: 30 },
  { id: 'lamp', name: '暖光立燈', kind: 'lamp', w: 1, h: 1, height: 56, layer: 'object',
    colors: { top: 0x6b5a4a, front: 0x4f4236, accent: 0xffe08a }, price: 45 },
  { id: 'rug', name: '海浪地毯', kind: 'rug', w: 3, h: 2, height: 0, layer: 'floor',
    colors: { top: 0x7cc4d8, front: 0x5aa9c0, accent: 0xe9f6fa }, price: 80 },
  { id: 'shelf', name: '書架', kind: 'shelf', w: 2, h: 1, height: 64, layer: 'object',
    colors: { top: 0xb07a4a, front: 0x8d5c33, accent: 0x5b3a1e }, price: 90 },
  { id: 'roundtable', name: '小圓桌', kind: 'roundtable', w: 1, h: 1, height: 22, layer: 'object',
    colors: { top: 0xf4f1ea, front: 0xc9b99a, accent: 0xe85d3f }, price: 35 },
  { id: 'aquarium', name: '小魚缸', kind: 'aquarium', w: 2, h: 1, height: 44, layer: 'object',
    colors: { top: 0x6b5a4a, front: 0x4f4236, accent: 0x8fd3e8 }, price: 110 },
  { id: 'wardrobe', name: '雙門衣櫃', kind: 'wardrobe', w: 2, h: 1, height: 80, layer: 'object',
    colors: { top: 0xe8d2b0, front: 0xd4b88f, accent: 0x9a7650 }, price: 130 },
];

export const sellPrice = (def: FurnitureDef) => Math.floor(def.price / 2);

export const FURNITURE_BY_ID: Record<string, FurnitureDef> =
  Object.fromEntries(FURNITURE.map((f) => [f.id, f]));

export function footprint(def: FurnitureDef, rot: number) {
  return rot % 2 ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
}
