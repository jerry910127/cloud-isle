import Phaser from 'phaser';
import { CELL, FURNITURE, FurnitureDef, footprint } from '../data/furniture';
import { NPCS, NpcLook } from '../data/npcs';
import { CLOTHES_BY_ID, DEFAULT_OUTFIT, Outfit, Slot, WORN } from '../data/clothes';
import { COLLECTIBLES, Collectible } from '../data/items';

type G = Phaser.GameObjects.Graphics;

/** Lighten (f > 1) or darken (f < 1) a 0xRRGGBB colour. */
export function shade(c: number, f: number) {
  const k = (v: number) =>
    Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f)));
  return (k((c >> 16) & 255) << 16) | (k((c >> 8) & 255) << 8) | k(c & 255);
}

export function generateTextures(scene: Phaser.Scene) {
  const g = scene.add.graphics();

  drawItemIcons(g);

  g.fillStyle(0x000000, 0.22);
  g.fillEllipse(18, 6, 36, 12);
  g.generateTexture('shadow', 36, 12);
  g.clear();

  for (const npc of Object.values(NPCS)) {
    drawNpc(g, npc.look);
    g.generateTexture(`npc_${npc.id}`, 44, 62);
    g.clear();
  }

  for (const def of FURNITURE) {
    for (const rot of [0, 1] as const) {
      const { w, h } = footprint(def, rot);
      const W = w * CELL;
      const D = h * CELL;
      drawFurniture(g, def, rot, W, D);
      g.generateTexture(`${def.id}_${rot}`, W, D + def.height);
      g.clear();
    }
  }
  g.destroy();
}

/** Player sprite canvas: the 44x62 body is drawn at (OFF_X, OFF_Y) so hats and balloons have room. */
export const PLAYER_W = 56;
export const PLAYER_H = 76;
const OFF_X = 6;
const OFF_Y = 14;

/** Texture key for an outfit; generated on first use and cached by Phaser. */
export function playerTexture(scene: Phaser.Scene, outfit: Outfit, scale = 1): string {
  const key = `player_${WORN.map((s) => outfit[s]).join('_')}@${scale}`;
  if (!scene.textures.exists(key)) {
    const g = scene.add.graphics();
    g.scaleCanvas(scale, scale);
    g.translateCanvas(OFF_X, OFF_Y);
    drawPlayer(g, outfit);
    g.generateTexture(key, PLAYER_W * scale, PLAYER_H * scale);
    g.destroy();
  }
  return key;
}

