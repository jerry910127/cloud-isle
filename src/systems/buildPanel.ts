import { TERRAIN, WALLS } from '../data/homeMap';
import { el } from './ui';

export type BuildTab = 'furniture' | 'terrain' | 'walls';
export type BuildTool = 'brush' | 'rect' | 'fill';

export interface BuildPanelProps {
  tab: BuildTab;
  terrain: string;
  wall: string;
  tool: BuildTool;
  canUndo: boolean;
  canRedo: boolean;
  /** count -1 = player-made (unlimited) */
  furniture: { id: string; name: string; count: number; img: string }[];
  /** opens the custom furniture upload window */
  onUpload?: () => void;
  /** ground / wall chars this place offers (default: all) */
  terrainOptions?: string[];
  wallOptions?: string[];
  pickedFurniture?: string;
  onTab: (t: BuildTab) => void;
  onTerrain: (ch: string) => void;
  onWall: (ch: string) => void;
  onTool: (t: BuildTool) => void;
  onUndo: () => void;
  onRedo: () => void;
  onFurniture: (id: string) => void;
}

const TOOLS: { id: BuildTool; label: string }[] = [
  { id: 'brush', label: '筆刷' },
  { id: 'rect', label: '方框' },
  { id: 'fill', label: '油漆桶' },
];

const HINTS: Record<BuildTab, string> = {
  furniture: '點選家具擺進來　R 旋轉　Esc 或右鍵取消　點已擺好的家具可以移動或收起',
  terrain: '選一種地面，在地圖上點或拖曳來鋪。方框：拖出一個範圍；油漆桶：換掉一整片相連的同種地面',
  walls: '牆和樹籬會擋路，記得留一扇門。「拆除」可以清掉牆、樹籬和門',
};

let panel: HTMLElement | null = null;

export function renderBuildPanel(p: BuildPanelProps) {
  if (!panel) {
    panel = el('div', 'panel build-panel');
    document.getElementById('ui')!.append(panel);
  }
  panel.hidden = false;
  panel.innerHTML = '';

  const head = el('div', 'build-head');
  const tabs = el('div', 'build-tabs');
  for (const [id, label] of [['furniture', '家具'], ['terrain', '地面'], ['walls', '牆壁']] as const) {
    const b = el('button', id === p.tab ? 'tab on' : 'tab', label);
    b.type = 'button';
    b.onclick = () => p.onTab(id);
    tabs.append(b);
  }
  const history = el('div', 'build-history');
  const undo = el('button', 'btn small', '↶ 復原');
  undo.type = 'button';
  undo.disabled = !p.canUndo;
  undo.title = 'Ctrl+Z';
  undo.onclick = p.onUndo;
  const redo = el('button', 'btn small', '↷ 重做');
  redo.type = 'button';
  redo.disabled = !p.canRedo;
  redo.title = 'Ctrl+Y';
  redo.onclick = p.onRedo;
  history.append(undo, redo);
  head.append(tabs, history);
  panel.append(head, el('div', 'panel-head', HINTS[p.tab]));

  const body = el('div', 'build-body');
  panel.append(body);

  if (p.tab === 'furniture') {
    const list = el('div', 'panel-items');
    if (p.onUpload) {
      const up = el('button', 'card upload-card');
      up.type = 'button';
      up.append(el('span', 'plus', '＋'), el('span', 'card-name', '上傳自製家具'));
      up.onclick = p.onUpload;
      list.append(up);
    }
    if (!p.furniture.length) {
      list.append(el('div', 'empty', '背包裡沒有家具了。點已擺好的家具可以移動、旋轉或收起；想要更多家具，可以去雲島廣場的雲朵家具舖。'));
    }
    for (const it of p.furniture) {
      const card = el('button', it.id === p.pickedFurniture ? 'card picked' : 'card');
      card.type = 'button';
      const img = el('img');
      img.src = it.img;
      img.alt = '';
      card.append(img, el('span', 'card-name', it.name), el('span', 'card-count', it.count < 0 ? '自製' : `×${it.count}`));
      card.onclick = () => p.onFurniture(it.id);
      list.append(card);
    }
    body.append(list);
    return;
  }

  const swatches = el('div', 'swatches');
  const allowed = p.tab === 'terrain' ? p.terrainOptions : p.wallOptions;
  const items = (p.tab === 'terrain' ? TERRAIN : WALLS).filter((it) => !allowed || allowed.includes(it.ch));
  const current = p.tab === 'terrain' ? p.terrain : p.wall;
  for (const it of items) {
    const b = el('button', it.ch === current ? 'swatch on' : 'swatch');
    b.type = 'button';
    const chip = el('span', 'swatch-chip');
    chip.style.background = it.css;
    b.append(chip, el('span', 'swatch-name', it.name));
    b.onclick = () => (p.tab === 'terrain' ? p.onTerrain(it.ch) : p.onWall(it.ch));
    swatches.append(b);
  }

  const tools = el('div', 'tool-seg');
  for (const t of TOOLS) {
    if (p.tab === 'walls' && t.id === 'fill') continue;
    const b = el('button', t.id === p.tool ? 'seg on' : 'seg', t.label);
    b.type = 'button';
    b.onclick = () => p.onTool(t.id);
    tools.append(b);
  }
  body.append(swatches, tools);
}

export function hideBuildPanel() {
  if (panel) panel.hidden = true;
}
