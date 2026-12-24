import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';

// Small carousel: slides per view by screen size, autoplay, arrows, dots and swipe.
export default function Slider({ children, show = [1, 1, 1], nav = 'both', auto = true, ms = 5000, speed = 500, loop = true, gap = 0, pauseOnHover = false, className = '' }) {
  const items = React.Children.toArray(children);
  const [per, setPer] = useState(show[0]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef(null);

  useEffect(() => {
    const fit = () => setPer(window.innerWidth <= 767 ? show[2] : window.innerWidth <= 1024 ? show[1] : show[0]);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [show[0], show[1], show[2]]);

  const max = Math.max(0, items.length - per);
  useEffect(() => { if (i > max) setI(max); }, [max, i]);

  useEffect(() => {
    if (!auto || paused || max === 0) return undefined;
    const t = setInterval(() => setI((v) => (v >= max ? (loop ? 0 : v) : v + 1)), Math.max(ms, 1200));
    return () => clearInterval(t);
  }, [auto, paused, ms, max, loop]);

  const go = (d) => setI((v) => {
    const n = v + d;
    if (n < 0) return loop ? max : 0;
    if (n > max) return loop ? 0 : max;
    return n;
  });

  const arrows = (nav === 'both' || nav === 'arrows') && max > 0;
  const dots = (nav === 'both' || nav === 'dots') && max > 0;
  const basis = `calc((100% - ${(per - 1) * gap}px) / ${per})`;

  return (
    <div
      className={`sl ${className}`}
      onMouseEnter={() => pauseOnHover && setPaused(true)}
      onMouseLeave={() => pauseOnHover && setPaused(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touch.current == null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="sl-view">
        <div className="sl-track" style={{ gap: `${gap}px`, transform: `translate3d(calc(${-i} * (100% + ${gap}px) / ${per}), 0, 0)`, transitionDuration: `${speed}ms` }}>
          {items.map((c, k) => (
            <div className="sl-slide" key={k} style={{ flex: `0 0 ${basis}`, maxWidth: basis }} aria-hidden={k < i || k >= i + per ? 'true' : undefined}>{c}</div>
          ))}
        </div>
      </div>
      {arrows && (
        <>
          <button type="button" className="sl-arrow sl-prev" aria-label="Previous slide" onClick={() => go(-1)}><Icon name="fa-chevron-left" /></button>
          <button type="button" className="sl-arrow sl-next" aria-label="Next slide" onClick={() => go(1)}><Icon name="fa-chevron-right" /></button>
        </>
      )}
      {dots && (
        <div className="sl-dots">
          {Array.from({ length: max + 1 }).map((_, k) => (
            <button type="button" key={k} className={k === i ? 'on' : ''} aria-label={`Go to slide ${k + 1}`} onClick={() => setI(k)} />
          ))}
        </div>
      )}
    </div>
  );
}
