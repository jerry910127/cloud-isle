import Phaser from 'phaser';
import { findPath, Cell } from '../systems/pathfind';
import { Walker, Point } from '../systems/walker';
import { state, persist } from '../systems/state';
import * as ui from '../systems/ui';
import { attachToolbar, travel } from '../systems/toolbar';
import { NPCS, NpcId } from '../data/npcs';
import { marker, talk } from '../systems/quests';
import { COLLECTIBLES } from '../data/items';

export const FONT = '"Noto Sans TC", "Microsoft JhengHei", sans-serif';


export interface WalkGrid {
  cell: number;
  cols: number;
  rows: number;
  /** y of the grid's top edge (grid starts at x = 0) */
  oy: number;
}

interface Hotspot {
  zone: Phaser.GameObjects.Zone;
  spot: Point;
  onArrive: () => void;
}

/**
 * Base for public scenes: click-to-walk on a grid, clickable hotspots,
 * exits to neighbouring scenes, and the shared toolbar.
 */
export abstract class WorldScene extends Phaser.Scene {
  protected player!: Walker;
  /** while true, clicks don't move the player (e.g. fishing) */
  protected busy = false;
  private hotspots: Hotspot[] = [];
  private markers: { id: NpcId; text: Phaser.GameObjects.Text }[] = [];
  private npcSpots: Point[] = [];

  constructor(key: string, readonly title: string, protected grid: WalkGrid) {
    super(key);
  }

  /** draw the scene and register hotspots / exits */
  protected abstract build(): void;
  /** true where the player can't stand (world coordinates) */
  protected abstract isBlocked(x: number, y: number): boolean;
  /** where the player appears, given the scene they came from */
  protected abstract spawn(from?: string): Point;

