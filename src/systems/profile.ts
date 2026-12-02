import Phaser from 'phaser';
import { CLOTHES, rank } from '../data/clothes';
import { state, persist } from './state';
import { playerTexture, PLAYER_W, PLAYER_H } from './textures';
import { el } from './ui';
import * as ui from './ui';

// ---------- level & stats (derived from what you've done, nothing extra to save) ----------

/** 勤勞值: letters delivered */
export const diligence = () => state.quests.delivered;
/** 好奇值: things found (every catch counts) */
export const curiosity = () => Object.values(state.collection).reduce((a, n) => a + n, 0);
/** 魅力值: clothes bought */
export const charm = () => CLOTHES.filter((c) => c.price > 0 && state.clothes.includes(c.id)).length;

/** Experience: deliveries are worth the most, then outfits, then catches. */
export const experience = () => diligence() * 10 + charm() * 5 + curiosity() * 2;

/** Experience needed to go from `level` to the next one. */
const need = (level: number) => 15 + level * 10;

export function levelInfo() {
  let exp = experience();
  let level = 0;
  while (exp >= need(level)) {
    exp -= need(level);
    level++;
  }
  return { level, exp, need: need(level) };
}

// ---------- card ----------

const ICONS: Record<string, string> = {
  exp: '<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  joined: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  diligence: '<rect x="3.5" y="6" width="17" height="12.5" rx="2"/><path d="m4 7 8 6 8-6"/>',
  curiosity: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5.5 5.5"/>',
  charm: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  edit: '<path d="m14.5 4.5 5 5L9 20H4v-5z"/>',
};
const svg = (name: string, size = 20) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

/** Head-and-shoulders crop of the player sprite. */
function portrait(scene: Phaser.Scene, box: number) {
  const p = el('div', 'pf-portrait');
  const [x, y, w] = [2, 0, PLAYER_W - 4];
  const k = box / w;
  p.style.backgroundImage = `url(${scene.textures.getBase64(playerTexture(scene, state.outfit, 3))})`;
  p.style.backgroundSize = `${PLAYER_W * k}px ${PLAYER_H * k}px`;
  p.style.backgroundPosition = `${-x * k}px ${-y * k}px`;
  return p;
}

const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y} 年 ${m} 月 ${d} 日`;
};

/** 個人資料小卡: who you are, your level and your personality stats. */
export function profileCard(scene: Phaser.Scene, onDressUp: () => void): HTMLElement {
  const root = el('div', 'pf');

  // ----- top: portrait + identity -----
  const top = el('div', 'pf-top');
  const id = el('div', 'pf-id');

  const nameRow = el('div', 'pf-name');
  const nameText = el('span', 'pf-name-text', state.name);
  const nameInput = el('input', 'pf-name-input');
  nameInput.maxLength = 10;
  nameInput.hidden = true;
  nameInput.setAttribute('aria-label', '角色名字');
  const editBtn = el('button', 'pf-edit');
  editBtn.type = 'button';
  editBtn.title = '改名字';
  editBtn.setAttribute('aria-label', '改名字');
  editBtn.innerHTML = svg('edit', 16);
  const save = () => {
    state.name = nameInput.value.trim() || state.name;
    persist();
    nameText.textContent = state.name;
    nameText.hidden = false;
    nameInput.hidden = true;
    ui.setAvatar(scene.textures.getBase64(playerTexture(scene, state.outfit, 2)), state.name);
  };
  editBtn.onclick = () => {
    nameInput.value = state.name;
    nameText.hidden = true;
    nameInput.hidden = false;
    nameInput.focus();
    nameInput.select();
  };
  nameInput.onkeydown = (e) => { if (e.key === 'Enter') save(); };
  nameInput.onblur = save;
  nameRow.append(nameText, nameInput, editBtn);

  const kv = (k: string, v: HTMLElement | string) => {
    const row = el('div', 'pf-kv');
    row.append(el('span', 'pf-k', k), typeof v === 'string' ? el('span', 'pf-v', v) : v);
    return row;
  };
  const { level, exp, need: next } = levelInfo();
  id.append(
    nameRow,
    kv('島民編號', state.islanderId),
    kv('身份', el('span', 'pf-badge', rank(state.quests.delivered))),
    kv('等級', String(level)),
  );
  top.append(portrait(scene, 92), id);

  // ----- middle: experience, arrival day, coins -----
  const line = (icon: string | HTMLElement, label: string, value: HTMLElement | string) => {
    const row = el('div', 'pf-line');
    const ic = el('span', 'pf-icon');
    if (typeof icon === 'string') ic.innerHTML = svg(icon);
    else ic.append(icon);
    row.append(ic, el('span', 'pf-line-k', label), typeof value === 'string' ? el('span', 'pf-line-v', value) : value);
    return row;
  };
  const bar = el('div', 'pf-bar');
  const fill = el('div', 'pf-bar-fill');
  fill.style.width = `${Math.round((exp / next) * 100)}%`;
  bar.append(fill, el('span', 'pf-bar-text', `${exp}/${next}`));
  const coin = el('span', 'coin-dot');

  const basics = el('div', 'pf-block');
  basics.append(
    line('exp', '經驗', bar),
    line('joined', '來島日', fmtDate(state.joined)),
    line(coin, '金幣', String(state.coins)),
  );

  // ----- bottom: personality stats -----
  const traits = el('div', 'pf-block');
  traits.append(el('div', 'pf-section', '個性資料'));
  for (const [icon, label, value, hint] of [
    ['diligence', '勤勞值', diligence(), '每送達一封信 +1'],
    ['curiosity', '好奇值', curiosity(), '每找到一樣搜集品 +1'],
    ['charm', '魅力值', charm(), '每收藏一件服裝 +1'],
  ] as const) {
    const r = line(icon, label, String(value));
    r.title = hint;
    traits.append(r);
  }

  const dress = el('button', 'btn small-solid pf-dress', '換裝・背包');
  dress.onclick = onDressUp;

  root.append(top, basics, traits, dress);
  return root;
}
