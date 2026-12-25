import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { routes, norm, SITE } from './site.js';
import { getCached, loadPage } from './data.js';
import Tree from './elementor/Render.jsx';
import { Header, Footer, PageBanner, FloatingButtons } from './components/Layout.jsx';
import { LightboxProvider } from './components/Lightbox.jsx';
import BottomNav from './components/BottomNav.jsx';
import { jumpTo, useLayout } from './hooks.js';
import { A, isInternal } from './components/ui.jsx';

export const pageTitle = (doc) => (!doc ? `Page not found – ${SITE.name}` : doc.path === '/' ? SITE.name : `${doc.title} – ${SITE.name}`);

// How far down each visited page was, so Back and Forward return to the same spot.
const scrollAt = new Map();

function NotFound() {
  return (
    <section className="nf">
      <h1>404</h1>
      <p>This page could not be found.</p>
      <A href="/" className="btn btn-md">Back to Home</A>
    </section>
  );
}

function Page() {
  const { pathname, hash, key } = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const mounted = useRef(false);
  const path = norm(pathname);
  const route = routes[path];
  const [doc, setDoc] = useState(() => (route ? getCached(route.id) : null));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!route) { setDoc(null); return undefined; }
    let live = true;
    setFailed(false);
    const c = getCached(route.id);
    if (c) setDoc(c);
    else loadPage(route.id).then((d) => live && setDoc(d)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [path]);

  // While the next page's content is on its way the page already showing stays in place
  // (with a thin progress line), instead of the screen going blank and jumping about.
  const ready = !!doc && doc.path === path;
  const at = ready ? path : null;

  useEffect(() => {
    const save = () => scrollAt.set(key, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [key]);

  // The moment a page is put on screen, before it is painted: place it and name the tab.
  useLayout(() => {
    if (!route) { document.title = pageTitle(null); return; }
    if (!ready) return;
    document.title = pageTitle(doc);
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (!mounted.current) {
      // first load: the browser places the page itself; only a "#place" link needs help
      if (target) target.scrollIntoView();
      return;
    }
    if (target) target.scrollIntoView();
    // Back / Forward return to where the page was left; a followed link starts at the top.
    else jumpTo(navType === 'POP' ? scrollAt.get(key) || 0 : 0);
    // let go of the link that was pressed, as a fresh page load would
    const a = document.activeElement;
    if (a && a !== document.body && typeof a.blur === 'function') a.blur();
  }, [at, route]);

  useEffect(() => { mounted.current = true; }, []);

  // Links inside page text are plain <a> tags: keep site links inside the app.
  const onClick = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank') return;
    const href = a.getAttribute('href');
    if (isInternal(href)) { e.preventDefault(); navigate(href); }
  };

  if (!route) return <NotFound />;
  if (failed && !ready) return <div className="loading"><p>This page could not be loaded. Please check your connection and try again.</p></div>;
  if (!doc) return <div className="loading" aria-busy="true"><span className="spin" /></div>;
  const full = doc.tpl === 'elementor_header_footer' || doc.tpl === 'elementor_canvas';
  return (
    <div className={`page-content tpl-${doc.tpl}`} onClick={onClick} aria-busy={ready ? undefined : 'true'}>
      {!ready && <div className="pg-bar" role="progressbar" aria-label="Loading page" />}
      {doc.bn ? <PageBanner doc={doc} /> : null}
      <div className={full ? 'pc-full' : 'pc-boxed'}><Tree doc={doc} /></div>
    </div>
  );
}

export default function App() {
  return (
    <LightboxProvider>
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main"><Page /></main>
      <Footer />
      <FloatingButtons />
      <BottomNav />
    </LightboxProvider>
  );
}
