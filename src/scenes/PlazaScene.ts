import Phaser from 'phaser';
import { Point } from '../systems/walker';
import { state, persist } from '../systems/state';
import { shade } from '../systems/textures';
import * as ui from '../systems/ui';
import { openShop } from '../systems/shop';
import { WorldScene, FONT } from './WorldScene';
import { marker } from '../systems/quests';
import { openClothesShop } from '../systems/toolbar';

const TREES: Point[] = [
  { x: 330, y: 318 }, { x: 590, y: 318 }, { x: 52, y: 540 }, { x: 910, y: 540 },
];
const LAMPS: Point[] = [{ x: 300, y: 478 }, { x: 660, y: 478 }];
const MAILBOX: Point = { x: 720, y: 356 };
const FOUNTAIN: Point = { x: 480, y: 410 };

const STALL = { x: 126, y: 420, w: 128, h: 56 }; // counter footprint on the ground
const STALL_SPOT: Point = { x: 190, y: 500 };

const CLOTHES_DOOR_SPOT: Point = { x: 162, y: 336 };
const POST_DOOR_SPOT: Point = { x: 770, y: 336 };
const PIER_EXIT: Point = { x: 900, y: 432 };
const FOREST_EXIT: Point = { x: 36, y: 408 };

export class PlazaScene extends WorldScene {
  constructor() {
    super('Plaza', '雲島廣場', { cell: 24, cols: 40, rows: 9, oy: 324 });
  }

  protected spawn(from?: string): Point {
    if (from === 'Pier') return { x: PIER_EXIT.x - 24, y: PIER_EXIT.y };
    if (from === 'Forest') return { x: FOREST_EXIT.x + 36, y: FOREST_EXIT.y };
    return { x: 480, y: 500 };
  }

  protected build() {
    this.drawBackdrop();
    this.drawProps();

    this.addHotspot(76, 220, 172, 100, CLOTHES_DOOR_SPOT, () => openClothesShop());
    this.addHotspot(749, 251, 42, 70, POST_DOOR_SPOT, () => ui.toast('郵局還在整理信件，下次再來吧！'));
    this.addHotspot(STALL.x - 6, 356, STALL.w + 12, STALL.y + STALL.h - 356, STALL_SPOT, () => {
      // mail for the shopkeeper is handed over first; otherwise open the shop
      if (marker('mumu') === '✉') {
        void this.talkTo('mumu');
        return;
      }
      this.input.enabled = false;
      openShop(this, () => { this.input.enabled = true; });
    });
    this.addMarker('mumu', STALL.x + STALL.w / 2 + 18, STALL.y - 46);
    this.addNpc('postmaster');
    this.addNpc('tao');
    this.addExit(918, 446, '浪花碼頭', 'right', PIER_EXIT, 'Pier');
    if (this.scene.get('Forest')) this.addExit(44, 404, '松果森林', 'left', FOREST_EXIT, 'Forest');

    if (!state.seenIntro) {
      state.seenIntro = true;
      persist();
      ui.toast('歡迎來到雲島！先去郵局門口找局長鷺伯，領你的第一份工作吧。', 5000);
    }
  }

  protected isBlocked(x: number, y: number) {
    if (((x - FOUNTAIN.x) / 130) ** 2 + ((y - FOUNTAIN.y) / 48) ** 2 < 1) return true;
    if (TREES.some((t) => Math.hypot(x - t.x, (y - t.y) * 1.6) < 30)) return true;
    if (LAMPS.some((l) => Math.hypot(x - l.x, y - l.y) < 14)) return true;
    if (Math.hypot(x - MAILBOX.x, y - MAILBOX.y) < 18) return true;
    if (x > STALL.x - 6 && x < STALL.x + STALL.w + 6 && y > STALL.y - 6 && y < STALL.y + STALL.h + 4) return true;
    return false;
  }

