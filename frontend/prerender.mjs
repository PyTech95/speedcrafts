// Writes one ready-made HTML file per page into build/, so every address opens
// directly (no rewrite rules needed) and search engines get real content.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'build');
const { render, routes, SITE, pageTitle } = await import(pathToFileURL(path.join(root, 'dist-ssr', 'entry-server.js')).href);
const template = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
// The real site address, used for canonical links and the sitemap.
const origin = (process.env.SITE_URL || 'https://speedcrafts.com').replace(/\/$/, '');
// Test copies stay out of search engines. Set ALLOW_INDEX=1 once the real domain points here.
const noindex = process.env.ALLOW_INDEX !== '1';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const textOf = (n, out = []) => {
  if (!n) return out;
  if (Array.isArray(n)) { n.forEach((x) => textOf(x, out)); return out; }
  if (n.p) {
    for (const k of ['html', 'title', 'desc']) {
      if (typeof n.p[k] === 'string') out.push(n.p[k].replace(/<[^>]+>/g, ' '));
    }
  }
  if (n.ch) textOf(n.ch, out);
  return out;
};

// The picture a page opens with, for wide screens ("hd" blocks skipped) or for phones ("hm"
// blocks skipped): the first slider or picture, if it is one of the page's first two blocks.
const opener = (tree, skip) => {
  let seen = 0;
  const walk = (nodes) => {
    for (const n of nodes || []) {
      if (n[skip]) continue;
      if (n.k === 'c') { const hit = walk(n.ch); if (hit !== undefined) return hit; continue; }
      seen += 1;
      if (seen > 2) return null;
      const p = n.p || {};
      if (n.t === 'image-carousel' && p.imgs && p.imgs[0]) return p.imgs[0].src;
      if (n.t === 'image' && p.src) return p.src;
    }
    return undefined;
  };
  return walk(tree) || null;
};
const preloads = (doc) => {
  if (!doc) return [];
  const wide = opener(doc.tree, 'hd');
  const phone = opener(doc.tree, 'hm');
  const link = (href, media) => `<link rel="preload" as="image" href="${esc(href)}"${media ? ` media="${media}"` : ''} fetchpriority="high" />`;
  if (wide && wide === phone) return [link(wide)];
  return [wide && link(wide, '(min-width: 768px)'), phone && link(phone, '(max-width: 767px)')].filter(Boolean);
};

const page = (html, { title, desc, canonical, data }) => template
  .replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>`)
  .replace('<!--head-->', [
    desc ? `<meta name="description" content="${esc(desc)}" />` : '',
    canonical ? `<link rel="canonical" href="${esc(canonical)}" />` : '',
    noindex ? '<meta name="robots" content="noindex, nofollow" />' : '',
    `<meta property="og:title" content="${esc(title)}" />`,
    desc ? `<meta property="og:description" content="${esc(desc)}" />` : '',
    '<meta property="og:type" content="website" />',
    ...preloads(data),
  ].filter(Boolean).join('\n    '))
  .replace('<!--app-->', html)
  .replace('<!--data-->', data ? `<script id="__PAGE__" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : '');

let n = 0;
const urls = [];
for (const [p, r] of Object.entries(routes)) {
  const doc = JSON.parse(fs.readFileSync(path.join(dist, 'data', `p${r.id}.json`), 'utf8'));
  const words = textOf(doc.tree).join(' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const desc = words.length > 40 ? `${words.slice(0, 155).replace(/\s+\S*$/, '')}…` : `${doc.title} – ${SITE.name}`;
  const out = page(render(p, doc), { title: pageTitle(doc), desc, canonical: origin ? origin + p : '', data: doc });
  const dir = path.join(dist, p);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), out);
  urls.push(p);
  n += 1;
}
fs.writeFileSync(path.join(dist, '404.html'), page(render('/__not-found__/', null), { title: pageTitle(null), desc: '', canonical: '', data: null }));
if (noindex) fs.writeFileSync(path.join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
if (origin && !noindex) {
  fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${origin}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
}
fs.rmSync(path.join(root, 'dist-ssr'), { recursive: true, force: true });
console.log(`prerendered ${n} pages`);