function drawPlayer(g: G, outfit: Outfit) {
  const item = (slot: Slot) => CLOTHES_BY_ID[outfit[slot]] ?? CLOTHES_BY_ID[DEFAULT_OUTFIT[slot]];
  const hair = item('hair');
  const hat = item('hat');
  const neck = item('neck');
  const body = item('body');
  const shoes = item('shoes');
  const hand = item('hand');
  const skin = item('skin').color;

  // ---- behind the body ----
  if (hand.style === 'balloon') {
    g.lineStyle(1.2, 0x6b5a4a);
    g.lineBetween(36, 44, 40, 4);
    g.fillStyle(hand.color);
    g.fillEllipse(40, -4, 15, 18);
    g.fillStyle(0xffffff, 0.5);
    g.fillCircle(37, -8, 2.5);
    g.fillStyle(hand.color);
    g.fillTriangle(38.5, 5, 41.5, 5, 40, 3);
  }
  if (hand.style === 'rod') {
    g.lineStyle(2.5, hand.color);
    g.lineBetween(35, 46, 44, 0);
    g.lineStyle(1, 0xffffff, 0.9);
    g.lineBetween(44, 0, 47, 22);
    g.fillStyle(0xe85d3f);
    g.fillCircle(47, 23, 2);
  }
  if (hair.style === 'long') {
    g.fillStyle(shade(hair.color, 0.9));
    g.fillRoundedRect(9, 13, 26, 26, 8);
  }
  if (hair.style === 'pigtails') {
    g.fillStyle(hair.color);
    g.fillCircle(7, 22, 6);
    g.fillCircle(37, 22, 6);
    g.fillStyle(0xf2c14e);
    g.fillCircle(10, 18, 2);
    g.fillCircle(34, 18, 2);
  }
  if (body.style === 'hoodie') {
    g.fillStyle(shade(body.color, 0.85));
    g.fillCircle(17, 27, 10);
  }

  // ---- legs & shoes ----
  const legs = body.legs ?? 0x2c3e57;
  if (body.legStyle === 'shorts') {
    g.fillStyle(skin);
    g.fillRoundedRect(15, 50, 6, 10, 3);
    g.fillRoundedRect(24, 50, 6, 10, 3);
    g.fillStyle(legs);
    g.fillRoundedRect(13, 46, 18, 8, 3);
  } else {
    g.fillStyle(legs);
    g.fillRoundedRect(14, 46, 7, 14, 3);
    g.fillRoundedRect(23, 46, 7, 14, 3);
  }
  switch (shoes.style) {
    case 'boots':
      g.fillStyle(shoes.color);
      g.fillRoundedRect(13, 52, 9, 10, 2);
      g.fillRoundedRect(22, 52, 9, 10, 2);
      break;
    case 'sandals':
      g.fillStyle(skin);
      g.fillRoundedRect(14, 57, 8, 4, 2);
      g.fillRoundedRect(23, 57, 8, 4, 2);
      g.fillStyle(shoes.color);
      g.fillRect(14, 60, 8, 2);
      g.fillRect(23, 60, 8, 2);
      g.fillRect(16, 57, 2, 3);
      g.fillRect(26, 57, 2, 3);
      break;
    case 'sneakers':
      g.fillStyle(shoes.color);
      g.fillRoundedRect(13, 57, 9, 5, 2);
      g.fillRoundedRect(23, 57, 10, 5, 2);
      g.fillStyle(shoes.accent ?? 0xe85d3f);
      g.fillRect(15, 58, 5, 1.5);
      g.fillRect(25, 58, 5, 1.5);
      break;
    default:
      g.fillStyle(shoes.color);
      g.fillRoundedRect(13, 57, 9, 5, 2);
      g.fillRoundedRect(23, 57, 10, 5, 2);
  }

  // ---- top ----
  g.fillStyle(body.color);
  g.fillRoundedRect(10, 30, 24, 24, 7);
  switch (body.style) {
    case 'jacket':
      g.fillStyle(shade(body.color, 0.8));
      g.fillTriangle(16, 30, 22, 30, 22, 37);
      g.fillTriangle(28, 30, 22, 30, 22, 37);
      g.fillStyle(body.accent ?? 0xf8e08e);
      g.fillCircle(22, 41, 1.5);
      g.fillCircle(22, 47, 1.5);
      break;
    case 'tee':
      g.fillStyle(shade(body.color, 0.88));
      g.fillRect(10, 40, 4, 2);
      g.fillRect(30, 40, 4, 2);
      g.fillStyle(skin);
      g.fillEllipse(22, 31, 10, 4);
      break;
    case 'hoodie':
      g.fillStyle(shade(body.color, 0.8));
      g.fillRoundedRect(15, 44, 14, 6, 3);
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.lineBetween(19, 32, 19, 38);
      g.lineBetween(25, 32, 25, 38);
      break;
    case 'stripes':
      g.fillStyle(body.accent ?? 0x2c4a6b);
      for (let y = 34; y < 52; y += 5) g.fillRect(11, y, 22, 2.2);
      break;
    case 'rain':
      g.fillStyle(body.accent ?? shade(body.color, 0.8));
      g.fillRect(21, 31, 2, 22);
      g.fillCircle(26, 38, 1.6);
      g.fillCircle(26, 45, 1.6);
      break;
    case 'overalls':
      g.fillStyle(body.accent ?? 0x5a8fb0);
      g.fillRoundedRect(13, 40, 18, 14, 3);
      g.fillRect(14, 31, 3, 10);
      g.fillRect(27, 31, 3, 10);
      g.fillStyle(0xf2c14e);
      g.fillCircle(15.5, 40, 1.5);
      g.fillCircle(28.5, 40, 1.5);
      break;
    case 'sweater':
      g.fillStyle(body.accent ?? 0xfdf8ef);
      for (let x = 13; x < 32; x += 6) g.fillTriangle(x, 40, x + 3, 36, x + 6, 40);
      g.fillStyle(shade(body.color, 0.8));
      g.fillRect(11, 50, 22, 3);
      break;
  }

  // ---- hand item over the body ----
  switch (hand.style) {
    case 'satchel':
      g.lineStyle(3, shade(hand.color, 0.85));
      g.lineBetween(13, 30, 31, 46);
      g.fillStyle(hand.color);
      g.fillRoundedRect(27, 40, 11, 10, 3);
      g.fillStyle(0xf2d16b);
      g.fillCircle(32, 44, 1.6);
      break;
    case 'letter':
      g.fillStyle(hand.color);
      g.fillRect(31, 40, 12, 8);
      g.lineStyle(1, 0xc9b99a);
      g.strokeRect(31, 40, 12, 8);
      g.lineBetween(31, 40, 37, 44.5);
      g.lineBetween(43, 40, 37, 44.5);
      g.fillStyle(hand.accent ?? 0xe85d3f);
      g.fillCircle(37, 45, 1.6);
      break;
    case 'flowers':
      g.fillStyle(0x5fae5a);
      g.fillTriangle(33, 50, 37, 50, 35, 38);
      g.fillStyle(hand.color);
      g.fillCircle(32, 37, 3.5);
      g.fillCircle(38, 36, 3.5);
      g.fillStyle(hand.accent ?? 0xf2c14e);
      g.fillCircle(35, 33, 3.5);
      break;
    case 'umbrella':
      g.fillStyle(hand.color);
      g.fillPoints([{ x: 36, y: 26 }, { x: 40, y: 48 }, { x: 32, y: 48 }], true);
      g.lineStyle(2, 0x4f4236);
      g.lineBetween(36, 48, 36, 54);
      g.beginPath();
      g.arc(34, 54, 2, 0, Math.PI);
      g.strokePath();
      break;
  }
  if (hand.style !== 'none') {
    g.fillStyle(skin);
    g.fillCircle(35, 46, 3);
  }

  // ---- head ----
  g.fillStyle(skin);
  g.fillCircle(22, 20, 12);
  g.fillStyle(0x3b2a20);
  g.fillCircle(19, 21, 1.7);
  g.fillCircle(27, 21, 1.7);
  g.fillStyle(0xf29a8e, 0.7);
  g.fillCircle(16, 25, 2.4);
  g.fillCircle(29, 25, 2.4);

  // ---- hair (front) ----
  g.fillStyle(hair.color);
  switch (hair.style) {
    case 'short':
      g.fillRoundedRect(10, 8, 24, 8, { tl: 10, tr: 10, bl: 2, br: 2 });
      g.fillRect(10, 12, 4, 9);
      break;
    case 'bob':
      g.fillRoundedRect(9, 7, 26, 10, { tl: 11, tr: 11, bl: 2, br: 2 });
      g.fillRoundedRect(8, 12, 6, 17, 3);
      g.fillRoundedRect(30, 12, 6, 17, 3);
      break;
    case 'long':
      g.fillRoundedRect(9, 7, 26, 9, { tl: 11, tr: 11, bl: 2, br: 2 });
      g.fillRoundedRect(8, 12, 5, 22, 3);
      g.fillRoundedRect(31, 12, 5, 22, 3);
      break;
    case 'pigtails':
      g.fillRoundedRect(10, 8, 24, 8, { tl: 10, tr: 10, bl: 2, br: 2 });
      break;
    case 'curly':
      for (const [cx, cy] of [[12, 13], [17, 9], [23, 7], [29, 9], [33, 13], [10, 19], [34, 19]]) g.fillCircle(cx, cy, 5);
      break;
  }

  // ---- neck (over the collar, under the chin) ----
  switch (neck.style) {
    case 'scarf':
      g.fillStyle(neck.color);
      g.fillRoundedRect(12, 29, 20, 6, 3);
      g.fillRoundedRect(13, 31, 6, 12, 2);
      break;
    case 'bowtie':
      g.fillStyle(neck.color);
      g.fillTriangle(22, 32, 16, 29, 16, 35);
      g.fillTriangle(22, 32, 28, 29, 28, 35);
      g.fillCircle(22, 32, 2);
      break;
    case 'necklace':
      g.lineStyle(1.2, 0xc9a275);
      g.beginPath();
      g.arc(22, 30, 7, 0.2, Math.PI - 0.2);
      g.strokePath();
      g.fillStyle(neck.color);
      g.fillPoints(starPoints(22, 38, 4, 1.8), true);
      break;
    case 'bell':
      g.fillStyle(neck.color);
      g.fillRoundedRect(14, 30, 16, 3, 1.5);
      g.fillStyle(neck.accent ?? 0xf2c14e);
      g.fillCircle(22, 35, 3);
      g.fillStyle(0x6b4a33);
      g.fillRect(21.4, 35, 1.2, 2.5);
      break;
  }

  // ---- hat ----
  switch (hat.style) {
    case 'cap':
      g.fillStyle(hat.color);
      g.fillRoundedRect(10, 6, 24, 10, { tl: 9, tr: 9, bl: 0, br: 0 });
      g.fillStyle(shade(hat.color, 0.8));
      g.fillRoundedRect(22, 13, 16, 4, 2);
      g.fillStyle(hat.accent ?? 0xf8e08e);
      g.fillCircle(19, 10, 2.4);
      break;
    case 'beanie':
      g.fillStyle(hat.color);
      g.fillRoundedRect(10, 5, 24, 12, { tl: 11, tr: 11, bl: 2, br: 2 });
      g.fillStyle(shade(hat.color, 1.3));
      g.fillRect(10, 13, 24, 4);
      g.fillCircle(22, 4, 3.5);
      break;
    case 'bow':
      g.fillStyle(hat.color);
      g.fillTriangle(28, 9, 21, 4, 21, 14);
      g.fillTriangle(28, 9, 35, 4, 35, 14);
      g.fillCircle(28, 9, 3);
      break;
    case 'straw':
      g.fillStyle(hat.color);
      g.fillEllipse(22, 13, 40, 8);
      g.fillRoundedRect(13, 3, 18, 11, { tl: 8, tr: 8, bl: 0, br: 0 });
      g.fillStyle(hat.accent ?? 0xe85d3f);
      g.fillRect(13, 10, 18, 3);
      break;
    case 'crown':
      g.fillStyle(hat.color);
      g.fillPoints([
        { x: 13, y: 10 }, { x: 13, y: 1 }, { x: 17.5, y: 6 }, { x: 22, y: -1 },
        { x: 26.5, y: 6 }, { x: 31, y: 1 }, { x: 31, y: 10 },
      ], true);
      g.fillStyle(hat.accent ?? 0xe85d3f);
      g.fillCircle(22, 6, 1.8);
      break;
  }
}

