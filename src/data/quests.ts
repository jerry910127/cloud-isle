import { NpcId } from './npcs';

export interface StoryQuest {
  id: string;
  title: string;
  giver: NpcId;
  to: NpcId;
  /** what the player carries */
  item: string;
  /** quest id that must be finished first */
  requires?: string;
  offer: string[];
  deliver: string[];
  coins: number;
  rewardItem?: string;
}

/** Story deliveries, offered in order as their requirements are met. */
export const STORY: StoryQuest[] = [
  {
    id: 'parcel-hai',
    title: '老海的包裹',
    giver: 'postmaster',
    to: 'hai',
    item: '包裹',
    offer: [
      '你就是新來的見習郵差吧？歡迎來到雲島郵局！',
      '第一份工作：把這個包裹送去浪花碼頭，交給漁夫老海。',
      '從廣場右邊的路標就能走到碼頭。',
    ],
    deliver: ['喔！是我訂的新漁網！', '謝啦，小郵差。下次來釣魚，我教你幾招。'],
    coins: 30,
  },
  {
    id: 'reply-hai',
    title: '老海的回信',
    giver: 'hai',
    to: 'postmaster',
    item: '回信',
    requires: 'parcel-hai',
    offer: ['對了，順便幫我把這封回信帶給鷺伯好嗎？', '我們是老朋友了，好久沒聯絡。'],
    deliver: ['老海終於回信了！這傢伙，字還是一樣歪歪扭扭的。', '辛苦你啦。'],
    coins: 20,
  },
  {
    id: 'postcard-tao',
    title: '給小桃的明信片',
    giver: 'postmaster',
    to: 'tao',
    item: '明信片',
    requires: 'parcel-hai',
    offer: ['這張明信片是寄給噴水池旁邊的小桃的。', '是她奶奶從遠方寄來的，她一定會很開心。'],
    deliver: ['是奶奶寄來的明信片！上面畫了好多星星！', '謝謝郵差！我要把它貼在床頭。'],
    coins: 20,
  },
  {
    id: 'order-mumu',
    title: '家具舖的訂貨單',
    giver: 'postmaster',
    to: 'mumu',
    item: '訂貨單',
    requires: 'postcard-tao',
    offer: ['木木的家具舖來了新的訂貨單。', '幫我送去給她吧，就在廣場左邊的攤位。'],
    deliver: ['新的訂貨單！這批木料終於要到了。', '謝謝你跑一趟，這盆小盆栽送你，放在家裡很可愛喔。'],
    coins: 25,
    rewardItem: 'plant',
  },
  {
    id: 'letter-deng',
    title: '燈塔的來信',
    giver: 'postmaster',
    to: 'deng',
    item: '掛號信',
    requires: 'reply-hai',
    offer: ['這封掛號信是給燈塔看守員小燈的，很重要。', '小燈平常會在碼頭上看船，你去那邊找找。'],
    deliver: [
      '是新燈泡的出貨通知！太好了，燈塔的燈快不亮了。',
      '舊的那盞暖光立燈我用不到了，送給你吧！',
    ],
    coins: 40,
    rewardItem: 'lamp',
  },
];

export const STORY_BY_ID: Record<string, StoryQuest> = Object.fromEntries(STORY.map((q) => [q.id, q]));

/** Lines for the repeatable everyday letters. */
export const ODD_OFFER = (toLabel: string) => [`這裡有一封寄給${toLabel}的信。`, '可以幫忙送過去嗎？'];
export const ODD_THANKS = ['有我的信？謝謝你！', '辛苦了，郵差！', '哇，是誰寄來的呢？謝謝！'];
