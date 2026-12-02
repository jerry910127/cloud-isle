import type { SceneData } from '../sceneData';

/** Every scene saved by the scene editor. New files are picked up automatically. */
const modules = import.meta.glob<SceneData>('./*.json', { eager: true, import: 'default' });

export const DATA_SCENES: SceneData[] = Object.values(modules).sort((a, b) => a.key.localeCompare(b.key));
