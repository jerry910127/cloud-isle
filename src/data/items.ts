/**
 * Backpack items that aren't clothes:
 * - collectibles (搜集品): things you find, kept with a count
 * - special items (特殊道具): mail you are carrying for delivery quests
 */

export interface Collectible {
  id: string;
  name: string;
  desc: string;
  /** coins paid by the fish seller when caught (0 = nothing) */
  coins: number;
  /** relative chance when fishing */
  weight: number;
  /** icon colours */
  color: number;
  accent: number;
  kind: 'fish' | 'boot';
}

export const COLLECTIBLES: Collectible[] = [
  { id: 'fish-sardine', name: '小沙丁魚', desc: '碼頭最常見的小魚，成群結隊地游。', coins: 6, weight: 40, color: 0x9fb7c9, accent: 0x6c8fa8, kind: 'fish' },
  { id: 'fish-bluefin', name: '藍鰭小魚', desc: '鰭是漂亮的藍色，游得很快。', coins: 12, weight: 28, color: 0x5a8fb0, accent: 0x2f6f8f, kind: 'fish' },
  { id: 'fish-puffer', name: '圓滾河豚', desc: '一緊張就會鼓成一顆球。', coins: 20, weight: 14, color: 0xf2c14e, accent: 0xd9a12f, kind: 'fish' },
  { id: 'fish-rainbow', name: '彩虹魚', desc: '鱗片會反射出彩虹，很少見！', coins: 40, weight: 6, color: 0xf29a8e, accent: 0xb38bd6, kind: 'fish' },
  { id: 'boot-old', name: '舊靴子', desc: '不知道是誰掉進海裡的……', coins: 0, weight: 12, color: 0x8b5e3c, accent: 0x6b4426, kind: 'boot' },
];

export const COLLECTIBLE_BY_ID: Record<string, Collectible> = Object.fromEntries(COLLECTIBLES.map((c) => [c.id, c]));

/** Icon texture for a piece of mail, by the quest's item word. */
export const MAIL_ICON: Record<string, string> = {
  包裹: 'item_parcel',
  明信片: 'item_postcard',
  訂貨單: 'item_order',
  掛號信: 'item_registered',
  回信: 'item_letter',
  信: 'item_letter',
};
