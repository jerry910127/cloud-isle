/**
 * Per-scene BGM + ambient FX player backed by official Mole's World MP3 assets
 * stored under public/audio/. Handles smooth crossfades, same-track continuity
 * across connected scenes, browser autoplay unlock, tab visibility pause, and
 * persistent volume / mute settings in localStorage.
 */

export interface SceneAudioSpec {
  bgm: string;
  fx?: string;
}

const STORAGE_KEY = 'cloud-isle.audio.v1';
const FX_RATIO = 0.34;

export const TRACK_LABELS: Record<string, string> = {
  'BGM_001g.mp3': '摩爾城堡主旋律',
  'BGM_002.mp3': '溫馨室內小調',
  'BGM_033.mp3': '城堡地下秘境',
  'BGM_006c.mp3': '陽光田園牧歌',
  'BGM_017b.mp3': '神秘湖畔微風',
  'BGM_084.mp3': '拉雅山腳雪景',
  'BGM_004.mp3': '彩虹瀑布森林',
  'BGM_1004.mp3': '藝術街大劇院',
  'BGM_051.mp3': '時尚伸展舞台',
  'BGM_1003b.mp3': '遊樂場歡樂頌',
  'BGM_026.mp3': '魔法馬車奇遇',
  'BGM_008.mp3': '拉姆學院鐘聲',
  'BGM_071.mp3': '力量之泉迴響',
  'BGM_012.mp3': '騎士前哨站進行曲',
  'BGM_133.mp3': '土豆號飛艇起飛',
  'BGM_010.mp3': '雲霧謎橋迷蹤',
};

const SCENE_AUDIO: Record<string, SceneAudioSpec> = {
  Plaza: { bgm: 'BGM_001g.mp3', fx: 'FX_002.mp3' },
  LovePlaza: { bgm: 'BGM_001g.mp3', fx: 'FX_002.mp3' },
  SoccerField: { bgm: 'BGM_001g.mp3', fx: 'FX_002.mp3' },
  Home: { bgm: 'BGM_001g.mp3', fx: 'FX_002.mp3' },
  House: { bgm: 'BGM_002.mp3' },
  CastleHall: { bgm: 'BGM_002.mp3' },
  CastleUpper: { bgm: 'BGM_002.mp3' },
  CastleBasement: { bgm: 'BGM_033.mp3' },
  SunnyRanch: { bgm: 'BGM_006c.mp3', fx: 'FX_004.mp3' },
  HappyFarm: { bgm: 'BGM_006c.mp3', fx: 'FX_004.mp3' },
  Pier: { bgm: 'BGM_017b.mp3', fx: 'FX_003.mp3' },
  SnowFoot: { bgm: 'BGM_084.mp3', fx: 'FX_014.mp3' },
  Forest: { bgm: 'BGM_004.mp3', fx: 'FX_002.mp3' },
  TheaterPlaza: { bgm: 'BGM_1004.mp3', fx: 'FX_002.mp3' },
  GrandTheater: { bgm: 'BGM_1004.mp3' },
  FashionStage: { bgm: 'BGM_051.mp3' },
  TaoTaoStreet: { bgm: 'BGM_001g.mp3', fx: 'FX_002.mp3' },
  WestPlayground: { bgm: 'BGM_1003b.mp3', fx: 'FX_002.mp3' },
  MoleRestaurant: { bgm: 'BGM_002.mp3' },
  MagicCarriage: { bgm: 'BGM_026.mp3' },
  LahmAcademy: { bgm: 'BGM_008.mp3', fx: 'FX_002.mp3' },
  BerryForest: { bgm: 'BGM_004.mp3', fx: 'FX_002.mp3' },
  PowerSpring: { bgm: 'BGM_071.mp3' },
  LiliPlaza: { bgm: 'BGM_001g.mp3', fx: 'FX_002.mp3' },
  Outpost: { bgm: 'BGM_012.mp3' },
  PotatoAirship: { bgm: 'BGM_133.mp3' },
  MoleUniversity: { bgm: 'BGM_008.mp3', fx: 'FX_002.mp3' },
  BlackForest: { bgm: 'BGM_010.mp3' },
};

