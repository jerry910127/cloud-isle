import Phaser from 'phaser';
import { Point } from '../systems/walker';
import { state, persist } from '../systems/state';
import * as ui from '../systems/ui';
import { openShop } from '../systems/shop';
import { WorldScene, FONT } from './WorldScene';
import { marker } from '../systems/quests';
import { openClothesShop, travel } from '../systems/toolbar';
import { PLAZA_CELL, PLAZA_WALK } from '../data/plazaWalk';
import { PLAZA_ANIM_SHEETS, BUTTERFLY_PATH } from '../data/plazaAnims';

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;

const MUMU_POS: Point = { x: 280, y: 396 };
const MUMU_SPOT: Point = { x: 330, y: 396 };

const CLOTHES_DOOR_SPOT: Point = { x: 720, y: 360 };
const TOP_DOOR_SPOT: Point = { x: 544, y: 76 };
const ARCH_EXIT_SPOT: Point = { x: 122, y: 357 };
const MAILBOX_SPOT: Point = { x: 88, y: 368 };
const CASTLE_GATE_SPOT: Point = { x: 460, y: 342 };
const MUSHROOM_SPOT: Point = { x: 200, y: 360 };
const BOOK_SPOT: Point = { x: 344, y: 360 };
const ICECREAM_SPOT: Point = { x: 824, y: 356 };

const PIER_EXIT: Point = { x: 892, y: 432 };
const LEFT_EXIT: Point = { x: 90, y: 419 };

const STATIC_LAYERS: { key: string; file: string; depth: number }[] = [
  { key: 'plaza_bg', file: 'scenes/Plaza/bg.svg', depth: -1 },
  { key: 'plaza_fg_guards', file: 'scenes/Plaza/fg-guards.svg', depth: 2 },
  { key: 'plaza_fg_castle', file: 'scenes/Plaza/fg-castle.svg', depth: 282 },
  { key: 'plaza_fg_sign_left', file: 'scenes/Plaza/fg-sign-left.svg', depth: 351 },
  { key: 'plaza_fg_statues', file: 'scenes/Plaza/fg-statues.svg', depth: 560 },
];

/** Original beacon_mc firework origins & SWF palette. */
const FIREWORK_ORIGINS: Point[] = [
  { x: 221, y: 104 },
  { x: 441, y: 85 },
  { x: 853, y: 90 },
];
const FIREWORK_COLORS = [0x1ad1ff, 0x55ddff, 0x1aff1a, 0x66ff55, 0xff22ea, 0xff55cc, 0xffffff];

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  life: number;
  maxLife: number;
  size: number;
}

interface Rocket {
  x: number;
  y: number;
  targetY: number;
  vy: number;
  color: number;
  trail: Point[];
}

export class PlazaScene extends WorldScene {
  private butterfly?: Phaser.GameObjects.Sprite;
  private butterflyClock = 0;
  private fwGraphics?: Phaser.GameObjects.Graphics;
  private rockets: Rocket[] = [];
  private sparks: Spark[] = [];
  private fireworksCooldown = 0;

  constructor() {
    super('Plaza', '摩爾城堡', {
      cell: PLAZA_CELL,
      cols: PLAZA_WALK[0].length,
      rows: PLAZA_WALK.length,
      oy: 0,
    });
  }

  preload() {
    for (const l of STATIC_LAYERS) {
      if (!this.textures.exists(l.key)) {
        this.load.image(l.key, assetUrl(l.file));
      }
    }
    for (const s of Object.values(PLAZA_ANIM_SHEETS)) {
      if (!this.textures.exists(s.key)) {
        this.load.spritesheet(s.key, assetUrl(s.file), {
          frameWidth: s.fw,
          frameHeight: s.fh,
        });
      }
    }
  }

  protected spawn(from?: string): Point {
    if (from === 'Pier') return { x: PIER_EXIT.x - 32, y: PIER_EXIT.y };
    if (from === 'LovePlaza' || from === 'Forest') return { x: LEFT_EXIT.x + 40, y: LEFT_EXIT.y + 16 };
    if (from === 'CastleHall') return { x: 464, y: 372 };
    if (from === 'CastleUpper') return { x: 544, y: 96 };
    if (from === 'SnowFoot') return { x: 120, y: 300 };
    if (from === 'HappyFarm') return { x: 208, y: 468 };
    return { x: 480, y: 456 };
  }

