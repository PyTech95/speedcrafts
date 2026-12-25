import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { A, Html, Icon } from './ui.jsx';
import { NAV, FOOTER_PRODUCTS, norm } from '../site.js';

/* Building blocks of the site header and footer (the theme's header/footer templates). */

const under = (item, path) => item.href === path || (item.children || []).some((c) => under(c, path));
const isCur = (it, path) => under(it, path) && (it.href !== '/' || path === '/');

// Desktop menu with drop-downs (the "primary menu" of the header).
export function MegaMenu() {
  const path = norm(useLocation().pathname);
  return (
    <nav className="mm" aria-label="Main menu">
      <ul>
        {NAV.map((it) => (
          <li key={it.label} className={`${it.children ? 'has-sub' : ''}${isCur(it, path) ? ' cur' : ''}`}>
            <A href={it.href}>{it.label}{it.children && <Icon name="fa-chevron-down" className="mm-ar" />}</A>
            {it.children && (
              <ul className="mm-sub">
                {it.children.map((c) => (
                  <li key={c.href} className={c.children ? 'has-sub' : ''}>
                    <A href={c.href}>{c.label}{c.children && <Icon name="fa-chevron-right" className="mm-ar" />}</A>
                    {c.children && <ul className="mm-sub mm-sub2">{c.children.map((g) => <li key={g.href}><A href={g.href}>{g.label}</A></li>)}</ul>}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

// Phone/tablet menu: a toggle button and a full-width drop-down under the header.
export function NavMenu() {
  const path = norm(useLocation().pathname);
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(null);
  const [top, setTop] = useState(0);
  const ref = useRef(null);
  useEffect(() => { setOpen(false); setSub(null); }, [path]);
  const toggle = () => {
    const hd = ref.current && ref.current.closest('.site-header');
    if (hd) setTop(Math.round(hd.getBoundingClientRect().bottom));
    setOpen((v) => !v);
  };
  return (
    <div className="nm" ref={ref}>
      <button type="button" className="nm-toggle" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={toggle}>
        <Icon name={open ? 'fa-xmark' : 'fa-bars'} />
      </button>
      {open && (
        <ul className="nm-list" style={{ top: `${top}px` }}>
          {NAV.map((it, i) => (
            <li key={it.label} className={isCur(it, path) ? 'cur' : ''}>
              <div className="nm-row">
                <A href={it.href}>{it.label}</A>
                {it.children && <button type="button" aria-label={`Open ${it.label} menu`} aria-expanded={sub === i} onClick={() => setSub(sub === i ? null : i)}><Icon name={sub === i ? 'fa-minus' : 'fa-plus'} /></button>}
              </div>
              {it.children && sub === i && (
                <ul>
                  {it.children.map((c) => (
                    <li key={c.href}>
                      <A href={c.href}>{c.label}</A>
                      {c.children && <ul>{c.children.map((g) => <li key={g.href}><A href={g.href}>{g.label}</A></li>)}</ul>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const IconW = ({ p }) => <A lk={p.lk} className="icw" aria-label={p.lk && p.lk.href.startsWith('tel:') ? 'Call us' : undefined}><Icon name={p.icon} /></A>;

export function MenuSelect({ p }) {
  return (
    <div className="ms">
      {p.title && <h3 className="ms-title">{p.title}</h3>}
      <ul>{FOOTER_PRODUCTS.map((it) => <li key={it.href}><A href={it.href}><Icon name="fa-angle-right" />{it.label}</A></li>)}</ul>
    </div>
  );
}

export function FooterWidgets({ p }) {
  return (
    <div className={p.lead ? 'fw fw-lead' : 'fw'}>
      {p.title && <h3 className="fw-title">{p.title}</h3>}
      {p.contacts && p.contacts.length > 0 && (
        <ul className="fw-list">
          {p.contacts.map((c, i) => <li key={i}><span className="fw-ic"><Icon name={c.icon} /></span><Html as="span" html={c.html} /></li>)}
        </ul>
      )}
    </div>
  );
}

export function SocialIcons({ p }) {
  return (
    <div className={`so so-${p.shape}`}>
      {p.items.map((it, i) => {
        const net = String(it.icon).split(' ').pop().replace('fa-', '');
        return <A key={i} lk={it.lk} className={`so-${net}`} aria-label={net}><Icon name={it.icon} /></A>;
      })}
    </div>
  );
}