  private drawBackdrop() {
    const g = this.add.graphics().setDepth(0);
    // sky and sea
    g.fillStyle(0xbfe3f2);
    g.fillRect(0, 0, 960, 170);
    g.fillStyle(0xffffff, 0.9);
    for (const [x, y, s] of [[120, 60, 1], [420, 40, 1.3], [780, 70, 0.9]]) {
      g.fillEllipse(x, y, 90 * s, 26 * s);
      g.fillEllipse(x + 26 * s, y - 10 * s, 60 * s, 26 * s);
    }
    g.fillStyle(0x7cc4d8);
    g.fillRect(0, 150, 960, 90);
    g.fillStyle(0xe9f6fa, 0.8);
    for (let i = 0; i < 14; i++) g.fillRect(30 + i * 68, 172 + (i % 3) * 18, 18, 2);
    // island grass
    g.fillStyle(0x9ed36a);
    g.fillRoundedRect(-40, 214, 1040, 400, 60);
    g.fillStyle(0x8cc45a);
    for (let i = 0; i < 40; i++) g.fillEllipse((i * 97) % 960, 340 + ((i * 53) % 210), 14, 5);
    // stone plaza
    g.fillStyle(0xe8dcc0);
    g.fillEllipse(480, 440, 840, 230);
    g.lineStyle(2, 0xd6c6a5);
    g.strokeEllipse(480, 440, 840, 230);
    g.strokeEllipse(480, 430, 520, 150);
    // path to home door
    g.fillStyle(0xe8dcc0);
    g.fillRect(138, 316, 48, 30);

    this.drawHouse(g);
    this.drawPostOffice(g);
  }

  /** 雲裳服飾店 — the clothing shop. */
  private drawHouse(g: Phaser.GameObjects.Graphics) {
    const roof = 0xb38bd6;
    g.fillStyle(0xfbeee6);
    g.fillRect(62, 172, 200, 148);
    g.lineStyle(3, 0xe6cfc2);
    g.strokeRect(62, 172, 200, 148);
    g.fillStyle(roof);
    g.fillTriangle(40, 176, 284, 176, 162, 92);
    g.fillStyle(shade(roof, 0.8));
    g.fillRect(40, 172, 244, 8);
    // round window in the gable with a little button motif
    g.fillStyle(0xfdf8ef);
    g.fillCircle(162, 140, 16);
    g.fillStyle(0xf29a8e);
    g.fillCircle(162, 140, 9);
    g.fillStyle(0xfdf8ef);
    for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) g.fillCircle(162 + dx, 140 + dy, 1.6);

    // display windows with clothes on hangers
    for (const wx of [78, 200]) {
      g.fillStyle(0xe4f2f7);
      g.fillRect(wx, 222, 46, 62);
      g.lineStyle(3, 0xffffff);
      g.strokeRect(wx, 222, 46, 62);
      g.lineStyle(2, 0x8b5e3c);
      g.lineBetween(wx + 4, 232, wx + 42, 232);
    }
    const shirt = (x: number, color: number) => {
      g.lineStyle(1.5, 0x6b5a4a);
      g.lineBetween(x, 232, x, 236);
      g.fillStyle(color);
      g.fillRect(x - 7, 238, 14, 18);
      g.fillTriangle(x - 7, 238, x - 13, 246, x - 7, 247);
      g.fillTriangle(x + 7, 238, x + 13, 246, x + 7, 247);
    };
    const dress = (x: number, color: number) => {
      g.lineStyle(1.5, 0x6b5a4a);
      g.lineBetween(x, 232, x, 236);
      g.fillStyle(color);
      g.fillRect(x - 5, 238, 10, 10);
      g.fillTriangle(x - 5, 247, x + 5, 247, x + 12, 270);
      g.fillTriangle(x - 5, 247, x - 12, 270, x + 12, 270);
    };
    shirt(91, 0xf2c14e);
    dress(112, 0xf29a8e);
    dress(212, 0x7fb3d5);
    shirt(233, 0x5fae5a);

    // striped awning over the door
    for (let i = 0; i < 6; i++) {
      const x = 130 + i * 11;
      g.fillStyle(i % 2 ? 0xfdf8ef : 0xf29a8e);
      g.fillRect(x, 232, 11, 12);
      g.fillCircle(x + 5.5, 244, 5.5);
    }
    // door
    g.fillStyle(0x8b5e3c);
    g.fillRoundedRect(139, 252, 46, 68, { tl: 20, tr: 20, bl: 0, br: 0 });
    g.fillStyle(0xbfe3f2);
    g.fillRoundedRect(147, 260, 30, 20, { tl: 12, tr: 12, bl: 2, br: 2 });
    g.fillStyle(0xf2c14e);
    g.fillCircle(176, 292, 3);

