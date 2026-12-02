export interface Cell {
  c: number;
  r: number;
}

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/**
 * 8-direction BFS on a small grid. If the goal is blocked or unreachable,
 * walks to the reachable cell closest to it. Returns cells after `start`.
 */
export function findPath(
  cols: number,
  rows: number,
  blocked: (c: number, r: number) => boolean,
  start: Cell,
  goal: Cell,
): Cell[] {
  const idx = (c: number, r: number) => r * cols + c;
  const inside = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows;
  const free = (c: number, r: number) => inside(c, r) && !blocked(c, r);

  const prev = new Int32Array(cols * rows).fill(-2);
  prev[idx(start.c, start.r)] = -1;
  const queue: number[] = [idx(start.c, start.r)];
  let best = idx(start.c, start.r);
  let bestD = (start.c - goal.c) ** 2 + (start.r - goal.r) ** 2;

  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const c = cur % cols;
    const r = (cur - c) / cols;
    const d = (c - goal.c) ** 2 + (r - goal.r) ** 2;
    if (d < bestD) {
      bestD = d;
      best = cur;
      if (d === 0) break;
    }
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (!free(nc, nr) || prev[idx(nc, nr)] !== -2) continue;
      // no corner cutting
      if (dc && dr && (!free(c + dc, r) || !free(c, r + dr))) continue;
      prev[idx(nc, nr)] = cur;
      queue.push(idx(nc, nr));
    }
  }

  const path: Cell[] = [];
  for (let at = best; prev[at] !== -1; at = prev[at]) {
    path.push({ c: at % cols, r: Math.floor(at / cols) });
  }
  return path.reverse();
}
