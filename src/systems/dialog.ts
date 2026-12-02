import Phaser from 'phaser';
import { el } from './ui';

export interface Speaker {
  name: string;
  title?: string;
  /** texture key used for the portrait */
  texture: string;
}

/**
 * Shows a dialogue box: lines advance on click; the last line shows `choices`.
 * Resolves with the chosen index (Esc / outside-close resolves with the last choice).
 * Blocks the scene and the toolbar while open.
 */
export function dialog(scene: Phaser.Scene, who: Speaker, lines: string[], choices: string[] = ['好']): Promise<number> {
  return new Promise((resolve) => {
    const backdrop = el('div', 'dialog-backdrop');
    const box = el('div', 'dialog');
    const portrait = el('div', 'dialog-portrait');
    const img = el('img');
    img.src = scene.textures.getBase64(who.texture);
    img.alt = '';
    portrait.append(img);

    const main = el('div', 'dialog-main');
    const name = el('div', 'dialog-name', who.name);
    if (who.title) name.append(el('span', 'dialog-title', who.title));
    const text = el('div', 'dialog-text');
    const actions = el('div', 'dialog-actions');
    main.append(name, text, actions);
    box.append(portrait, main);
    backdrop.append(box);
    document.getElementById('ui')!.append(backdrop);

    scene.input.enabled = false;
    let i = 0;

    const finish = (choice: number) => {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      if (scene.sys.isActive()) scene.input.enabled = true;
      resolve(choice);
    };

    const show = () => {
      text.textContent = lines[i] ?? '';
      actions.innerHTML = '';
      const last = i >= lines.length - 1;
      if (!last) {
        const next = el('button', 'btn small-solid', '繼續');
        next.onclick = (e) => { e.stopPropagation(); i++; show(); };
        actions.append(next);
        return;
      }
      choices.forEach((c, k) => {
        const b = el('button', k === 0 ? 'btn small-solid' : 'btn small', c);
        b.onclick = (e) => { e.stopPropagation(); finish(k); };
        actions.append(b);
      });
    };

    // clicking the text area advances non-final lines
    box.onclick = () => {
      if (i < lines.length - 1) { i++; show(); }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(choices.length - 1);
      else if ((e.key === 'Enter' || e.key === ' ') && i < lines.length - 1) { i++; show(); }
    };
    document.addEventListener('keydown', onKey);
    show();
  });
}
