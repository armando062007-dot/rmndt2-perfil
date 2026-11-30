import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync('dist/index.html', 'utf8');
const css = readFileSync('dist/christmas.css', 'utf8');
const js = readFileSync('dist/profile.js', 'utf8');
assert.match(html, /id="background-video"[^>]*data-src="background\.mp4"/);
assert.ok(!html.includes('winter-nuruxion'));
assert.ok(!css.includes('.holiday-backdrop'));
for (const file of ['background.mp4', 'musica-perfil.mp3', 'personaje-nuruxion.png', 'holiday-holly.svg', 'christmas-lights-c9.svg']) assert.ok(existsSync('dist/' + file));
assert.ok(!css.includes('repeating-linear-gradient'));
assert.ok(!css.includes('clip-path:polygon'));
assert.match(css, /christmas-lights-c9\.svg/);
const badges = html.match(/<ul class="badges"[\s\S]*?<\/ul>/)?.[0];
assert.ok(badges);
const badgeContents = [...badges.matchAll(/<span class="holiday-badge"[^>]*>([^<]*)<\/span>/g)].map(match => match[1]);
assert.deepEqual(badgeContents, ['💻', '⚖', '🐉', '✨']);
const segments = new Intl.Segmenter('es', { granularity: 'grapheme' });
assert.ok(badgeContents.every(text => [...segments.segment(text)].length === 1));
assert.ok(!/<img\b|<svg\b|<canvas\b|src=/i.test(badges));
assert.ok(!/badge-base|badge-accent|badge-snow/.test(badges + css));
assert.ok(!html.includes('class="holiday-hat"'));
assert.ok(!css.includes('.holiday-hat'));
assert.ok(css.includes('Nuruxion Holiday Icons'));
assert.ok(existsSync('dist/nuruxion-holiday-icons.woff2'));
for (const id of ['audio', 'profile-music', 'visit-count', 'vote-up', 'vote-down', 'share-profile']) assert.ok(html.includes(`id="${id}"`));
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length);
const snowSource = js.slice(js.indexOf('function setupHolidaySnow()'), js.indexOf('function setupBackground()'));
for (const reduced of [false, true]) {
  let children = [];
  const snow = { replaceChildren(fragment) { children = fragment.children; } };
  const document = {
    querySelector: () => snow,
    createDocumentFragment: () => ({ children: [], append(child) { this.children.push(child); } }),
    createElement: () => ({ style: { setProperty() {} } }),
  };
  vm.runInNewContext(snowSource, { document, window: { matchMedia: () => ({ matches: reduced }) } });
  assert.equal(children.length, reduced ? 0 : 28);
}
assert.match(css, /\.holiday-snow\{[^}]*pointer-events:none/);
assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
console.log('Christmas layer: original video, original music, controls, unique IDs, light snowfall and reduced-motion fallback: OK');
