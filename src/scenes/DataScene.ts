import Phaser from 'phaser';
import { Point } from '../systems/walker';
import * as ui from '../systems/ui';
import { openShop } from '../systems/shop';
import { openClothesShop, travel } from '../systems/toolbar';
import { NpcId } from '../data/npcs';
import { HotspotAction, SceneAnim, SceneData, isWalkable } from '../data/sceneData';
import { WorldScene, FONT } from './WorldScene';

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;

/** A public scene built entirely from a scene-editor file (background art + walk grid + objects + optional SWF anims). */
export class DataScene extends WorldScene {
  constructor(private readonly def: SceneData) {
    super(def.key, def.title, {
      cell: def.cell,
      cols: def.walk[0]?.length ?? 1,
      rows: def.walk.length,
      oy: 0,
    });
  }

  private bgKey() { return `bg_${this.def.key}`; }
  private layerKey(i: number) { return `layer_${this.def.key}_${i}`; }
  private animTexKey(i: number) { return `anim_${this.def.key}_${i}`; }

  preload() {
    const d = this.def;
    if (d.background && !this.textures.exists(this.bgKey())) this.load.image(this.bgKey(), assetUrl(d.background));
    d.layers.forEach((l, i) => {
      if (!this.textures.exists(this.layerKey(i))) this.load.image(this.layerKey(i), assetUrl(l.image));
    });
    (d.anims ?? []).forEach((a, i) => {
      const k = this.animTexKey(i);
      if (!this.textures.exists(k)) {
        this.load.spritesheet(k, assetUrl(a.image), { frameWidth: a.fw, frameHeight: a.fh });
      }
    });
  }

  protected isBlocked(x: number, y: number) {
    return !isWalkable(this.def, x, y);
  }

  protected spawn(from?: string): Point {
    const d = this.def;
    const s = d.spawns.find((p) => p.from === from) ?? d.spawns.find((p) => p.from === '') ?? d.spawns[0];
    if (s) return { x: s.x, y: s.y };
    // fall back to the first walkable cell
    for (let r = 0; r < d.walk.length; r++) {
      const c = d.walk[r].indexOf('1');
      if (c >= 0) return { x: (c + 0.5) * d.cell, y: (r + 0.5) * d.cell };
    }
    return { x: d.width / 2, y: d.height / 2 };
  }

  protected build() {
    const d = this.def;
    if (this.textures.exists(this.bgKey())) {
      this.add.image(0, 0, this.bgKey()).setOrigin(0).setDisplaySize(d.width, d.height).setDepth(-1);
    } else {
      this.add.rectangle(0, 0, d.width, d.height, 0x9ed36a).setOrigin(0).setDepth(-1);
    }

    d.layers.forEach((l, i) => {
      if (this.textures.exists(this.layerKey(i))) this.add.image(l.x, l.y, this.layerKey(i)).setOrigin(0).setDepth(l.baseline);
    });

    (d.anims ?? []).forEach((a, i) => this.buildAnim(a, i));

    for (const e of d.exits) {
      const zone = this.addHotspot(e.x, e.y, e.w, e.h, e.spot, () => travel(e.target));
      if (e.label) {
        const lx = Phaser.Math.Clamp(e.x + e.w / 2, 56, d.width - 56);
        const ly = Phaser.Math.Clamp(e.y - 12 < 18 ? e.y + e.h + 12 : e.y - 10, 20, d.height - 20);
        const lbl = this.add.text(lx, ly, e.label, {
          fontFamily: FONT, fontSize: '12px', color: '#4a2f1a', fontStyle: 'bold',
          backgroundColor: 'rgba(255,248,232,0.92)', padding: { x: 6, y: 2 }, resolution: 2,
        }).setOrigin(0.5).setDepth(450).setAlpha(0);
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

    for (const h of d.hotspots) {
      this.addHotspot(h.x, h.y, h.w, h.h, h.spot, () => this.runAction(h.action, h.text, h.name));
    }

    for (const n of d.npcs) this.addNpc(n.id as NpcId);
  }

  private runAction(action: HotspotAction, text: string, fallback: string) {
    switch (action) {
      case 'say': this.player.say(text || '…'); break;
      case 'toast': ui.toast(text || fallback); break;
      case 'fish': this.startFishing(); break;
      case 'clothes': openClothesShop(); break;
      case 'shop':
        this.input.enabled = false;
        openShop(this, () => { this.input.enabled = true; });
        break;
    }
  }

  private buildAnim(a: SceneAnim, i: number) {
    const tex = this.animTexKey(i);
    if (!this.textures.exists(tex)) return;
    const sp = this.add.sprite(a.x, a.y, tex, 0).setOrigin(0).setDepth(a.baseline);
    const maxF = Math.max(0, a.frames - 1);
    const fps = a.fps ?? 14;
    const fwdKey = `${tex}_fwd`;
    const revKey = `${tex}_rev`;

    if (a.frames > 1) {
      if (!this.anims.exists(fwdKey)) {
        this.anims.create({
          key: fwdKey,
          frames: this.anims.generateFrameNumbers(tex, { start: 0, end: maxF }),
          frameRate: fps,
          repeat: a.mode === 'loop' ? -1 : 0,
        });
      }
      if (a.mode === 'hover' && !this.anims.exists(revKey)) {
        this.anims.create({
          key: revKey,
          frames: this.anims.generateFrameNumbers(tex, { start: maxF, end: 0 }),
          frameRate: fps,
          repeat: 0,
        });
      }
    }

    if (a.mode === 'loop') {
      if (a.frames > 1) sp.play(fwdKey);
      return;
    }

    const r = a.hit ?? { x: a.x, y: a.y, w: a.fw, h: a.fh };
    const playSmooth = (key: string, reverse: boolean) => {
      const cur = Phaser.Math.Clamp(Number(sp.frame.name) || 0, 0, maxF);
      const startFrame = reverse ? maxF - cur : cur;
      if (startFrame >= maxF) {
        sp.anims.stop();
        sp.setFrame(reverse ? 0 : maxF);
        return;
      }
      sp.play({ key, startFrame });
    };

    const onTrigger = () => {
      if (a.mode === 'toggle') sp.setFrame(maxF);
      else if (a.mode === 'hover') playSmooth(fwdKey, false);
      else if (a.mode === 'click') sp.play(fwdKey);
      if (a.action) this.runAction(a.action, a.text ?? '', '');
    };

    const zone = a.spot
      ? this.addHotspot(r.x, r.y, r.w, r.h, a.spot, onTrigger)
      : this.add.zone(r.x, r.y, r.w, r.h).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(a.baseline + 1);

    zone.on('pointerover', () => {
      if (a.mode === 'toggle') sp.setFrame(maxF);
      else if (a.mode === 'hover') playSmooth(fwdKey, false);
      else if (a.mode === 'click' && !sp.anims.isPlaying) sp.play(fwdKey);
    });
    zone.on('pointerout', () => {
      if (a.mode === 'toggle') sp.setFrame(0);
      else if (a.mode === 'hover') playSmooth(revKey, true);
    });
  }
}
