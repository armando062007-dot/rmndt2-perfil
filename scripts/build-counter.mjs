import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// Preserve all existing media; add the small API without rebuilding the profile.
mkdirSync('dist/client', { recursive: true });
mkdirSync('dist/server', { recursive: true });
mkdirSync('dist/.openai', { recursive: true });
for (const file of readdirSync('dist', { withFileTypes: true })) {
  if (file.isFile() && file.name !== 'index.html') copyFileSync(path.join('dist', file.name), path.join('dist/client', file.name));
}
// The hosting asset layer ignores custom response headers. Keep HTML out of that
// layer so every document request reaches the Worker and its framing policy.
if (existsSync('dist/client/index.html')) unlinkSync('dist/client/index.html');
if (existsSync('dist/index.html')) unlinkSync('dist/index.html');
const marker = 'const profileDocument = null; // Replaced with the trusted HTML by build-counter.mjs.';
const worker = readFileSync('worker/index.mjs', 'utf8');
if (!worker.includes(marker)) throw new Error('Missing profile document build marker');
writeFileSync('dist/server/index.js', worker.replace(marker, () => `const profileDocument = ${JSON.stringify(readFileSync('src/index.html', 'utf8'))};`));
if (existsSync('.openai/hosting.json')) copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');
writeFileSync('dist/server/wrangler.json', JSON.stringify({
  name: 'rmndt2-profile', main: 'index.js', compatibility_date: '2026-11-20',
  assets: { directory: '../client', binding: 'ASSETS', run_worker_first: ['/api/*', '/nuruxion-holiday-icons.woff2', '/nuruxion-holiday-icons.ttf'] },
  d1_databases: [{ binding: 'DB', database_name: 'profile-visitors', database_id: '00000000-0000-4000-8000-000000000000' }],
}, null, 2) + '\n');
console.log('Profile assets and visit counter built.');
