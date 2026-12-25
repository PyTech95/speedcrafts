import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';
import { useBackToClose, useScrollLock } from '../hooks.js';

const Ctx = createContext(() => {});
export const useLightbox = () => useContext(Ctx);

// One picture of the viewer, with a spinner until it has arrived.
function Shot({ img }) {
  const [ready, setReady] = useState(false);
  return (
    <>
      {!ready && <span className="spin lb-spin" />}
      <img src={img.src} alt={img.alt || ''} onLoad={() => setReady(true)} onError={() => setReady(true)} style={ready ? undefined : { opacity: 0 }} />
    </>
  );
}

// Full-screen image viewer shared by every gallery on the site.
export function LightboxProvider({ children }) {
  const [st, setSt] = useState(null); // { imgs, i }
  const box = useRef(null);
  const opener = useRef(null);
  const touch = useRef(null);
  const open = useCallback((imgs, i = 0) => {
    opener.current = document.activeElement;
    setSt({ imgs, i });
  }, []);
  const close = useCallback(() => setSt(null), []);
  const step = useCallback((d) => setSt((s) => (s ? { ...s, i: (s.i + d + s.imgs.length) % s.imgs.length } : s)), []);
  const isOpen = !!st;

  useBackToClose(isOpen, close);
  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'Tab' && box.current) {
        // keep the keyboard inside the viewer while it is open
        const btns = [...box.current.querySelectorAll('button')];
        const at = btns.indexOf(document.activeElement);
        e.preventDefault();
        btns[(at + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
      }
    };
    document.addEventListener('keydown', onKey);
    if (box.current) box.current.querySelector('.lb-x').focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      const o = opener.current;
      if (o && o.isConnected && typeof o.focus === 'function') o.focus({ preventScroll: true });
    };
  }, [isOpen, close, step]);

  // have the neighbouring pictures ready before they are asked for
  useEffect(() => {
    if (!st || st.imgs.length < 2) return;
    [1, -1].forEach((d) => { const im = st.imgs[(st.i + d + st.imgs.length) % st.imgs.length]; if (im && im.src) new Image().src = im.src; });
  }, [st]);

  // Phones: swipe sideways for the next / previous picture, swipe down to close.
  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; };
  const onTouchEnd = (e) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - from.x;
    const dy = t.clientY - from.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && st.imgs.length > 1) step(dx < 0 ? 1 : -1);
    else if (dy > 90 && dy > Math.abs(dx) * 1.5) close();
  };

  const cur = st && st.imgs[st.i];
  return (
    <Ctx.Provider value={open}>
      {children}
      {cur && (
        <div className="lb" role="dialog" aria-modal="true" aria-label="Image viewer" ref={box} onClick={close} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <button type="button" className="lb-x" aria-label="Close" onClick={close}><Icon name="fa-xmark" /></button>
          {st.imgs.length > 1 && (
            <>
              <button type="button" className="lb-nav lb-prev" aria-label="Previous image" onClick={(e) => { e.stopPropagation(); step(-1); }}><Icon name="fa-chevron-left" /></button>
              <button type="button" className="lb-nav lb-next" aria-label="Next image" onClick={(e) => { e.stopPropagation(); step(1); }}><Icon name="fa-chevron-right" /></button>
            </>
          )}
          <figure className="lb-fig" onClick={(e) => e.stopPropagation()}>
            <Shot img={cur} key={cur.src} />
            {(cur.cap || st.imgs.length > 1) && (
              <figcaption>{cur.cap ? `${cur.cap} · ` : ''}{st.imgs.length > 1 ? `${st.i + 1} / ${st.imgs.length}` : ''}</figcaption>
            )}
          </figure>
        </div>
      )}
    </Ctx.Provider>
  );
}
