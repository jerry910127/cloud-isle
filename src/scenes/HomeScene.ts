import Phaser from 'phaser';
import { CELL, FURNITURE, FURNITURE_BY_ID, footprint } from '../data/furniture';
import { CUSTOM_FURNITURE } from '../systems/customFurniture';
import { openUpload } from '../systems/uploadFurniture';
import { TERRAIN_BY_CH, WALL_BY_CH, HomeMap, PlotKind, PALETTE, inBuilding, houseDoorStep } from '../data/homeMap';
import { state, persist, Placed, ensureHouse, ensureYard } from '../systems/state';
import { findPath, Cell } from '../systems/pathfind';
import { Walker } from '../systems/walker';
import { shade } from '../systems/textures';
import * as ui from '../systems/ui';
import { attachToolbar, travel, typing, openWardrobe } from '../systems/toolbar';
import { renderBuildPanel, hideBuildPanel, BuildTab, BuildTool } from '../systems/buildPanel';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", sans-serif';

/** world position of cell (0,0); the space above row 0 is for wall tops */
const OX = 24;
const OY = 72;
const WALL_H = 52;
const HEDGE_H = 30;
const SEA = 0x7cc4d8;

interface Placing {
  id: string;
  rot: 0 | 1;
  from?: Placed;
}

interface Snapshot {
  t: string[];
  w: string[];
}

const key = (c: number, r: number) => `${c},${r}`;
/** small deterministic per-cell number for decoration variety */
const hash = (c: number, r: number) => ((c * 73856093) ^ (r * 19349663)) >>> 0;

export class HomeScene extends Phaser.Scene {
  private player!: Walker;
  private sprites = new Map<number, Phaser.GameObjects.Image>();
  private cols = 0;
  private rows = 0;
  /** working copies of the map, one char per cell */
  private t: string[][] = [];
  private w: string[][] = [];

  private terrainG!: Phaser.GameObjects.Graphics;
  private wallGs: Phaser.GameObjects.Graphics[] = [];
  private gateG!: Phaser.GameObjects.Graphics;
  private gateText!: Phaser.GameObjects.Text;
  private gateZone!: Phaser.GameObjects.Zone;
  private gridG!: Phaser.GameObjects.Graphics;
  private hoverG!: Phaser.GameObjects.Graphics;
  private warnG!: Phaser.GameObjects.Graphics;

  // furniture editing
  private editing = false;
  private placing: Placing | null = null;
  private selected: number | null = null;
  private ghost!: Phaser.GameObjects.Image;
  private ghostG!: Phaser.GameObjects.Graphics;
  private selG!: Phaser.GameObjects.Graphics;
  private ghostCell: Cell = { c: 0, r: 0 };
  private thumbs: Record<string, string> = {};

