// Page data: one small JSON file per page, cached after the first load.
import { routes, norm } from './site.js';

const cache = new Map();
const pending = new Map();

export function primePage(doc) {
  if (doc && doc.id) cache.set(doc.id, doc);
}

export function getCached(id) {
  return cache.get(id) || null;
}

export function loadPage(id) {
  if (cache.has(id)) return Promise.resolve(cache.get(id));
  if (pending.has(id)) return pending.get(id);
  const p = fetch(`/data/p${id}.json`)
    .then((r) => {
      if (!r.ok) throw new Error('load failed');
      return r.json();
    })
    .then((d) => {
      cache.set(id, d);
      pending.delete(id);
      return d;
    })
    .catch((e) => {
      pending.delete(id);
      throw e;
    });
  pending.set(id, p);
  return p;
}

// Warm the cache when a visitor points at a link, so the next page opens at once.
export function prefetch(href) {
  const r = routes[norm(href)];
  if (r && typeof window !== 'undefined') loadPage(r.id).catch(() => {});
}
