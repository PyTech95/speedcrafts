// Small behaviours shared by the overlays (picture viewer, phone menu).
import { useEffect, useLayoutEffect } from 'react';

// While an overlay is open, the phone's Back button closes it instead of leaving the page.
export function useBackToClose(open, close) {
  useEffect(() => {
    if (!open) return undefined;
    let popped = false;
    window.history.pushState({ ...(window.history.state || {}), overlay: true }, '');
    const onPop = () => { popped = true; close(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // Closed some other way: take the extra history entry back out, unless a link
      // followed from inside the overlay has already replaced it.
      if (!popped && window.history.state && window.history.state.overlay) window.history.back();
    };
  }, [open]);
}

// Keeps the page behind an overlay from scrolling.
export function useScrollLock(on) {
  useEffect(() => {
    if (!on) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [on]);
}

// Moves the page to a position at once, even though in-page links scroll smoothly.
export function jumpTo(y) {
  const root = document.documentElement;
  root.style.scrollBehavior = 'auto';
  try {
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  } catch (e) {
    window.scrollTo(0, y);
  }
  requestAnimationFrame(() => { root.style.scrollBehavior = ''; });
}

// Runs before the screen is painted in the browser, and as a plain effect on the server.
export const useLayout = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