function starPoints(cx: number, cy: number, r: number, inner: number) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? inner : r;
    pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
  }
  return pts;
}

/** NPCs share the player's proportions (44x62, feet at bottom centre, facing right). */
function drawNpc(g: G, l: NpcLook) {
  // legs
  g.fillStyle(l.legs);
  g.fillRoundedRect(14, 48, 7, 13, 3);
  g.fillRoundedRect(23, 48, 7, 13, 3);
  // body
  g.fillStyle(l.body);
  g.fillRoundedRect(10, 30, 24, 24, 7);
  if (l.stripes !== undefined) {
    g.fillStyle(l.stripes);
    for (let y = 34; y < 52; y += 6) g.fillRect(11, y, 22, 2.5);
  }
  if (l.apron !== undefined) {
    g.fillStyle(l.apron);
    g.fillRoundedRect(13, 36, 18, 18, 4);
  }
  // round ears sit behind the head
  if (l.ears !== undefined) {
    g.fillStyle(l.ears);
    g.fillCircle(12, 11, 6);
    g.fillCircle(32, 11, 6);
  }
  // head
  g.fillStyle(l.skin);
  g.fillCircle(22, 22, 12);
  if (l.hair !== undefined && l.hat !== 'cap') {
    g.fillStyle(l.hair);
    g.fillRoundedRect(10, 11, 24, 8, { tl: 9, tr: 9, bl: 2, br: 2 });
    g.fillRect(10, 15, 4, 12);
  }
  g.fillStyle(0x3b2a20);
  g.fillCircle(19, 23, 1.7);
  g.fillCircle(27, 23, 1.7);
  g.fillStyle(0xf29a8e, 0.65);
  g.fillCircle(16, 27, 2.4);
  g.fillCircle(29, 27, 2.4);
  if (l.beard !== undefined) {
    g.fillStyle(l.beard);
    g.fillRoundedRect(17, 28, 13, 6, 3);
  }
  switch (l.hat) {
    case 'cap':
      if (l.hair !== undefined) {
        g.fillStyle(l.hair);
        g.fillRect(10, 16, 4, 9);
      }
      g.fillStyle(l.hatColor);
      g.fillRoundedRect(10, 8, 24, 10, { tl: 9, tr: 9, bl: 0, br: 0 });
      g.fillStyle(shade(l.hatColor, 0.75));
      g.fillRoundedRect(22, 15, 16, 4, 2);
      g.fillStyle(0xf2c14e);
      g.fillCircle(19, 12, 2.2);
      break;
    case 'beanie':
      g.fillStyle(l.hatColor);
      g.fillRoundedRect(10, 7, 24, 12, { tl: 11, tr: 11, bl: 2, br: 2 });
      g.fillStyle(shade(l.hatColor, 1.3));
      g.fillRect(10, 15, 24, 4);
      g.fillCircle(22, 6, 3.5);
      break;
    case 'bow':
      g.fillStyle(l.hatColor);
      g.fillTriangle(22, 11, 14, 6, 14, 16);
      g.fillTriangle(22, 11, 30, 6, 30, 16);
      g.fillCircle(22, 11, 3);
      break;
    case 'rainhat':
      g.fillStyle(l.hatColor);
      g.fillRoundedRect(12, 6, 20, 11, { tl: 9, tr: 9, bl: 0, br: 0 });
      g.fillEllipse(22, 16, 36, 7);
      break;
    case 'none':
      break;
  }
}