  // terrain / wall editing
  private tab: BuildTab = 'furniture';
  private terrainBrush = 'g';
  private wallBrush = 'W';
  private tool: BuildTool = 'brush';
  private stroke: { start: Cell; last: Cell; before: Snapshot; skipped: boolean } | null = null;
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];

  private houseDoorZone: Phaser.GameObjects.Zone | null = null;

  /** 'Home' = 家園 (outdoor yard), 'House' = 小屋 (interior) */
  constructor(key = 'Home', private readonly kind: PlotKind = 'yard') {
    super(key);
    this.terrainBrush = kind === 'house' ? 'w' : 'g';
    this.wallBrush = kind === 'house' ? 'W' : 'H';
  }

  private get map(): HomeMap {
    return this.kind === 'house' ? state.house! : state.yard!;
  }

  /** furniture placed in this plot */
  private get items(): Placed[] {
    return this.kind === 'house' ? state.placed : state.yardPlaced;
  }

  private set items(v: Placed[]) {
    if (this.kind === 'house') state.placed = v;
    else state.yardPlaced = v;
  }

  create(data?: { from?: string }) {
    this.sprites.clear();
    this.editing = false;
    this.placing = null;
    this.selected = null;
    this.stroke = null;
    this.tab = 'furniture';
    this.undoStack = [];
    this.redoStack = [];

    const home = this.kind === 'house' ? ensureHouse() : ensureYard();
    this.houseDoorZone = null;
    this.cols = home.cols;
    this.rows = home.rows;
    this.t = home.terrain.map((row) => row.split(''));
    this.w = home.walls.map((row) => row.split(''));

    ui.mount();
    ui.setLocation(this.kind === 'house' ? '我的小屋' : '我的家園');
    ui.setCoins(state.coins);

    this.cameras.main.setBackgroundColor(SEA);
    this.fitCamera();

    this.terrainG = this.add.graphics().setDepth(0);
    this.wallGs = Array.from({ length: this.rows }, (_, r) => this.add.graphics().setDepth(OY + (r + 1) * CELL - 1));
    this.gateG = this.add.graphics();
    this.gateText = this.add.text(0, 0, this.kind === 'house' ? '到家園' : '出口', {
      fontFamily: FONT, fontSize: '13px', color: '#4a2f1a', fontStyle: 'bold', resolution: 2,
    }).setOrigin(0.5);
    this.gateZone = this.add.zone(0, 0, CELL, CELL + 46).setOrigin(0).setInteractive({ useHandCursor: true });
    this.gridG = this.add.graphics().setDepth(0.5).setVisible(false);
    this.warnG = this.add.graphics().setDepth(0.7);
    this.hoverG = this.add.graphics().setDepth(9800);
    this.selG = this.add.graphics().setDepth(9000);
    this.ghostG = this.add.graphics().setDepth(0.6);
    this.ghost = this.add.image(0, 0, 'bed_0').setOrigin(0, 1).setAlpha(0.7).setDepth(9999).setVisible(false);
    this.drawMap();
    this.drawGrid();
    this.drawBuilding();

    for (const def of [...FURNITURE, ...CUSTOM_FURNITURE]) this.thumbs[def.id] = this.textures.getBase64(`${def.id}_0`);
    for (const p of this.items) this.addSprite(p);

    const step = houseDoorStep(home);
    const e = this.kind === 'yard' && data?.from === 'House' && step ? step : home.entrance;
    const spawn = this.cellCenter(e.c, e.r);
    this.player = new Walker(this, spawn.x, spawn.y);
    this.fixPlayer();
    attachToolbar({ scene: this, player: this.player, isHome: true, toggleEdit: () => this.toggleEdit() });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => this.onDown(p, over));
    this.input.on('pointerup', () => this.endStroke());
    this.input.on('pointerupoutside', () => this.endStroke());

    const kb = this.input.keyboard!;
    kb.on('keydown-ESC', () => {
      if (this.stroke) this.cancelStroke();
      else if (this.placing) this.cancelPlacing();
      else this.deselect();
    });
    kb.on('keydown-R', () => {
      if (typing() || !this.editing) return;
      if (this.placing) this.rotatePlacing();
      else if (this.selected !== null) this.rotateSelected();
    });
    kb.on('keydown-Z', (ev: KeyboardEvent) => {
      if (this.editing && (ev.ctrlKey || ev.metaKey) && !typing()) this.undo();
    });
    kb.on('keydown-Y', (ev: KeyboardEvent) => {
      if (this.editing && (ev.ctrlKey || ev.metaKey) && !typing()) this.redo();
    });

    const onResize = () => {
      this.fitCamera();
      if (this.selected !== null) this.showActions();
    };
    window.addEventListener('resize', onResize);
    this.events.once('shutdown', () => {
      window.removeEventListener('resize', onResize);
      hideBuildPanel();
      ui.hideActionBar();
    });

    this.cameras.main.fadeIn(250, 31, 59, 77);
  }

  update(_t: number, dt: number) {
    this.player.update(dt);
  }

  /**
   * Fits the whole plot on screen. While editing, the build panel covers the bottom of
   * the canvas, so the plot is fitted into the space above it instead.
   */
  private fitCamera() {
    const W = OX * 2 + this.cols * CELL;
    const H = OY + this.rows * CELL + 24;
    const gw = this.scale.width;
    const gh = this.scale.height;
    let avail = gh;
    const panel = document.querySelector('.build-panel') as HTMLElement | null;
    if (this.editing && panel && !panel.hidden) {
      const cv = this.game.canvas.getBoundingClientRect();
      const covered = Math.max(0, cv.bottom - panel.getBoundingClientRect().top + 6);
      avail = Math.max(gh * 0.4, gh - (covered * gh) / cv.height);
    }
    const cam = this.cameras.main;
    const z = Math.min(gw / W, avail / H);
    cam.setZoom(z);
    // world y shown at the top of the screen, so the plot sits centred in the free area
    const top = -((avail / z - H) / 2);
    cam.centerOn(W / 2, top + gh / z / 2);
  }

  // ---------- map queries ----------

  private inside(c: number, r: number) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows;
  }

  private terrainAt(c: number, r: number) {
    return this.t[r]?.[c] ?? 'g';
  }

  private wallAt(c: number, r: number) {
    return this.w[r]?.[c] ?? '.';
  }

  private isEntrance(c: number, r: number) {
    const e = this.map.entrance;
    return e.c === c && e.r === r;
  }

  /** water, walls and hedges */
  private solid(c: number, r: number) {
    return !TERRAIN_BY_CH[this.terrainAt(c, r)]?.walk || !!WALL_BY_CH[this.wallAt(c, r)]?.solid || inBuilding(this.map, c, r);
  }

  private isBlock(c: number, r: number) {
    const ch = this.wallAt(c, r);
    return ch === 'W' || ch === 'H';
  }

  private cellCenter(c: number, r: number) {
    return { x: OX + (c + 0.5) * CELL, y: OY + (r + 0.5) * CELL };
  }

  private cellAt(x: number, y: number): Cell {
    return {
      c: Phaser.Math.Clamp(Math.floor((x - OX) / CELL), 0, this.cols - 1),
      r: Phaser.Math.Clamp(Math.floor((y - OY) / CELL), 0, this.rows - 1),
    };
  }

  private occupied(layer: 'floor' | 'object' | 'any', exceptUid?: number) {
    const set = new Set<string>();
    for (const p of this.items) {
      const def = FURNITURE_BY_ID[p.id];
      if (!def || (layer !== 'any' && def.layer !== layer) || p.uid === exceptUid) continue;
      const fp = footprint(def, p.rot);
      for (let c = 0; c < fp.w; c++) for (let r = 0; r < fp.h; r++) set.add(key(p.x + c, p.y + r));
    }
    return set;
  }

  private canPlace(id: string, rot: 0 | 1, gx: number, gy: number, exceptUid?: number) {
    const def = FURNITURE_BY_ID[id];
    const fp = footprint(def, rot);
    if (gx < 0 || gy < 0 || gx + fp.w > this.cols || gy + fp.h > this.rows) return false;
    const occ = this.occupied(def.layer, exceptUid);
    for (let c = 0; c < fp.w; c++) {
      for (let r = 0; r < fp.h; r++) {
        const x = gx + c;
        const y = gy + r;
        if (occ.has(key(x, y))) return false;
        if (this.solid(x, y) || this.wallAt(x, y) !== '.' || this.isEntrance(x, y)) return false;
        const step = houseDoorStep(this.map);
        if (step && step.c === x && step.r === y) return false;
      }
    }
    return true;
  }

  // ---------- walking ----------

  private walkBlocked() {
    const occ = this.occupied('object');
    return (c: number, r: number) => this.solid(c, r) || occ.has(key(c, r));
  }

  /** `near`: also run onArrive when the player ends up next to the goal (for blocked targets like furniture). */
  private walkTo(goal: Cell, onArrive?: () => void, near = false) {
    const path = findPath(this.cols, this.rows, this.walkBlocked(), this.cellAt(this.player.x, this.player.y), goal);
    const pts = path.map((c) => this.cellCenter(c.c, c.r));
    const last = path.length ? path[path.length - 1] : this.cellAt(this.player.x, this.player.y);
    const reached = near
      ? Math.max(Math.abs(last.c - goal.c), Math.abs(last.r - goal.r)) <= 1
      : last.c === goal.c && last.r === goal.r;
    this.player.walk(pts, reached ? onArrive : undefined);
  }

  /** Cells reachable on foot from the entrance. */
  private reachable() {
    const blocked = this.walkBlocked();
    const seen = new Set<string>();
    const e = this.map.entrance;
    const queue: Cell[] = [e];
    seen.add(key(e.c, e.r));
    while (queue.length) {
      const { c, r } = queue.shift()!;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc;
        const nr = r + dr;
        if (!this.inside(nc, nr) || blocked(nc, nr) || seen.has(key(nc, nr))) continue;
        seen.add(key(nc, nr));
        queue.push({ c: nc, r: nr });
      }
    }
    return seen;
  }

  /** If the player now stands somewhere blocked or walled in, hop to the nearest cell reachable from the entrance. */
  private fixPlayer() {
    const ok = this.reachable();
    const here = this.cellAt(this.player.x, this.player.y);
    if (ok.has(key(here.c, here.r))) return;
    let best: Cell = this.map.entrance;
    let bestD = Infinity;
    for (const k of ok) {
      const [c, r] = k.split(',').map(Number);
      const d = (c - here.c) ** 2 + (r - here.r) ** 2;
      if (d < bestD) { bestD = d; best = { c, r }; }
    }
    const p = this.cellCenter(best.c, best.r);
    this.player.stop();
    this.player.setPosition(p.x, p.y);
  }

  // ---------- input ----------

  private onMove(p: Phaser.Input.Pointer) {
    if (!this.editing) return;
    if (this.tab === 'furniture') {
      if (this.placing) this.updateGhost(p.worldX, p.worldY);
      return;
    }
    const cell = this.cellAt(p.worldX, p.worldY);
    if (this.stroke && p.isDown) {
      if (this.tool === 'brush' && (cell.c !== this.stroke.last.c || cell.r !== this.stroke.last.r)) {
        // fill in skipped cells when the pointer moves fast
        this.line(this.stroke.last, cell).forEach((q) => this.paintCell(q.c, q.r));
        this.stroke.last = cell;
        this.drawMap();
      } else if (this.tool === 'rect') {
        this.stroke.last = cell;
      }
    }
    this.drawHover(cell);
  }

  private onDown(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) {
    if (p.rightButtonDown()) {
      if (this.stroke) this.cancelStroke();
      else if (this.placing) this.cancelPlacing();
      else this.deselect();
      return;
    }
    if (!this.editing) {
      const wardrobeHit = over.find((o) => {
        const uid = o.getData?.('uid');
        return uid !== undefined && this.items.find((q) => q.uid === uid)?.id === 'wardrobe';
      });
      const e = this.map.entrance;
      const step = houseDoorStep(this.map);
      if (over.includes(this.gateZone)) this.walkTo(e, () => travel(this.kind === 'house' ? 'Home' : state.lastScene));
      else if (step && this.houseDoorZone && over.includes(this.houseDoorZone)) this.walkTo(step, () => travel('House'));
      else if (wardrobeHit) this.walkTo(this.cellAt(p.worldX, p.worldY), () => openWardrobe(), true);
      else this.walkTo(this.cellAt(p.worldX, p.worldY));
      return;
    }

    if (this.tab !== 'furniture') {
      this.beginStroke(this.cellAt(p.worldX, p.worldY));
      return;
    }
    if (this.placing) {
      this.updateGhost(p.worldX, p.worldY);
      this.commitPlacing();
      return;
    }
    const hit = over.find((o) => o.getData && o.getData('uid') !== undefined);
    if (hit) this.select(hit.getData('uid') as number);
    else this.deselect();
  }

  // ---------- terrain / wall painting ----------

  private snapshot(): Snapshot {
    return { t: this.t.map((r) => r.join('')), w: this.w.map((r) => r.join('')) };
  }

  private restore(s: Snapshot) {
    this.t = s.t.map((r) => r.split(''));
    this.w = s.w.map((r) => r.split(''));
    this.saveMap();
    this.drawMap();
  }

  private saveMap() {
    const home = this.map;
    home.terrain = this.t.map((r) => r.join(''));
    home.walls = this.w.map((r) => r.join(''));
    persist();
  }

  private beginStroke(cell: Cell) {
    this.stroke = { start: cell, last: cell, before: this.snapshot(), skipped: false };
    if (this.tool === 'brush') {
      this.paintCell(cell.c, cell.r);
      this.drawMap();
    } else if (this.tool === 'fill' && this.tab === 'terrain') {
      this.fill(cell);
      this.endStroke();
    }
  }

  private endStroke() {
    const s = this.stroke;
    if (!s) return;
    if (this.tool === 'rect') {
      const c0 = Math.min(s.start.c, s.last.c);
      const c1 = Math.max(s.start.c, s.last.c);
      const r0 = Math.min(s.start.r, s.last.r);
      const r1 = Math.max(s.start.r, s.last.r);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.paintCell(c, r);
    }
    this.stroke = null;
    const after = this.snapshot();
    const changed = after.t.join('') !== s.before.t.join('') || after.w.join('') !== s.before.w.join('');
    if (changed) {
      this.undoStack.push(s.before);
      if (this.undoStack.length > 60) this.undoStack.shift();
      this.redoStack = [];
      this.saveMap();
    }
    this.drawMap();
    this.drawHover(s.last);
    this.refreshPanel();
    if (s.skipped) ui.toast('有家具或入口的格子不能蓋牆或挖水池，已經略過');
  }

  private cancelStroke() {
    if (!this.stroke) return;
    const before = this.stroke.before;
    this.stroke = null;
    this.restore(before);
    this.hoverG.clear();
  }

  /** Paints the current brush onto one cell, respecting the rules. */
  private paintCell(c: number, r: number) {
    if (!this.inside(c, r) || !this.stroke) return;
    const step = houseDoorStep(this.map);
    if (inBuilding(this.map, c, r) || (step && step.c === c && step.r === r && this.tab === 'walls')) {
      this.stroke.skipped = true;
      return;
    }
    const furniture = this.occupied('any').has(key(c, r));
    const protectedCell = furniture || this.isEntrance(c, r);
    if (this.tab === 'terrain') {
      const ch = this.terrainBrush;
      if (this.t[r][c] === ch) return;
      if (!TERRAIN_BY_CH[ch].walk && protectedCell) { this.stroke.skipped = true; return; }
      if (!TERRAIN_BY_CH[ch].walk && this.wallAt(c, r) === 'D') this.w[r][c] = '.';
      this.t[r][c] = ch;
    } else {
      const ch = this.wallBrush;
      if (this.w[r][c] === ch) return;
      if (ch !== '.' && protectedCell) { this.stroke.skipped = true; return; }
      if (ch === 'D' && !TERRAIN_BY_CH[this.terrainAt(c, r)].walk) { this.stroke.skipped = true; return; }
      this.w[r][c] = ch;
    }
  }

  /** Flood-fills the connected area of the same ground type. */
  private fill(start: Cell) {
    const from = this.terrainAt(start.c, start.r);
    if (from === this.terrainBrush) return;
    const seen = new Set<string>([key(start.c, start.r)]);
    const queue = [start];
    while (queue.length) {
      const { c, r } = queue.shift()!;
      this.paintCell(c, r);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc;
        const nr = r + dr;
        if (!this.inside(nc, nr) || seen.has(key(nc, nr)) || this.terrainAt(nc, nr) !== from) continue;
        seen.add(key(nc, nr));
        queue.push({ c: nc, r: nr });
      }
    }
  }

  /** Cells on a straight line between two cells (inclusive of the end). */
  private line(a: Cell, b: Cell): Cell[] {
    const out: Cell[] = [];
    const n = Math.max(Math.abs(b.c - a.c), Math.abs(b.r - a.r));
    for (let i = 1; i <= n; i++) {
      out.push({ c: Math.round(a.c + ((b.c - a.c) * i) / n), r: Math.round(a.r + ((b.r - a.r) * i) / n) });
    }
    return out;
  }

  private undo() {
    const s = this.undoStack.pop();
    if (!s) return;
    this.redoStack.push(this.snapshot());
    this.restore(s);
    this.refreshPanel();
  }

  private redo() {
    const s = this.redoStack.pop();
    if (!s) return;
    this.undoStack.push(this.snapshot());
    this.restore(s);
    this.refreshPanel();
  }

  private drawHover(cell: Cell) {
    const g = this.hoverG;
    g.clear();
    if (!this.editing || this.tab === 'furniture') return;
    let c0 = cell.c;
    let c1 = cell.c;
    let r0 = cell.r;
    let r1 = cell.r;
    if (this.stroke && this.tool === 'rect') {
      c0 = Math.min(this.stroke.start.c, cell.c);
      c1 = Math.max(this.stroke.start.c, cell.c);
      r0 = Math.min(this.stroke.start.r, cell.r);
      r1 = Math.max(this.stroke.start.r, cell.r);
    }
    g.fillStyle(0xffffff, 0.25);
    g.fillRect(OX + c0 * CELL, OY + r0 * CELL, (c1 - c0 + 1) * CELL, (r1 - r0 + 1) * CELL);
    g.lineStyle(3, 0xf2c14e);
    g.strokeRect(OX + c0 * CELL, OY + r0 * CELL, (c1 - c0 + 1) * CELL, (r1 - r0 + 1) * CELL);
  }

  // ---------- edit mode ----------

  private toggleEdit() {
    this.editing = !this.editing;
    this.gridG.setVisible(this.editing);
    if (this.editing) {
      this.player.stop();
      this.warnG.clear();
      this.refreshPanel();
      this.fitCamera();
    } else {
      if (this.stroke) this.endStroke();
      this.cancelPlacing();
      this.deselect();
      this.hoverG.clear();
      hideBuildPanel();
      this.fitCamera();
      this.fixPlayer();
      this.checkReachable();
    }
    return this.editing;
  }

  /** After building: highlight walkable cells you can't get to from the entrance. */
  private checkReachable() {
    const ok = this.reachable();
    const blocked = this.walkBlocked();
    const lost: Cell[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) if (!blocked(c, r) && !ok.has(key(c, r))) lost.push({ c, r });
    }
    this.warnG.clear();
    if (!lost.length) return;
    this.warnG.fillStyle(0xe85d3f, 0.45);
    for (const q of lost) this.warnG.fillRect(OX + q.c * CELL, OY + q.r * CELL, CELL, CELL);
    ui.toast(`有 ${lost.length} 格從入口走不到（紅色），記得在牆上留一扇門`, 4500);
    this.time.delayedCall(4500, () => this.warnG.clear());
  }

  private setTab(t: BuildTab) {
    if (this.stroke) this.endStroke();
    this.cancelPlacing();
    this.deselect();
    this.hoverG.clear();
    this.tab = t;
    if (t === 'walls' && this.tool === 'fill') this.tool = 'brush';
    this.refreshPanel();
    this.fitCamera();
  }

  private refreshPanel() {
    if (!this.editing) return;
    const items = [
      ...CUSTOM_FURNITURE.map((d) => ({ id: d.id, name: d.name, count: -1, img: this.thumbs[d.id] })),
      ...FURNITURE.filter((d) => (state.inventory[d.id] ?? 0) > 0).map((d) => ({
        id: d.id, name: d.name, count: state.inventory[d.id], img: this.thumbs[d.id],
      })),
    ];
    renderBuildPanel({
      tab: this.tab,
      terrain: this.terrainBrush,
      wall: this.wallBrush,
      tool: this.tool,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      furniture: items,
      pickedFurniture: this.placing && !this.placing.from ? this.placing.id : undefined,
      terrainOptions: PALETTE[this.kind].terrain,
      wallOptions: PALETTE[this.kind].walls,
      onTab: (t) => this.setTab(t),
      onTerrain: (ch) => { this.terrainBrush = ch; this.refreshPanel(); },
      onWall: (ch) => { this.wallBrush = ch; this.refreshPanel(); },
      onTool: (t) => { this.tool = t; this.refreshPanel(); },
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onFurniture: (id) => this.startPlacing({ id, rot: 0 }),
      onUpload: () => {
        this.cancelPlacing();
        openUpload(this, (addedId) => {
          for (const d of CUSTOM_FURNITURE) this.thumbs[d.id] = this.textures.getBase64(`${d.id}_0`);
          // a deleted item may have been placed here
          for (const [uid, img] of this.sprites) {
            if (!this.items.some((p) => p.uid === uid)) { img.destroy(); this.sprites.delete(uid); }
          }
          this.refreshPanel();
          if (addedId) this.startPlacing({ id: addedId, rot: 0 });
        });
      },
    });
  }

  // ---------- furniture ----------

  private addSprite(p: Placed) {
    const def = FURNITURE_BY_ID[p.id];
    if (!def) return;
    const fp = footprint(def, p.rot);
    const img = this.add.image(OX + p.x * CELL, OY + (p.y + fp.h) * CELL, `${p.id}_${p.rot}`).setOrigin(0, 1);
    img.setDepth(def.layer === 'floor' ? 1 + p.y * 0.001 : img.y);
    img.setData('uid', p.uid);
    img.setInteractive({ pixelPerfect: true, alphaTolerance: 1 });
    this.sprites.get(p.uid)?.destroy();
    this.sprites.set(p.uid, img);
  }

  private removeSprite(uid: number) {
    this.sprites.get(uid)?.destroy();
    this.sprites.delete(uid);
  }

  private startPlacing(pl: Placing) {
    this.cancelPlacing();
    this.deselect();
    this.placing = pl;
    this.ghost.setTexture(`${pl.id}_${pl.rot}`).setVisible(true);
    const p = this.input.activePointer;
    if (pl.from) this.setGhostCell(pl.from.x, pl.from.y);
    else this.updateGhost(p.worldX || this.cellCenter(8, 5).x, p.worldY || this.cellCenter(8, 5).y);
    this.refreshPanel();
  }

  private updateGhost(x: number, y: number) {
    if (!this.placing) return;
    const fp = footprint(FURNITURE_BY_ID[this.placing.id], this.placing.rot);
    const gx = Math.round((x - OX) / CELL - fp.w / 2);
    const gy = Math.round((y - OY) / CELL - fp.h / 2);
    this.setGhostCell(gx, gy);
  }

  private setGhostCell(gx: number, gy: number) {
    if (!this.placing) return;
    const fp = footprint(FURNITURE_BY_ID[this.placing.id], this.placing.rot);
    gx = Phaser.Math.Clamp(gx, 0, this.cols - fp.w);
    gy = Phaser.Math.Clamp(gy, 0, this.rows - fp.h);
    this.ghostCell = { c: gx, r: gy };
    const ok = this.canPlace(this.placing.id, this.placing.rot, gx, gy, this.placing.from?.uid);
    this.ghost.setPosition(OX + gx * CELL, OY + (gy + fp.h) * CELL);
    this.ghost.setTint(ok ? 0xffffff : 0xff8a80);
    this.ghostG.clear();
    this.ghostG.fillStyle(ok ? 0x5fae5a : 0xe85d3f, 0.35);
    this.ghostG.fillRect(OX + gx * CELL, OY + gy * CELL, fp.w * CELL, fp.h * CELL);
  }

  /** Custom furniture can only turn if the player uploaded a rotated image. */
  private canTurn(id: string) {
    const c = FURNITURE_BY_ID[id]?.custom;
    if (c && !c.rotatable) {
      ui.toast('這件自製家具沒有上傳轉向圖，不能旋轉');
      return false;
    }
    return true;
  }

  private rotatePlacing() {
    if (!this.placing || !this.canTurn(this.placing.id)) return;
    this.placing.rot = this.placing.rot ? 0 : 1;
    this.ghost.setTexture(`${this.placing.id}_${this.placing.rot}`);
    this.setGhostCell(this.ghostCell.c, this.ghostCell.r);
  }

  private commitPlacing() {
    const pl = this.placing;
    if (!pl) return;
    const { c, r } = this.ghostCell;
    if (!this.canPlace(pl.id, pl.rot, c, r, pl.from?.uid)) {
      ui.toast('這裡放不下：家具要放在空的地面上，不能壓到牆、門、水池或入口');
      return;
    }
    if (pl.from) {
      Object.assign(pl.from, { x: c, y: r, rot: pl.rot });
      this.addSprite(pl.from);
    } else {
      const p: Placed = { uid: state.nextUid++, id: pl.id, x: c, y: r, rot: pl.rot };
      if (!FURNITURE_BY_ID[pl.id].custom) state.inventory[pl.id] = (state.inventory[pl.id] ?? 0) - 1;
      this.items.push(p);
      this.addSprite(p);
    }
    persist();
    this.endPlacing();
  }

  private cancelPlacing() {
    if (!this.placing) return;
    if (this.placing.from) this.sprites.get(this.placing.from.uid)?.setVisible(true);
    this.endPlacing();
  }

  private endPlacing() {
    this.placing = null;
    this.ghost.setVisible(false);
    this.ghostG.clear();
    this.refreshPanel();
  }

  private select(uid: number) {
    this.selected = uid;
    const p = this.items.find((q) => q.uid === uid)!;
    const fp = footprint(FURNITURE_BY_ID[p.id], p.rot);
    this.selG.clear();
    this.selG.lineStyle(3, 0xf2c14e);
    this.selG.strokeRect(OX + p.x * CELL, OY + p.y * CELL, fp.w * CELL, fp.h * CELL);
    this.showActions();
  }

  private showActions() {
    const p = this.items.find((q) => q.uid === this.selected);
    if (!p) return;
    const def = FURNITURE_BY_ID[p.id];
    const fp = footprint(def, p.rot);
    // world -> game canvas (camera is zoomed) -> page
    const cam = this.cameras.main;
    const wx = OX + (p.x + fp.w / 2) * CELL;
    const wy = OY + p.y * CELL - def.height - 6;
    const s = ui.worldToScreen(this, (wx - cam.worldView.x) * cam.zoom, (wy - cam.worldView.y) * cam.zoom);
    ui.showActionBar(s.x, s.y, [
      { label: '移動', onClick: () => this.moveSelected() },
      { label: '旋轉', onClick: () => this.rotateSelected() },
      { label: '收起', onClick: () => this.storeSelected(), danger: true },
    ]);
  }

  private deselect() {
    this.selected = null;
    this.selG?.clear();
    ui.hideActionBar();
  }

  private moveSelected() {
    const p = this.items.find((q) => q.uid === this.selected);
    if (!p) return;
    this.deselect();
    this.sprites.get(p.uid)?.setVisible(false);
    this.startPlacing({ id: p.id, rot: p.rot, from: p });
  }

  private rotateSelected() {
    const p = this.items.find((q) => q.uid === this.selected);
    if (!p || !this.canTurn(p.id)) return;
    const rot: 0 | 1 = p.rot ? 0 : 1;
    if (!this.canPlace(p.id, rot, p.x, p.y, p.uid)) {
      ui.toast('旁邊空間不夠，轉不過來');
      return;
    }
    p.rot = rot;
    this.addSprite(p);
    persist();
    this.select(p.uid);
  }

  private storeSelected() {
    const p = this.items.find((q) => q.uid === this.selected);
    if (!p) return;
    this.items = this.items.filter((q) => q.uid !== p.uid);
    const custom = !!FURNITURE_BY_ID[p.id].custom;
    if (!custom) state.inventory[p.id] = (state.inventory[p.id] ?? 0) + 1;
    this.removeSprite(p.uid);
    persist();
    this.deselect();
    this.refreshPanel();
    ui.toast(custom ? `收起了${FURNITURE_BY_ID[p.id].name}` : `${FURNITURE_BY_ID[p.id].name}已收進背包`);
  }

  // ---------- drawing ----------

  private drawMap() {
    this.drawTerrain();
    this.drawWalls();
    this.drawGate();
  }

  private drawTerrain() {
    const g = this.terrainG;
    g.clear();
    // island rim
    g.fillStyle(0xe9f6fa, 0.8);
    g.fillRoundedRect(OX - 14, OY - 14, this.cols * CELL + 28, this.rows * CELL + 28, 22);
    g.fillStyle(0xf1dfb0);
    g.fillRoundedRect(OX - 8, OY - 8, this.cols * CELL + 16, this.rows * CELL + 16, 18);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = OX + c * CELL;
        const y = OY + r * CELL;
        const h = hash(c, r);
        switch (this.terrainAt(c, r)) {
          case 'g':
            g.fillStyle(0x9ed36a);
            g.fillRect(x, y, CELL, CELL);
            g.fillStyle(0x8cc45a);
            g.fillEllipse(x + 8 + (h % 28), y + 10 + ((h >> 5) % 26), 10, 4);
            if (h % 3 === 0) g.fillEllipse(x + 6 + ((h >> 9) % 30), y + 8 + ((h >> 13) % 30), 8, 3);
            break;
          case 's':
            g.fillStyle(0xf1dfb0);
            g.fillRect(x, y, CELL, CELL);
            g.fillStyle(0xe3cc94);
            g.fillCircle(x + 6 + (h % 34), y + 6 + ((h >> 6) % 34), 2);
            g.fillCircle(x + 6 + ((h >> 11) % 34), y + 6 + ((h >> 16) % 34), 1.6);
            break;
          case 'w':
            g.fillStyle(r % 2 ? 0xd9b48a : 0xe0bd93);
            g.fillRect(x, y, CELL, CELL);
            g.fillStyle(0xc9a275);
            g.fillRect(x, y, CELL, 1);
            if ((c + r * 3) % 3 === 0) g.fillRect(x, y, 2, CELL);
            break;
          case 't':
            g.fillStyle((c + r) % 2 ? 0xe3ddd0 : 0xf4f1ea);
            g.fillRect(x, y, CELL, CELL);
            break;
          case 'p':
            g.fillStyle(0x9ed36a);
            g.fillRect(x, y, CELL, CELL);
            g.fillStyle(0xddd4c4);
            g.fillRoundedRect(x + 3, y + 3, CELL - 6, CELL - 6, 8);
            g.fillStyle(0xc9bfae);
            g.fillRoundedRect(x + 8, y + 8, 14, 10, 4);
            g.fillRoundedRect(x + 26, y + 24, 14, 12, 4);
            break;
          case 'f': {
            g.fillStyle(0x7a5232);
            g.fillRect(x, y, CELL, CELL);
            g.fillStyle(0x7fbf55);
            g.fillRect(x + 3, y + 3, CELL - 6, CELL - 6);
            const colours = [0xf29a8e, 0xf2c14e, 0xfdf8ef, 0xb38bd6];
            for (let i = 0; i < 4; i++) {
              const fx = x + 10 + ((h >> (i * 4)) % 28);
              const fy = y + 10 + ((h >> (i * 4 + 2)) % 28);
              g.fillStyle(colours[(h + i) % colours.length]);
              g.fillCircle(fx, fy, 3.5);
              g.fillStyle(0xf2c14e);
              g.fillCircle(fx, fy, 1.2);
            }
            break;
          }
          case 'a':
            g.fillStyle(SEA);
            g.fillRect(x, y, CELL, CELL);
            g.fillStyle(0xe9f6fa, 0.6);
            g.fillRect(x + 8 + (h % 20), y + 16 + ((h >> 4) % 20), 12, 2);
            break;
        }
      }
    }
    // shore lines around water, door mats
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = OX + c * CELL;
        const y = OY + r * CELL;
        if (this.terrainAt(c, r) === 'a') {
          g.fillStyle(0xe9f6fa);
          const dry = (dc: number, dr: number) => this.inside(c + dc, r + dr) && this.terrainAt(c + dc, r + dr) !== 'a';
          if (dry(0, -1)) g.fillRect(x, y, CELL, 4);
          if (dry(0, 1)) g.fillRect(x, y + CELL - 3, CELL, 3);
          if (dry(-1, 0)) g.fillRect(x, y, 3, CELL);
          if (dry(1, 0)) g.fillRect(x + CELL - 3, y, 3, CELL);
        }
        if (this.wallAt(c, r) === 'D') {
          g.fillStyle(0xb5654a);
          g.fillRoundedRect(x + 6, y + 10, CELL - 12, CELL - 20, 5);
        }
      }
    }
  }

  private drawWalls() {
    for (let r = 0; r < this.rows; r++) {
      const g = this.wallGs[r];
      g.clear();
      for (let c = 0; c < this.cols; c++) {
        const ch = this.wallAt(c, r);
        if (ch === 'W' || ch === 'H') this.drawBlock(g, c, r, ch);
        else if (ch === 'D') this.drawDoor(g, c, r);
      }
    }
  }

  private drawBlock(g: Phaser.GameObjects.Graphics, c: number, r: number, ch: string) {
    const x = OX + c * CELL;
    const top = OY + r * CELL;
    const bot = top + CELL;
    const H = ch === 'W' ? WALL_H : HEDGE_H;
    const frontVisible = !this.isBlock(c, r + 1);
    if (ch === 'W') {
      if (frontVisible) {
        g.fillStyle(0xf3e3c3);
        g.fillRect(x, bot - H, CELL, H);
        g.fillStyle(0xead5ad);
        g.fillRect(x + CELL / 2 - 1, bot - H, 2, H - 8);
        g.fillStyle(0xc99a6b);
        g.fillRect(x, bot - 8, CELL, 8);
      }
      g.fillStyle(0xb98a5c);
      g.fillRect(x, top - H, CELL, CELL);
      g.fillStyle(0xd0a274);
      g.fillRect(x + 4, top - H + 4, CELL - 8, CELL - 8);
      // dark edges where the wall run ends
      g.fillStyle(0x8b5e3c);
      if (!this.isBlock(c - 1, r)) g.fillRect(x, top - H, 3, CELL + (frontVisible ? H : 0));
      if (!this.isBlock(c + 1, r)) g.fillRect(x + CELL - 3, top - H, 3, CELL + (frontVisible ? H : 0));
    } else {
      if (frontVisible) {
        g.fillStyle(0x4f9a4a);
        g.fillRect(x, bot - H, CELL, H);
        g.fillStyle(0x3f7a3a);
        g.fillRect(x, bot - 5, CELL, 5);
      }
      g.fillStyle(0x5fae5a);
      g.fillRect(x, top - H, CELL, CELL);
      g.fillStyle(0x6cbf5e);
      const h = hash(c, r);
      g.fillCircle(x + 12 + (h % 8), top - H + 14, 8);
      g.fillCircle(x + 32 - ((h >> 3) % 8), top - H + 30, 9);
    }
  }

  private drawDoor(g: Phaser.GameObjects.Graphics, c: number, r: number) {
    const horizontal = this.isBlock(c - 1, r) || this.isBlock(c + 1, r);
    if (!horizontal) return; // side doors are just an opening with a mat
    const x = OX + c * CELL;
    const top = OY + r * CELL;
    const bot = top + CELL;
    // lintel (top + front) and two posts; the player walks underneath
    g.fillStyle(0xb98a5c);
    g.fillRect(x, top - WALL_H, CELL, 12);
    g.fillStyle(0xc99a6b);
    g.fillRect(x, bot - WALL_H, CELL, 12);
    g.fillStyle(0x8b5e3c);
    g.fillRect(x, bot - WALL_H, 6, WALL_H);
    g.fillRect(x + CELL - 6, bot - WALL_H, 6, WALL_H);
    g.fillStyle(shade(0x8b5e3c, 0.8));
    g.fillRect(x, top - WALL_H, 6, CELL);
    g.fillRect(x + CELL - 6, top - WALL_H, 6, CELL);
  }

  /** Wooden gate with an 出口 sign on the entrance cell. */
  private drawGate() {
    const e = this.map.entrance;
    const x = OX + e.c * CELL;
    const bot = OY + (e.r + 1) * CELL;
    const g = this.gateG;
    g.clear();
    g.setDepth(bot + 1);
    if (this.kind === 'yard') {
      g.fillStyle(0x8b5e3c);
      g.fillRect(x + 2, bot - 70, 6, 70);
      g.fillRect(x + CELL - 8, bot - 70, 6, 70);
    }
    g.fillStyle(0xd9a066);
    g.fillRoundedRect(x - 6, bot - 84, CELL + 12, 22, 6);
    g.lineStyle(2, 0x9a6332);
    g.strokeRoundedRect(x - 6, bot - 84, CELL + 12, 22, 6);
    this.gateText.setPosition(x + CELL / 2, bot - 73).setDepth(bot + 1.1);
    this.gateZone.setPosition(x, bot - 90);
    this.gateZone.setSize(CELL, 90);
  }

  /** 家園: the house exterior. Clicking its door walks there and goes into 小屋. */
  private drawBuilding() {
    const b = this.map.building;
    if (!b) return;
    const x0 = OX + b.c * CELL;
    const x1 = OX + (b.c + b.w) * CELL;
    const top = OY + b.r * CELL;
    const bot = OY + (b.r + b.h) * CELL;
    const wallTop = bot - 2.3 * CELL;
    const g = this.add.graphics().setDepth(bot - 1);
    g.fillStyle(0x000000, 0.12);
    g.fillRect(x0 + 6, bot - 6, x1 - x0, 10);
    // facade
    g.fillStyle(0xf6e7c8);
    g.fillRect(x0 + 8, wallTop, x1 - x0 - 16, bot - wallTop);
    g.lineStyle(3, 0xd9c49b);
    g.strokeRect(x0 + 8, wallTop, x1 - x0 - 16, bot - wallTop);
    // roof covers the rest of the footprint
    const mid = (x0 + x1) / 2;
    g.fillStyle(0x6c8fc7);
    g.fillTriangle(x0 - 10, wallTop + 4, x1 + 10, wallTop + 4, mid, top - 40);
    g.fillStyle(shade(0x6c8fc7, 0.8));
    g.fillRect(x0 - 10, wallTop, x1 - x0 + 20, 8);
    g.fillStyle(0xb5654a);
    g.fillRect(x1 - 70, top - 20, 22, 46);
    // windows either side of the door
    const doorX = OX + b.doorC * CELL;
    for (const wx of [x0 + 30, x1 - 72]) {
      if (Math.abs(wx + 21 - (doorX + CELL / 2)) < 50) continue;
      g.fillStyle(0x8fd3e8);
      g.fillRect(wx, wallTop + 22, 42, 36);
      g.lineStyle(3, 0xffffff);
      g.strokeRect(wx, wallTop + 22, 42, 36);
      g.lineBetween(wx + 21, wallTop + 22, wx + 21, wallTop + 58);
    }
    // door
    g.fillStyle(0x8b5e3c);
    g.fillRoundedRect(doorX + 4, bot - 70, CELL - 8, 70, { tl: 20, tr: 20, bl: 0, br: 0 });
    g.fillStyle(0xf2c14e);
    g.fillCircle(doorX + CELL - 14, bot - 32, 3);
    this.add.text(mid, wallTop + 12, '我的小屋', {
      fontFamily: FONT, fontSize: '13px', color: '#5a3a22', fontStyle: 'bold', resolution: 2,
    }).setOrigin(0.5).setDepth(bot - 0.9);
    this.houseDoorZone = this.add.zone(doorX, bot - 74, CELL, 74).setOrigin(0).setInteractive({ useHandCursor: true });
  }

  private drawGrid() {
    const g = this.gridG;
    g.clear();
    g.lineStyle(1.5, 0x3b2a20, 0.25);
    for (let c = 0; c <= this.cols; c++) g.lineBetween(OX + c * CELL, OY, OX + c * CELL, OY + this.rows * CELL);
    for (let r = 0; r <= this.rows; r++) g.lineBetween(OX, OY + r * CELL, OX + this.cols * CELL, OY + r * CELL);
  }
}
