export type Slot = 'hair' | 'hat' | 'neck' | 'body' | 'shoes' | 'hand' | 'bg' | 'skin';

export interface ClothingDef {
  id: string;
  slot: Slot;
  name: string;
  /** 0 = free, owned from the start */
  price: number;
  style: string;
  color: number;
  accent?: number;
  /** body slot: trouser colour and cut */
  legs?: number;
  legStyle?: 'long' | 'shorts';
  /** bg slot: CSS background for the character card */
  css?: string;
}

/** Card layout: slots on the left and right of the character, in display order. */
export const SLOTS: { slot: Slot; label: string; side: 'left' | 'right' }[] = [
  { slot: 'hair', label: '髮型', side: 'left' },
  { slot: 'hat', label: '帽子', side: 'left' },
  { slot: 'neck', label: '頸部', side: 'left' },
  { slot: 'skin', label: '膚色', side: 'left' },
  { slot: 'body', label: '服裝', side: 'right' },
  { slot: 'shoes', label: '鞋子', side: 'right' },
  { slot: 'hand', label: '手持', side: 'right' },
  { slot: 'bg', label: '背景', side: 'right' },
];

export const CLOTHES: ClothingDef[] = [
  // hair
  { id: 'hair-short', slot: 'hair', name: '棕色短髮', price: 0, style: 'short', color: 0x6b4426 },
  { id: 'hair-short-black', slot: 'hair', name: '黑色短髮', price: 0, style: 'short', color: 0x2e2520 },
  { id: 'hair-bob', slot: 'hair', name: '妹妹頭', price: 35, style: 'bob', color: 0x3b2a20 },
  { id: 'hair-long', slot: 'hair', name: '長直髮', price: 40, style: 'long', color: 0x8a5a3a },
  { id: 'hair-pigtails', slot: 'hair', name: '雙馬尾', price: 50, style: 'pigtails', color: 0xd98058 },
  { id: 'hair-curly', slot: 'hair', name: '蓬蓬捲髮', price: 45, style: 'curly', color: 0xe3b65c },

  // hats
  { id: 'hat-post', slot: 'hat', name: '郵差帽', price: 0, style: 'cap', color: 0xe85d3f, accent: 0xf8e08e },
  { id: 'hat-post-blue', slot: 'hat', name: '藍色郵差帽', price: 0, style: 'cap', color: 0x2f6f8f, accent: 0xf8e08e },
  { id: 'hat-none', slot: 'hat', name: '不戴帽子', price: 0, style: 'none', color: 0 },
  { id: 'hat-beanie', slot: 'hat', name: '黃色毛帽', price: 40, style: 'beanie', color: 0xf2c14e },
  { id: 'hat-bow', slot: 'hat', name: '粉紅蝴蝶結', price: 30, style: 'bow', color: 0xf29a8e },
  { id: 'hat-straw', slot: 'hat', name: '海邊草帽', price: 60, style: 'straw', color: 0xe8cf8e, accent: 0xe85d3f },
  { id: 'hat-crown', slot: 'hat', name: '小皇冠', price: 150, style: 'crown', color: 0xf2c14e, accent: 0xe85d3f },

  // neck
  { id: 'neck-none', slot: 'neck', name: '不戴', price: 0, style: 'none', color: 0 },
  { id: 'neck-scarf', slot: 'neck', name: '紅色圍巾', price: 35, style: 'scarf', color: 0xe85d3f },
  { id: 'neck-bowtie', slot: 'neck', name: '藍色領結', price: 30, style: 'bowtie', color: 0x2f6f8f },
  { id: 'neck-star', slot: 'neck', name: '星星項鍊', price: 45, style: 'necklace', color: 0xf2c14e },
  { id: 'neck-bell', slot: 'neck', name: '小鈴鐺', price: 25, style: 'bell', color: 0xe85d3f, accent: 0xf2c14e },

  // outfits (top + trousers)
  { id: 'top-post', slot: 'body', name: '郵差制服', price: 0, style: 'jacket', color: 0x2f6f8f, accent: 0xf8e08e, legs: 0x2c3e57, legStyle: 'long' },
  { id: 'top-tee', slot: 'body', name: 'T 恤短褲', price: 0, style: 'tee', color: 0xfdf8ef, legs: 0xc9a275, legStyle: 'shorts' },
  { id: 'top-hoodie', slot: 'body', name: '粉色帽 T', price: 50, style: 'hoodie', color: 0xf0a8a0, legs: 0x2c3e57, legStyle: 'long' },
  { id: 'top-stripes', slot: 'body', name: '海軍條紋裝', price: 55, style: 'stripes', color: 0xfdf8ef, accent: 0x2c4a6b, legs: 0xe85d3f, legStyle: 'shorts' },
  { id: 'top-rain', slot: 'body', name: '黃色雨衣', price: 70, style: 'rain', color: 0xf2c14e, accent: 0xd9a12f, legs: 0x2c3e57, legStyle: 'long' },
  { id: 'top-overalls', slot: 'body', name: '牛仔吊帶褲', price: 60, style: 'overalls', color: 0xfdf8ef, accent: 0x5a8fb0, legs: 0x5a8fb0, legStyle: 'long' },
  { id: 'top-green', slot: 'body', name: '森林毛衣', price: 55, style: 'sweater', color: 0x5fae5a, accent: 0xfdf8ef, legs: 0x6b4a33, legStyle: 'long' },

  // shoes
  { id: 'shoes-brown', slot: 'shoes', name: '棕色皮鞋', price: 0, style: 'shoes', color: 0x6b4426 },
  { id: 'shoes-sneakers', slot: 'shoes', name: '白色球鞋', price: 0, style: 'sneakers', color: 0xfdf8ef, accent: 0xe85d3f },
  { id: 'shoes-boots', slot: 'shoes', name: '黃色雨鞋', price: 45, style: 'boots', color: 0xf2c14e },
  { id: 'shoes-sandals', slot: 'shoes', name: '海灘涼鞋', price: 30, style: 'sandals', color: 0x5fae5a },

  // hand
  { id: 'acc-satchel', slot: 'hand', name: '郵差包', price: 0, style: 'satchel', color: 0x9c6631 },
  { id: 'hand-none', slot: 'hand', name: '空手', price: 0, style: 'none', color: 0 },
  { id: 'hand-letter', slot: 'hand', name: '一封信', price: 0, style: 'letter', color: 0xfdf8ef, accent: 0xe85d3f },
  { id: 'hand-flowers', slot: 'hand', name: '小花束', price: 40, style: 'flowers', color: 0xf29a8e, accent: 0xf2c14e },
  { id: 'hand-balloon', slot: 'hand', name: '紅氣球', price: 50, style: 'balloon', color: 0xe85d3f },
  { id: 'hand-umbrella', slot: 'hand', name: '藍雨傘', price: 45, style: 'umbrella', color: 0x2f6f8f },
  { id: 'hand-rod', slot: 'hand', name: '小釣竿', price: 35, style: 'rod', color: 0x8b5e3c },

  // card backgrounds
  { id: 'bg-sky', slot: 'bg', name: '晴空', price: 0, style: 'bg', color: 0, css: 'linear-gradient(#bfe3f2, #fdf8ef)' },
  { id: 'bg-sea', slot: 'bg', name: '浪花海邊', price: 0, style: 'bg', color: 0, css: 'linear-gradient(#cde9f5 0 48%, #6fbcd3 48% 72%, #f1dfb0 72%)' },
  { id: 'bg-post', slot: 'bg', name: '航空信封', price: 30, style: 'bg', color: 0, css: 'linear-gradient(#fffaf0, #fffaf0) padding-box, repeating-linear-gradient(-45deg, #e85d3f 0 12px, #fffaf0 12px 24px, #2f6f8f 24px 36px, #fffaf0 36px 48px) border-box' },
  { id: 'bg-flowers', slot: 'bg', name: '花田', price: 50, style: 'bg', color: 0, css: 'radial-gradient(circle at 20% 80%, #f29a8e 0 6px, transparent 7px), radial-gradient(circle at 70% 88%, #f2c14e 0 6px, transparent 7px), radial-gradient(circle at 45% 70%, #fdf8ef 0 5px, transparent 6px), radial-gradient(circle at 85% 66%, #f29a8e 0 5px, transparent 6px), linear-gradient(#cde9f5 0 55%, #9ed36a 55%)' },
  { id: 'bg-sunset', slot: 'bg', name: '夕陽', price: 40, style: 'bg', color: 0, css: 'linear-gradient(#f7b27a, #f29a8e 55%, #6c8fc7)' },
  { id: 'bg-stars', slot: 'bg', name: '星空', price: 60, style: 'bg', color: 0, css: 'radial-gradient(circle at 15% 20%, #fff 0 1.5px, transparent 2px), radial-gradient(circle at 70% 12%, #fff 0 2px, transparent 2.5px), radial-gradient(circle at 40% 35%, #ffe08a 0 1.5px, transparent 2px), radial-gradient(circle at 85% 40%, #fff 0 1.5px, transparent 2px), radial-gradient(circle at 25% 55%, #fff 0 1px, transparent 1.5px), linear-gradient(#1f3b4d, #3b4a7a)' },

  // skin tones (all free)
  { id: 'skin-1', slot: 'skin', name: '膚色一', price: 0, style: 'skin', color: 0xf3c9a1 },
  { id: 'skin-2', slot: 'skin', name: '膚色二', price: 0, style: 'skin', color: 0xe0ac7e },
  { id: 'skin-3', slot: 'skin', name: '膚色三', price: 0, style: 'skin', color: 0xb97d52 },
  { id: 'skin-4', slot: 'skin', name: '膚色四', price: 0, style: 'skin', color: 0x8a5a3a },
];