const DEFAULT_AUDIO: SceneAudioSpec = { bgm: 'BGM_001g.mp3' };

interface AudioPrefs {
  muted: boolean;
  volume: number;
  fx: boolean;
}

function loadPrefs(): AudioPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
      return {
        muted: Boolean(parsed.muted),
        volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.55,
        fx: parsed.fx !== undefined ? Boolean(parsed.fx) : true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { muted: false, volume: 0.55, fx: true };
}

function savePrefs(p: AudioPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

declare const __AUDIO_VER__: string;

function audioUrl(filename: string) {
  const v = typeof __AUDIO_VER__ !== 'undefined' ? `?v=${__AUDIO_VER__}` : '';
  return `${import.meta.env.BASE_URL}audio/${filename}${v}`;
}

class LoopChannel {
  private file: string | null = null;
  private active: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private fadingOut = new Set<HTMLAudioElement>();
  private needsUnlock = false;

  constructor(private readonly getGain: () => number) {}

  get currentFile() {
    return this.file;
  }

  get blocked() {
    return this.needsUnlock;
  }

  setTrack(nextFile: string | null) {
    if (this.file === nextFile) {
      this.syncPlayback();
      return;
    }
    this.file = nextFile;
    this.fadeOutActive(360);
    if (!nextFile) return;

    const gain = this.getGain();
    if (gain <= 0.001) return;

    this.startNew(nextFile, gain, 520);
  }

  syncPlayback() {
    const gain = this.getGain();
    if (!this.file || gain <= 0.001) {
      this.fadeOutActive(220);
      this.needsUnlock = false;
      return;
    }
    if (!this.active) {
      this.startNew(this.file, gain, 300);
      return;
    }
    if (this.active.paused) {
      this.tryPlay(this.active, gain, 260);
    } else {
      this.cancelFade();
      this.active.volume = gain;
    }
  }

  unlockIfNeeded() {
    if (!this.needsUnlock) return;
    const gain = this.getGain();
    if (!this.file || gain <= 0.001) {
      this.needsUnlock = false;
      return;
    }
    if (!this.active) {
      this.startNew(this.file, gain, 350);
    } else {
      this.tryPlay(this.active, gain, 350);
    }
  }

  pauseForBackground() {
    this.cancelFade();
    if (this.active && !this.active.paused) {
      this.active.pause();
    }
    for (const old of this.fadingOut) {
      old.pause();
    }
  }

  resumeFromBackground() {
    const gain = this.getGain();
    if (!this.file || gain <= 0.001) return;
    if (this.active && this.active.paused) {
      this.tryPlay(this.active, gain, 260);
    } else if (!this.active) {
      this.startNew(this.file, gain, 300);
    }
  }

  private startNew(file: string, targetVol: number, fadeMs: number) {
    const el = new Audio(audioUrl(file));
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    this.active = el;
    this.tryPlay(el, targetVol, fadeMs);
  }

  private tryPlay(el: HTMLAudioElement, targetVol: number, fadeMs: number) {
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (this.active !== el) {
          el.pause();
          return;
        }
        this.needsUnlock = false;
        this.fadeTo(el, targetVol, fadeMs);
        cleanupUnlockIfReady();
        notifyListeners();
      }).catch(() => {
        if (this.active === el) {
          this.needsUnlock = true;
          ensureUnlockListeners();
          notifyListeners();
        }
      });
    } else {
      this.needsUnlock = false;
      this.fadeTo(el, targetVol, fadeMs);
    }
  }

  private fadeTo(el: HTMLAudioElement, target: number, ms: number) {
    this.cancelFade();
    const startVol = el.volume;
    const startTime = performance.now();
    const step = (now: number) => {
      if (this.active !== el) return;
      const t = Math.min(1, (now - startTime) / Math.max(1, ms));
      el.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * t));
      if (t < 1) {
        this.fadeTimer = requestAnimationFrame(step);
      } else {
        this.fadeTimer = null;
      }
    };
    this.fadeTimer = requestAnimationFrame(step);
  }

  private fadeOutActive(ms: number) {
    this.cancelFade();
    const old = this.active;
    this.active = null;
    if (!old) return;
    if (old.paused || old.volume <= 0.005) {
      old.pause();
      old.removeAttribute('src');
      return;
    }
    this.fadingOut.add(old);
    const startVol = old.volume;
    const startTime = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / Math.max(1, ms));
      old.volume = Math.max(0, startVol * (1 - t));
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        old.pause();
        old.removeAttribute('src');
        this.fadingOut.delete(old);
      }
    };
    requestAnimationFrame(step);
  }

  private cancelFade() {
    if (this.fadeTimer !== null) {
      cancelAnimationFrame(this.fadeTimer);
      this.fadeTimer = null;
    }
  }
}

