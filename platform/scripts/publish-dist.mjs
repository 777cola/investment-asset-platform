import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const platformDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(platformDir, '..');
const distDir = path.join(platformDir, 'dist');

const distHtml = path.join(distDir, 'app.html');
const distAssets = path.join(distDir, 'app-assets');
const targetHtml = path.join(repoRoot, 'app.html');
const targetAssets = path.join(repoRoot, 'app-assets');

if (!fs.existsSync(distHtml)) {
  console.error('Missing dist/app.html. Run vite build first.');
  process.exit(1);
}

// Replace only app-assets directory cleanly
if (fs.existsSync(targetAssets)) {
  fs.rmSync(targetAssets, { recursive: true, force: true });
}
if (fs.existsSync(distAssets)) {
  fs.cpSync(distAssets, targetAssets, { recursive: true });
}

fs.copyFileSync(distHtml, targetHtml);
console.log('Published platform bundle -> app.html + app-assets/');
