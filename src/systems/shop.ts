import Phaser from 'phaser';
import { FURNITURE, FurnitureDef, sellPrice } from '../data/furniture';
import { state, persist } from './state';
import * as ui from './ui';

type Tab = 'buy' | 'sell';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const placedCount = (id: string) => state.placed.filter((p) => p.id === id).length;
const invCount = (id: string) => state.inventory[id] ?? 0;

/** Opens the furniture shop window. Calls onClose when the player leaves. */
export function openShop(scene: Phaser.Scene, onClose: () => void) {
  const thumbs: Record<string, string> = {};
  for (const d of FURNITURE) thumbs[d.id] = scene.textures.getBase64(`${d.id}_0`);

  let tab: Tab = 'buy';

  const backdrop = el('div', 'modal-backdrop');
  const modal = el('div', 'modal shop');
  const head = el('div', 'modal-head');
  const title = el('div', 'modal-title', '雲朵家具舖');
  const wallet = el('div', 'coins');
  const walletVal = el('span', 'coin-val');
  wallet.append(el('span', 'coin-dot'), walletVal);
  const close = el('button', 'icon-btn', '✕');
  close.setAttribute('aria-label', '關閉');
  head.append(title, wallet, close);

  const tabs = el('div', 'tabs');
  const buyTab = el('button', 'tab', '購買');
  const sellTab = el('button', 'tab', '賣出');
  tabs.append(buyTab, sellTab);

  const note = el('div', 'shop-note');
  const grid = el('div', 'shop-grid');
  modal.append(head, tabs, note, grid);
  backdrop.append(modal);
  document.getElementById('ui')!.append(backdrop);

  const render = () => {
    walletVal.textContent = String(state.coins);
    buyTab.classList.toggle('on', tab === 'buy');
    sellTab.classList.toggle('on', tab === 'sell');
    grid.innerHTML = '';

    if (tab === 'buy') {
      note.textContent = '買來的家具會放進背包，回家按「裝修」就能擺。';
      for (const d of FURNITURE) grid.append(buyCard(d));
    } else {
      note.textContent = '只能賣背包裡的家具，已經擺在家裡的要先收起來。賣價是原價的一半。';
      const sellable = FURNITURE.filter((d) => invCount(d.id) > 0);
      if (!sellable.length) grid.append(el('div', 'empty', '背包裡沒有可以賣的家具。'));
      for (const d of sellable) grid.append(sellCard(d));
    }
  };

  const card = (d: FurnitureDef, priceText: string, sub: string, btnText: string, enabled: boolean, onClick: () => void) => {
    const c = el('div', 'shop-card');
    const img = el('img');
    img.src = thumbs[d.id];
    img.alt = '';
    const price = el('div', 'price');
    price.append(el('span', 'coin-dot'), el('span', '', priceText));
    const btn = el('button', 'btn small-solid', btnText);
    btn.disabled = !enabled;
    btn.onclick = onClick;
    c.append(img, el('div', 'card-name', d.name), el('div', 'card-sub', sub), price, btn);
    return c;
  };

  const buyCard = (d: FurnitureDef) => {
    const owned = invCount(d.id) + placedCount(d.id);
    const affordable = state.coins >= d.price;
    return card(d, String(d.price), `已擁有 ${owned}`, affordable ? '購買' : '金幣不夠', affordable, () => {
      if (state.coins < d.price) return;
      state.coins -= d.price;
      state.inventory[d.id] = invCount(d.id) + 1;
      persist();
      ui.setCoins(state.coins);
      ui.toast(`買了${d.name}！`);
      render();
    });
  };

  const sellCard = (d: FurnitureDef) =>
    card(d, `+${sellPrice(d)}`, `背包裡 ${invCount(d.id)}`, '賣出', true, () => {
      if (invCount(d.id) <= 0) return;
      state.inventory[d.id] = invCount(d.id) - 1;
      state.coins += sellPrice(d);
      persist();
      ui.setCoins(state.coins);
      ui.toast(`賣出${d.name}，拿到 ${sellPrice(d)} 金幣`);
      render();
    });

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') shut();
  };
  const shut = () => {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    onClose();
  };

  buyTab.onclick = () => { tab = 'buy'; render(); };
  sellTab.onclick = () => { tab = 'sell'; render(); };
  close.onclick = shut;
  backdrop.onclick = (e) => { if (e.target === backdrop) shut(); };
  document.addEventListener('keydown', onKey);

  render();
  return shut;
}