  protected build() {
    this.butterfly = undefined;
    this.butterflyClock = 0;
    this.rockets = [];
    this.sparks = [];
    this.fireworksCooldown = 0;

    for (const l of STATIC_LAYERS) {
      if (this.textures.exists(l.key)) {
        this.add.image(0, 0, l.key).setOrigin(0).setDisplaySize(960, 560).setDepth(l.depth);
      }
    }

    this.registerAnims();

    // Animated doors & castle gate (behind fg-guards / fg-castle)
    const gate = this.placeAnim('anim_gate', 0.5);
    const doorRight = this.placeAnim('anim_door_right', 0.5);
    const doorTop = this.placeAnim('anim_door_top', 0.5);

    // Animated interactive props (depth-sorted)
    const mailbox = this.placeAnim('anim_mailbox', 313);
    const mushroom = this.placeAnim('anim_mushroom', 332);
    const book = this.placeAnim('anim_book', 337);

    // Right ice-cream tower window warm light (recreates bg_mc/d58 glow)
    const windowGlow = this.add.graphics().setDepth(0.8).setAlpha(0);
    windowGlow.fillStyle(0xfff0b3, 0.72);
    windowGlow.fillRoundedRect(852, 211, 20, 32, 6);

    // 雲裳服飾店 (right castle wooden door: opens on hover)
    const clothesZone = this.addHotspot(694, 238, 72, 92, CLOTHES_DOOR_SPOT, () => openClothesShop());
    this.addHoverLabel(clothesZone, 730, 224, '雲裳服飾店', '#7a4fa8', 290);
    clothesZone.on('pointerover', () => doorRight?.setFrame(1));
    clothesZone.on('pointerout', () => doorRight?.setFrame(0));

    // 二樓城堡木門 (upper balcony door -> CastleUpper)
    const topDoorZone = this.addHotspot(516, 4, 62, 72, TOP_DOOR_SPOT, () => {
      if (this.scene.get('CastleUpper')) travel('CastleUpper');
      else this.player.say('二樓城堡書房正在整理藏書，等會再進來吧！');
    });
    this.addHoverLabel(topDoorZone, 546, 86, '城堡二樓', '#4a2f1a', 290);
    topDoorZone.on('pointerover', () => doorTop?.setFrame(1));
    topDoorZone.on('pointerout', () => doorTop?.setFrame(0));

    // 左側石拱門通道 -> 摩爾拉雅山腳 (Map_10001.xml: go_4 Ex=122 Ey=357)
    if (this.scene.get('SnowFoot')) {
      const archZone = this.addHotspot(64, 140, 108, 118, ARCH_EXIT_SPOT, () => travel('SnowFoot'));
      this.addHoverLabel(archZone, 116, 178, '摩爾拉雅山腳 ↑', '#4a2f1a', 290);
    }

    // 右側冰淇淋塔樓窗戶 (window lights up on hover)
    const iceZone = this.addHotspot(842, 200, 68, 78, ICECREAM_SPOT, () =>
      this.player.say('冰淇淋小屋飄出香甜的奶油香氣～'),
    );
    iceZone.on('pointerover', () => this.tweens.add({ targets: windowGlow, alpha: 1, duration: 160 }));
    iceZone.on('pointerout', () => this.tweens.add({ targets: windowGlow, alpha: 0, duration: 220 }));

    // 紅色郵筒 (envelope pops out on hover/click)
    const mailZone = this.addHotspot(18, 196, 56, 78, MAILBOX_SPOT, () => {
      this.playSmooth(mailbox, 'plaza_mailbox_open', 11, false);
      ui.toast('郵局還在整理信件，下次再來吧！');
    });
    mailZone.on('pointerover', () => this.playSmooth(mailbox, 'plaza_mailbox_open', 11, false));
    mailZone.on('pointerout', () => this.playSmooth(mailbox, 'plaza_mailbox_close', 11, true));

    // 城堡正門鐵柵欄 (portcullis rises on hover; clicking enters CastleHall!)
    const gateZone = this.addHotspot(404, 196, 112, 112, CASTLE_GATE_SPOT, () => {
      this.playSmooth(gate, 'plaza_gate_open', 10, false);
      if (this.scene.get('CastleHall')) travel('CastleHall');
      else {
        this.launchFireworks();
        this.player.say('城堡慶典煙火開囉！');
      }
    });
    this.addHoverLabel(gateZone, 460, 212, '城堡大廳', '#7a3520', 290);
    gateZone.on('pointerover', () => this.playSmooth(gate, 'plaza_gate_open', 10, false));
    gateZone.on('pointerout', () => this.playSmooth(gate, 'plaza_gate_close', 10, true));

    // 城堡「M」盾牌：點一下立即施放三座塔樓煙火
    const shieldZone = this.addHotspot(414, 134, 92, 62, CASTLE_GATE_SPOT, () => {
      this.launchFireworks();
      this.player.say('城堡慶典煙火開囉！');
    });
    shieldZone.on('pointerdown', () => this.launchFireworks());

    // 問號菇 (bounces playfully on hover/click)
    const mushZone = this.addHotspot(198, 266, 48, 68, MUSHROOM_SPOT, () => {
      mushroom?.play('plaza_mushroom_bounce');
      this.player.say('這朵問號菇彈得好高喔！');
    });
    mushZone.on('pointerover', () => {
      if (mushroom && !mushroom.anims.isPlaying) mushroom.play('plaza_mushroom_bounce');
    });

    // 書台 (green book opens & flips pages on hover/click)
    const bookZone = this.addHotspot(320, 280, 48, 60, BOOK_SPOT, () => {
      this.playSmooth(book, 'plaza_book_open', 5, false);
      this.player.say('上面寫著「歡迎來到騎士廣場」～');
    });
    bookZone.on('pointerover', () => this.playSmooth(book, 'plaza_book_open', 5, false));
    bookZone.on('pointerout', () => this.playSmooth(book, 'plaza_book_close', 5, true));

    // Ambient animations: flying white butterfly + turret mini-knight blink + firework canvas
    this.setupButterfly();
    this.setupTurretKnightBlink();
    this.fwGraphics = this.add.graphics().setDepth(850);

    // 木木（雲朵家具舖）
    this.addMumuShopkeeper();

    // NPCs
    this.addNpc('postmaster');
    this.addNpc('tao');

    // Exits aligned with Map_10001.xml & built-in wooden arrow signposts
    const pierZone = this.addHotspot(884, 290, 76, 98, PIER_EXIT, () => travel('Pier'));
    this.addHoverLabel(pierZone, 906, 376, '神秘湖碼頭 →', '#4a2f1a', 390);

    if (this.scene.get('LovePlaza')) {
      const leftZone = this.addHotspot(0, 276, 62, 92, LEFT_EXIT, () => travel('LovePlaza'));
      this.addHoverLabel(leftZone, 46, 360, '← 愛心廣場', '#4a2f1a', 390);
    } else if (this.scene.get('Forest')) {
      const leftZone = this.addHotspot(0, 276, 62, 92, LEFT_EXIT, () => travel('Forest'));
      this.addHoverLabel(leftZone, 46, 360, '← 彩虹瀑布', '#4a2f1a', 390);
    }

    if (!state.seenIntro) {
      state.seenIntro = true;
      persist();
      ui.toast('歡迎來到雲島！先去郵筒旁邊找局長鷺伯，領你的第一份工作吧。', 5000);
    }
  }

