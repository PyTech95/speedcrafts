import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { A, Icon } from './ui.jsx';
import { NAV, SITE, norm, routes } from '../site.js';
import products from '../nav-products.json';

const under = (item, path) => item.href === path || (item.children || []).some((c) => under(c, path));

export function Header() {
  const { pathname } = useLocation();
  const path = norm(pathname);
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(null);
  useEffect(() => { setOpen(false); setSub(null); }, [path]);
  useEffect(() => {
    document.body.classList.toggle('nav-open', open);
    return () => document.body.classList.remove('nav-open');
  }, [open]);

  return (
    <header className="hd">
      <div className="hd-in">
        <A href="/" className="logo" aria-label={`${SITE.name} home`}>
          <span className="logo-mark">S</span>
          <span className="logo-text"><strong>SPEEDCRAFTS</strong><em>Pvt. Ltd.</em></span>
        </A>
        <nav className={`nav${open ? ' open' : ''}`} aria-label="Main menu">
          <ul>
            {NAV.map((it, i) => (
              <li key={it.label} className={`${it.children ? 'has-sub' : ''}${under(it, path) && (it.href !== '/' || path === '/') ? ' cur' : ''}${sub === i ? ' sub-open' : ''}`}>
                <A href={it.href}>{it.label}</A>
                {it.children && (
                  <>
                    <button type="button" className="nav-tog" aria-label={`Open ${it.label} menu`} aria-expanded={sub === i} onClick={() => setSub(sub === i ? null : i)}><Icon name="fa-chevron-down" /></button>
                    <ul className="sub">
                      {it.children.map((c) => (
                        <li key={c.href} className={c.children ? 'has-sub' : ''}>
                          <A href={c.href}>{c.label}{c.children && <Icon name="fa-chevron-right" className="sub-ar" />}</A>
                          {c.children && (
                            <ul className="sub sub2">
                              {c.children.map((g) => <li key={g.href}><A href={g.href}>{g.label}</A></li>)}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" className="burger" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name={open ? 'fa-xmark' : 'fa-bars'} />
        </button>
      </div>
    </header>
  );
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

export function Footer() {
  const prods = products.flatMap((c) => c.children).slice(0, 10);
  return (
    <footer className="ftr">
      <div className="ftr-in">
        <div className="ftr-col">
          <h3>{SITE.name}</h3>
          <p className="ftr-addr">{SITE.address.map((l) => <span key={l}>{l}</span>)}</p>
          <p>{SITE.phones.map((ph) => <a key={ph} href={`tel:${ph.replace(/\s/g, '')}`}><Icon name="fa-phone" />{ph}</a>)}</p>
          <p><a href={`mailto:${SITE.email}`}><Icon name="fa-envelope" />{SITE.email}</a></p>
        </div>
        <div className="ftr-col">
          <h3>Quick Links</h3>
          <ul>
            {['/about-us/', '/company-profile/', '/products/', '/product-gallery/', '/exhibitions/', '/news-events/', '/career/', '/contact/'].filter((h) => routes[h]).map((h) => <li key={h}><A href={h}>{routes[h].title}</A></li>)}
          </ul>
        </div>
        <div className="ftr-col">
          <h3>Products</h3>
          <ul>{prods.map((p) => <li key={p.href}><A href={p.href}>{p.label}</A></li>)}</ul>
        </div>
        <div className="ftr-col">
          <h3>Business</h3>
          <ul>
            {['/dealership/', '/joint-venture-collaboration/', '/important-information-for-buyers/', '/important-information-for-competitors/', '/countries-served/', '/videos/'].filter((h) => routes[h]).map((h) => <li key={h}><A href={h}>{routes[h].title}</A></li>)}
          </ul>
        </div>
      </div>
      <div className="ftr-bar">© {new Date().getFullYear()} {SITE.name} All rights reserved.</div>
    </footer>
  );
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
