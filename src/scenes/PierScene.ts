import { Point } from '../systems/walker';
import { WorldScene, FONT } from './WorldScene';
import { travel } from '../systems/toolbar';
import { PIER_CELL, PIER_WALK, PIER_WAVE_ANIM } from '../data/pierWalk';

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;

const FISH_SPOT: Point = { x: 144, y: 424 };
const LIGHTHOUSE_SPOT: Point = { x: 432, y: 336 };
const PLAZA_EXIT: Point = { x: 880, y: 368 };
const LAKE_EXIT: Point = { x: 848, y: 192 };

export class PierScene extends WorldScene {
  constructor() {
    super('Pier', '神秘湖碼頭', {
      cell: PIER_CELL,
      cols: PIER_WALK[0].length,
      rows: PIER_WALK.length,
      oy: 0,
    });
  }

  preload() {
    if (!this.textures.exists('pier_bg')) this.load.image('pier_bg', assetUrl('scenes/Pier/bg.svg'));
    if (!this.textures.exists('pier_fg_lh')) this.load.image('pier_fg_lh', assetUrl('scenes/Pier/fg-lighthouse.svg'));
    if (!this.textures.exists('pier_waves')) {
      this.load.spritesheet('pier_waves', assetUrl(PIER_WAVE_ANIM.image), {
        frameWidth: PIER_WAVE_ANIM.fw,
        frameHeight: PIER_WAVE_ANIM.fh,
      });
    }
  }

  protected spawn(from?: string): Point {
    if (from === 'Plaza') return { x: 832, y: 368 };
    if (from === 'MysteriousLake') return { x: 816, y: 208 };
    return { x: 640, y: 344 };
  }

  protected isBlocked(x: number, y: number) {
    const c = Math.floor(x / PIER_CELL);
    const r = Math.floor(y / PIER_CELL);
    return PIER_WALK[r]?.[c] !== '1';
  }

  protected build() {
    if (this.textures.exists('pier_bg')) {
      this.add.image(0, 0, 'pier_bg').setOrigin(0).setDisplaySize(960, 560).setDepth(-1);
    }
    if (this.textures.exists('pier_fg_lh')) {
      this.add.image(0, 0, 'pier_fg_lh').setOrigin(0).setDisplaySize(960, 560).setDepth(326);
    }

    // Animated harbor waves
    if (this.textures.exists('pier_waves')) {
      if (!this.anims.exists('pier_waves_loop')) {
        this.anims.create({
          key: 'pier_waves_loop',
          frames: this.anims.generateFrameNumbers('pier_waves', { start: 0, end: PIER_WAVE_ANIM.frames - 1 }),
          frameRate: 8,
          repeat: -1,
        });
      }
      this.add.sprite(PIER_WAVE_ANIM.x, PIER_WAVE_ANIM.y, 'pier_waves', 0)
        .setOrigin(0)
        .setDepth(1)
        .play('pier_waves_loop');
    }

    // Subtle pulsing lantern glow on the red-and-white lighthouse & gliding seagulls
    this.drawAmbient();

    // NPCs (漁夫老海 & 燈塔看守員小燈)
    this.addNpc('hai');
    this.addNpc('deng');

    // Stone pier fishing spot
    const fishZone = this.addHotspot(16, 392, 180, 128, FISH_SPOT, () => this.startFishing());
    this.addHoverLabel(fishZone, 104, 468, '釣魚點', '#ffffff', 450, '#2f6f8f');

    // Lighthouse interaction
    this.addHotspot(216, 20, 180, 260, LIGHTHOUSE_SPOT, () =>
      this.player.say('高聳的紅白燈塔在海風裡閃閃發亮！'),
    );

    // Exits aligned with the map's right-side arrow signposts
    const plazaZone = this.addHotspot(840, 312, 116, 92, PLAZA_EXIT, () => travel('Plaza'));
    this.addHoverLabel(plazaZone, 896, 326, '摩爾城堡 →', '#4a2f1a', 390);

    if (this.scene.get('MysteriousLake')) {
      const lakeZone = this.addHotspot(836, 138, 120, 84, LAKE_EXIT, () => travel('MysteriousLake'));
      this.addHoverLabel(lakeZone, 896, 152, '神秘湖 →', '#4a2f1a', 390);
    }
  }

  private drawAmbient() {
    const glow = this.add.graphics().setDepth(327);
    glow.fillStyle(0xfff3c4, 0.35);
    glow.fillCircle(318, 62, 34);
    this.tweens.add({ targets: glow, alpha: 0.12, duration: 1500, yoyo: true, repeat: -1 });

    // Gentle ripples off the stone pier tip
    const rip = this.add.graphics().setDepth(2);
    rip.lineStyle(2, 0xe9f6fa, 0.85);
    rip.strokeEllipse(64, 488, 30, 10);
    rip.strokeEllipse(64, 488, 14, 5);
    this.tweens.add({ targets: rip, alpha: 0.2, duration: 950, yoyo: true, repeat: -1 });

    // Gliding seagulls across the sky
    for (let i = 0; i < 3; i++) {
      const gull = this.add.graphics().setDepth(600);
      gull.lineStyle(2.2, 0x3b4a55);
      gull.beginPath();
      gull.arc(-6, 0, 6, Math.PI * 1.15, Math.PI * 1.85);
      gull.strokePath();
      gull.beginPath();
      gull.arc(6, 0, 6, Math.PI * 1.15, Math.PI * 1.85);
      gull.strokePath();
      gull.setPosition(-40 - i * 140, 44 + i * 24);
      this.tweens.add({ targets: gull, x: 1000, duration: 17000 + i * 3500, repeat: -1, delay: i * 2400 });
      this.tweens.add({ targets: gull, y: gull.y + 8, duration: 1200, yoyo: true, repeat: -1 });
    }
  }

  private addHoverLabel(zone: Phaser.GameObjects.Zone, x: number, y: number, text: string, color: string, depth: number, bg = 'rgba(255,248,232,0.92)') {
    const lbl = this.add.text(x, y, text, {
      fontFamily: FONT,
      fontSize: '12px',
      color,
      fontStyle: 'bold',
      backgroundColor: bg,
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
