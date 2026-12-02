import Phaser from 'phaser';
import { playerTexture } from './textures';
import { state } from './state';

export interface Point {
  x: number;
  y: number;
}

/** The player character: follows a list of waypoints, faces its direction, bobs while walking. */
export class Walker {
  readonly container: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Image;
  private path: Point[] = [];
  private onArrive?: () => void;
  private t = 0;
  speed = 180;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    const shadow = scene.add.image(0, 0, 'shadow');
    this.body = scene.add.image(0, 2, playerTexture(scene, state.outfit)).setOrigin(0.5, 1);
    this.container = scene.add.container(x, y, [shadow, this.body]);
    this.container.setDepth(y);
  }

  private bubble?: Phaser.GameObjects.Container;
  private bubbleTimer?: Phaser.Time.TimerEvent;

  /** Speech bubble above the head. `big` is for emotes (one large symbol). */
  say(text: string, big = false, ms = 4000) {
    const scene = this.container.scene;
    this.bubble?.destroy();
    this.bubbleTimer?.remove();

    const label = scene.add.text(0, 0, text, {
      fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif',
      fontSize: big ? '26px' : '14px',
      fontStyle: big ? 'bold' : 'normal',
      color: big ? '#e85d3f' : '#3b2a20',
      align: 'center',
      wordWrap: { width: 170, useAdvancedWrap: true },
      resolution: 2,
    }).setOrigin(0.5, 1);

    const padX = 12;
    const padY = 7;
    const w = Math.max(label.width + padX * 2, 40);
    const h = label.height + padY * 2;
    const top = -66 - h;
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.12);
    g.fillRoundedRect(-w / 2 + 2, top + 3, w, h, 12);
    g.fillStyle(0xfffaf0);
    g.lineStyle(2, 0xe6d6bd);
    g.fillRoundedRect(-w / 2, top, w, h, 12);
    g.strokeRoundedRect(-w / 2, top, w, h, 12);
    g.fillTriangle(-7, top + h - 1, 7, top + h - 1, 0, top + h + 9);
    g.lineBetween(-7, top + h, 0, top + h + 9);
    g.lineBetween(7, top + h, 0, top + h + 9);
    label.setPosition(0, top + h - padY);

    this.bubble = scene.add.container(0, 0, [g, label]);
    this.container.add(this.bubble);
    this.bubbleTimer = scene.time.delayedCall(ms, () => {
      this.bubble?.destroy();
      this.bubble = undefined;
    });
  }

  /** Re-dress after the outfit changed. */
  refreshLook() {
    this.body.setTexture(playerTexture(this.container.scene, state.outfit));
  }

  get x() { return this.container.x; }
  get y() { return this.container.y; }

  setPosition(x: number, y: number) {
    this.container.setPosition(x, y).setDepth(y);
  }

  walk(points: Point[], onArrive?: () => void) {
    this.path = points.slice();
    this.onArrive = onArrive;
    if (!this.path.length) this.arrive();
  }

  stop() {
    this.path = [];
    this.onArrive = undefined;
    this.body.y = 2;
  }

  get moving() { return this.path.length > 0; }

  private arrive() {
    this.body.y = 2;
    const cb = this.onArrive;
    this.onArrive = undefined;
    cb?.();
  }

  update(dt: number) {
    if (!this.path.length) return;
    this.t += dt;
    const target = this.path[0];
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);
    const step = (this.speed * dt) / 1000;
    if (Math.abs(dx) > 0.5) this.body.setFlipX(dx < 0);
    if (dist <= step) {
      this.setPosition(target.x, target.y);
      this.path.shift();
      if (!this.path.length) this.arrive();
    } else {
      this.setPosition(this.x + (dx / dist) * step, this.y + (dy / dist) * step);
      this.body.y = 2 - Math.abs(Math.sin(this.t * 0.018)) * 4;
    }
  }
}
