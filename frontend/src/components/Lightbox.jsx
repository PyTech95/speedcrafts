import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Icon } from './ui.jsx';

const Ctx = createContext(() => {});
export const useLightbox = () => useContext(Ctx);

// Full-screen image viewer shared by every gallery on the site.
export function LightboxProvider({ children }) {
  const [st, setSt] = useState(null); // { imgs, i }
  const open = useCallback((imgs, i = 0) => setSt({ imgs, i }), []);
  const close = useCallback(() => setSt(null), []);
  const step = useCallback((d) => setSt((s) => (s ? { ...s, i: (s.i + d + s.imgs.length) % s.imgs.length } : s)), []);

  useEffect(() => {
    if (!st) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [st, close, step]);

  const cur = st && st.imgs[st.i];
  return (
    <Ctx.Provider value={open}>
      {children}
      {cur && (
        <div className="lb" role="dialog" aria-modal="true" aria-label="Image viewer" onClick={close}>
          <button className="lb-x" aria-label="Close" onClick={close}><Icon name="fa-xmark" /></button>
          {st.imgs.length > 1 && (
            <>
              <button className="lb-nav lb-prev" aria-label="Previous image" onClick={(e) => { e.stopPropagation(); step(-1); }}><Icon name="fa-chevron-left" /></button>
              <button className="lb-nav lb-next" aria-label="Next image" onClick={(e) => { e.stopPropagation(); step(1); }}><Icon name="fa-chevron-right" /></button>
            </>
          )}
          <figure className="lb-fig" onClick={(e) => e.stopPropagation()}>
            <img key={cur.src} src={cur.src} alt={cur.alt || ''} />
            {(cur.cap || st.imgs.length > 1) && (
              <figcaption>{cur.cap ? `${cur.cap} · ` : ''}{st.imgs.length > 1 ? `${st.i + 1} / ${st.imgs.length}` : ''}</figcaption>
            )}
          </figure>
        </div>
      )}
    </Ctx.Provider>
  );
}