  update(t: number, dt: number) {
    super.update(t, dt);
    this.updateButterfly(dt);
    this.updateFireworks(dt);
  }

  protected isBlocked(x: number, y: number) {
    const c = Math.floor(x / PLAZA_CELL);
    const r = Math.floor(y / PLAZA_CELL);
    if (PLAZA_WALK[r]?.[c] !== '1') return true;
    if (Math.abs(x - MUMU_POS.x) < 16 && Math.abs(y - MUMU_POS.y) < 14) return true;
    return false;
  }

  private placeAnim(key: keyof typeof PLAZA_ANIM_SHEETS, depth: number) {
    const def = PLAZA_ANIM_SHEETS[key];
    if (!this.textures.exists(def.key)) return undefined;
    return this.add.sprite(def.x, def.y, def.key, 0).setOrigin(0).setDepth(depth);
  }

  /** Plays a forward/reverse animation starting from the sprite's current frame (no jump on quick hover). */
  private playSmooth(sprite: Phaser.GameObjects.Sprite | undefined, key: string, maxFrame: number, reverse: boolean) {
    if (!sprite || !this.anims.exists(key)) return;
    const cur = Phaser.Math.Clamp(Number(sprite.frame.name) || 0, 0, maxFrame);
    const startFrame = reverse ? maxFrame - cur : cur;
    if (startFrame >= maxFrame) {
      sprite.anims.stop();
      sprite.setFrame(reverse ? 0 : maxFrame);
      return;
    }
    sprite.play({ key, startFrame });
  }

