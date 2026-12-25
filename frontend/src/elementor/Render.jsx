import React, { useEffect, useRef, useState } from 'react';
import { A, Html, Icon, Img } from '../components/ui.jsx';
import { useLightbox } from '../components/Lightbox.jsx';
import Slider from '../components/Slider.jsx';
import EnquiryForm from '../components/EnquiryForm.jsx';
import { MegaMenu, NavMenu, IconW, MenuSelect, FooterWidgets, SocialIcons } from '../components/Chrome.jsx';
import { FOOTER_FORM_FIELDS } from '../site.js';

/* Renders the page tree made by tools/gen.py: containers ("c") and widgets ("w"). */

const ha = (p) => (p.ha ? ` ha-${p.ha}` : '');
// Text that carries its own paragraphs or lists must not be wrapped in a <p>.
const hasBlocks = (html) => /<(p|div|ul|ol|table|h[1-6]|blockquote|figure)\b/i.test(html || '');
const textTag = (html) => (hasBlocks(html) ? 'div' : 'p');

function Heading({ p }) {
  let T = /^(h[1-6]|div|span|p)$/.test(p.tag) ? p.tag : 'h2';
  if ((T === 'p' || T === 'span') && hasBlocks(p.html)) T = 'div';
  return p.lk ? <T className="h"><A lk={p.lk}><Html as="span" html={p.html} /></A></T> : <Html as={T} className="h" html={p.html} />;
}

function ImageW({ p, first }) {
  const open = useLightbox();
  if (!p.src) return null;
  const img = <Img img={p} eager={first} className={ha(p).trim() || undefined} />;
  let body = img;
  if (p.lk) body = <A lk={p.lk}>{img}</A>;
  else if (p.lb) body = <a href={p.src} onClick={(e) => { e.preventDefault(); open([p], 0); }}>{img}</a>;
  return p.cap ? <figure className="im">{body}<figcaption>{p.cap}</figcaption></figure> : <div className="im">{body}</div>;
}

function ImageBox({ p }) {
  const T = /^h[1-6]$/.test(p.tag) ? p.tag : 'h3';
  return (
    <div className={`ib${p.pos ? ` ib-${p.pos}` : ''}`}>
      {p.img && <figure className={`ib-img${ha(p)}`}><A lk={p.lk}><Img img={p.img} /></A></figure>}
      <div className="ib-content">
        {p.title && <T className="ib-title"><A lk={p.lk}>{p.title}</A></T>}
        {p.desc && <Html as={textTag(p.desc)} className="ib-desc" html={p.desc} />}
      </div>
    </div>
  );
}

