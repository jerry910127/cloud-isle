import Phaser from 'phaser';
import { Point } from '../systems/walker';
import { state, persist } from '../systems/state';
import { shade } from '../systems/textures';
import * as ui from '../systems/ui';
import { WorldScene, FONT } from './WorldScene';

// boardwalk deck (walkable) and beach
const DECK = { x: 300, y: 344, w: 640, h: 116 };
const BEACH_EDGE = (y: number) => 300 + (y - 300) * 0.25; // beach right edge at height y

const BENCH = { x: 140, y: 372, w: 84, h: 22 };
const CRATES = { x: 404, y: 344, w: 60, h: 34 };
const UMBRELLA: Point = { x: 96, y: 486 };
const BOAT: Point = { x: 700, y: 512 };

const FISH_SPOT: Point = { x: 900, y: 404 };
const BOAT_SPOT: Point = { x: 700, y: 444 };
const PLAZA_EXIT: Point = { x: 36, y: 444 };


export class PierScene extends WorldScene {
  constructor() {
    super('Pier', '浪花碼頭', { cell: 24, cols: 40, rows: 10, oy: 300 });
  }

  protected spawn(from?: string): Point {
    if (from === 'Plaza') return { x: PLAZA_EXIT.x + 132, y: PLAZA_EXIT.y };
    return { x: 220, y: 444 };
  }

  protected isBlocked(x: number, y: number) {
    const onDeck = x >= DECK.x && x <= DECK.x + DECK.w && y >= DECK.y + 8 && y <= DECK.y + DECK.h;
    const onBeach = y > 330 && x < BEACH_EDGE(y) + 60;
    if (!onDeck && !onBeach) return true;
    if (x > BENCH.x - 4 && x < BENCH.x + BENCH.w + 4 && y > BENCH.y - 10 && y < BENCH.y + BENCH.h + 4) return true;
    if (x > CRATES.x - 4 && x < CRATES.x + CRATES.w + 4 && y > CRATES.y && y < CRATES.y + CRATES.h + 6) return true;
    if (Math.hypot(x - UMBRELLA.x, y - UMBRELLA.y) < 14) return true;
    return false;
  }

  protected build() {
    this.drawSeaAndSky();
    this.drawLighthouse();
    this.drawBeach();
    this.drawDeck();
    this.drawProps();

    this.addExit(36, 470, '雲島廣場', 'left', PLAZA_EXIT, 'Plaza');
    this.addNpc('hai');
    this.addNpc('deng');
    this.addHotspot(860, 360, 100, 120, FISH_SPOT, () => this.startFishing());
    this.addHotspot(BOAT.x - 90, BOAT.y - 70, 180, 90, BOAT_SPOT, () =>
      this.player.say('船長出海送貨了，晚點再來搭船吧。'),
    );
    this.addHotspot(BENCH.x - 4, BENCH.y - 30, BENCH.w + 8, BENCH.h + 34, { x: BENCH.x + BENCH.w / 2, y: BENCH.y + 36 }, () =>
      this.player.say('海風好舒服～', false, 2500),
    );
  }

  // ---------- drawing ----------

  private drawSeaAndSky() {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0xcde9f5);
    g.fillRect(0, 0, 960, 140);
    g.fillStyle(0xffffff, 0.9);
    for (const [x, y, s] of [[200, 54, 1.1], [560, 34, 0.8], [760, 80, 1]]) {
      g.fillEllipse(x, y, 90 * s, 24 * s);
      g.fillEllipse(x + 24 * s, y - 9 * s, 56 * s, 24 * s);
    }
    g.fillStyle(0x6fbcd3);
    g.fillRect(0, 130, 960, 430);
    g.fillStyle(0x5aaac4);
    g.fillRect(0, 130, 960, 10);

