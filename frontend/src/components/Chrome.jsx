import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { A, Html, Icon } from './ui.jsx';
import { NAV, FOOTER_PRODUCTS, norm } from '../site.js';

/* Building blocks of the site header and footer (the theme's header/footer templates). */

// Is the page at `path` this menu item, a page below its address, or one of its sub-items?
export const under = (item, path) => item.href === path
  || (item.href !== '/' && path.startsWith(item.href))
  || (item.children || []).some((c) => under(c, path));
export const isCur = (it, path) => under(it, path) && (it.href !== '/' || path === '/');
const cx = (...a) => a.filter(Boolean).join(' ') || undefined;

// Desktop menu with drop-downs (the "primary menu" of the header).
export function MegaMenu() {
  const path = norm(useLocation().pathname);
  const ref = useRef(null);
  const [touch, setTouch] = useState(false); // the last press on the menu was a finger or pen, not a mouse
  const [shut, setShut] = useState(null); // the top item whose panels a click has just closed
  const [open, setOpen] = useState([]); // panels opened by tapping on a touch screen: [top, child]

  useEffect(() => { setOpen([]); }, [path]);

  // A tap anywhere else closes panels that were opened by tapping.
  useEffect(() => {
    if (!open.length) return undefined;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen([]); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open.length]);

  // Keyboard focus inside the menu keeps its panel open, so let go of it.
  const letGo = () => {
    const a = document.activeElement;
    if (a && ref.current && ref.current.contains(a)) a.blur();
  };

  // top: the bar item this link belongs to; lvl: 0 on the bar, 1 inside a drop-down.
  const onLink = (top, key, lvl, hasSub) => (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (touch && hasSub && open[lvl] !== key) {
      // A touch screen has no hover: the first tap opens the sub-menu, the next one follows the link.
      e.preventDefault();
      setShut(null);
      setOpen(lvl === 0 ? [key] : [open[0], key]);
      return;
    }
    // The link is being followed: close the menu, and keep it closed until the pointer leaves this item.
    setShut(top);
    setOpen([]);
    letGo();
  };

  return (
    <nav
      className={touch ? 'mm mm-touch' : 'mm'}
      aria-label="Main menu"
      ref={ref}
      onPointerDownCapture={(e) => setTouch(e.pointerType === 'touch' || e.pointerType === 'pen')}
      onFocus={() => setShut(null)}
      onKeyDown={(e) => { if (e.key === 'Escape') { setOpen([]); letGo(); } }}
    >
      <ul>
        {NAV.map((it) => {
          const k = it.label;
          return (
            <li key={k} className={cx(it.children && 'has-sub', isCur(it, path) && 'cur', shut === k && 'shut', open[0] === k && 'open')} onMouseLeave={shut === k ? () => setShut(null) : undefined}>
              <A href={it.href} onClick={onLink(k, k, 0, !!it.children)} aria-haspopup={it.children ? 'true' : undefined}>{it.label}{it.children && <Icon name="fa-chevron-down" className="mm-ar" />}</A>
              {it.children && (
                <ul className="mm-sub">
                  {it.children.map((c) => (
                    <li key={c.href} className={cx(c.children && 'has-sub', c.href === path && 'cur', open[1] === c.href && 'open')}>
                      <A href={c.href} onClick={onLink(k, c.href, 1, !!c.children)} aria-haspopup={c.children ? 'true' : undefined}>{c.label}{c.children && <Icon name="fa-chevron-right" className="mm-ar" />}</A>
                      {c.children && (
                        <ul className="mm-sub mm-sub2">
                          {c.children.map((g) => <li key={g.href} className={cx(g.href === path && 'cur')}><A href={g.href} onClick={onLink(k, g.href, 2, false)}>{g.label}</A></li>)}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Tablet menu: a toggle button and a full-width drop-down under the header.
// (Phones use the bar at the bottom of the screen instead, see BottomNav.jsx.)
export function NavMenu() {
  const path = norm(useLocation().pathname);
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(null);
  const [top, setTop] = useState(0);
  const ref = useRef(null);
  useEffect(() => { setOpen(false); setSub(null); }, [path]);
  // A tap outside the menu or the Esc key closes it.
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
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
        // a link to the page already showing does not change the address, so close on the tap itself
        <ul className="nm-list" style={{ top: `${top}px` }} onClick={(e) => { if (e.target.closest('a')) setOpen(false); }}>
          {NAV.map((it, i) => (
            <li key={it.label} className={isCur(it, path) ? 'cur' : ''}>
              <div className="nm-row">
                <A href={it.href}>{it.label}</A>
                {it.children && <button type="button" aria-label={`${sub === i ? 'Close' : 'Open'} ${it.label} menu`} aria-expanded={sub === i} onClick={() => setSub(sub === i ? null : i)}><Icon name={sub === i ? 'fa-minus' : 'fa-plus'} /></button>}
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
