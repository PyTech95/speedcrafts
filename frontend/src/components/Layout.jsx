import React, { useEffect, useState } from 'react';
import { A, Icon } from './ui.jsx';
import { SITE, routes } from '../site.js';
import chrome from '../chrome.json';
import Tree from '../elementor/Render.jsx';

// The header is the theme's own header template, rendered from src/chrome.json.
export function Header() {
  const doc = chrome.headers[chrome.header];
  return <header className="site-header">{doc && <Tree doc={doc} />}</header>;
}

export function PageBanner({ doc }) {
  const trail = [];
  let r = routes[doc.path];
  let guard = 0;
  while (r && r.parent && guard++ < 5) {
    const par = Object.entries(routes).find(([, v]) => v.id === r.parent);
    if (!par) break;
    trail.unshift({ label: par[1].title, href: par[0] });
    r = par[1];
  }
  return (
    <section className="banner">
      <div className="banner-in">
        <h1>{doc.title}</h1>
        <nav className="crumbs" aria-label="Breadcrumb">
          <A href="/">Home</A>
          {trail.map((t) => <React.Fragment key={t.href}><span>/</span><A href={t.href}>{t.label}</A></React.Fragment>)}
          <span>/</span><span aria-current="page">{doc.title}</span>
        </nav>
      </div>
    </section>
  );
}

// The footer is the theme's own footer template, rendered from src/chrome.json.
export function Footer() {
  const doc = chrome.footers[chrome.footer];
  return <footer className="site-footer">{doc && <Tree doc={doc} />}</footer>;
}

export function FloatingButtons() {
  const [top, setTop] = useState(false);
  useEffect(() => {
    const f = () => setTop(window.scrollY > 600);
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  return (
    <div className="fab">
      {top && <button type="button" className="fab-top" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Icon name="fa-arrow-up" /></button>}
      <a className="fab-wa" href={`https://wa.me/${SITE.whatsapp}`} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"><Icon name="fa-whatsapp" /></a>
    </div>
  );
}