    // gently moving wave marks
    const waves = this.add.graphics().setDepth(0.5);
    const marks = Array.from({ length: 26 }, (_, i) => ({ x: (i * 137) % 960, y: 160 + ((i * 71) % 380) }));
    this.tweens.addCounter({
      from: 0, to: Math.PI * 2, duration: 4000, repeat: -1,
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        waves.clear();
        waves.lineStyle(2, 0xe9f6fa, 0.7);
        for (const m of marks) {
          const dx = Math.sin(t + m.y * 0.05) * 8;
          waves.lineBetween(m.x + dx, m.y, m.x + dx + 16, m.y);
        }
      },
    });

    // seagulls
    for (let i = 0; i < 3; i++) {
      const gull = this.add.graphics().setDepth(1);
      gull.lineStyle(2.5, 0x4f5b66);
      gull.beginPath();
      gull.arc(-6, 0, 6, Math.PI * 1.15, Math.PI * 1.85);
      gull.strokePath();
      gull.beginPath();
      gull.arc(6, 0, 6, Math.PI * 1.15, Math.PI * 1.85);
      gull.strokePath();
      gull.setPosition(-40 - i * 120, 70 + i * 26);
      this.tweens.add({ targets: gull, x: 1000, duration: 16000 + i * 4000, repeat: -1, delay: i * 2500 });
      this.tweens.add({ targets: gull, y: gull.y + 10, duration: 1200, yoyo: true, repeat: -1 });
    }
  }

  private drawLighthouse() {
    const g = this.add.graphics().setDepth(2);
    const x = 840;
    g.fillStyle(0x9aa3a8);
    g.fillEllipse(x, 292, 170, 50);
    g.fillStyle(0xb7bfc4);
    g.fillEllipse(x - 20, 284, 120, 36);
    g.fillEllipse(x + 40, 290, 70, 26);
    // tower (tapered, striped)
    const top = 132;
    const bottom = 280;
    for (let i = 0; i < 4; i++) {
      const y0 = top + ((bottom - top) / 4) * i;
      const y1 = top + ((bottom - top) / 4) * (i + 1);
      const w0 = 28 + i * 6;
      const w1 = 28 + (i + 1) * 6;
      g.fillStyle(i % 2 ? 0xe85d3f : 0xfdf8ef);
      g.fillPoints([{ x: x - w0 / 2, y: y0 }, { x: x + w0 / 2, y: y0 }, { x: x + w1 / 2, y: y1 }, { x: x - w1 / 2, y: y1 }], true);
    }
    g.fillStyle(0x3b4a55);
    g.fillRect(x - 20, top - 4, 40, 6);
    g.fillStyle(0xffe08a);
    g.fillRect(x - 11, top - 26, 22, 22);
    g.fillStyle(0x3b4a55);
    g.fillTriangle(x - 18, top - 26, x + 18, top - 26, x, top - 44);
    const glow = this.add.graphics().setDepth(1.9);
    glow.fillStyle(0xfff3c4, 0.45);
    glow.fillCircle(x, top - 15, 28);
    this.tweens.add({ targets: glow, alpha: 0.2, duration: 1400, yoyo: true, repeat: -1 });
  }

  private drawBeach() {
    const g = this.add.graphics().setDepth(3);
    g.fillStyle(0xe9f6fa, 0.8);
    g.fillPoints([{ x: 0, y: 296 }, { x: 250, y: 300 }, { x: 330, y: 330 }, { x: 384, y: 400 }, { x: 410, y: 560 }, { x: 0, y: 560 }], true);
    g.fillStyle(0xf1dfb0);
    g.fillPoints([{ x: 0, y: 304 }, { x: 240, y: 308 }, { x: 318, y: 336 }, { x: 370, y: 400 }, { x: 396, y: 560 }, { x: 0, y: 560 }], true);
    g.fillStyle(0xe3cc94);
    for (let i = 0; i < 30; i++) g.fillCircle((i * 61) % 340 + 10, 330 + ((i * 47) % 220), 2);
    // shells and a starfish
    g.fillStyle(0xf7c9c3);
    g.fillCircle(250, 520, 5);
    g.fillCircle(60, 380, 4);
    g.fillStyle(0xf2994a);
    const sx = 300;
    const sy = 470;
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 4 : 10;
      pts.push({ x: sx + Math.cos(a) * r, y: sy + Math.sin(a) * r });
    }
    g.fillPoints(pts, true);
  }

  private drawDeck() {
    const { x, y, w, h } = DECK;
    const g = this.add.graphics().setDepth(4);
    // posts in the water
    g.fillStyle(0x6b4a33);
    for (let px = x + 40; px < x + w; px += 96) g.fillRect(px, y + h, 10, 34);
    g.fillStyle(0xe9f6fa, 0.7);
    for (let px = x + 40; px < x + w; px += 96) g.fillEllipse(px + 5, y + h + 34, 22, 6);
    // deck
    g.fillStyle(0xc9955f);
    g.fillRect(x, y, w, h);
    g.fillStyle(0xb5824f);
    for (let px = x; px < x + w; px += 24) g.fillRect(px, y, 2, h);
    g.fillStyle(0x9a6b3e);
    g.fillRect(x, y + h - 8, w, 8);
    // back railing
    g.fillStyle(0x8b5e3c);
    for (let px = x + 8; px < x + w; px += 48) g.fillRect(px, y - 22, 5, 26);
    g.fillRect(x, y - 24, w, 5);
    // end-of-pier fishing spot: bucket
    g.fillStyle(0x7fb3d5);
    g.fillRect(FISH_SPOT.x + 16, FISH_SPOT.y - 30, 18, 18);
    g.fillStyle(0x5a8fb0);
    g.fillRect(FISH_SPOT.x + 14, FISH_SPOT.y - 32, 22, 4);
    this.add.text(FISH_SPOT.x + 4, DECK.y - 40, '釣魚點', { fontFamily: FONT, fontSize: '12px', color: '#fff', fontStyle: 'bold', backgroundColor: '#2f6f8f', padding: { x: 6, y: 2 }, resolution: 2 })
      .setOrigin(0.5).setDepth(5);
    // ripples where the fish bite
    const rip = this.add.graphics().setDepth(4.5);
    rip.lineStyle(2, 0xe9f6fa, 0.9);
    rip.strokeEllipse(950, 500, 28, 9);
    rip.strokeEllipse(950, 500, 14, 5);
    this.tweens.add({ targets: rip, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });
  }

  private drawProps() {
    // moored boat
    const b = this.add.graphics().setDepth(BOAT.y);
    const { x, y } = BOAT;
    b.fillStyle(0xffffff);
    b.fillRect(x - 6, y - 92, 4, 70);
    b.fillStyle(0x5fae5a);
    b.fillTriangle(x - 2, y - 90, x - 2, y - 66, x + 30, y - 78);
    b.fillStyle(0x2f6f8f);
    b.fillPoints([{ x: x - 80, y: y - 24 }, { x: x + 80, y: y - 24 }, { x: x + 62, y: y + 6 }, { x: x - 62, y: y + 6 }], true);
    b.fillStyle(0xfdf8ef);
    b.fillRect(x - 74, y - 18, 148, 5);
    b.fillStyle(shade(0x2f6f8f, 0.75));
    b.fillRect(x - 30, y - 40, 50, 16);
    b.fillStyle(0x8fd3e8);
    b.fillRect(x - 24, y - 36, 12, 8);
    b.fillRect(x - 6, y - 36, 12, 8);
    this.tweens.add({ targets: b, y: 3, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // bench
    const n = this.add.graphics().setDepth(BENCH.y + BENCH.h);
    n.fillStyle(0x8b5e3c);
    n.fillRect(BENCH.x + 6, BENCH.y + 10, 6, 14);
    n.fillRect(BENCH.x + BENCH.w - 12, BENCH.y + 10, 6, 14);
    n.fillStyle(0xd9a066);
    n.fillRect(BENCH.x, BENCH.y, BENCH.w, 10);
    n.fillRect(BENCH.x, BENCH.y - 20, BENCH.w, 8);
    n.fillStyle(0x8b5e3c);
    n.fillRect(BENCH.x + 6, BENCH.y - 20, 5, 22);
    n.fillRect(BENCH.x + BENCH.w - 11, BENCH.y - 20, 5, 22);

    // crates and a barrel
    const c = this.add.graphics().setDepth(CRATES.y + CRATES.h);
    for (const [cx, cy, s] of [[CRATES.x, CRATES.y, 30], [CRATES.x + 30, CRATES.y + 4, 26], [CRATES.x + 8, CRATES.y - 26, 26]] as const) {
      c.fillStyle(0xb5824f);
      c.fillRect(cx, cy, s, s);
      c.lineStyle(2, 0x7a5232);
      c.strokeRect(cx, cy, s, s);
      c.lineBetween(cx, cy, cx + s, cy + s);
    }

    // beach umbrella
    const u = this.add.graphics().setDepth(UMBRELLA.y);
    u.fillStyle(0x000000, 0.12);
    u.fillEllipse(UMBRELLA.x + 10, UMBRELLA.y, 90, 18);
    u.fillStyle(0xfdf8ef);
    u.fillRect(UMBRELLA.x - 2, UMBRELLA.y - 80, 4, 80);
    for (let i = 0; i < 6; i++) {
      const a0 = Math.PI + (i / 6) * Math.PI;
      const a1 = Math.PI + ((i + 1) / 6) * Math.PI;
      u.fillStyle(i % 2 ? 0xfdf8ef : 0xe85d3f);
      u.fillTriangle(
        UMBRELLA.x, UMBRELLA.y - 108,
        UMBRELLA.x + Math.cos(a0) * 58, UMBRELLA.y - 80 + Math.sin(a0) * 4,
        UMBRELLA.x + Math.cos(a1) * 58, UMBRELLA.y - 80 + Math.sin(a1) * 4,
      );
    }
  }
}