export const CLOTHES_BY_ID: Record<string, ClothingDef> = Object.fromEntries(CLOTHES.map((c) => [c.id, c]));

export type Outfit = Record<Slot, string>;

export const DEFAULT_OUTFIT: Outfit = {
  hair: 'hair-short',
  hat: 'hat-post',
  neck: 'neck-none',
  body: 'top-post',
  shoes: 'shoes-brown',
  hand: 'acc-satchel',
  bg: 'bg-sky',
  skin: 'skin-1',
};

/** Slots that change the in-game sprite (the background only shows on the card). */
export const WORN: Slot[] = ['hair', 'hat', 'neck', 'body', 'shoes', 'hand', 'skin'];

/** Fill in missing / unknown / wrong-slot ids (old saves). */
export function normalizeOutfit(raw: Partial<Record<string, string>> | undefined): Outfit {
  // earlier saves had top / pants / acc slots
  const o = { ...raw };
  if (!o.body && o.top) o.body = o.top;
  if (!o.neck && o.acc === 'acc-scarf') o.neck = 'neck-scarf';
  if (!o.hand && o.acc === 'acc-satchel') o.hand = 'acc-satchel';
  const out = { ...DEFAULT_OUTFIT };
  for (const s of Object.keys(out) as Slot[]) {
    const id = o?.[s];
    if (id && CLOTHES_BY_ID[id]?.slot === s) out[s] = id;
  }
  return out;
}

/** Postal rank shown on the card, by letters delivered. */
export function rank(delivered: number) {
  if (delivered >= 30) return '雲島傳奇郵差';
  if (delivered >= 15) return '資深郵差';
  if (delivered >= 5) return '正式郵差';
  return '見習郵差';
}
