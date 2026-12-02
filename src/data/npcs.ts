export type NpcId = 'postmaster' | 'tao' | 'mumu' | 'hai' | 'deng';

export interface NpcLook {
  skin: number;
  body: number;
  legs: number;
  hat: 'cap' | 'beanie' | 'bow' | 'rainhat' | 'none';
  hatColor: number;
  hair?: number;
  beard?: number;
  /** round animal-style ears */
  ears?: number;
  apron?: number;
  stripes?: number;
}

export interface NpcDef {
  id: NpcId;
  name: string;
  title: string;
  scene: string;
  /** feet position; undefined = not standing in the world (drawn elsewhere, e.g. inside the stall) */
  x?: number;
  y?: number;
  flip?: boolean;
  look: NpcLook;
  idle: string[];
}

export const SCENE_NAMES: Record<string, string> = {
  Plaza: '摩爾城堡',
  Pier: '神秘湖碼頭',
  Home: '我的家園',
  House: '我的小屋',
};

export const NPCS: Record<NpcId, NpcDef> = {
  postmaster: {
    id: 'postmaster', name: '鷺伯', title: '郵局局長', scene: 'Plaza', x: 164, y: 360, flip: false,
    look: { skin: 0xf0c8a0, body: 0x2c4a6b, legs: 0x22364d, hat: 'cap', hatColor: 0x2c4a6b, hair: 0xd8d8d8, beard: 0xe6e6e6 },
    idle: ['郵差的工作，就是把大家的心意送到。', '今天的信不多，去碼頭吹吹海風也不錯。', '信件要準時，笑容要記得帶上。'],
  },
  tao: {
    id: 'tao', name: '小桃', title: '廣場的孩子', scene: 'Plaza', x: 384, y: 456,
    look: { skin: 0xf6d2b4, body: 0xf29a8e, legs: 0xf6d2b4, hat: 'bow', hatColor: 0xe85d3f, hair: 0x5a3a22 },
    idle: ['騎士雕像好威風喔！', '我長大也要當郵差！', '你有看到海鷗嗎？牠們好會飛。'],
  },
  mumu: {
    id: 'mumu', name: '木木', title: '雲朵家具舖店長', scene: 'Plaza',
    look: { skin: 0xe8bf92, body: 0xf4f1ea, legs: 0x6b5a4a, hat: 'none', hatColor: 0, ears: 0xd9a77a, apron: 0x5fae5a },
    idle: ['歡迎光臨！'],
  },
  hai: {
    id: 'hai', name: '老海', title: '碼頭漁夫', scene: 'Pier', x: 248, y: 392,
    look: { skin: 0xd9a77a, body: 0x5a8fb0, legs: 0x3b4a55, hat: 'rainhat', hatColor: 0xf2c14e, beard: 0x8a8a8a },
    idle: ['今天的浪不錯，魚應該很多。', '釣魚要有耐心，跟送信一樣。', '碼頭盡頭那個點最好釣。'],
  },
  deng: {
    id: 'deng', name: '小燈', title: '燈塔看守員', scene: 'Pier', x: 472, y: 288, flip: false,
    look: { skin: 0xf3c9a1, body: 0xfdf8ef, legs: 0x2f6f8f, hat: 'beanie', hatColor: 0x2f6f8f, stripes: 0x2f6f8f },
    idle: ['燈塔每天晚上都要點亮，船才找得到路。', '從燈塔上可以看到整座雲島喔。', '風大的時候，要抓緊欄杆。'],
  },
};

export const npcLabel = (id: NpcId) => `${NPCS[id].title}${NPCS[id].name}`;
