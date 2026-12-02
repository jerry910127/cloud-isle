import Phaser from 'phaser';
import './style.css';
import { generateTextures } from './systems/textures';
import { loadCustomFurniture } from './systems/customFurniture';
import { PlazaScene } from './scenes/PlazaScene';
import { HomeScene } from './scenes/HomeScene';
import { PierScene } from './scenes/PierScene';
import { DataScene } from './scenes/DataScene';
import { DATA_SCENES } from './data/scenes';
import { NPCS, NpcId, SCENE_NAMES } from './data/npcs';

/** Scenes written in code; editor files can't reuse these keys. */
export const CODE_SCENES = ['Boot', 'Plaza', 'Pier', 'Home', 'House'];

const dataScenes = DATA_SCENES.filter((d) => !CODE_SCENES.includes(d.key)).map((d) => {
  SCENE_NAMES[d.key] = d.title;
  // NPCs placed in the editor move to that scene
  for (const n of d.npcs) {
    const npc = NPCS[n.id as NpcId];
    if (npc) Object.assign(npc, { scene: d.key, x: n.x, y: n.y, flip: n.flip });
  }
  return new DataScene(d);
});

class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }
  create() {
    generateTextures(this);
    // ?scene=Forest opens a scene directly (used by the scene editor's "在遊戲中開啟")
    const want = new URLSearchParams(location.search).get('scene');
    // player-uploaded furniture lives in IndexedDB; load it before any home scene starts
    void loadCustomFurniture(this.textures).finally(() => {
      this.scene.start(want && want !== 'Boot' && this.scene.get(want) ? want : 'Plaza');
    });
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 560,
  backgroundColor: '#1f3b4d',
  transparent: true,
  disableContextMenu: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, PlazaScene, PierScene, new HomeScene('Home', 'yard'), new HomeScene('House', 'house'), ...dataScenes],
});

if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