    // sign
    g.fillStyle(0xfff6e0);
    g.fillRoundedRect(104, 186, 116, 28, 8);
    g.lineStyle(2, shade(roof, 0.85));
    g.strokeRoundedRect(104, 186, 116, 28, 8);
    this.add.text(162, 200, '雲裳服飾店', { fontFamily: FONT, fontSize: '15px', color: '#7a4fa8', fontStyle: 'bold', resolution: 2 })
      .setOrigin(0.5).setDepth(1);
  }

  private drawPostOffice(g: Phaser.GameObjects.Graphics) {
    g.fillStyle(0xfbe3d6);
    g.fillRect(650, 182, 240, 138);
    g.lineStyle(3, 0xe2c2ae);
    g.strokeRect(650, 182, 240, 138);
    g.fillStyle(0xd9534f);
    g.fillTriangle(628, 186, 912, 186, 770, 112);
    g.fillStyle(shade(0xd9534f, 0.8));
    g.fillRect(628, 182, 284, 8);
    g.fillStyle(0xfff6e0);
    g.fillRoundedRect(712, 196, 116, 30, 8);
    for (const wx of [668, 838]) {
      g.fillStyle(0x8fd3e8);
      g.fillRect(wx, 240, 36, 32);
      g.lineStyle(3, 0xffffff);
      g.strokeRect(wx, 240, 36, 32);
    }
    g.fillStyle(0x6b4a33);
    g.fillRoundedRect(749, 252, 42, 68, { tl: 20, tr: 20, bl: 0, br: 0 });
    this.add.text(770, 211, '雲島郵局', { fontFamily: FONT, fontSize: '15px', color: '#b23a22', fontStyle: 'bold', resolution: 2 })
      .setOrigin(0.5).setDepth(1);
  }

  private drawStall() {
    const { x, y, w, h } = STALL;
    const base = y + h;
    const g = this.add.graphics().setDepth(base);
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(x + w / 2, base, w + 24, 16);
    // posts
    g.fillStyle(0x8b5e3c);
    g.fillRect(x + 4, y - 58, 6, h + 58);
    g.fillRect(x + w - 10, y - 58, 6, h + 58);
    // shopkeeper behind the counter (round-eared, green apron)
    const kx = x + w / 2 + 18;
    g.fillStyle(0x5fae5a);
    g.fillRoundedRect(kx - 13, y - 16, 26, 22, 8);
    g.fillStyle(0xd9a77a);
    g.fillCircle(kx - 10, y - 38, 6);
    g.fillCircle(kx + 10, y - 38, 6);
    g.fillStyle(0xe8bf92);
    g.fillCircle(kx, y - 28, 13);
    g.fillStyle(0x3b2a20);
    g.fillCircle(kx - 4, y - 29, 1.7);
    g.fillCircle(kx + 4, y - 29, 1.7);
    g.lineStyle(2, 0x3b2a20);
    g.beginPath();
    g.arc(kx, y - 25, 4, 0.2, Math.PI - 0.2);
    g.strokePath();
    // counter
    g.fillStyle(0xb07a4a);
    g.fillRect(x, y + 14, w, h - 14);
    g.fillStyle(0xd9a066);
    g.fillRect(x - 4, y, w + 8, 16);
    g.fillStyle(0x9a6332);
    for (let px = x + 14; px < x + w; px += 22) g.fillRect(px, y + 18, 2, h - 18);
    // striped awning
    const ay = y - 74;
    for (let i = 0; i < 8; i++) {
      g.fillStyle(i % 2 ? 0xfdf8ef : 0x5fae5a);
      g.fillRect(x - 8 + i * ((w + 16) / 8), ay, (w + 16) / 8 + 1, 20);
      g.fillCircle(x - 8 + (i + 0.5) * ((w + 16) / 8), ay + 20, (w + 16) / 16);
    }
    // sign
    g.fillStyle(0xfff6e0);
    g.fillRoundedRect(x + 14, ay - 28, w - 28, 24, 8);
    g.lineStyle(2, 0xd9b98a);
    g.strokeRoundedRect(x + 14, ay - 28, w - 28, 24, 8);
    this.add.text(x + w / 2, ay - 16, '雲朵家具舖', { fontFamily: FONT, fontSize: '14px', color: '#3f7a3a', fontStyle: 'bold', resolution: 2 })
      .setOrigin(0.5).setDepth(base + 0.1);
    // goods on the counter
    this.add.image(x + 22, y + 12, 'plant_0').setOrigin(0.5, 1).setScale(0.6).setDepth(base + 0.1);
    this.add.image(x + 48, y + 12, 'roundtable_0').setOrigin(0.5, 1).setScale(0.6).setDepth(base + 0.1);
  }

  private drawProps() {
    // fountain
    const f = this.add.graphics().setDepth(FOUNTAIN.y + 30);
    f.fillStyle(0xbdb29c);
    f.fillEllipse(FOUNTAIN.x, FOUNTAIN.y + 8, 250, 92);
    f.fillStyle(0xcfc6b4);
    f.fillEllipse(FOUNTAIN.x, FOUNTAIN.y, 250, 86);
    f.fillStyle(0x8fd3e8);
    f.fillEllipse(FOUNTAIN.x, FOUNTAIN.y - 2, 214, 62);
    f.fillStyle(0xcfc6b4);
    f.fillRect(FOUNTAIN.x - 9, FOUNTAIN.y - 46, 18, 44);
    f.fillEllipse(FOUNTAIN.x, FOUNTAIN.y - 46, 50, 16);
    const spray = this.add.graphics().setDepth(FOUNTAIN.y + 31);
    this.tweens.addCounter({
      from: 0, to: 1, duration: 900, repeat: -1,
      onUpdate: (tw) => {
        const v = tw.getValue() ?? 0;
        spray.clear();
        spray.fillStyle(0xe9f6fa, 0.9);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const t = (v + i / 6) % 1;
          spray.fillCircle(FOUNTAIN.x + Math.cos(a) * 30 * t, FOUNTAIN.y - 56 + 40 * t * t - 20 * t, 3);
        }
      },
    });

    for (const t of TREES) {
      const g = this.add.graphics().setDepth(t.y);
      g.fillStyle(0x000000, 0.15);
      g.fillEllipse(t.x, t.y, 56, 16);
      g.fillStyle(0x8b5e3c);
      g.fillRect(t.x - 7, t.y - 40, 14, 40);
      g.fillStyle(0x4f9a4a);
      g.fillCircle(t.x - 20, t.y - 52, 22);
      g.fillCircle(t.x + 20, t.y - 54, 22);
      g.fillCircle(t.x, t.y - 78, 26);
      g.fillStyle(0x6cbf5e);
      g.fillCircle(t.x - 6, t.y - 82, 12);
    }

    for (const l of LAMPS) {
      const g = this.add.graphics().setDepth(l.y);
      g.fillStyle(0x4f4236);
      g.fillRect(l.x - 3, l.y - 70, 6, 70);
      g.fillEllipse(l.x, l.y, 20, 8);
      g.fillStyle(0xffe08a);
      g.fillCircle(l.x, l.y - 76, 10);
      g.fillStyle(0xfff3c4, 0.3);
      g.fillCircle(l.x, l.y - 76, 18);
    }

    this.drawStall();

    const m = this.add.graphics().setDepth(MAILBOX.y);
    m.fillStyle(0x4f4236);
    m.fillRect(MAILBOX.x - 3, MAILBOX.y - 22, 6, 22);
    m.fillStyle(0xe85d3f);
    m.fillRoundedRect(MAILBOX.x - 14, MAILBOX.y - 50, 28, 30, { tl: 12, tr: 12, bl: 2, br: 2 });
    m.fillStyle(0x3b2a20);
    m.fillRect(MAILBOX.x - 8, MAILBOX.y - 40, 16, 3);
  }
}