function box(g: G, x: number, y: number, w: number, d: number, hgt: number, top: number, front: number) {
  g.fillStyle(front);
  g.fillRect(x, y + d, w, hgt);
  g.fillStyle(top);
  g.fillRect(x, y, w, d);
  g.lineStyle(2, shade(front, 0.7));
  g.strokeRect(x + 1, y + 1, w - 2, d + hgt - 2);
}

function drawFurniture(g: G, def: FurnitureDef, rot: 0 | 1, W: number, D: number) {
  const { top, front, accent } = def.colors;
  const hg = def.height;
  const H = D + hg;
  const cx = W / 2;

  switch (def.kind) {
    case 'bed': {
      box(g, 2, 2, W - 4, D - 4, hg, top, front);
      g.fillStyle(0xfdf8ef);
      g.fillRoundedRect(8, 8, W - 16, D - 16, 6);
      if (D >= W) {
        g.fillStyle(shade(top, 0.8));
        g.fillRect(2, 2, W - 4, 10);
        g.fillStyle(0xffffff);
        g.fillRoundedRect(14, 16, W - 28, 18, 6);
        g.fillStyle(accent);
        g.fillRoundedRect(8, D * 0.45, W - 16, D * 0.55 - 8, 6);
        g.fillStyle(shade(accent, 1.25));
        g.fillRect(8, D * 0.45, W - 16, 7);
      } else {
        g.fillStyle(shade(top, 0.8));
        g.fillRect(2, 2, 10, D - 4);
        g.fillStyle(0xffffff);
        g.fillRoundedRect(16, 14, 18, D - 28, 6);
        g.fillStyle(accent);
        g.fillRoundedRect(W * 0.45, 8, W * 0.55 - 8, D - 16, 6);
        g.fillStyle(shade(accent, 1.25));
        g.fillRect(W * 0.45, 8, 7, D - 16);
      }
      break;
    }
    case 'table': {
      g.fillStyle(shade(front, 0.8));
      g.fillRect(8, D - 6, 7, hg + 4);
      g.fillRect(W - 15, D - 6, 7, hg + 4);
      g.fillStyle(front);
      g.fillRect(3, D - 10, W - 6, 9);
      g.fillStyle(top);
      g.fillRoundedRect(3, 3, W - 6, D - 12, 5);
      g.fillStyle(shade(top, 1.2));
      g.fillRect(8, 7, W - 16, 3);
      // a cup on top
      g.fillStyle(accent);
      g.fillCircle(W * 0.66, D * 0.4, 7);
      g.fillStyle(0x8fd3e8);
      g.fillCircle(W * 0.66, D * 0.4, 4.5);
      break;
    }
    case 'chair': {
      g.fillStyle(shade(front, 0.8));
      g.fillRect(11, D - 4, 5, hg + 2);
      g.fillRect(W - 16, D - 4, 5, hg + 2);
      g.fillStyle(front);
      g.fillRect(8, D - 9, W - 16, 7);
      g.fillStyle(top);
      g.fillRoundedRect(8, 14, W - 16, D - 22, 4);
      g.fillStyle(accent);
      if (rot === 0) g.fillRoundedRect(8, 0, W - 16, 16, 4);
      else g.fillRoundedRect(3, 10, 12, D - 18, 4);
      break;
    }
    case 'sofa': {
      box(g, 2, 4, W - 4, D - 6, hg, top, front);
      const back = shade(top, 0.85);
      g.fillStyle(back);
      if (rot === 0) {
        g.fillRoundedRect(2, 0, W - 4, 18, 8);
        g.fillRoundedRect(2, 4, 13, D - 4, 6);
        g.fillRoundedRect(W - 15, 4, 13, D - 4, 6);
        const n = def.w;
        const span = (W - 32) / n;
        g.fillStyle(accent);
        for (let i = 0; i < n; i++) g.fillRoundedRect(16 + i * span + 2, 20, span - 4, D - 26, 6);
      } else {
        g.fillRoundedRect(0, 2, 18, D - 4, 8);
        g.fillRoundedRect(4, 2, W - 6, 13, 6);
        g.fillRoundedRect(4, D - 15, W - 6, 13, 6);
        const n = def.w;
        const span = (D - 32) / n;
        g.fillStyle(accent);
        for (let i = 0; i < n; i++) g.fillRoundedRect(20, 16 + i * span + 2, W - 26, span - 4, 6);
      }
      break;
    }
    case 'plant': {
      g.fillStyle(shade(accent, 0.75));
      g.fillCircle(cx - 11, H - 40, 12);
      g.fillCircle(cx + 12, H - 42, 12);
      g.fillCircle(cx, H - 58, 14);
      g.fillStyle(accent);
      g.fillCircle(cx - 8, H - 44, 10);
      g.fillCircle(cx + 9, H - 46, 10);
      g.fillCircle(cx, H - 60, 10);
      g.fillStyle(shade(accent, 1.35));
      g.fillCircle(cx - 3, H - 63, 3.5);
      g.fillStyle(top);
      g.fillRect(cx - 12, H - 26, 24, 22);
      g.fillStyle(shade(top, 1.15));
      g.fillRect(cx - 14, H - 31, 28, 7);
      break;
    }
    case 'lamp': {
      g.fillStyle(0xfff3c4, 0.35);
      g.fillCircle(cx, 24, 26);
      g.fillStyle(front);
      g.fillEllipse(cx, H - 7, 26, 10);
      g.fillStyle(top);
      g.fillRect(cx - 2, 30, 4, H - 36);
      g.fillStyle(accent);
      g.fillPoints(
        [{ x: cx - 11, y: 8 }, { x: cx + 11, y: 8 }, { x: cx + 18, y: 34 }, { x: cx - 18, y: 34 }],
        true,
      );
      g.fillStyle(shade(accent, 0.85));
      g.fillRect(cx - 18, 31, 36, 3);
      break;
    }
    case 'rug': {
      g.fillStyle(top);
      g.fillRoundedRect(4, 4, W - 8, D - 8, 14);
      g.lineStyle(3, accent, 0.9);
      g.strokeRoundedRect(12, 12, W - 24, D - 24, 10);
      // waves
      g.lineStyle(3, accent, 0.75);
      for (const yy of [D * 0.42, D * 0.62]) {
        g.beginPath();
        g.moveTo(22, yy);
        for (let x = 22; x <= W - 22; x += 12) g.lineTo(x, yy + ((x / 12) % 2 ? -5 : 5));
        g.strokePath();
      }
      break;
    }
    case 'shelf': {
      box(g, 2, 2, W - 4, D - 4, hg, top, front);
      const iy = D + 4;
      const ih = hg - 10;
      g.fillStyle(accent);
      g.fillRect(8, iy, W - 16, ih);
      const colours = [0xe85d3f, 0x5fae5a, 0x7fb3d5, 0xf2c14e, 0xb38bd6, 0xf0a8a0];
      let k = 0;
      for (let row = 0; row < 2; row++) {
        const rowTop = iy + row * (ih / 2);
        g.fillStyle(front);
        g.fillRect(8, rowTop + ih / 2 - 3, W - 16, 3);
        for (let x = 11; x < W - 14; ) {
          const bw = 5 + ((k * 7) % 4);
          const bh = ih / 2 - 7 - ((k * 3) % 5);
          g.fillStyle(colours[k % colours.length]);
          g.fillRect(x, rowTop + ih / 2 - 3 - bh, bw, bh);
          x += bw + 1;
          k++;
        }
      }
      break;
    }
    case 'roundtable': {
      g.fillStyle(0x000000, 0.12);
      g.fillEllipse(cx, H - 6, 30, 10);
      g.fillStyle(front);
      g.fillRect(cx - 3, D * 0.55, 6, H - D * 0.55 - 6);
      g.fillEllipse(cx, H - 6, 22, 7);
      g.fillStyle(shade(top, 0.85));
      g.fillEllipse(cx, D * 0.5 + 4, W - 6, D * 0.62);
      g.fillStyle(top);
      g.fillEllipse(cx, D * 0.5, W - 6, D * 0.62);
      // a little flower vase
      g.fillStyle(0x7fb3d5);
      g.fillRoundedRect(cx - 4, D * 0.5 - 12, 8, 12, 3);
      g.fillStyle(accent);
      g.fillCircle(cx, D * 0.5 - 15, 4.5);
      break;
    }
    case 'aquarium': {
      // stand
      const standTop = H - 34;
      box(g, 2, standTop, W - 4, 10, 24, top, front);
      // glass tank on top
      const tx = 6;
      const ty = 4;
      const tw = W - 12;
      const th = standTop + 4 - ty;
      g.fillStyle(accent, 0.85);
      g.fillRect(tx, ty, tw, th);
      g.fillStyle(shade(accent, 1.3), 0.9);
      g.fillRect(tx, ty, tw, 8);
      g.fillStyle(0xe9d8a6);
      g.fillRect(tx, ty + th - 8, tw, 8);
      g.fillStyle(0x5fae5a);
      for (const px of [tx + 10, tx + tw - 14]) {
        g.fillRoundedRect(px, ty + th - 26, 4, 20, 2);
        g.fillRoundedRect(px + 5, ty + th - 20, 4, 14, 2);
      }
      const fish = [[0.38, 0.45, 0xf2994a], [0.62, 0.7, 0xf2c14e]] as const;
      for (const [fx, fy, col] of fish) {
        const x = tx + tw * fx;
        const y = ty + th * fy;
        g.fillStyle(col);
        g.fillEllipse(x, y, 14, 8);
        g.fillTriangle(x + 6, y, x + 12, y - 5, x + 12, y + 5);
        g.fillStyle(0x3b2a20);
        g.fillCircle(x - 3, y - 1, 1.2);
      }
      g.lineStyle(2, 0xffffff, 0.8);
      g.strokeRect(tx, ty, tw, th);
      break;
    }
    case 'wardrobe': {
      box(g, 2, 2, W - 4, D - 4, hg, top, front);
      const fy = D + 2;
      const fh = hg - 8;
      g.lineStyle(2, accent);
      if (W >= D) {
        g.strokeRect(8, fy, W / 2 - 10, fh);
        g.strokeRect(W / 2 + 2, fy, W / 2 - 10, fh);
        g.fillStyle(accent);
        g.fillCircle(W / 2 - 7, fy + fh * 0.5, 2.5);
        g.fillCircle(W / 2 + 7, fy + fh * 0.5, 2.5);
      } else {
        g.strokeRect(8, fy, W - 16, fh);
        g.fillStyle(accent);
        g.fillCircle(W - 14, fy + fh * 0.5, 2.5);
      }
      g.fillStyle(shade(top, 1.15));
      g.fillRect(6, 5, W - 12, 3);
      break;
    }
  }
}