  private registerAnims() {
    const def = (key: string, sheet: string, start: number, end: number, frameRate: number, repeat = 0) => {
      if (this.anims.exists(key) || !this.textures.exists(sheet)) return;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(sheet, { start, end }),
        frameRate,
        repeat,
      });
    };
    def('plaza_gate_open', 'anim_gate', 0, 10, 20);
    def('plaza_gate_close', 'anim_gate', 10, 0, 20);
    def('plaza_mailbox_open', 'anim_mailbox', 0, 11, 20);
    def('plaza_mailbox_close', 'anim_mailbox', 11, 0, 22);
    def('plaza_book_open', 'anim_book', 0, 5, 14);
    def('plaza_book_close', 'anim_book', 5, 0, 16);
    def('plaza_mushroom_bounce', 'anim_mushroom', 0, 8, 18);
    def('plaza_butterfly_flap', 'anim_butterfly', 0, 5, 18, -1);
  }

  private setupButterfly() {
    if (!this.textures.exists('anim_butterfly') || !BUTTERFLY_PATH.length) return;
    const [x, y, sx, sy, rot] = BUTTERFLY_PATH[0];
    this.butterfly = this.add.sprite(x, y, 'anim_butterfly', 0)
      .setOrigin(0.5)
      .setScale(sx, sy)
      .setRotation(rot)
      .setDepth(900);
    this.butterfly.play('plaza_butterfly_flap');
  }

  private updateButterfly(dt: number) {
    if (!this.butterfly || !BUTTERFLY_PATH.length) return;
    const n = BUTTERFLY_PATH.length;
    this.butterflyClock = (this.butterflyClock + (dt / 1000) * 20) % n;
    const i0 = Math.floor(this.butterflyClock);
    const i1 = (i0 + 1) % n;
    const f = this.butterflyClock - i0;
    const a = BUTTERFLY_PATH[i0];
    const b = BUTTERFLY_PATH[i1];
    this.butterfly.setPosition(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
    // Avoid interpolating across a flip sign change
    if (Math.sign(a[2]) === Math.sign(b[2])) {
      this.butterfly.setScale(a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f);
      this.butterfly.setRotation(a[4] + (b[4] - a[4]) * f);
    } else {
      this.butterfly.setScale(b[2], b[3]);
      this.butterfly.setRotation(b[4]);
    }
  }

  /** Right-tower mini-knight eye blink (recreates cid=210 31-frame cycle). */
  private setupTurretKnightBlink() {
    const lids = this.add.graphics().setDepth(283);
    lids.fillStyle(0xc8cfd6, 1);
    lids.fillRect(881, 117.5, 3, 2.5);
    lids.fillRect(886, 117.5, 3, 2.5);
    lids.setVisible(false);
    this.time.addEvent({
      delay: 2600,
      loop: true,
      callback: () => {
        lids.setVisible(true);
        this.time.delayedCall(150, () => {
          if (lids.scene) lids.setVisible(false);
        });
      },
    });
  }

  /** Three-tower castle fireworks (recreates beacon_mc yanhou_1/2/3). */
  private launchFireworks() {
    if (this.fireworksCooldown > 0) return;
    this.fireworksCooldown = 900;
    FIREWORK_ORIGINS.forEach((origin, idx) => {
      this.time.delayedCall(idx * 240, () => {
        if (!this.sys.isActive()) return;
        for (let k = 0; k < 2; k++) {
          this.time.delayedCall(k * 160, () => {
            if (!this.sys.isActive()) return;
            const dx = (k === 0 ? -16 : 16) + Phaser.Math.Between(-8, 8);
            const color = FIREWORK_COLORS[Phaser.Math.Between(0, FIREWORK_COLORS.length - 1)];
            this.rockets.push({
              x: origin.x + dx,
              y: origin.y + 42,
              targetY: origin.y - Phaser.Math.Between(24, 58),
              vy: -Phaser.Math.Between(180, 230),
              color,
              trail: [],
            });
          });
        }
      });
    });
  }

  private burstFirework(x: number, y: number, primary: number) {
    const secondary = FIREWORK_COLORS[Phaser.Math.Between(0, FIREWORK_COLORS.length - 1)];
    const count = 26;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const spd = 45 + Math.random() * 75;
      const maxLife = 650 + Math.random() * 450;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 12,
        color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? primary : secondary,
        life: maxLife,
        maxLife,
        size: 1.8 + Math.random() * 1.8,
      });
    }
  }

  private updateFireworks(dt: number) {
    if (this.fireworksCooldown > 0) this.fireworksCooldown = Math.max(0, this.fireworksCooldown - dt);
    const g = this.fwGraphics;
    if (!g) return;
    if (!this.rockets.length && !this.sparks.length) {
      g.clear();
      return;
    }

    const sec = dt / 1000;
    g.clear();

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 7) r.trail.shift();
      r.y += r.vy * sec;
      for (let j = 0; j < r.trail.length; j++) {
        const pt = r.trail[j];
        g.fillStyle(r.color, ((j + 1) / r.trail.length) * 0.7);
        g.fillCircle(pt.x, pt.y, 1.8);
      }
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(r.x, r.y, 2.5);
      if (r.y <= r.targetY) {
        this.burstFirework(r.x, r.y, r.color);
        this.rockets.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vx *= 0.97;
      sp.vy = sp.vy * 0.97 + 68 * sec;
      sp.x += sp.vx * sec;
      sp.y += sp.vy * sec;
      const alpha = Math.min(1, (sp.life / sp.maxLife) * 1.3);
      g.fillStyle(sp.color, alpha);
      g.fillCircle(sp.x, sp.y, sp.size * (0.4 + 0.6 * (sp.life / sp.maxLife)));
    }
  }

  private addMumuShopkeeper() {
    const { x, y } = MUMU_POS;
    this.add.image(x, y, 'shadow').setDepth(y - 0.1);
    const img = this.add.image(x, y + 2, 'npc_mumu').setOrigin(0.5, 1).setDepth(y);
    this.tweens.add({ targets: img, scaleY: 1.03, duration: 980, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.add.text(x, y + 8, '木木 · 雲朵家具舖', {
      fontFamily: FONT, fontSize: '12px', color: '#3f7a3a', fontStyle: 'bold',
      backgroundColor: 'rgba(255,250,240,0.88)', padding: { x: 5, y: 1 }, resolution: 2,
    }).setOrigin(0.5, 0).setDepth(y + 0.2);
    this.addMarker('mumu', x, y - 70);
    this.addHotspot(x - 24, y - 64, 48, 80, MUMU_SPOT, () => {
      // mail for the shopkeeper is handed over first; otherwise open the shop
      if (marker('mumu') === '✉') {
        void this.talkTo('mumu');
        return;
      }
      this.input.enabled = false;
      openShop(this, () => { this.input.enabled = true; });
    });
  }

  private addHoverLabel(zone: Phaser.GameObjects.Zone, x: number, y: number, text: string, color: string, depth: number) {
    const lbl = this.add.text(x, y, text, {
      fontFamily: FONT,
      fontSize: '13px',
      color,
      fontStyle: 'bold',
      backgroundColor: 'rgba(255,248,232,0.92)',
      padding: { x: 6, y: 2 },
      resolution: 2,
    }).setOrigin(0.5).setDepth(depth).setAlpha(0);
    zone.on('pointerover', () => {
      this.tweens.killTweensOf(lbl);
      this.tweens.add({ targets: lbl, alpha: 1, duration: 120 });
    });
    zone.on('pointerout', () => {
      this.tweens.killTweensOf(lbl);
      this.tweens.add({ targets: lbl, alpha: 0, duration: 140 });
    });
  }
}
