import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  faPhoneVolume, faMobileScreenButton, faEnvelopesBulk, faRocket, faSquareFull, faPlus, faMinus, faChevronLeft,
  faChevronRight, faChevronDown, faDownload, faFilePdf, faBars, faXmark, faPhone, faEnvelope, faLocationDot,
  faStar, faPlay, faArrowUp, faAngleRight, faHouse, faIndustry, faImages, faHeadset,
} from '@fortawesome/free-solid-svg-icons';
import { faEye, faHandshake, faCircleCheck } from '@fortawesome/free-regular-svg-icons';
import { faWhatsapp, faFacebookF, faFacebook, faYoutube, faLinkedinIn, faLinkedin, faTwitter, faXTwitter, faInstagram } from '@fortawesome/free-brands-svg-icons';
import { prefetch } from '../data.js';
import { routes, norm } from '../site.js';

const ICONS = {
  'fa-phone-volume': faPhoneVolume, 'fa-mobile-alt': faMobileScreenButton, 'fa-mail-bulk': faEnvelopesBulk, 'fa-rocket': faRocket,
  'fa-square-full': faSquareFull, 'fa-plus': faPlus, 'fa-minus': faMinus, 'fa-chevron-left': faChevronLeft,
  'fa-chevron-right': faChevronRight, 'fa-chevron-down': faChevronDown, 'fa-download': faDownload, 'fa-file-pdf': faFilePdf,
  'fa-bars': faBars, 'fa-xmark': faXmark, 'fa-phone': faPhone, 'fa-envelope': faEnvelope, 'fa-location-dot': faLocationDot,
  'fa-star': faStar, 'fa-play': faPlay, 'fa-arrow-up': faArrowUp, 'fa-eye': faEye, 'fa-handshake': faHandshake,
  'fa-circle-check': faCircleCheck, 'fa-whatsapp': faWhatsapp, 'fa-facebook-f': faFacebookF, 'fa-youtube': faYoutube,
  'fa-linkedin-in': faLinkedinIn, 'fa-facebook': faFacebook, 'fa-linkedin': faLinkedin, 'fa-twitter': faTwitter,
  'fa-x-twitter': faXTwitter, 'fa-instagram': faInstagram, 'fa-map-marker-alt': faLocationDot, 'fa-angle-right': faAngleRight,
  'fa-house': faHouse, 'fa-industry': faIndustry, 'fa-images': faImages, 'fa-headset': faHeadset,
};

// name: a Font Awesome class string such as "fas fa-rocket"
export function Icon({ name, className = '' }) {
  const key = String(name || '').split(' ').find((x) => x.startsWith('fa-') && ICONS[x]);
  const def = key && ICONS[key];
  if (!def) return null;
  const [w, h, , , d] = def.icon;
  return (
    <svg className={`ic ${className}`} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
      <path fill="currentColor" d={Array.isArray(d) ? d.join(' ') : d} />
    </svg>
  );
}

export const isInternal = (h) => typeof h === 'string' && h.startsWith('/') && !h.startsWith('//') && !!routes[norm(h)];

// Link that stays inside the app for site pages and warms the next page on hover.
export function A({ lk, href, children, className, ...rest }) {
  const h = lk ? lk.href : href;
  if (!h) return <span className={className} {...rest}>{children}</span>;
  if (isInternal(h)) {
    return (
      <Link to={h} className={className} onMouseEnter={() => prefetch(h)} onTouchStart={() => prefetch(h)} {...rest}>
        {children}
      </Link>
    );
  }
  const ext = lk && lk.ext;
  return (
    <a href={h} className={className} target={ext ? '_blank' : undefined} rel={ext ? 'noopener noreferrer' : undefined} {...rest}>
      {children}
    </a>
  );
}

// ph: for a picture whose size is not known ahead of time, the shape of the box to hold
// for it until it arrives ("3 / 2"), so the page does not jump as pictures load.
export function Img({ img, eager, className, sizes, useThumb, ph }) {
  const ref = useRef(null);
  const [got, setGot] = useState(false);
  const sized = !!(img && img.w && img.h);
  useEffect(() => {
    const el = ref.current;
    if (ph && !sized && el && el.complete && el.naturalWidth > 0) setGot(true); // arrived before the page became live
  }, []);
  if (!img || !img.src) return null;
  const hold = !!ph && !sized && !got;
  return (
    <img
      ref={ref}
      src={useThumb && img.thumb ? img.thumb : img.src}
      alt={img.alt || ''}
      width={img.w || undefined}
      height={img.h || undefined}
      loading={eager ? 'eager' : 'lazy'}
      fetchpriority={eager ? 'high' : undefined}
      decoding="async"
      className={[className, hold && 'img-wait'].filter(Boolean).join(' ') || undefined}
      style={hold ? { aspectRatio: ph } : undefined}
      onLoad={ph && !sized ? () => setGot(true) : undefined}
      onError={ph && !sized ? () => setGot(true) : undefined}
      sizes={sizes}
    />
  );
}

export const Html = ({ html, as: T = 'div', className }) => <T className={className} dangerouslySetInnerHTML={{ __html: html || '' }} />;