// ---------- backpack item icons (48x48, drawn at 2x) ----------

function drawItemIcons(g: G) {
  const icon = (key: string, draw: () => void) => {
    g.clear();
    g.scaleCanvas(2, 2);
    draw();
    g.generateTexture(key, 96, 96);
    g.clear();
  };

  const envelope = (paper: number, flap: number) => {
    g.fillStyle(0x000000, 0.1);
    g.fillRoundedRect(7, 15, 36, 26, 4);
    g.fillStyle(paper);
    g.fillRoundedRect(5, 13, 36, 26, 4);
    g.lineStyle(2, flap);
    g.beginPath();
    g.moveTo(7, 15);
    g.lineTo(23, 28);
    g.lineTo(39, 15);
    g.strokePath();
  };

  icon('item_letter', () => {
    envelope(0xfdf8ef, 0xc9a275);
    g.fillStyle(0xe85d3f);
    g.fillRect(32, 17, 6, 7);
  });
  icon('item_registered', () => {
    envelope(0xfdf8ef, 0x2f6f8f);
    g.fillStyle(0xe85d3f);
    g.fillCircle(23, 30, 6);
    g.fillStyle(0xf8e08e);
    g.fillCircle(23, 30, 2.5);
  });
  icon('item_postcard', () => {
    g.fillStyle(0x000000, 0.1);
    g.fillRoundedRect(7, 13, 36, 26, 3);
    g.fillStyle(0xbfe3f2);
    g.fillRoundedRect(5, 11, 36, 26, 3);
    g.fillStyle(0x9ed36a);
    g.fillRect(5, 28, 36, 9);
    g.fillStyle(0xf2c14e);
    g.fillCircle(31, 19, 4);
    g.fillStyle(0xffffff);
    for (const [x, y] of [[11, 16], [16, 21], [22, 15]]) g.fillCircle(x, y, 1.4);
    g.lineStyle(2, 0xfdf8ef);
    g.strokeRoundedRect(5, 11, 36, 26, 3);
  });
  icon('item_order', () => {
    g.fillStyle(0x000000, 0.1);
    g.fillRoundedRect(13, 7, 26, 36, 3);
    g.fillStyle(0xfdf8ef);
    g.fillRoundedRect(11, 5, 26, 36, 3);
    g.fillStyle(0x5fae5a);
    g.fillRect(11, 5, 26, 7);
    g.fillStyle(0xc9a275);
    for (let y = 17; y < 38; y += 5) g.fillRect(15, y, 18, 2);
  });
  icon('item_parcel', () => {
    g.fillStyle(0x000000, 0.1);
    g.fillRoundedRect(8, 12, 34, 30, 3);
    g.fillStyle(0xd9a066);
    g.fillRoundedRect(6, 10, 34, 30, 3);
    g.fillStyle(0xb5824f);
    g.fillRect(6, 10, 34, 8);
    g.fillStyle(0xe85d3f);
    g.fillRect(20, 10, 6, 30);
    g.fillStyle(0xfdf8ef);
    g.fillRect(9, 24, 9, 6);
  });

  for (const c of COLLECTIBLES) icon(`item_${c.id}`, () => drawCollectible(g, c));
}

