// Bundles the screens + runtime into dist/ (self-contained index.html + PWA files).
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(new URL(import.meta.url).pathname);
const pwa = !process.argv.includes('--single');
const out = path.join(root, process.argv.includes('--single') ? 'dist-single' : 'dist');
fs.mkdirSync(out, { recursive: true });

const screensDir = path.join(root, 'src/screens');
const screens = {};
for (const f of fs.readdirSync(screensDir).sort()) {
  if (!f.endsWith('.dc.html')) continue;
  // Keep only what the runtime reads (title, <x-dc> body, logic script): no nested <html>/<head> documents.
  const src = fs.readFileSync(path.join(screensDir, f), 'utf8');
  const title = (src.match(/<title>([\s\S]*?)<\/title>/) || [, ''])[1];
  const body = src.match(/<x-dc>[\s\S]*<\/x-dc>/)[0];
  const script = (src.match(/<script type="text\/x-dc"[\s\S]*?<\/script>/) || [''])[0];
  screens[f.replace('.dc.html', '')] = `<title>${title}</title>\n${body}\n${script}`;
}
const safe = (js) => js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
let html = fs.readFileSync(path.join(root, 'src/shell.html'), 'utf8');
html = html
  .replace('/*PREACT*/', () => safe(fs.readFileSync(path.join(root, 'node_modules/preact/dist/preact.min.umd.js'), 'utf8')))
  .replace('/*RUNTIME*/', () => safe(fs.readFileSync(path.join(root, 'src/dc-runtime.js'), 'utf8')))
  .replace('/*SCREENS*/', () => safe(JSON.stringify(screens)));
if (pwa) {
  html = html
    .replace('<!--PWA_HEAD-->', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icons/icon-192.png">\n<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">')
    .replace('<!--PWA_REGISTER-->', "if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');");
  for (const f of ['manifest.webmanifest', 'sw.js']) fs.copyFileSync(path.join(root, 'public', f), path.join(out, f));
  fs.cpSync(path.join(root, 'public/icons'), path.join(out, 'icons'), { recursive: true });
  // bump cache version so phones pick up new builds
  const sw = fs.readFileSync(path.join(out, 'sw.js'), 'utf8').replace('__BUILD__', Date.now().toString(36));
  fs.writeFileSync(path.join(out, 'sw.js'), sw);
} else {
  html = html.replace('<!--PWA_HEAD-->', '').replace('<!--PWA_REGISTER-->', '');
}
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('built', out, Object.keys(screens).length, 'screens', (html.length / 1024).toFixed(0) + 'KB');
