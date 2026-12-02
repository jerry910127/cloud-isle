import Phaser from 'phaser';
import { NPCS, NpcId, SCENE_NAMES, npcLabel } from '../data/npcs';
import { STORY, STORY_BY_ID, StoryQuest, ODD_OFFER, ODD_THANKS } from '../data/quests';
import { FURNITURE_BY_ID } from '../data/furniture';
import { state, persist, ActiveQuest } from './state';
import { dialog, Speaker } from './dialog';
import * as ui from './ui';

export const MAX_CARRY = 3;

const speaker = (id: NpcId): Speaker => ({ name: NPCS[id].name, title: NPCS[id].title, texture: `npc_${id}` });
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Next story quest this NPC can hand out, if any. */
function nextStory(id: NpcId): StoryQuest | undefined {
  const q = state.quests;
  return STORY.find((s) =>
    s.giver === id &&
    !q.done.includes(s.id) &&
    !q.active.some((a) => a.id === s.id) &&
    (!s.requires || q.done.includes(s.requires)),
  );
}

function storyFinished() {
  return STORY.every((s) => state.quests.done.includes(s.id));
}

/** Marker shown above an NPC: ✉ = you carry mail for them, ! = they have work for you. */
export function marker(id: NpcId): string {
  const q = state.quests;
  if (q.active.some((a) => a.to === id)) return '✉';
  if (nextStory(id)) return '!';
  if (id === 'postmaster' && q.active.length === 0 && storyFinished()) return '!';
  return '';
}

function accept(a: ActiveQuest) {
  state.quests.active.push(a);
  persist();
  const to = NPCS[a.to as NpcId];
  ui.toast(`收到${a.item}！送去${SCENE_NAMES[to.scene]}給${to.name}`, 3500);
}

async function deliver(scene: Phaser.Scene, id: NpcId, a: ActiveQuest) {
  const story = STORY_BY_ID[a.id];
  await dialog(scene, speaker(id), story ? story.deliver : [pick(ODD_THANKS)], ['不客氣']);
  const q = state.quests;
  q.active = q.active.filter((x) => x !== a);
  if (story) q.done.push(story.id);
  q.delivered++;
  state.coins += a.coins;
  let msg = `送達「${a.title}」！獲得 ${a.coins} 金幣`;
  if (a.rewardItem && FURNITURE_BY_ID[a.rewardItem]) {
    state.inventory[a.rewardItem] = (state.inventory[a.rewardItem] ?? 0) + 1;
    msg += `和${FURNITURE_BY_ID[a.rewardItem].name}`;
  }
  persist();
  ui.setCoins(state.coins);
  ui.toast(msg, 3500);
}

function oddLetter(): ActiveQuest {
  const n = state.quests.delivered + state.quests.active.length + 1;
  const targets = (Object.keys(NPCS) as NpcId[]).filter(
    (id) => id !== 'postmaster' && !state.quests.active.some((a) => a.to === id),
  );
  const to = pick(targets.length ? targets : (['tao', 'hai'] as NpcId[]));
  return { id: `odd-${n}`, title: `給${NPCS[to].name}的信`, to, item: '信', coins: Phaser.Math.Between(10, 18) };
}

/** Everything that happens when the player talks to an NPC. */
export async function talk(scene: Phaser.Scene, id: NpcId) {
  const mine = state.quests.active.filter((a) => a.to === id);
  for (const a of mine) await deliver(scene, id, a);

  const offer = nextStory(id);
  if (offer) {
    if (state.quests.active.length >= MAX_CARRY) {
      await dialog(scene, speaker(id), ['你的郵包已經滿了，先把手上的信送完再來吧。']);
      return;
    }
    const k = await dialog(scene, speaker(id), offer.offer, ['交給我吧', '等一下']);
    if (k === 0) {
      accept({ id: offer.id, title: offer.title, to: offer.to, item: offer.item, coins: offer.coins, rewardItem: offer.rewardItem });
    }
    return;
  }

  if (id === 'postmaster') {
    if (!storyFinished()) {
      if (!mine.length) {
        const waiting = state.quests.active[0];
        await dialog(scene, speaker(id), waiting
          ? [`${NPCS[waiting.to as NpcId].name}還在等你的${waiting.item}喔。`]
          : ['暫時沒有新的工作，晚點再來看看。']);
      }
      return;
    }
    if (state.quests.active.length >= MAX_CARRY) {
      await dialog(scene, speaker(id), ['你的郵包已經滿了，先把手上的信送完再來吧。']);
      return;
    }
    const letter = oddLetter();
    const k = await dialog(scene, speaker(id), ODD_OFFER(npcLabel(letter.to as NpcId)), ['交給我吧', '等一下']);
    if (k === 0) accept(letter);
    return;
  }

  if (!mine.length) await dialog(scene, speaker(id), [pick(NPCS[id].idle)]);
}

/** Rows for the quest log. */
export function questLog() {
  return state.quests.active.map((a) => {
    const to = NPCS[a.to as NpcId];
    return { title: a.title, item: a.item, to: to.name, where: SCENE_NAMES[to.scene], coins: a.coins, rewardItem: a.rewardItem };
  });
}

export function nextHint(): string {
  if (state.quests.active.length) return '';
  const story = STORY.find((s) => !state.quests.done.includes(s.id));
  if (!story) return '主線信件都送完了！雲島郵局的鷺伯每天都有新的信要送。';
  const giver = NPCS[story.giver];
  return `去${SCENE_NAMES[giver.scene]}找${giver.title}${giver.name}，看看有沒有新工作。`;
}