function drawCollectible(g: G, c: Collectible) {
  if (c.kind === 'boot') {
    g.fillStyle(c.color);
    g.fillRoundedRect(14, 8, 15, 26, 3);
    g.fillRoundedRect(10, 28, 28, 11, 5);
    g.fillStyle(c.accent);
    g.fillRect(14, 8, 15, 4);
    g.fillRect(10, 36, 28, 3);
    g.fillStyle(0x6fbcd3, 0.8);
    g.fillCircle(35, 12, 2.5);
    g.fillCircle(38, 19, 1.8);
    return;
  }
  const puffer = c.id === 'fish-puffer';
  // tail
  g.fillStyle(c.accent);
  g.fillTriangle(34, 24, 44, 15, 44, 33);
  // body
  g.fillStyle(c.color);
  if (puffer) g.fillCircle(21, 24, 13);
  else g.fillEllipse(21, 24, 30, 17);
  if (c.id === 'fish-rainbow') {
    for (const [i, col] of [0xf2c14e, 0x5fae5a, 0x7fb3d5].entries()) {
      g.fillStyle(col);
      g.fillRect(14 + i * 5, 17, 3, 14);
    }
  }
  if (puffer) {
    g.fillStyle(c.accent);
    for (const [x, y] of [[12, 13], [21, 10], [30, 13], [9, 24], [12, 35], [21, 38], [30, 35]]) g.fillCircle(x, y, 1.6);
  }
  // fin
  g.fillStyle(c.accent);
  g.fillTriangle(17, puffer ? 12 : 16, 25, puffer ? 12 : 16, 22, puffer ? 7 : 10);
  // eye
  g.fillStyle(0xffffff);
  g.fillCircle(12, 21, 3.4);
  g.fillStyle(0x3b2a20);
  g.fillCircle(11.5, 21, 1.8);
}
