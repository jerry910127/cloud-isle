import { Point } from '../systems/walker';
import * as ui from '../systems/ui';
import { openShop } from '../systems/shop';
import { travel } from '../systems/toolbar';
import { NpcId } from '../data/npcs';
import { SceneData, isWalkable } from '../data/sceneData';
import { WorldScene } from './WorldScene';

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;

/** A public scene built entirely from a scene-editor file (background art + walk grid + objects). */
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

  preload() {
    const d = this.def;
    if (d.background && !this.textures.exists(this.bgKey())) this.load.image(this.bgKey(), assetUrl(d.background));
    d.layers.forEach((l, i) => {
      if (!this.textures.exists(this.layerKey(i))) this.load.image(this.layerKey(i), assetUrl(l.image));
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

    for (const e of d.exits) {
      this.addHotspot(e.x, e.y, e.w, e.h, e.spot, () => travel(e.target));
    }

    for (const h of d.hotspots) {
      this.addHotspot(h.x, h.y, h.w, h.h, h.spot, () => {
        switch (h.action) {
          case 'say': this.player.say(h.text || '…'); break;
          case 'toast': ui.toast(h.text || h.name); break;
          case 'fish': this.startFishing(); break;
          case 'shop':
            this.input.enabled = false;
            openShop(this, () => { this.input.enabled = true; });
            break;
        }
      });
    }

    for (const n of d.npcs) this.addNpc(n.id as NpcId);
  }
}
