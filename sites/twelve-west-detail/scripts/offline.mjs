// Export two files that open directly from Finder, without a development server.
// Web Analytics and the Facebook feed are disabled. Only clicking an external
// link (phone, map, email, etc.) can leave this offline walkthrough.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const output = resolve(process.argv[2] || 'meeting');
const type = { '.woff2':'font/woff2', '.mp4':'video/mp4', '.jpg':'image/jpeg', '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml' };
const read = (path) => readFileSync(resolve(root, path), 'utf8');
function encode(file) {
  if (!type[extname(file)]) throw Error('Unknown file type ' + file);
  return 'data:' + type[extname(file)] + ';base64,' + readFileSync(resolve(root, file)).toString('base64');
}
function inline(text) {
  return text
    // Finder opens a single file. Embed one full gallery image per tile
    // instead of all responsive variants. Retain the large hero version.
    .replace(/\s+srcset="[^"]+"/g, '')
    .replace('/img/hero-ending.jpg', '/img/w/hero-ending-2400.webp')
    .replace(/<script[^>]+src="\/_vercel\/insights\/script\.js"><\/script>/g, '')
    .replace(/<link[^>]+(?:rel="preload"|href="https:\/\/fonts\.googleapis\.com)[^>]*>/g, '')
    .replace(/<link rel="stylesheet" href="\/concepts\/twelve-west-detail\/(_astro\/[^"]+)">/g,
      (_, f) => '<style>' + read(f) + '</style>')
    .replace(/<script type="module" src="\/concepts\/twelve-west-detail\/(_astro\/[^"]+)"><\/script>/g,
      (_, f) => '<script type="module">' + read(f).replace(/<\/script/gi,'<\\/script') + '</script>')
    .replace(/<meta property="og:[^>]+>/g, '')
    .replace(/\/concepts\/twelve-west-detail\/((?:img\/|sign\/|fonts\/|film\/)?[\w./-]+\.(?:webp|jpg|png|woff2|mp4|svg))/g, (_, f) => encode(f));
}
const frames = Array.from({ length: 24 }, (_, i) => {
  const n = String(i).padStart(2, '0');
  return { sign: encode('sign/s' + n + '.webp'), tag: encode('sign/g' + n + '.webp') };
});
const home = inline(read('index.html'))
  .replace('data-base="/concepts/twelve-west-detail/sign/"', "data-frames='" + JSON.stringify(frames) + "'")
  .replaceAll('href="/concepts/twelve-west-detail/proposal/"','href="./Proposal.html"')
  .replace('See the proposal','View draft proposal');
const proposal = inline(read('proposal/index.html'))
  .replaceAll('href="/concepts/twelve-west-detail/"','href="./Twelve%20West%20Detail.html"')
  .replace(/<div class="qr"><svg[^]*?<\/svg>[^]*?<\/div>/, '')
  .replace('<div class="findit">', '<div class="findit" style="display:block">')
  .replace('Website proposal &middot;', 'Draft proposal &middot;')
  .replace('perkinsproduction.com/<wbr>twelvewest','Twelve West Detail')
  .replace('Type that into any phone or browser, or scan the code. ', '')
  .replace('Your demo site', 'Offline preview');
mkdirSync(output, { recursive: true });
for (const [file, html] of [['Twelve West Detail.html', home], ['Proposal.html', proposal]]) {
  if (/(?:src|href|data-[-\w]+)="\/concepts\/|src="\/_vercel|\bhref="https:\/\/fonts\.|<div class="qr">/.test(html))
    throw Error('Check offline links in ' + basename(file));
  if (!html.includes('data:image/') || !html.includes('<style>')) throw Error('Missing CSS or media');
  writeFileSync(resolve(output, file), html, { mode: 0o600 });
  console.log(file, (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB');
}