  create(data: { from?: string }) {
    this.hotspots = [];
    this.markers = [];
    this.npcSpots = [];
    this.busy = false;
    ui.mount();
    ui.setLocation(this.title);
    ui.setCoins(state.coins);

    this.build();
    this.refreshMarkers();

    const s = this.spawn(data?.from);
    this.player = new Walker(this, s.x, s.y);
    state.lastScene = this.scene.key;
    persist();
    attachToolbar({ scene: this, player: this.player, isHome: false });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.busy) return;
      const hs = this.hotspots.find((h) => over.includes(h.zone));
      if (hs) this.walkTo(hs.spot, hs.onArrive);
      else this.walkTo({ x: p.worldX, y: p.worldY });
    });

    this.cameras.main.fadeIn(250, 31, 59, 77);
  }

  update(_t: number, dt: number) {
    this.player.update(dt);
  }

  /** A clickable area; the player walks to `spot` first, then `onArrive` runs. */
  protected addHotspot(x: number, y: number, w: number, h: number, spot: Point, onArrive: () => void) {
    const zone = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
    this.hotspots.push({ zone, spot, onArrive });
    return zone;
  }

  /** Places an NPC from data/npcs.ts; clicking walks over and talks. */
  protected addNpc(id: NpcId) {
    const def = NPCS[id];
    if (def.x === undefined || def.y === undefined || def.scene !== this.scene.key) return;
    const { x, y } = def;
    this.add.image(x, y, 'shadow').setDepth(y - 0.1);
    const img = this.add.image(x, y + 2, `npc_${id}`).setOrigin(0.5, 1).setDepth(y).setFlipX(!!def.flip);
    this.tweens.add({ targets: img, scaleY: 1.03, duration: 900 + (x % 300), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.add.text(x, y + 8, def.name, {
      fontFamily: FONT, fontSize: '12px', color: '#3b2a20', fontStyle: 'bold',
      backgroundColor: 'rgba(255,250,240,0.85)', padding: { x: 5, y: 1 }, resolution: 2,
    }).setOrigin(0.5, 0).setDepth(y + 0.2);
    this.addMarker(id, x, y - 70);
    this.npcSpots.push({ x, y });
    const spot = { x: def.flip ? x - 50 : x + 50, y };
    this.addHotspot(x - 22, y - 64, 44, 80, spot, () => this.talkTo(id));
  }

  /** A floating ✉ / ! above something that belongs to an NPC. */
  protected addMarker(id: NpcId, x: number, y: number) {
    const text = this.add.text(x, y, '', {
      fontFamily: FONT, fontSize: '18px', color: '#ffffff', fontStyle: 'bold',
      backgroundColor: '#e85d3f', padding: { x: 7, y: 1 }, resolution: 2,
    }).setOrigin(0.5, 1).setDepth(9500);
    this.tweens.add({ targets: text, y: y - 6, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.markers.push({ id, text });
  }

  protected refreshMarkers() {
    for (const m of this.markers) {
      const s = marker(m.id);
      m.text.setText(s).setVisible(s !== '');
      m.text.setBackgroundColor(s === '✉' ? '#2f6f8f' : '#e85d3f');
    }
  }

  protected async talkTo(id: NpcId) {
    this.busy = true;
    try {
      await talk(this, id);
    } finally {
      this.busy = false;
      if (this.sys.isActive()) this.refreshMarkers();
    }
  }

  // ---------- fishing ----------

  /** Fishing at the player's current spot; pays coins for the catch. */
  protected startFishing() {
    if (this.busy) return;
    this.busy = true;
    this.player.say('釣魚中…', false, 10000);
    const rod = this.drawRod();
    const wait = Phaser.Math.Between(1600, 3200);
    this.time.delayedCall(wait, () => {
      rod.destroy();
      const total = COLLECTIBLES.reduce((a, c) => a + c.weight, 0);
      let roll = Math.random() * total;
      const got = COLLECTIBLES.find((c) => (roll -= c.weight) < 0) ?? COLLECTIBLES[0];
      // every catch goes into the backpack's 搜集品
      const first = !state.collection[got.id];
      state.collection[got.id] = (state.collection[got.id] ?? 0) + 1;
      if (got.coins > 0) {
        state.coins += got.coins;
        ui.setCoins(state.coins);
        this.player.say(`釣到${got.name}！`, false, 2500);
        ui.toast(`釣到${got.name}，漁販給你 ${got.coins} 金幣${first ? '　·　新的搜集品！' : ''}`);
      } else {
        this.player.say(`咦…是${got.name}`, false, 2500);
        if (first) ui.toast(`${got.name}放進背包的搜集品了`);
      }
      persist();
      this.busy = false;
    });
  }

  private drawRod() {
    const px = this.player.x;
    const py = this.player.y;
    const g = this.add.graphics().setDepth(py + 1);
    g.lineStyle(3, 0x6b4a33);
    g.lineBetween(px + 8, py - 26, px + 44, py - 60);
    g.lineStyle(1, 0xffffff, 0.9);
    g.lineBetween(px + 44, py - 60, px + 52, py + 6);
    g.fillStyle(0xe85d3f);
    g.fillCircle(px + 52, py + 8, 3.5);
    this.tweens.add({ targets: g, y: 2, duration: 500, yoyo: true, repeat: -1 });
    return g;
  }

  /** A signpost leading to another scene. */
  protected addExit(x: number, y: number, label: string, dir: 'left' | 'right', spot: Point, target: string) {
    const g = this.add.graphics().setDepth(y);
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(x, y, 30, 8);
    g.fillStyle(0x8b5e3c);
    g.fillRect(x - 3, y - 54, 6, 54);
    const w = 96;
    const bx = Phaser.Math.Clamp(x - w / 2, 14, this.scale.width - w - 14);
    const tip = dir === 'right' ? bx + w + 12 : bx - 12;
    g.fillStyle(0xd9a066);
    g.fillRect(bx, y - 68, w, 24);
    g.fillTriangle(dir === 'right' ? bx + w : bx, y - 68, dir === 'right' ? bx + w : bx, y - 44, tip, y - 56);
    g.lineStyle(2, 0x9a6332);
    g.strokeRect(bx, y - 68, w, 24);
    this.add.text(bx + w / 2, y - 56, label, { fontFamily: FONT, fontSize: '13px', color: '#4a2f1a', fontStyle: 'bold', resolution: 2 })
      .setOrigin(0.5).setDepth(y + 0.1);
    this.addHotspot(Math.min(bx, tip) - 6, y - 74, w + 24, 78, spot, () => travel(target));
  }

  // ---------- walking ----------

  private blockedCell = (c: number, r: number) => {
    const { cell, oy } = this.grid;
    const x = (c + 0.5) * cell;
    const y = oy + (r + 0.5) * cell;
    if (this.npcSpots.some((n) => Math.abs(n.x - x) < 16 && Math.abs(n.y - y) < 14)) return true;
    return this.isBlocked(x, y);
  };

  private toCell(x: number, y: number): Cell {
    const { cell, cols, rows, oy } = this.grid;
    return {
      c: Phaser.Math.Clamp(Math.floor(x / cell), 0, cols - 1),
      r: Phaser.Math.Clamp(Math.floor((y - oy) / cell), 0, rows - 1),
    };
  }

  protected walkTo(target: Point, onArrive?: () => void) {
    const { cell, cols, rows, oy } = this.grid;
    const goal = this.toCell(target.x, target.y);
    const path = findPath(cols, rows, this.blockedCell, this.toCell(this.player.x, this.player.y), goal);
    const pts = path.map((c) => ({ x: (c.c + 0.5) * cell, y: oy + (c.r + 0.5) * cell }));
    this.player.walk(pts, onArrive);
  }
}
