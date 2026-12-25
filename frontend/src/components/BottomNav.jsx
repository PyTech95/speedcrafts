import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { A, Icon } from './ui.jsx';
import { NAV, SITE, norm } from '../site.js';
import chrome from '../chrome.json';
import { under, isCur } from './Chrome.jsx';
import { useBackToClose, useScrollLock, jumpTo } from '../hooks.js';
import { prefetch } from '../data.js';

/*
  Phones only: an app-style bar fixed to the bottom of the screen. Four tabs open the
  main sections; "Menu" slides the whole site menu up from the bottom.
*/

// The number behind the header's call button, so every call link dials the same line.
const findTel = (nodes) => {
  for (const n of nodes || []) {
    const h = n.p && n.p.lk && n.p.lk.href;
    if (h && h.startsWith('tel:')) return h;
    const deeper = findTel(n.ch);
    if (deeper) return deeper;
  }
  return null;
};
const TEL = findTel((chrome.headers[chrome.header] || {}).tree) || `tel:${SITE.phones[0].replace(/\s/g, '')}`;

const TABS = [
  { label: 'Home', href: '/', icon: 'fa-house' },
  { label: 'Products', href: '/products/', icon: 'fa-industry' },
  { label: 'Gallery', href: '/product-gallery/', icon: 'fa-images' },
  { label: 'Contact', href: '/contact/', icon: 'fa-headset' },
];
const section = (href) => NAV.find((it) => it.href === href) || { href };

export default function BottomNav() {
  const path = norm(useLocation().pathname);
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(null);
  const [going, setGoing] = useState(null); // the tab just pressed, lit at once while its page opens
  const btn = useRef(null);
  const sheet = useRef(null);
  const close = () => setOpen(false);

  useEffect(() => { setOpen(false); setGoing(null); }, [path]);

  // On a phone, fetch the four tab pages as soon as the first page has settled, so a press on
  // a tab opens its page at once instead of after a wait on the network.
  useEffect(() => {
    if (!window.matchMedia('(max-width: 767px)').matches) return undefined;
    const run = () => TABS.forEach((t) => prefetch(t.href));
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(run, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(run, 1500);
    return () => clearTimeout(id);
  }, []);
  useBackToClose(open, close);
  useScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    // start on the section of the page that is showing, scrolled to the top
    const here = NAV.findIndex((it) => it.children && under(it, path));
    setSub(here >= 0 ? here : null);
    const el = sheet.current;
    if (el) {
      el.querySelector('.bs-body').scrollTop = 0;
      el.querySelector('.bs-x').focus({ preventScroll: true });
    }
    const key = (e) => { if (e.key === 'Escape') close(); };
    // the bar only exists on phones: if the screen becomes wider, let go of the page
    const wide = window.matchMedia('(min-width: 768px)');
    const onWide = () => { if (wide.matches) close(); };
    document.addEventListener('keydown', key);
    wide.addEventListener('change', onWide);
    return () => {
      document.removeEventListener('keydown', key);
      wide.removeEventListener('change', onWide);
      // hand the keyboard focus back to the button that opened the sheet
      if (el && el.contains(document.activeElement) && btn.current) btn.current.focus({ preventScroll: true });
    };
  }, [open]);

  // Following a link closes the sheet. A link to the page already showing only returns to its top.
  // While the sheet is open its own history entry is on top, so links replace it (see hooks.js).
  const go = (href, tab) => (e) => {
    if (norm(href) === path) {
      e.preventDefault();
      if (open) jumpTo(0);
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab && !e.defaultPrevented && !e.metaKey && !e.ctrlKey) setGoing(href);
    close();
  };
  const link = (it, cls) => <A href={it.href} replace={open} className={cls} onClick={go(it.href)}>{it.label}</A>;

  return (
    <>
      <div className={`bs${open ? ' on' : ''}`} aria-hidden={!open} ref={sheet}>
        <div className="bs-shade" onClick={close} />
        <div className="bs-panel" role="dialog" aria-modal="true" aria-label="Site menu">
          <div className="bs-head">
            <strong>Menu</strong>
            <button type="button" className="bs-x" aria-label="Close menu" onClick={close}><Icon name="fa-xmark" /></button>
          </div>
          <div className="bs-body">
            <ul className="bs-list">
              {NAV.map((it, i) => (
                <li key={it.label} className={isCur(it, path) ? 'cur' : undefined}>
                  <div className="bs-row">
                    {link(it)}
                    {it.children && (
                      <button type="button" aria-label={`${sub === i ? 'Close' : 'Open'} ${it.label} list`} aria-expanded={sub === i} onClick={() => setSub(sub === i ? null : i)}>
                        <Icon name="fa-chevron-down" className={sub === i ? 'up' : ''} />
                      </button>
                    )}
                  </div>
                  {it.children && sub === i && (
                    <ul className="bs-sub">
                      {it.children.map((c) => (
                        <li key={c.href} className={c.href === path ? 'cur' : undefined}>
                          {link(c, c.children ? 'bs-cat' : undefined)}
                          {c.children && <ul>{c.children.map((g) => <li key={g.href} className={g.href === path ? 'cur' : undefined}>{link(g)}</li>)}</ul>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            <div className="bs-quick">
              <a href={TEL} onClick={close}><Icon name="fa-phone" />Call</a>
              <a href={`https://wa.me/${SITE.whatsapp}`} target="_blank" rel="noopener noreferrer" onClick={close}><Icon name="fa-whatsapp" />WhatsApp</a>
              <a href={`mailto:${SITE.email}`} onClick={close}><Icon name="fa-envelope" />Email</a>
            </div>
          </div>
        </div>
      </div>
      <nav className="bn" aria-label="Quick menu">
        {TABS.map((t) => {
          const here = isCur(section(t.href), path);
          const on = !open && (going ? going === t.href : here);
          return (
            <A key={t.href} href={t.href} replace={open} className={on ? 'on' : undefined} aria-current={here ? 'page' : undefined} onClick={go(t.href, true)}>
              <Icon name={t.icon} /><span>{t.label}</span>
            </A>
          );
        })}
        <button type="button" ref={btn} className={open ? 'on' : undefined} aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? 'fa-xmark' : 'fa-bars'} /><span>Menu</span>
        </button>
      </nav>
    </>
  );
}
