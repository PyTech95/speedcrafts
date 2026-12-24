import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { routes, norm, SITE } from './site.js';
import { getCached, loadPage } from './data.js';
import Tree from './elementor/Render.jsx';
import { Header, Footer, PageBanner, FloatingButtons } from './components/Layout.jsx';
import { LightboxProvider } from './components/Lightbox.jsx';
import { A, isInternal } from './components/ui.jsx';

export const pageTitle = (doc) => (!doc ? `Page not found – ${SITE.name}` : doc.path === '/' ? SITE.name : `${doc.title} – ${SITE.name}`);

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
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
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

  const shown = doc && doc.path === path ? doc : null;

  useEffect(() => {
    if (!route) { document.title = pageTitle(null); return; }
    if (shown) {
      document.title = pageTitle(shown);
      if (hash) {
        const el = document.getElementById(hash.slice(1));
        if (el) { el.scrollIntoView(); return; }
      }
      window.scrollTo(0, 0);
    }
  }, [shown, path]);

  // Links inside page text are plain <a> tags: keep site links inside the app.
  const onClick = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank') return;
    const href = a.getAttribute('href');
    if (isInternal(href)) { e.preventDefault(); navigate(href); }
  };

  if (!route) return <NotFound />;
  if (!shown) return <div className="loading" aria-busy="true">{failed ? <p>This page could not be loaded. Please check your connection and try again.</p> : <span className="spin" />}</div>;
  const full = shown.tpl === 'elementor_header_footer' || shown.tpl === 'elementor_canvas';
  return (
    <div className={`page-content tpl-${shown.tpl}`} onClick={onClick}>
      {shown.bn ? <PageBanner doc={shown} /> : null}
      <div className={full ? 'pc-full' : 'pc-boxed'}><Tree doc={shown} /></div>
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
    </LightboxProvider>
  );
}
