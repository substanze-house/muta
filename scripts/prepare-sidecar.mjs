import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtime = path.join(root, 'src-tauri', 'runtime');
const dist = path.join(root, 'dist');

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  throw new Error('Falta dist/. Ejecuta primero pnpm build.');
}

fs.rmSync(runtime, { recursive: true, force: true });
fs.mkdirSync(runtime, { recursive: true });

await build({
  entryPoints: [path.join(root, 'server', 'index.mjs')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: path.join(runtime, 'server.cjs'),
  logLevel: 'warning',
});

const binDir = path.join(root, 'src-tauri', 'binaries');
fs.mkdirSync(binDir, { recursive: true });
const triple = process.env.TAURI_ENV_TARGET_TRIPLE || 'x86_64-pc-windows-msvc';
fs.copyFileSync(process.execPath, path.join(binDir, `muta-server-${triple}.exe`));
fs.cpSync(dist, path.join(runtime, 'dist'), { recursive: true });

const files = [];
const walk = (dir) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, entry.name); if (entry.isDirectory()) walk(full); else files.push(path.relative(path.join(root, 'src-tauri'), full).replace(/\\/g, '/')); } };
walk(path.join(runtime, 'dist'));
const configPath = path.join(root, 'src-tauri', 'tauri.conf.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
config.bundle.resources = ['runtime/server.cjs', ...files];
fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
console.log(`Sidecar listo en ${runtime}`);
