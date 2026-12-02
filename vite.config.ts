import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const RESERVED = ['Boot', 'Plaza', 'Pier', 'Home'];
const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;
const FILE_RE = /^[A-Za-z0-9_-]{1,64}\.(png|jpe?g|webp|svg)$/i;
const MAX_BODY = 40 * 1024 * 1024;

/**
 * Dev-only endpoint for the scene editor (editor.html):
 * POST /__editor/save { data, files: { "bg.png": "data:image/png;base64,..." } }
 * writes src/data/scenes/<key>.json and public/scenes/<key>/<file>.
 */
function sceneEditorSave(): Plugin {
  return {
    name: 'scene-editor-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__editor/scenes', (_req, res) => {
        const dir = path.join(server.config.root, 'src', 'data', 'scenes');
        const list = fs.existsSync(dir)
          ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
              .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
          : [];
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(list));
      });
      server.middlewares.use('/__editor/save', (req, res) => {
        const fail = (code: number, msg: string) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: msg }));
        };
        if (req.method !== 'POST') return fail(405, 'POST only');

        let size = 0;
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => {
          size += c.length;
          if (size > MAX_BODY) {
            fail(413, 'too large');
            req.destroy();
            return;
          }
          chunks.push(c);
        });
        req.on('end', () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const data = body.data;
            if (!data || !KEY_RE.test(data.key)) return fail(400, '場景代號只能用英文字母開頭，加上英數字或底線');
            if (RESERVED.includes(data.key)) return fail(400, `「${data.key}」是內建場景，請換一個代號`);

            const root = server.config.root;
            const imgDir = path.join(root, 'public', 'scenes', data.key);
            const files: Record<string, string> = body.files ?? {};
            for (const [name, dataUrl] of Object.entries(files)) {
              if (!FILE_RE.test(name)) return fail(400, `檔名不合法：${name}`);
              const m = /^data:[^;]+;base64,(.*)$/s.exec(dataUrl);
              if (!m) return fail(400, `圖片格式不對：${name}`);
              fs.mkdirSync(imgDir, { recursive: true });
              fs.writeFileSync(path.join(imgDir, name), Buffer.from(m[1], 'base64'));
            }

            const jsonDir = path.join(root, 'src', 'data', 'scenes');
            fs.mkdirSync(jsonDir, { recursive: true });
            fs.writeFileSync(path.join(jsonDir, `${data.key}.json`), JSON.stringify(data, null, 2) + '\n');

            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
          } catch (e) {
            fail(500, String(e));
          }
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __AUDIO_VER__: JSON.stringify(Date.now().toString(36)),
  },
  plugins: [sceneEditorSave()],
  build: {
    rollupOptions: {
      input: { main: 'index.html', editor: 'editor.html' },
    },
  },
});