const prefs = loadPrefs();
const listeners = new Set<() => void>();
let unlockBound = false;
let visibilityBound = false;

const bgmChannel = new LoopChannel(() => (prefs.muted ? 0 : prefs.volume));
const fxChannel = new LoopChannel(() => (prefs.muted || !prefs.fx ? 0 : prefs.volume * FX_RATIO));

function notifyListeners() {
  for (const fn of listeners) fn();
}

function cleanupUnlockIfReady() {
  if (!bgmChannel.blocked && !fxChannel.blocked && unlockBound) {
    window.removeEventListener('pointerdown', handleUnlock, true);
    window.removeEventListener('keydown', handleUnlock, true);
    unlockBound = false;
  }
}

function handleUnlock() {
  bgmChannel.unlockIfNeeded();
  fxChannel.unlockIfNeeded();
  cleanupUnlockIfReady();
}

function ensureUnlockListeners() {
  if (unlockBound) return;
  unlockBound = true;
  window.addEventListener('pointerdown', handleUnlock, true);
  window.addEventListener('keydown', handleUnlock, true);
}

function ensureVisibilityListener() {
  if (visibilityBound) return;
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      bgmChannel.pauseForBackground();
      fxChannel.pauseForBackground();
    } else {
      bgmChannel.resumeFromBackground();
      fxChannel.resumeFromBackground();
    }
  });
}

export const bgm = {
  playForScene(sceneKey: string) {
    ensureVisibilityListener();
    const spec = SCENE_AUDIO[sceneKey] ?? DEFAULT_AUDIO;
    bgmChannel.setTrack(spec.bgm);
    fxChannel.setTrack(spec.fx ?? null);
    notifyListeners();
  },

  isMuted() {
    return prefs.muted;
  },

  isAutoplayBlocked() {
    return !prefs.muted && bgmChannel.blocked;
  },

  getVolume() {
    return prefs.volume;
  },

  isFxEnabled() {
    return prefs.fx;
  },

  currentTrackName() {
    const f = bgmChannel.currentFile;
    return (f && TRACK_LABELS[f]) || '摩爾莊園配樂';
  },

  setMuted(muted: boolean) {
    if (prefs.muted === muted) return;
    prefs.muted = muted;
    savePrefs(prefs);
    bgmChannel.syncPlayback();
    fxChannel.syncPlayback();
    notifyListeners();
  },

  toggleMute() {
    this.setMuted(!prefs.muted);
    return prefs.muted;
  },

  setVolume(volume: number) {
    const v = Math.max(0, Math.min(1, volume));
    prefs.volume = v;
    if (v > 0 && prefs.muted) prefs.muted = false;
    savePrefs(prefs);
    bgmChannel.syncPlayback();
    fxChannel.syncPlayback();
    notifyListeners();
  },

  setFxEnabled(enabled: boolean) {
    if (prefs.fx === enabled) return;
    prefs.fx = enabled;
    savePrefs(prefs);
    fxChannel.syncPlayback();
    notifyListeners();
  },

  onChange(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};