function Gallery({ p }) {
  const open = useLightbox();
  if (!p.imgs || !p.imgs.length) return null;
  return (
    <div className={`gal gal-${p.cols}`}>
      {p.imgs.map((im, i) => (
        <figure className="gal-item" key={im.src + i}>
          {p.nolb ? <Img img={im} useThumb ph="3 / 2" /> : (
            <a href={im.src} onClick={(e) => { e.preventDefault(); open(p.imgs, i); }} aria-label={`Open image ${i + 1} of ${p.imgs.length}`}>
              <Img img={im} useThumb ph="3 / 2" />
            </a>
          )}
          {im.cap && <figcaption>{im.cap}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

function Carousel({ p, first }) {
  if (!p.imgs || !p.imgs.length) return null;
  return (
    <Slider className={`car${p.stretch ? ' car-stretch' : ''}`} show={p.show} nav={p.nav} auto={p.auto} ms={p.ms} speed={p.speed} loop={p.loop} gap={p.gap || 0}>
      {p.imgs.map((im, i) => (
        <div className="car-slide" key={im.src + i}>
          {p.lk ? <A lk={p.lk}><Img img={im} eager={first && i === 0} ph="16 / 9" /></A> : <Img img={im} eager={first && i === 0} ph="16 / 9" />}
        </div>
      ))}
    </Slider>
  );
}

function Button({ p }) {
  return (
    <A lk={p.lk} className={`btn btn-${p.size || 'sm'}${p.type ? ` btn-${p.type}` : ''}${ha(p)}`}>
      <span>{p.text}</span>
    </A>
  );
}

function Shortcode({ p }) {
  if (p.kind === 'html') return <Html className="sc-html" html={p.html} />;
  if (p.kind === 'wpforms') return <EnquiryForm name="Enquiry" fields={FOOTER_FORM_FIELDS} btn="Submit" btnAlign="start" />;
  if (p.kind === 'cf7') {
    return (
      <div className="side-form">
        <h4 className="side-form-title">Enquire Now</h4>
        <EnquiryForm name="Product enquiry" btn="Send Message" />
      </div>
    );
  }
  return null;
}

function Download({ p }) {
  return (
    <div className="dl">
      {p.title && <h4 className="dl-title">{p.title}</h4>}
      <ul>
        {p.items.map((it, i) => (
          <li key={i}>
            <a href={it.href || '#'} target="_blank" rel="noopener noreferrer" className="dl-item">
              <Icon name="fa-file-pdf" /><span>{it.title}</span><Icon name="fa-download" className="dl-go" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CountNum({ value }) {
  const target = parseInt(String(value).replace(/[^\d]/g, ''), 10);
  const [n, setN] = useState(target);
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !target || !('IntersectionObserver' in window)) return undefined;
    let raf;
    const io = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / 1400);
        setN(Math.round(target * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      setN(0);
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [target]);
  return <span ref={ref}>{Number.isNaN(target) ? value : n}</span>;
}

function Counter({ p }) {
  return (
    <div className="ct">
      {p.items.map((it, i) => (
        <div className="ct-item" key={i}>
          {it.icon && <img className="ct-icon" src={it.icon} alt="" loading="lazy" decoding="async" width="70" height="70" />}
          <div>
            <div className="ct-val"><span className="ct-num"><CountNum value={it.num} /></span><span className="ct-suf">{it.suf}</span></div>
            <p className="ct-desc">{it.desc}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function Video({ p }) {
  const [play, setPlay] = useState(false);
  if (!p.yt) return null;
  return (
    <div className="vid">
      {play ? (
        <iframe src={`https://www.youtube-nocookie.com/embed/${p.yt}?autoplay=1&rel=0`} title="Video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
      ) : (
        <button type="button" className="vid-poster" onClick={() => setPlay(true)} aria-label="Play video">
          <img src={p.ov || `https://i.ytimg.com/vi/${p.yt}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" />
          <span className="vid-play"><Icon name="fa-play" /></span>
        </button>
      )}
    </div>
  );
}

function Accordion({ p, ch }) {
  return (
    <div className="acc">
      {p.items.map((title, i) => (
        <details key={i} open={i === p.open ? true : undefined}>
          <summary><span className="acc-title">{title}</span><span className="acc-ic"><Icon name="fa-plus" className="acc-plus" /><Icon name="fa-minus" className="acc-minus" /></span></summary>
          <div className="acc-body">{ch && ch[i] ? <Node n={ch[i]} /> : null}</div>
        </details>
      ))}
    </div>
  );
}

function IconBox({ p }) {
  const T = /^h[1-6]$/.test(p.tag) ? p.tag : 'h3';
  return (
    <div className={`ibx ibx-${p.pos} ibx-m-${p.posM || 'top'} ibx-${p.view} ibx-${p.shape}`}>
      {p.icon && <div className="ibx-fig"><A lk={p.lk} className={`ibx-icon${ha(p)}`}><Icon name={p.icon} /></A></div>}
      <div className="ibx-content">
        {p.title && <T className="ibx-title"><A lk={p.lk}>{p.title}</A></T>}
        {p.desc && <Html as={textTag(p.desc)} className="ibx-desc" html={p.desc} />}
      </div>
    </div>
  );
}

function IconList({ p }) {
  return (
    <ul className="il">
      {p.items.map((it, i) => (
        <li key={i}><A lk={it.lk}><span className="il-icon"><Icon name={it.icon} /></span><span className="il-text">{it.text}</span></A></li>
      ))}
    </ul>
  );
}

function Cta({ p }) {
  const T = /^h[1-6]$/.test(p.tag) ? p.tag : 'h2';
  return (
    <A lk={p.lk} className="cta">
      {p.img && <div className="cta-img"><Img img={p.img} /></div>}
      <div className="cta-content">
        {p.title && <T className="cta-title">{p.title}</T>}
        {p.desc && <Html className="cta-desc" html={p.desc} />}
        {p.btn && <span className="btn btn-sm">{p.btn}</span>}
      </div>
    </A>
  );
}

function SolakImage({ p }) {
  return (
    <div className={`simg simg-${p.style}`}>
      {p.img && <Img img={p.img} />}
      {/* layout 4 shows the picture alone; its number/label fields are unused leftovers */}
      {p.style !== '4' && (p.title || p.desc) && <div className="simg-badge"><strong>{p.title}</strong><span>{p.desc}</span></div>}
    </div>
  );
}

function SectionTitle({ p }) {
  return (
    <div className="st">
      {p.sub && <span className="st-sub">{p.sub}</span>}
      {p.title && <h2 className="st-title">{p.title}</h2>}
      {p.desc && <Html className="st-desc" html={p.desc} />}
    </div>
  );
}

function FormW({ p }) {
  return <EnquiryForm fields={p.fields} btn={p.btn} subject={p.subject} name={p.name || 'Form'} showLabels={p.labels} okText={p.ok} errText={p.err} btnW={p.btnW} btnAlign={p.btnAlign} btnSize={p.bs} />;
}

function Testimonial({ p }) {
  if (!p.slides || !p.slides.length) return null;
  const card = (s, i) => (
    <div className="tm" key={i}>
      {s.img && <div className="tm-img"><Img img={s.img} /></div>}
      {s.html && <Html className="tm-content" html={s.html} />}
      {s.name && <div className="tm-name">{s.name}</div>}
      {s.title && <div className="tm-job">{s.title}</div>}
    </div>
  );
  if (p.slides.length === 1) return card(p.slides[0], 0);
  return <Slider show={[1, 1, 1]} nav="both" auto={false}>{p.slides.map(card)}</Slider>;
}

function Bio({ p }) {
  return (
    <div className="bio">
      {p.img && <div className="bio-img"><Img img={p.img} /></div>}
      {p.heading && <h2 className="bio-h">{p.heading}</h2>}
      {p.title && <p className="bio-t">{p.title}</p>}
      {p.desc && <p className="bio-d">{p.desc}</p>}
    </div>
  );
}

function Timeline({ p }) {
  return (
    <div className="tl">
      {p.items.map((it, i) => (
        <div className={`tl-item ${i % 2 ? 'tl-r' : 'tl-l'}`} key={i}>
          <div className="tl-date">{it.date}</div>
          <span className="tl-dot" />
          <div className="tl-card">
            {it.title && <h3 className="tl-title">{it.title}</h3>}
            <Html className="tl-text" html={it.html} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Marquee({ p }) {
  if (!p.items.length) return null;
  const row = (k) => (
    <div className="mq-row" aria-hidden={k ? 'true' : undefined} key={k}>
      {[...p.items, ...p.items].map((t, i) => <span className="mq-item" key={i}><Icon name="fa-star" />{t}</span>)}
    </div>
  );
  return <div className="mq"><div className="mq-track">{row(0)}{row(1)}</div></div>;
}

function Switcher({ p }) {
  const [tab, setTab] = useState(0);
  const cur = p.tabs[tab] || { items: [] };
  return (
    <div className="sw">
      <div className="sw-tabs" role="tablist">
        {p.tabs.map((t, i) => (
          <button type="button" role="tab" aria-selected={i === tab} key={i} className={`sw-tab${i === tab ? ' on' : ''}`} onClick={() => setTab(i)}>{t.title}</button>
        ))}
      </div>
      <div className="sw-panel" role="tabpanel">
        {cur.items.map((it, i) => (it.h ? <h2 className="sw-h" key={i}>{it.h}</h2> : (
          <div className="sw-card" key={i}>
            <A href={it.href} className="sw-img"><img src={it.src} width={it.w} height={it.h_} alt={it.title} loading="lazy" decoding="async" /></A>
            <h3><A href={it.href}>{it.title}</A></h3>
            {it.sub && <p>{it.sub}</p>}
          </div>
        )))}
      </div>
    </div>
  );
}

function MediaCarousel({ p }) {
  const [i, setI] = useState(0);
  const open = useLightbox();
  if (!p.imgs.length) return null;
  const cur = p.imgs[Math.min(i, p.imgs.length - 1)];
  return (
    <div className="mc">
      <button type="button" className="mc-main" onClick={() => open(p.imgs, i)} aria-label="Open image"><Img img={cur} /></button>
      <div className="mc-thumbs" style={{ gridTemplateColumns: `repeat(${Math.min(p.thumbs, 6)}, 1fr)` }}>
        {p.imgs.map((im, k) => (
          <button type="button" key={im.src} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Show image ${k + 1}`}><Img img={im} useThumb /></button>
        ))}
      </div>
    </div>
  );
}

function Features({ p }) {
  if (!p.items.length) return null;
  return (
    <div className="ft">
      {p.items.map((it, i) => (
        <div className="ft-item" key={i}>
          {it.img && <Img img={it.img} />}
          <h3>{it.title}</h3>
          <p>{it.desc}</p>
        </div>
      ))}
    </div>
  );
}

const W = {
  heading: Heading, 'text-editor': ({ p }) => <Html className="te" html={p.html} />, image: ImageW, 'image-box': ImageBox,
  'image-gallery': Gallery, 'image-carousel': Carousel, button: ({ p }) => <Button p={p} />, shortcode: Shortcode,
  solakdownload: Download, solakcounterup: Counter, video: Video, 'nested-accordion': Accordion, 'icon-box': IconBox,
  'icon-list': IconList, 'call-to-action': Cta, solakimage: SolakImage, solaksectiontitle: SectionTitle,
  html: ({ p }) => <Html className="raw" html={p.html} />, form: FormW, testimonial: Testimonial,
  'testimonial-carousel': Testimonial, 'link-in-bio': Bio, 'eae-timeline': Timeline, solakmarquee: Marquee,
  'eae-content-switcher': Switcher, 'media-carousel': MediaCarousel, divider: () => <span className="dv" />, solakfeatures: Features,
  maxmegamenu: MegaMenu, 'nav-menu': NavMenu, icon: IconW, solakmenuselect: MenuSelect, solakfooterwidgets: FooterWidgets,
  'social-icons': SocialIcons,
};

// The role an element plays in the phone layout (set by tools/gen.py), as class names: "m-card m-soft".
const role = (n) => (n.m ? ` m-${n.m}` : '') + (n.mx ? ` m-${n.mx.split(' ').join(' m-')}` : '');

export function Node({ n, first }) {
  if (n.k === 'c') {
    // "first" marks the picture a page opens with, which is fetched ahead of the rest. A block
    // that one kind of screen does not show is never that picture: its turn comes through the
    // preload link the page carries for the screens that do show it (see prerender.mjs).
    const kids = (n.ch || []).map((c, i) => <Node n={c} key={c.id} first={first && i === 0 && !c.hm && !c.hd} />);
    const cls = `e-con e-${n.id}${n.b ? ' e-boxed' : ' e-full'}${n.r ? ' e-row' : ''}${n.g ? ' e-grid' : ''}${role(n)}`;
    return <div className={cls}>{n.b ? <div className="e-con-inner">{kids}</div> : kids}</div>;
  }
  const C = W[n.t];
  if (!C) return null;
  return <div className={`e-w e-${n.id} w-${n.t}${role(n)}`}><div className="e-wc"><C p={n.p || {}} ch={n.ch} first={first} /></div></div>;
}

export default function Tree({ doc }) {
  return (
    <>
      {doc.css && <style dangerouslySetInnerHTML={{ __html: doc.css }} />}
      {(doc.tree || []).map((n, i) => <Node n={n} key={n.id} first={i === 0 && !n.hm && !n.hd} />)}
      {doc.html && <div className="e-con e-boxed"><div className="e-con-inner"><Html className="te" html={doc.html} /></div></div>}
    </>
  );
}
