import Phaser from 'phaser';

/**
 * Dual-layer Ruffle SWF background renderer.
 * Places a <ruffle-player> directly behind Phaser's transparent canvas,
 * synced pixel-for-pixel to canvas.getBoundingClientRect().
 * Ruffle is lazy-loaded from jsDelivr CDN on first SWF scene visit.
 */

const RUFFLE_CDN = 'https://cdn.jsdelivr.net/npm/@ruffle-rs/ruffle/';

interface RufflePlayerElement extends HTMLElement {
  load(options: string | Record<string, unknown>): Promise<void>;
  pause?(): void;
}

interface RuffleAPI {
  newest(): { createPlayer(): RufflePlayerElement };
  config?: Record<string, unknown>;
}

declare global {
  interface Window {
    RufflePlayer?: RuffleAPI;
  }
}

let rufflePromise: Promise<RuffleAPI> | null = null;
let container: HTMLDivElement | null = null;
let player: RufflePlayerElement | null = null;
let resizeObserver: ResizeObserver | null = null;
let activeCanvas: HTMLCanvasElement | null = null;
let activeToken = 0;

function loadRuffle(): Promise<RuffleAPI> {
  if (window.RufflePlayer && typeof window.RufflePlayer.newest === 'function') {
    return Promise.resolve(window.RufflePlayer);
  }
  if (rufflePromise) return rufflePromise;

  window.RufflePlayer = window.RufflePlayer || ({} as RuffleAPI);
  window.RufflePlayer.config = {
    publicPath: RUFFLE_CDN,
    autoplay: 'on',
    unmuteOverlay: 'hidden',
    splashScreen: false,
    contextMenu: 'off',
    letterbox: 'off',
    quality: 'high',
    scale: 'exactFit',
    showSwfDownload: false,
    upgradeToHttps: true,
    allowScriptAccess: false,
  };

  rufflePromise = new Promise<RuffleAPI>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${RUFFLE_CDN}ruffle.js`;
    script.async = true;
    script.onload = () => {
      if (window.RufflePlayer && typeof window.RufflePlayer.newest === 'function') {
        resolve(window.RufflePlayer);
      } else {
        reject(new Error('RufflePlayer failed to initialize'));
      }
    };
    script.onerror = () => {
      rufflePromise = null;
      reject(new Error('Failed to load Ruffle from CDN'));
    };
    document.head.appendChild(script);
  });

  return rufflePromise;
}

function ensureContainer(): HTMLDivElement {
  if (container) return container;
  container = document.createElement('div');
  container.id = 'swf-bg';
  container.hidden = true;
  document.body.insertBefore(container, document.getElementById('game'));
  window.addEventListener('resize', syncBounds);
  return container;
}

function syncBounds() {
  if (!container || !activeCanvas || container.hidden) return;
  const r = activeCanvas.getBoundingClientRect();
  container.style.left = `${r.left}px`;
  container.style.top = `${r.top}px`;
  container.style.width = `${r.width}px`;
  container.style.height = `${r.height}px`;
}

/**
 * Mounts and plays a Flash SWF behind the given Phaser scene's canvas.
 * Calls `onReady()` once Ruffle finishes loading the SWF so the scene can
 * hide its static fallback background.
 */
export function showSwfBg(scene: Phaser.Scene, swfUrl: string, onReady?: () => void) {
  const token = ++activeToken;
  const box = ensureContainer();
  activeCanvas = scene.game.canvas;

  box.hidden = false;
  syncBounds();

  resizeObserver?.disconnect();
  resizeObserver = new ResizeObserver(() => syncBounds());
  resizeObserver.observe(activeCanvas);

  void loadRuffle()
    .then((ruffle) => {
      if (token !== activeToken) return;
      box.innerHTML = '';
      const p = ruffle.newest().createPlayer();
      p.style.width = '100%';
      p.style.height = '100%';
      p.style.display = 'block';
      box.appendChild(p);
      player = p;
      syncBounds();
      return p.load({
        url: swfUrl,
        autoplay: 'on',
        unmuteOverlay: 'hidden',
        splashScreen: false,
        contextMenu: 'off',
        letterbox: 'off',
        quality: 'high',
        scale: 'exactFit',
        backgroundColor: '#1f3b4d',
      });
    })
    .then(() => {
      if (token !== activeToken) return;
      syncBounds();
      onReady?.();
    })
    .catch((err) => {
      console.warn('[swfBg] Ruffle load failed, keeping static fallback:', err);
    });
}

export function hideSwfBg() {
  activeToken++;
  resizeObserver?.disconnect();
  resizeObserver = null;
  activeCanvas = null;
  if (player) {
    try {
      player.pause?.();
    } catch {
      // ignore
    }
    player.remove();
    player = null;
  }
  if (container) {
    container.innerHTML = '';
    container.hidden = true;
  }
}
