import Phaser from 'phaser';
import { CELL } from '../data/furniture';
import {
  SPEC, CUSTOM_FURNITURE, CustomLayer, CheckedImage,
  checkImages, readFile, parseFileName, templatePng, saveCustom, deleteCustom,
} from './customFurniture';
import { el } from './ui';
import * as ui from './ui';

/**
 * 上傳自製家具: pick a PNG, set footprint + type, see the spec checks live,
 * preview it on the grid, then add it. Also lists uploaded items for deleting.
 */
export function openUpload(scene: Phaser.Scene, onChange: (addedId?: string) => void) {
  let w = 1;
  let h = 1;
  let layer: CustomLayer = 'object';
  let name = '';
  let nameAuto = false;
  let front: CheckedImage | null = null;
  let turned: CheckedImage | null = null;
  let busy = false;

  const backdrop = el('div', 'modal-backdrop');
  const modal = el('div', 'modal upload');
  const head = el('div', 'modal-head');
  const close = el('button', 'icon-btn', '✕');
  close.setAttribute('aria-label', '關閉');
  head.append(el('div', 'modal-title', '上傳自製家具'), close);

  const body = el('div', 'upload-body');
  const form = el('div', 'upload-form');
  const side = el('div', 'upload-side');
  body.append(form, side);

  const manage = el('div', 'upload-manage');
  modal.append(head, body, manage);
  backdrop.append(modal);
  document.getElementById('ui')!.append(backdrop);
  scene.input.enabled = false;

  // ----- form controls -----
  const row = (label: string, ...ctrl: HTMLElement[]) => {
    const r = el('div', 'upload-row');
    r.append(el('span', 'upload-label', label), ...ctrl);
    form.append(r);
    return r;
  };

  const layerSeg = el('div', 'tool-seg');
  const layerBtns: Record<CustomLayer, HTMLButtonElement> = {
    object: el('button', 'seg', '家具／擺飾（會擋路）'),
    floor: el('button', 'seg', '地毯（可以踩過去）'),
  };
  for (const k of ['object', 'floor'] as const) {
    layerBtns[k].type = 'button';
    layerBtns[k].onclick = () => { layer = k; render(); };
    layerSeg.append(layerBtns[k]);
  }
  row('類型', layerSeg);

  const sizeSelect = (onPick: (n: number) => void) => {
    const s = el('select', 'upload-select');
    for (let n = 1; n <= SPEC.maxCells; n++) {
      const o = el('option', '', `${n} 格`);
      o.value = String(n);
      s.append(o);
    }
    s.onchange = () => { onPick(+s.value); render(); };
    return s;
  };
  const wSel = sizeSelect((n) => (w = n));
  const hSel = sizeSelect((n) => (h = n));
  row('佔地', el('span', 'upload-mini', '寬'), wSel, el('span', 'upload-mini', '深'), hSel);

  const tmplBtn = el('button', 'btn small', '下載這個尺寸的範本');
  tmplBtn.type = 'button';
  const tmplHeight = el('select', 'upload-select');
  for (const px of [0, 48, 96, 144, 192, 288, 384]) {
    const o = el('option', '', `高度 ${px} px`);
    o.value = String(px);
    tmplHeight.append(o);
  }
  tmplHeight.value = '96';
  tmplBtn.onclick = () => {
    const px = layer === 'floor' ? 0 : +tmplHeight.value;
    download(templatePng(w, h, px), `範本__${w}x${h}__${layer === 'floor' ? '地毯' : '物件'}__h${px}.png`);
    if (front === null) ui.toast('範本只是參考：畫好後記得刪掉範本圖層，只匯出透明背景的家具');
  };
  const tmplTurnBtn = el('button', 'btn small', '轉向範本');
  tmplTurnBtn.type = 'button';
  tmplTurnBtn.onclick = () => {
    const px = layer === 'floor' ? 0 : +tmplHeight.value;
    download(templatePng(w, h, px, true), `範本__${w}x${h}__${layer === 'floor' ? '地毯' : '物件'}__h${px}__轉.png`);
  };
  row('範本', tmplHeight, tmplBtn, tmplTurnBtn);

  const fileRow = (label: string, onFile: (f: File | null) => void) => {
    const input = el('input', 'upload-file');
    input.type = 'file';
    input.accept = 'image/png';
    input.onchange = () => onFile(input.files?.[0] ?? null);
    const clear = el('button', 'btn small', '移除');
    clear.type = 'button';
    clear.onclick = () => { input.value = ''; onFile(null); };
    row(label, input, clear);
    return input;
  };
  fileRow('正面圖', async (f) => {
    front = f ? await safeRead(f) : null;
    if (f) applyName(f.name);
    render();
  });
  fileRow('轉向圖（選填）', async (f) => {
    turned = f ? await safeRead(f) : null;
    render();
  });

  const nameInput = el('input', 'upload-name');
  nameInput.type = 'text';
  nameInput.maxLength = 12;
  nameInput.placeholder = '例：櫻花樹';
  nameInput.oninput = () => { name = nameInput.value.trim(); nameAuto = false; render(); };
  row('名稱', nameInput);

  const specLink = el('details', 'upload-spec');
  specLink.innerHTML = `<summary>圖片規範重點</summary>
    <ul>
      <li>PNG、透明背景、2 MB 以內</li>
      <li>一格 = 96 px。寬度 = 寬 × 96；高度 = 深 × 96 + 物件高度（0～384）</li>
      <li>圖片<b>左下角對齊佔地左下角</b>，往上畫；不要畫出左右邊界</li>
      <li>俯視 3/4 視角，正面朝下，光從左上來；不要畫地板或背景</li>
      <li>地毯的物件高度必須是 0</li>
      <li>轉向圖：寬 = 深 × 96，高 = 寬 × 96 + 同樣的物件高度</li>
      <li>檔名可寫成 <code>名稱__2x1__物件.png</code>、<code>名稱__2x1__物件__轉.png</code>，會自動帶入設定</li>
    </ul>`;
  form.append(specLink);

  // ----- side: preview, checks, actions -----
  const preview = el('canvas', 'upload-preview');
  const checks = el('ul', 'upload-checks');
  const actions = el('div', 'upload-actions');
  const add = el('button', 'btn small-solid', '加入家具');
  add.type = 'button';
  const cancel = el('button', 'btn small', '取消');
  cancel.type = 'button';
  actions.append(add, cancel);
  side.append(preview, checks, actions);

  // ----- helpers -----
  async function safeRead(f: File) {
    try {
      return await readFile(f);
    } catch {
      ui.toast('讀不到這張圖，請確認是 PNG 檔');
      return null;
    }
  }

  function applyName(fileName: string) {
    const p = parseFileName(fileName);
    if (p.w && p.w <= SPEC.maxCells) w = p.w;
    if (p.h && p.h <= SPEC.maxCells) h = p.h;
    if (p.layer) layer = p.layer;
    // fill the name from the file unless the player typed one themselves
    if (p.name && (!name || nameAuto)) { name = p.name; nameInput.value = name; nameAuto = true; }
    // no size in the file name: take the width from the image
    if (!p.w && front) {
      const guess = front.img.naturalWidth / SPEC.cellPx;
      if (Number.isInteger(guess) && guess >= 1 && guess <= SPEC.maxCells) w = guess;
    }
  }

  function download(href: string, fileName: string) {
    const a = document.createElement('a');
    a.href = href;
    a.download = fileName;
    a.click();
  }

  function drawPreview(heightPx: number) {
    const s = CELL / SPEC.cellPx; // preview at in-game size
    const pad = CELL;
    const extra = Math.max(0, front ? heightPx : layer === 'floor' ? 0 : 96) * s;
    const cw = (w + 2) * CELL;
    const chh = (h + 2) * CELL + extra;
    preview.width = cw;
    preview.height = chh;
    const g = preview.getContext('2d')!;
    g.fillStyle = '#e0bd93';
    g.fillRect(0, 0, cw, chh);
    g.strokeStyle = 'rgba(122, 82, 50, 0.35)';
    g.lineWidth = 1;
    for (let x = 0; x <= w + 2; x++) { g.beginPath(); g.moveTo(x * CELL + 0.5, extra); g.lineTo(x * CELL + 0.5, chh); g.stroke(); }
    for (let y = 0; y <= h + 2; y++) { g.beginPath(); g.moveTo(0, extra + y * CELL + 0.5); g.lineTo(cw, extra + y * CELL + 0.5); g.stroke(); }
    // footprint
    g.fillStyle = 'rgba(47, 111, 143, 0.22)';
    g.fillRect(pad, extra + pad, w * CELL, h * CELL);
    g.strokeStyle = '#2f6f8f';
    g.lineWidth = 2;
    g.strokeRect(pad + 1, extra + pad + 1, w * CELL - 2, h * CELL - 2);
    if (front) {
      const iw = front.img.naturalWidth * s;
      const ih = front.img.naturalHeight * s;
      g.drawImage(front.img, pad, extra + pad + h * CELL - ih, iw, ih);
    }
    // anchor
    g.fillStyle = '#e85d3f';
    g.beginPath();
    g.arc(pad, extra + pad + h * CELL, 4, 0, Math.PI * 2);
    g.fill();
  }

  function render() {
    for (const k of ['object', 'floor'] as const) layerBtns[k].classList.toggle('on', layer === k);
    wSel.value = String(w);
    hSel.value = String(h);
    tmplHeight.disabled = layer === 'floor';

    const res = checkImages(w, h, layer, front, turned);
    checks.innerHTML = '';
    for (const c of res.checks) {
      const li = el('li', c.ok ? 'ok' : c.warn ? 'warn' : 'bad', `${c.ok ? '✓' : c.warn ? '!' : '✗'} ${c.text}`);
      checks.append(li);
    }
    const full = CUSTOM_FURNITURE.length >= SPEC.maxItems;
    if (!name) checks.append(el('li', 'bad', '✗ 還沒取名稱'));
    if (full) checks.append(el('li', 'bad', `✗ 自製家具最多 ${SPEC.maxItems} 件，請先刪掉一些`));
    add.disabled = busy || !res.ok || !name || full;
    drawPreview(res.heightPx);
    renderManage();
  }

  function renderManage() {
    manage.innerHTML = '';
    if (!CUSTOM_FURNITURE.length) return;
    manage.append(el('div', 'upload-label', `已上傳的自製家具（${CUSTOM_FURNITURE.length}/${SPEC.maxItems}）`));
    const list = el('div', 'upload-list');
    for (const d of CUSTOM_FURNITURE) {
      const item = el('div', 'upload-item');
      const img = el('img');
      img.src = scene.textures.getBase64(`${d.id}_0`);
      img.alt = '';
      const del = el('button', 'btn small danger', '刪除');
      del.type = 'button';
      del.onclick = async () => {
        if (!confirm(`刪除「${d.name}」？已經擺出來的也會一起移除，無法復原。`)) return;
        await deleteCustom(scene.textures, d.id);
        ui.toast(`已刪除${d.name}`);
        onChange();
        render();
      };
      item.append(img, el('span', 'card-name', d.name), el('span', 'card-sub', `${d.w}×${d.h}`), del);
      list.append(item);
    }
    manage.append(list);
  }

  add.onclick = async () => {
    const res = checkImages(w, h, layer, front, turned);
    if (!res.ok || !front || !name) return;
    busy = true;
    render();
    const id = `custom-${Date.now().toString(36)}`;
    try {
      await saveCustom(scene.textures, {
        id, name, w, h, layer,
        heightPx: res.heightPx,
        img0: front.dataUrl,
        img1: turned?.dataUrl,
        created: Date.now(),
      });
      ui.toast(`「${name}」加入家具了！`);
      shut();
      onChange(id);
    } catch {
      ui.toast('存檔失敗：瀏覽器可能不允許儲存（例如無痕模式）');
      busy = false;
      render();
    }
  };

  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && shut();
  function shut() {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    if (scene.sys.isActive()) scene.input.enabled = true;
  }
  close.onclick = shut;
  cancel.onclick = shut;
  backdrop.onclick = (e) => e.target === backdrop && shut();
  document.addEventListener('keydown', onKey);

  render();
}
