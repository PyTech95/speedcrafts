#!/usr/bin/env python3
"""Turn extracted WordPress/Elementor page data into the React site's page files.

Usage: python3 -I gen.py <data_dir> <site_dir>

Reads  <data_dir>/pages.json, templates.json and attachments.json (made by extract.py).
Writes <site_dir>/public/data/p<ID>.json  (one per page: node tree + page CSS)
       <site_dir>/src/routes.json          (path -> page id, title, template)
       <site_dir>/src/chrome.json          (the site header and footer, from the theme's builder templates)
       <site_dir>/src/fonts.json           (font families used)
Mail recipients and other form back-end settings are never written out.
"""
import sys
import os
import re
import json
import html as htmlmod

SITE_HOST_RE = re.compile(r'^https?://(?:www\.)?speedcrafts\.com(/[^?#]*)?([?#].*)?$')
DEV = ['', '_tablet', '_mobile']
FONTS = set()
UNKNOWN_LINKS = set()
UNHANDLED = {}
ROUTES = {}
ATT = {}
ATT_BY_URL = {}
IN_TEMPLATE = [False]
ALIASES = {'/mission-vission/': '/mission-vision/', '/paver-finisher-2/': '/paver-finisher/'}


# ----------------------------------------------------------------- helpers
def num(x):
    try:
        f = float(str(x).strip())
    except Exception:
        return None
    if f == int(f):
        return str(int(f))
    return ('%.4f' % f).rstrip('0').rstrip('.')


def _f(x):
    try:
        return float(x)
    except Exception:
        return 0.0


def sz(v, unit='px'):
    """Elementor size value -> css length, or None when empty."""
    if isinstance(v, dict):
        s = v.get('size')
        u = v.get('unit') or unit
        if s in ('', None):
            return None
        if u == 'custom':
            return str(s)
        n = num(s)
        return None if n is None else n + u
    if isinstance(v, (int, float)):
        return num(v) + unit
    if isinstance(v, str) and v.strip():
        n = num(v)
        return (n + unit) if n is not None else v.strip()
    return None


def dims(v):
    if not isinstance(v, dict):
        return None
    u = v.get('unit') or 'px'
    if u in ('rem', 'em') and any(abs(_f(v.get(k))) > 20 for k in ('top', 'right', 'bottom', 'left')):
        u = 'px'  # a slip of the unit: "-55rem" on one page among dozens that say "-55px"
    vals = [v.get(k) for k in ('top', 'right', 'bottom', 'left')]
    if all(x in ('', None) for x in vals):
        return None
    out = []
    for x in vals:
        n = num(x) if x not in ('', None) else '0'
        out.append((n or '0') + u)
    return ' '.join(out)


def shadow(v, inset=False):
    if not isinstance(v, dict):
        return None
    s = '%spx %spx %spx %spx %s' % (num(v.get('horizontal', 0)) or 0, num(v.get('vertical', 0)) or 0,
                                    num(v.get('blur', 10)) or 0, num(v.get('spread', 0)) or 0,
                                    v.get('color') or 'rgba(0,0,0,0.5)')
    return s + (' inset' if inset else '')


def tshadow(v):
    if not isinstance(v, dict):
        return None
    return '%spx %spx %spx %s' % (num(v.get('horizontal', 0)) or 0, num(v.get('vertical', 0)) or 0,
                                  num(v.get('blur', 10)) or 0, v.get('color') or 'rgba(0,0,0,0.3)')


class Css:
    def __init__(self):
        self.r = {'': {}, '_tablet': {}, '_mobile': {}}
        self.raw = []
        self.phone = []  # rules of the phone layout standard: last, so they win over the page's own

    def add(self, dev, sel, decl):
        if decl:
            self.r[dev].setdefault(sel, []).append(decl)

    def render(self):
        out = []
        for dev, wrap in (('', None), ('_tablet', '@media(max-width:1024px){%s}'), ('_mobile', '@media(max-width:767px){%s}')):
            body = ''.join('%s{%s}' % (sel, ';'.join(d)) for sel, d in self.r[dev].items())
            if body:
                out.append(wrap % body if wrap else body)
        tail = '@media(max-width:767px){%s}' % ''.join(self.phone) if self.phone else ''
        return ''.join(out) + ''.join(self.raw) + tail


def set_margin_side(css, sel, side, value='0px'):
    """Rewrite one side of every margin shorthand already recorded for a selector."""
    i = ('top', 'right', 'bottom', 'left').index(side)
    for dev in css.r:
        decls = css.r[dev].get(sel) or []
        for n, d in enumerate(decls):
            parts = d[7:].split(' ') if d.startswith('margin:') else []
            if len(parts) == 4:
                parts[i] = value
                decls[n] = 'margin:' + ' '.join(parts)


def resp(css, sel, s, key, fn):
    for d in DEV:
        v = s.get(key + d)
        if v in (None, ''):
            continue
        decl = fn(v)
        if decl:
            css.add(d, sel, decl)


def typo(css, sel, s, p):
    if s.get(p + '_typography') != 'custom':
        return
    ff = s.get(p + '_font_family')
    if ff:
        FONTS.add(ff)
        css.add('', sel, 'font-family:"%s",sans-serif' % ff)
    resp(css, sel, s, p + '_font_size', lambda v: sz(v) and 'font-size:' + sz(v))
    for key, prop in (('_font_weight', 'font-weight'), ('_text_transform', 'text-transform'),
                      ('_font_style', 'font-style'), ('_text_decoration', 'text-decoration')):
        v = s.get(p + key)
        if v:
            css.add('', sel, '%s:%s' % (prop, v))
    resp(css, sel, s, p + '_line_height', lambda v: sz(v) and 'line-height:' + sz(v))
    resp(css, sel, s, p + '_letter_spacing', lambda v: sz(v) and 'letter-spacing:' + sz(v))
    resp(css, sel, s, p + '_word_spacing', lambda v: sz(v, 'em') and 'word-spacing:' + sz(v, 'em'))


def background(css, sel, s, p):
    t = s.get(p + '_background')
    if t == 'classic':
        if s.get(p + '_color'):
            css.add('', sel, 'background-color:' + s[p + '_color'])
        for d in DEV:
            img = s.get(p + '_image' + d)
            if isinstance(img, dict) and img.get('url'):
                css.add(d, sel, 'background-image:url("%s")' % img['url'])
        resp(css, sel, s, p + '_position', lambda v: v != 'initial' and 'background-position:' + v)
        resp(css, sel, s, p + '_repeat', lambda v: 'background-repeat:' + v)
        resp(css, sel, s, p + '_size', lambda v: v != 'initial' and 'background-size:' + v)
        resp(css, sel, s, p + '_attachment', lambda v: 'background-attachment:' + v)
    elif t == 'gradient':
        c1 = s.get(p + '_color') or 'transparent'
        c2 = s.get(p + '_color_b') or '#f2295b'
        s1 = sz(s.get(p + '_color_stop'), '%') or '0%'
        s2 = sz(s.get(p + '_color_b_stop'), '%') or '100%'
        if s.get(p + '_gradient_type') == 'radial':
            pos = s.get(p + '_gradient_position') or 'center center'
            css.add('', sel, 'background-image:radial-gradient(at %s,%s %s,%s %s)' % (pos, c1, s1, c2, s2))
        else:
            ang = sz(s.get(p + '_gradient_angle'), 'deg') or '180deg'
            css.add('', sel, 'background-image:linear-gradient(%s,%s %s,%s %s)' % (ang, c1, s1, c2, s2))


def border(css, sel, s, p):
    b = s.get(p + '_border')
    if b and b != 'none':
        css.add('', sel, 'border-style:' + b)
        resp(css, sel, s, p + '_width', lambda v: dims(v) and 'border-width:' + dims(v))
        if s.get(p + '_color'):
            css.add('', sel, 'border-color:' + s[p + '_color'])
    elif b == 'none':
        css.add('', sel, 'border-style:none')


def fix_url(u):
    if not isinstance(u, str):
        return u
    m = SITE_HOST_RE.match(u.strip())
    if not m:
        return u
    path = m.group(1) or '/'
    if path.startswith('/wp-content/') or re.search(r'\.[A-Za-z0-9]{2,5}$', path):
        return u.strip()
    pth = path if path.endswith('/') else path + '/'
    if pth in ROUTES:
        return pth + (m.group(2) or '')
    # old addresses that WordPress redirects: try the known variants
    cands = [pth.replace('/exhibition/', '/exhibitions/').replace('/exhibition__trashed/', '/exhibitions/'),
             pth[:-1] + '-old/', ALIASES.get(pth, '')]
    for c in cands:
        if c in ROUTES:
            return c + (m.group(2) or '')
    last = pth.rstrip('/').rsplit('/', 1)[-1]
    hits = [r for r in ROUTES if r.rstrip('/').rsplit('/', 1)[-1] in (last, last + '-old')]
    if len(hits) == 1:
        return hits[0] + (m.group(2) or '')
    UNKNOWN_LINKS.add(u.strip())
    return u.strip()


def fix_html(h):
    if not isinstance(h, str) or 'speedcrafts.com' not in h:
        return h
    return re.sub(r'''(href=)(["'])(https?://(?:www\.)?speedcrafts\.com[^"']*)\2''',
                  lambda m: '%s%s%s%s' % (m.group(1), m.group(2), fix_url(htmlmod.unescape(m.group(3))).replace('&', '&amp;'), m.group(2)), h)


def link_of(v):
    # a bare "#" is an empty placeholder: following it would only throw the page back to its top
    if isinstance(v, dict) and v.get('url') and v['url'].strip() != '#':
        return {'href': fix_url(v['url']), 'ext': bool(v.get('is_external'))}
    return None


def att(img, want=None):
    """Image setting {url,id} -> {src,w,h,alt}. `want` = minimum width for a smaller variant."""
    if not isinstance(img, dict) or not img.get('url'):
        return None
    a = ATT.get(str(img.get('id') or '')) or ATT_BY_URL.get(img['url'])
    out = {'src': img['url']}
    if a:
        if a.get('w') and a.get('h'):
            out['w'], out['h'] = a['w'], a['h']
        alt = img.get('alt') or a.get('alt')
        if alt:
            out['alt'] = alt
        if want and a.get('w') and a['w'] > want * 1.6:
            best = None
            for name, (f, w, h) in a.get('sizes', {}).items():
                if not w or not h or not a.get('h'):
                    continue
                if abs((w / h) - (a['w'] / a['h'])) > 0.03:
                    continue  # skip cropped variants
                if w >= want and (best is None or w < best[1]):
                    best = (f, w, h)
            if best:
                out['thumb'] = a['url'].rsplit('/', 1)[0] + '/' + best[0]
        if a.get('caption'):
            out['cap'] = a['caption']
    elif img.get('alt'):
        out['alt'] = img['alt']
    return out


# ------------------------------------------------------------ common css
def flex_item(css, sel, s):
    fs = s.get('_flex_size')
    if fs == 'none':
        css.add('', sel, 'flex-grow:0;flex-shrink:0')
    elif fs == 'grow':
        css.add('', sel, 'flex-grow:1;flex-shrink:0')
    elif fs == 'shrink':
        css.add('', sel, 'flex-grow:0;flex-shrink:1')
    resp(css, sel, s, '_flex_align_self', lambda v: 'align-self:' + v)
    for d in DEV:
        o = s.get('_flex_order' + d)
        if o == 'start':
            css.add(d, sel, 'order:-99999')
        elif o == 'end':
            css.add(d, sel, 'order:99999')


def hide(css, sel, s):
    if s.get('hide_desktop'):
        css.raw.append('@media(min-width:1025px){%s{display:none!important}}' % sel)
    if s.get('hide_tablet'):
        css.raw.append('@media(min-width:768px) and (max-width:1024px){%s{display:none!important}}' % sel)
    if s.get('hide_mobile'):
        css.raw.append('@media(max-width:767px){%s{display:none!important}}' % sel)


def widget_common(css, sel, s):
    wc = sel + '>.e-wc'  # Elementor puts a widget's own margin/padding on its inner container
    resp(css, wc, s, '_margin', lambda v: dims(v) and 'margin:' + dims(v))
    resp(css, wc, s, '_padding', lambda v: dims(v) and 'padding:' + dims(v))
    for d in DEV:
        ew = s.get('_element_width' + d)
        if ew == 'auto':
            css.add(d, sel, 'width:auto;max-width:100%;flex-grow:0')
        elif ew == 'inherit':
            css.add(d, sel, 'width:100%;max-width:100%')
        elif ew == 'initial':
            cw = sz(s.get('_element_custom_width' + d)) or sz(s.get('_element_custom_width'))
            if cw:
                css.add(d, sel, 'width:%s;max-width:%s;flex-grow:0' % (cw, cw))
    flex_item(css, sel, s)
    if s.get('_z_index') not in (None, ''):
        css.add('', sel, 'z-index:%s' % s['_z_index'])
    background(css, wc, s, '_background')
    border(css, wc, s, '_border')
    resp(css, wc, s, '_border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    if s.get('_box_shadow_box_shadow_type') == 'yes':
        css.add('', wc, 'box-shadow:' + (shadow(s.get('_box_shadow_box_shadow')) or '0 0 10px rgba(0,0,0,.5)'))
    hide(css, sel, s)


# ------------------------------------------------------------- container
def container(css, e, s, top):
    sel = '.e-' + e['id']
    boxed = s.get('content_width', 'boxed') != 'full'
    grid = s.get('container_type') == 'grid'
    inner = sel + '>.e-con-inner' if boxed else sel
    if boxed:
        resp(css, inner, s, 'boxed_width', lambda v: sz(v) and 'max-width:' + sz(v))
    else:
        # Elementor applies a container's desktop width from 768px up; phones fall back to 100%
        for d, mq in (('', '@media(min-width:768px){%s}'), ('_tablet', '@media(min-width:768px) and (max-width:1024px){%s}'), ('_mobile', '@media(max-width:767px){%s}')):
            w = sz(s.get('width' + d), '%')
            if w:
                css.raw.append(mq % ('%s{width:%s}' % (sel, w)))
    resp(css, sel, s, 'min_height', lambda v: sz(v) and 'min-height:' + sz(v))
    row = False
    if grid:
        def tracks(v):
            if isinstance(v, dict) and v.get('size') not in ('', None):
                if v.get('unit') == 'custom':
                    return str(v['size'])
                return 'repeat(%s,1fr)' % num(v['size'])
            return None
        css.add('', inner, 'display:grid')
        if not s.get('grid_columns_grid'):
            css.add('', inner, 'grid-template-columns:repeat(3,1fr)')
        resp(css, inner, s, 'grid_columns_grid', lambda v: tracks(v) and 'grid-template-columns:' + tracks(v))
        if not s.get('grid_columns_grid_mobile'):
            css.add('_mobile', inner, 'grid-template-columns:repeat(1,1fr)')
        resp(css, inner, s, 'grid_gaps', lambda v: gap(v) and 'gap:' + gap(v))
        resp(css, inner, s, 'grid_justify_items', lambda v: 'justify-items:' + v)
        resp(css, inner, s, 'grid_align_items', lambda v: 'align-items:' + v)
    else:
        resp(css, inner, s, 'flex_direction', lambda v: 'flex-direction:' + v)
        row = str(s.get('flex_direction', 'column')).startswith('row')
        resp(css, inner, s, 'flex_justify_content', lambda v: 'justify-content:' + v)
        resp(css, inner, s, 'flex_align_items', lambda v: 'align-items:' + v)
        resp(css, inner, s, 'flex_align_content', lambda v: 'align-content:' + v)
        resp(css, inner, s, 'flex_wrap', lambda v: 'flex-wrap:' + v)
        resp(css, inner, s, 'flex_gap', lambda v: gap(v) and 'gap:' + gap(v))
    resp(css, sel, s, 'padding', lambda v: dims(v) and 'padding:' + dims(v))
    resp(css, sel, s, 'margin', lambda v: dims(v) and 'margin:' + dims(v))
    if True:
        for d, mq in (('', '%s'), ('_tablet', '@media(max-width:1024px){%s}'), ('_mobile', '@media(max-width:767px){%s}')):
            m = s.get('margin' + d)
            if not isinstance(m, dict):
                continue
            u = m.get('unit') or 'px'
            side = [num(m.get(k)) if m.get(k) not in ('', None) else '0' for k in ('left', 'right')]
            if any(x and float(x) > 0 for x in side) and u in ('px', '%', 'em', 'rem', 'vw') and sz(s.get('width' + d), '%') in (None, '100%'):
                css.raw.append(mq % ('%s{max-width:calc(100%% - %s%s - %s%s)}' % (sel, side[0] or '0', u, side[1] or '0', u)))
    background(css, sel, s, 'background')
    if s.get('background_overlay_background') in ('classic', 'gradient'):
        ov = sel + '::before'
        css.add('', ov, 'content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit')
        background(css, ov, s, 'background_overlay')
        op = s.get('background_overlay_opacity')
        css.add('', ov, 'opacity:%s' % (num(op.get('size')) if isinstance(op, dict) and op.get('size') not in ('', None) else '.5'))
    border(css, sel, s, 'border')
    resp(css, sel, s, 'border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    if s.get('box_shadow_box_shadow_type') == 'yes':
        css.add('', sel, 'box-shadow:' + (shadow(s.get('box_shadow_box_shadow'), s.get('box_shadow_box_shadow_position') == 'inset') or '0 0 10px rgba(0,0,0,.5)'))
    resp(css, sel, s, 'z_index', lambda v: 'z-index:%s' % v)
    if s.get('overflow'):
        css.add('', sel, 'overflow:' + s['overflow'])
    if not top:
        flex_item(css, sel, s)
    if s.get('sticky') == 'top' and not IN_TEMPLATE[0]:
        off = num(s.get('sticky_offset') or 0) or '0'
        css.raw.append('@media(min-width:1025px){%s{position:sticky;top:%spx;align-self:flex-start}}' % (sel, off))
    hide(css, sel, s)
    node = {'k': 'c', 'id': e['id']}
    if boxed:
        node['b'] = 1
    if row:
        node['r'] = 1
    if grid:
        node['g'] = 1
    return node


def gap(v):
    if not isinstance(v, dict):
        return None
    u = v.get('unit') or 'px'
    r, c = v.get('row'), v.get('column')
    if r in ('', None) and c in ('', None):
        if v.get('size') in ('', None):
            return None
        n = num(v['size'])
        return '%s%s %s%s' % (n, u, n, u)
    r = num(r) if r not in ('', None) else (num(v.get('size')) if v.get('size') not in ('', None) else '0')
    c = num(c) if c not in ('', None) else (num(v.get('size')) if v.get('size') not in ('', None) else '0')
    return '%s%s %s%s' % (r, u, c, u)


# --------------------------------------------------------------- widgets
def w_heading(css, sel, s, page):
    resp(css, sel, s, 'align', lambda v: 'text-align:' + v)
    h = sel + ' .h'
    if s.get('title_color'):
        css.add('', h, 'color:' + s['title_color'])
    typo(css, h, s, 'typography')
    if s.get('text_shadow_text_shadow_type') == 'yes' and s.get('text_shadow_text_shadow'):
        css.add('', h, 'text-shadow:' + tshadow(s['text_shadow_text_shadow']))
    # "infrastructure........Connecting" is one unbreakable word to a browser: on a narrow
    # phone it ran past the screen edge. A run of dots may now be followed by a line break.
    title = re.sub(r'(\.{3,})(?=[^\s.<])', r'\1<wbr>', fix_html(s.get('title', '')) or '')
    p = {'html': title, 'tag': s.get('header_size') or 'h2'}
    lk = link_of(s.get('link'))
    if lk:
        p['lk'] = lk
    return p


def w_text(css, sel, s, page):
    resp(css, sel, s, 'align', lambda v: 'text-align:' + v)
    t = sel + ' .te'
    if s.get('text_color'):
        css.add('', t, 'color:' + s['text_color'])
    typo(css, t, s, 'typography')
    if s.get('custom_css'):
        cc = s['custom_css'].replace('selector', sel)
        # Written without the word "selector", the page builder would let such CSS loose on
        # the whole page (here: every paragraph white, so the phone numbers on the white part
        # of Contact vanished). It is kept to the block it was written on.
        cc = re.sub(r'(^|\})\s*([^{}@]+)\{', lambda m: m.group(1) + ','.join(sel + ' ' + x.strip() for x in m.group(2).split(',')) + '{', cc) if 'selector' not in s['custom_css'] else cc
        css.raw.append(cc.replace('\r', '').replace('\n', ''))
    return {'html': fix_html(s.get('editor', ''))}


def w_image(css, sel, s, page):
    resp(css, sel, s, 'align', lambda v: 'text-align:' + v)
    im = sel + ' img'
    resp(css, im, s, 'width', lambda v: sz(v, '%') and 'width:' + sz(v, '%'))
    resp(css, im, s, 'space', lambda v: sz(v, '%') and 'max-width:' + sz(v, '%'))
    resp(css, im, s, 'height', lambda v: sz(v) and 'height:' + sz(v))
    resp(css, im, s, 'object-fit', lambda v: 'object-fit:' + v)
    resp(css, im, s, 'image_border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    border(css, im, s, 'image_border')
    if s.get('image_box_shadow_box_shadow_type') == 'yes':
        css.add('', im, 'box-shadow:' + (shadow(s.get('image_box_shadow_box_shadow')) or '0 0 10px rgba(0,0,0,.5)'))
    cap = sel + ' figcaption'
    if s.get('text_color'):
        css.add('', cap, 'color:' + s['text_color'])
    resp(css, cap, s, 'caption_align', lambda v: 'text-align:' + v)
    typo(css, cap, s, 'caption_typography')
    if s.get('caption_text_shadow_text_shadow_type') == 'yes' and s.get('caption_text_shadow_text_shadow'):
        css.add('', cap, 'text-shadow:' + tshadow(s['caption_text_shadow_text_shadow']))
    resp(css, cap, s, 'caption_space', lambda v: sz(v) and 'margin-top:' + sz(v))
    p = att(s.get('image')) or {}
    cs = s.get('caption_source', 'none')
    if cs == 'custom' and s.get('caption'):
        p['cap'] = s['caption']
    elif cs != 'attachment':
        p.pop('cap', None)
    lt = s.get('link_to', 'none')
    if lt == 'custom':
        lk = link_of(s.get('link'))
        if lk:
            p['lk'] = lk
    elif lt == 'file' and p.get('src'):
        p['lb'] = 1
    if s.get('hover_animation'):
        p['ha'] = s['hover_animation']
    return p


def w_image_box(css, sel, s, page):
    b = sel + ' .ib'
    resp(css, b, s, 'text_align', lambda v: 'text-align:' + v)
    resp(css, sel + ' .ib-img', s, 'image_space', lambda v: sz(v) and 'margin-bottom:' + sz(v))
    resp(css, sel + ' .ib-img', s, 'image_size', lambda v: sz(v, '%') and 'width:' + sz(v, '%'))
    resp(css, sel + ' .ib-img img', s, 'image_border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    if s.get('image_box_shadow_box_shadow_type') == 'yes':
        css.add('', sel + ' .ib-img img', 'box-shadow:' + (shadow(s.get('image_box_shadow_box_shadow')) or '0 0 10px rgba(0,0,0,.5)'))
    t = sel + ' .ib-title'
    resp(css, t, s, 'title_bottom_space', lambda v: sz(v) and 'margin-bottom:' + sz(v))
    if s.get('title_color'):
        css.add('', t, 'color:' + s['title_color'])
    typo(css, t, s, 'title_typography')
    d = sel + ' .ib-desc'
    if s.get('description_color'):
        css.add('', d, 'color:' + s['description_color'])
    typo(css, d, s, 'description_typography')
    # one title was saved with the editor's own markup inside it: only its words are the title
    title = htmlmod.unescape(re.sub(r'<[^>]+>', '', s.get('title_text', '') or '')).strip()
    p = {'title': title, 'desc': fix_html(s.get('description_text', '')), 'tag': s.get('title_size') or 'h3'}
    im = att(s.get('image'))
    if im:
        p['img'] = im
    lk = link_of(s.get('link'))
    if lk:
        p['lk'] = lk
    if s.get('position') in ('left', 'right'):
        p['pos'] = s['position']
    if s.get('hover_animation'):
        p['ha'] = s['hover_animation']
    return p


def w_gallery(css, sel, s, page):
    g = sel + ' .gal'
    cols = int(s.get('gallery_columns') or 4)
    css.add('', g, 'grid-template-columns:repeat(%d,1fr)' % cols)
    if s.get('image_spacing') == 'custom':
        gp = sz(s.get('image_spacing_custom')) or '15px'
        css.add('', g, 'gap:' + gp)
    resp(css, g + ' img', s, 'image_border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    want = 1200 // max(cols, 1) if cols <= 2 else 480
    imgs = []
    for it in s.get('wp_gallery') or []:
        a = att(it, want)
        if a:
            imgs.append(a)
    p = {'imgs': imgs, 'cols': cols}
    if s.get('gallery_display_caption') == 'none':
        for a in imgs:
            a.pop('cap', None)
    # Pictures link to their full-size file unless the gallery says "none". Where the page
    # builder's own pop-up is switched off they still link to the file, so every linked
    # picture opens enlarged in the site's viewer.
    if s.get('gallery_link') == 'none':
        p['nolb'] = 1
    return p


def w_carousel(css, sel, s, page):
    def n(v, dflt):
        try:
            return int(v)
        except Exception:
            return dflt
    imgs = [a for a in (att(it) for it in (s.get('carousel') or [])) if a]
    show = n(s.get('slides_to_show'), 3)
    p = {'imgs': imgs, 'show': [show, n(s.get('slides_to_show_tablet'), min(show, 2)), n(s.get('slides_to_show_mobile'), 1)],
         'nav': s.get('navigation', 'both'), 'auto': s.get('autoplay', 'yes') == 'yes',
         'ms': n(s.get('autoplay_speed'), 5000), 'speed': n(s.get('speed'), 500), 'loop': s.get('infinite', 'yes') == 'yes'}
    if s.get('image_stretch') == 'yes':
        p['stretch'] = 1
    if s.get('image_spacing') == 'custom':
        p['gap'] = n((s.get('image_spacing_custom') or {}).get('size'), 20)
    resp(css, sel + ' .car img', s, 'image_border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    if s.get('link_to') == 'custom':
        lk = link_of(s.get('link'))
        if lk:
            p['lk'] = lk
    return p


def w_button(css, sel, s, page):
    for d in DEV:
        a = s.get('align' + d)
        if a == 'justify':
            css.add(d, sel + ' .btn', 'display:flex;width:100%')
        elif a:
            css.add(d, sel, 'text-align:' + a)
    b = sel + ' .btn'
    typo(css, b, s, 'typography')
    if s.get('text_shadow_text_shadow_type') == 'yes' and s.get('text_shadow_text_shadow'):
        css.add('', b, 'text-shadow:' + tshadow(s['text_shadow_text_shadow']))
    if s.get('button_text_color'):
        css.add('', b, 'color:' + s['button_text_color'])
    if s.get('background_color'):
        css.add('', b, 'background-color:' + s['background_color'])
    border(css, b, s, 'border')
    resp(css, b, s, 'border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    resp(css, b, s, 'text_padding', lambda v: dims(v) and 'padding:' + dims(v))
    if s.get('button_box_shadow_box_shadow_type') == 'yes':
        css.add('', b, 'box-shadow:' + (shadow(s.get('button_box_shadow_box_shadow')) or '0 0 10px rgba(0,0,0,.5)'))
    hv = b + ':hover'
    if s.get('hover_color'):
        css.add('', hv, 'color:' + s['hover_color'])
    if s.get('button_background_hover_color'):
        css.add('', hv, 'background-color:' + s['button_background_hover_color'])
    if s.get('button_hover_border_color'):
        css.add('', hv, 'border-color:' + s['button_hover_border_color'])
    p = {'text': s.get('text', 'Click here'), 'size': s.get('size', 'sm')}
    if s.get('button_type'):
        p['type'] = s['button_type']
    lk = link_of(s.get('link'))
    if lk:
        p['lk'] = lk
    if s.get('hover_animation'):
        p['ha'] = s['hover_animation']
    return p


def w_shortcode(css, sel, s, page):
    sc = (s.get('shortcode') or '').strip()
    if sc.startswith('[contact-form-7'):
        return {'kind': 'cf7'}
    if sc.startswith('[world_map'):
        return {'kind': 'map'}
    if sc.startswith('[wpforms'):
        return {'kind': 'wpforms'}
    if sc.startswith('<'):
        return {'kind': 'html', 'html': fix_html(sc)}
    UNHANDLED['shortcode:' + sc[:40]] = UNHANDLED.get('shortcode:' + sc[:40], 0) + 1
    return {'kind': 'none'}


def w_download(css, sel, s, page):
    typo(css, sel + ' .dl-title', s, 'titletypography')
    items = []
    for it in s.get('download_list') or []:
        u = (it.get('button_url') or {}).get('url')
        items.append({'title': it.get('title', ''), 'href': fix_url(u) if u else None})
    return {'title': s.get('title', ''), 'items': items}


def w_counter(css, sel, s, page):
    typo(css, sel + ' .ct-num', s, '01typography')
    typo(css, sel + ' .ct-suf', s, '02typography')
    typo(css, sel + ' .ct-desc', s, '03typography')
    for key, cl in (('01color', ' .ct-num'), ('02color', ' .ct-suf'), ('03color', ' .ct-desc')):
        if s.get(key):
            css.add('', sel + cl, 'color:' + s[key])
    items = []
    for it in s.get('counter_lists') or []:
        ic = it.get('choose_icon') or {}
        items.append({'num': it.get('number', ''), 'suf': it.get('after_prefix', ''), 'desc': it.get('description', ''),
                      'icon': ic.get('url') or None})
    return {'items': items}


def yt_id(u):
    m = re.search(r'(?:youtu\.be/|v=|embed/|shorts/)([A-Za-z0-9_-]{6,})', u or '')
    return m.group(1) if m else None


def w_video(css, sel, s, page):
    p = {'yt': yt_id(s.get('youtube_url'))}
    ov = s.get('image_overlay') or {}
    if s.get('show_image_overlay') == 'yes' and ov.get('url'):
        p['ov'] = ov['url']
    return p


def w_accordion(css, sel, s, page):
    typo(css, sel + ' .acc-title', s, 'title_typography')
    for key, cl, prop in (('normal_title_color', ' .acc-title', 'color'), ('hover_title_color', ' summary:hover .acc-title', 'color'),
                          ('active_title_color', ' details[open]>summary .acc-title', 'color')):
        if s.get(key):
            css.add('', sel + cl, '%s:%s' % (prop, s[key]))
    return {'items': [i.get('item_title', '') for i in s.get('items') or []],
            'open': 0 if s.get('default_state', 'expanded') == 'expanded' else -1}


def w_icon_box(css, sel, s, page):
    b = sel + ' .ibx'
    resp(css, b, s, 'text_align', lambda v: 'text-align:' + v)
    ic = sel + ' .ibx-icon'
    view = s.get('view', 'default')
    pc, sc_ = s.get('primary_color'), s.get('secondary_color')
    if view == 'stacked':
        if pc:
            css.add('', ic, 'background-color:' + pc)
        if sc_:
            css.add('', ic, 'color:' + sc_)
    elif view == 'framed':
        if pc:
            css.add('', ic, 'color:%s;border:3px solid %s' % (pc, pc))
        if sc_:
            css.add('', ic, 'background-color:' + sc_)
    elif pc:
        css.add('', ic, 'color:' + pc)
    resp(css, ic, s, 'icon_size', lambda v: sz(v) and 'font-size:' + sz(v))
    if view != 'default':
        resp(css, ic, s, 'icon_padding', lambda v: sz(v) and 'padding:' + sz(v))
        resp(css, ic, s, 'border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    resp(css, b, s, 'icon_space', lambda v: sz(v) and '--ibx-gap:' + sz(v))
    t = sel + ' .ibx-title'
    resp(css, t, s, 'title_bottom_space', lambda v: sz(v) and 'margin-bottom:' + sz(v))
    if s.get('title_color'):
        css.add('', t, 'color:' + s['title_color'])
    typo(css, t, s, 'title_typography')
    d = sel + ' .ibx-desc'
    if s.get('description_color'):
        css.add('', d, 'color:' + s['description_color'])
    typo(css, d, s, 'description_typography')
    p = {'icon': (s.get('selected_icon') or {}).get('value') or '', 'title': s.get('title_text', ''),
         'desc': fix_html(s.get('description_text', '')), 'tag': s.get('title_size') or 'h3',
         'pos': s.get('position', 'top'), 'view': view, 'shape': s.get('shape', 'circle')}
    # On phones the page builder puts the icon above the text unless the page says otherwise.
    if s.get('position_mobile') in ('left', 'right'):
        p['posM'] = s['position_mobile']
    elif p['pos'] in ('left', 'right') and not s.get('_element_width_mobile'):
        # Such a box is then a centred stack. If it was given a share of a row for wider
        # screens it would keep that narrow share here and break every line: use the full width.
        css.add('_mobile', sel, 'width:100%;max-width:100%')
    lk = link_of(s.get('link'))
    if lk:
        p['lk'] = lk
    if s.get('hover_animation'):
        p['ha'] = s['hover_animation']
    return p


def w_icon_list(css, sel, s, page):
    li = sel + ' li'
    resp(css, sel + ' ul', s, 'space_between', lambda v: sz(v) and 'gap:' + sz(v))
    if s.get('icon_color'):
        css.add('', sel + ' .il-icon', 'color:' + s['icon_color'])
    resp(css, sel + ' .il-icon', s, 'icon_size', lambda v: sz(v) and 'font-size:' + sz(v))
    if s.get('text_color'):
        css.add('', li, 'color:' + s['text_color'])
    resp(css, sel + ' .il-text', s, 'text_indent', lambda v: sz(v) and 'padding-left:' + sz(v))
    typo(css, li, s, 'icon_typography')
    items = []
    for it in s.get('icon_list') or []:
        o = {'text': htmlmod.unescape(it.get('text', '')), 'icon': (it.get('selected_icon') or {}).get('value') or ''}
        lk = link_of(it.get('link'))
        if lk:
            o['lk'] = lk
        items.append(o)
    return {'items': items}


def w_cta(css, sel, s, page):
    t = sel + ' .cta-title'
    typo(css, t, s, 'title_typography')
    if s.get('title_color'):
        css.add('', t, 'color:' + s['title_color'])
    resp(css, t, s, 'title_spacing', lambda v: sz(v) and 'margin-bottom:' + sz(v))
    d = sel + ' .cta-desc'
    typo(css, d, s, 'description_typography')
    if s.get('description_color'):
        css.add('', d, 'color:' + s['description_color'])
    if s.get('content_bg_color'):
        css.add('', sel + ' .cta-content', 'background-color:' + s['content_bg_color'])
    resp(css, sel + ' .cta-content', s, 'padding', lambda v: dims(v) and 'padding:' + dims(v))
    p = {'title': s.get('title', ''), 'desc': fix_html(s.get('description', '')), 'tag': s.get('title_tag') or 'h2', 'btn': s.get('button', '')}
    im = att(s.get('bg_image')) or att(s.get('graphic_image'))
    if im:
        p['img'] = im
    lk = link_of(s.get('link'))
    if lk:
        p['lk'] = lk
    return p


def w_solakimage(css, sel, s, page):
    p = {'title': s.get('title', ''), 'desc': s.get('desc', ''), 'style': s.get('layout_style', '1')}
    im = att(s.get('image'))
    if im:
        p['img'] = im
    return p


def w_sectiontitle(css, sel, s, page):
    for pre, cl in (('subtitle', ' .st-sub'), ('title', ' .st-title'), ('desc', ' .st-desc')):
        typo(css, sel + cl, s, pre + 'typography')
        if s.get(pre + 'color'):
            css.add('', sel + cl, 'color:' + s[pre + 'color'])
    if s.get('section_align'):
        css.add('', sel + ' .st', 'text-align:' + s['section_align'])
    return {'sub': s.get('section_subtitle', ''), 'title': s.get('section_title', ''), 'desc': fix_html(s.get('section_desc', ''))}


def w_html(css, sel, s, page):
    h = fix_html(s.get('html', ''))
    h = re.sub(r'<i class="[^"]*fa-copyright[^"]*">\s*</i>', '&copy;', h)
    return {'html': h}


def w_megamenu(css, sel, s, page):
    return {'loc': s.get('location', '')}


def w_navmenu(css, sel, s, page):
    v = {'tc': s.get('toggle_color'), 'tb': s.get('toggle_background_color'), 'dc': s.get('color_dropdown_item'),
         'db': s.get('background_color_dropdown_item'), 'dh': s.get('background_color_dropdown_item_hover'),
         'da': s.get('background_color_dropdown_item_active')}
    css.add('', sel + ' .nm', ';'.join('--nm-%s:%s' % (k, val) for k, val in v.items() if val))
    typo(css, sel + ' .nm-list a', s, 'menu_typography')
    resp(css, sel + ' .nm-toggle', s, 'toggle_size', lambda x: sz(x) and 'font-size:' + sz(x))
    resp(css, sel + ' .nm-list a', s, 'padding_vertical_dropdown_item', lambda x: sz(x) and 'padding-block:' + sz(x))
    return {}


def w_icon(css, sel, s, page):
    resp(css, sel, s, 'align', lambda v: 'text-align:' + v)
    ic = sel + ' .icw'
    if s.get('primary_color'):
        css.add('', ic, 'color:' + s['primary_color'])
    resp(css, ic, s, 'size', lambda v: sz(v) and 'font-size:' + sz(v))
    p = {'icon': (s.get('selected_icon') or {}).get('value') or ''}
    lk = link_of(s.get('link'))
    if lk:
        p['lk'] = lk
    return p


def w_menuselect(css, sel, s, page):
    t = sel + ' .ms-title'
    typo(css, t, s, 'titletypography')
    if s.get('titlecolor'):
        css.add('', t, 'color:' + s['titlecolor'])
    return {'title': s.get('title', ''), 'menu': s.get('solak_menu_select', '')}


def w_footerwidgets(css, sel, s, page):
    if s.get('001color'):
        css.add('', sel + ' .fw-title', 'color:' + s['001color'])
    if s.get('002color'):
        css.add('', sel + ' .fw-list', 'color:' + s['002color'])
    contacts = []
    for it in s.get('contact_lists') or []:
        d = (it.get('desc') or '').strip()
        if not d:
            continue
        m = re.search(r'class="([^"]+)"', it.get('icon') or '')
        contacts.append({'icon': m.group(1) if m else '', 'html': fix_html(d.replace('</br>', '<br>'))})
    return {'title': s.get('title', ''), 'contacts': contacts}


def w_social(css, sel, s, page):
    resp(css, sel, s, 'align', lambda v: 'text-align:' + v)
    resp(css, sel + ' .so a', s, 'icon_size', lambda v: sz(v) and 'font-size:' + sz(v))
    resp(css, sel + ' .so', s, 'icon_spacing', lambda v: sz(v) and 'gap:' + sz(v))
    items = []
    for it in s.get('social_icon_list') or []:
        o = {'icon': (it.get('social_icon') or {}).get('value') or ''}
        lk = link_of(it.get('link'))
        if lk:
            o['lk'] = lk
        items.append(o)
    return {'items': items, 'shape': s.get('shape', 'rounded')}


def w_form(css, sel, s, page):
    lab = sel + ' label'
    if s.get('label_color'):
        css.add('', lab, 'color:' + s['label_color'])
    typo(css, lab, s, 'label_typography')
    resp(css, lab, s, 'label_spacing', lambda v: sz(v) and 'margin-bottom:' + sz(v))
    f = sel + ' .ff'
    if s.get('field_text_color'):
        css.add('', f, 'color:' + s['field_text_color'])
    typo(css, f, s, 'field_typography')
    if s.get('field_background_color'):
        css.add('', f, 'background-color:' + s['field_background_color'])
    if s.get('field_border_color'):
        css.add('', f, 'border-color:' + s['field_border_color'])
    resp(css, f, s, 'field_border_width', lambda v: dims(v) and 'border-width:' + dims(v))
    resp(css, f, s, 'field_border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    resp(css, sel + ' form', s, 'column_gap', lambda v: sz(v) and '--fg-col:' + sz(v))
    resp(css, sel + ' form', s, 'row_gap', lambda v: sz(v) and '--fg-row:' + sz(v))
    b = sel + ' .fbtn'
    typo(css, b, s, 'button_typography')
    if s.get('button_background_color'):
        css.add('', b, 'background-color:' + s['button_background_color'])
    if s.get('button_text_color'):
        css.add('', b, 'color:' + s['button_text_color'])
    border(css, b, s, 'button_border')
    resp(css, b, s, 'button_border_radius', lambda v: dims(v) and 'border-radius:' + dims(v))
    resp(css, b, s, 'button_text_padding', lambda v: dims(v) and 'padding:' + dims(v))
    if s.get('button_background_hover_color'):
        css.add('', b + ':hover', 'background-color:' + s['button_background_hover_color'])
    if s.get('button_hover_color'):
        css.add('', b + ':hover', 'color:' + s['button_hover_color'])
    fields = []
    for it in s.get('form_fields') or []:
        fields.append({'id': it.get('custom_id') or it.get('_id'), 'type': it.get('field_type') or 'text',
                       'label': it.get('field_label', ''), 'ph': it.get('placeholder', ''),
                       'req': it.get('required') == 'true', 'w': it.get('width') or '100',
                       'opts': it.get('field_options', ''), 'rows': it.get('rows') or 4})
    return {'name': s.get('form_name', ''), 'subject': (s.get('email_subject') or '').strip(), 'fields': fields,
            'btn': s.get('button_text', 'Send'), 'btnW': s.get('button_width') or '100', 'btnAlign': s.get('button_align', 'stretch'),
            'ok': s.get('success_message', ''), 'err': s.get('error_message', ''), 'labels': s.get('show_labels', 'true') != '',
            'bs': s.get('button_size') or 'sm'}


def w_testimonial(css, sel, s, page):
    for pre, cl in (('content', ' .tm-content'), ('name', ' .tm-name'), ('job', ' .tm-job')):
        typo(css, sel + cl, s, pre + '_typography')
    for key, cl in (('content_content_color', ' .tm-content'), ('name_text_color', ' .tm-name'), ('job_text_color', ' .tm-job')):
        if s.get(key):
            css.add('', sel + cl, 'color:' + s[key])
    if s.get('testimonial_alignment'):
        css.add('', sel + ' .tm', 'text-align:' + s['testimonial_alignment'])
    p = {'slides': [{'html': fix_html(s.get('testimonial_content', '')), 'name': s.get('testimonial_name', ''), 'title': s.get('testimonial_job', '')}]}
    im = att(s.get('testimonial_image'))
    if im:
        p['slides'][0]['img'] = im
    if not (p['slides'][0]['html'] or p['slides'][0]['name'] or im):
        p['slides'] = []
    return p


def w_testimonial_carousel(css, sel, s, page):
    for pre, cl in (('content', ' .tm-content'), ('name', ' .tm-name'), ('title', ' .tm-job')):
        typo(css, sel + cl, s, pre + '_typography')
        if s.get(pre + '_color'):
            css.add('', sel + cl, 'color:' + s[pre + '_color'])
    resp(css, sel + ' .tm-img img', s, 'image_size', lambda v: sz(v) and 'width:%s;height:%s' % (sz(v), sz(v)))
    resp(css, sel + ' .tm-content', s, 'content_gap', lambda v: sz(v) and 'margin-bottom:' + sz(v))
    slides = []
    for it in s.get('slides') or []:
        o = {'html': fix_html(it.get('content', '')), 'name': it.get('name', ''), 'title': it.get('title', '')}
        im = att(it.get('image'))
        if im:
            o['img'] = im
        slides.append(o)
    return {'slides': slides, 'layout': s.get('layout', 'image_inline')}


def w_bio(css, sel, s, page):
    typo(css, sel + ' .bio-h', s, 'bio_heading_typography')
    typo(css, sel + ' .bio-t', s, 'bio_title_typography')
    resp(css, sel + ' .bio-img img', s, 'identity_image_size', lambda v: sz(v) and 'width:%s;height:%s' % (sz(v), sz(v)))
    p = {'heading': s.get('bio_heading', ''), 'title': s.get('bio_title', ''), 'desc': s.get('bio_description', '')}
    im = att(s.get('identity_image'))
    if im:
        p['img'] = im
    return p


def w_timeline(css, sel, s, page):
    v = {'line': s.get('skin1_line_bg_color'), 'date': s.get('skin1_date_color'), 'title': s.get('skin1_title_color'),
         'text': s.get('skin1_content_color'), 'bg': s.get('skin1_background_color'), 'dot': s.get('skin1_item_icon_icon_secondary_color')}
    css.add('', sel + ' .tl', ';'.join('--tl-%s:%s' % (k, val) for k, val in v.items() if val))
    typo(css, sel + ' .tl-date', s, 'skin1_date_typography')
    typo(css, sel + ' .tl-title', s, 'skin1_title_typography')
    typo(css, sel + ' .tl-text', s, 'skin1_content_typography')
    items = [{'date': it.get('item_date', ''), 'title': it.get('item_title_text', ''), 'html': fix_html(it.get('item_content', ''))}
             for it in s.get('timeline_items') or []]
    return {'items': items}


def w_marquee(css, sel, s, page):
    t = sel + ' .mq-item'
    typo(css, t, s, '01typography')
    if s.get('01color'):
        css.add('', t, 'color:' + s['01color'])
    return {'items': [it.get('title', '') for it in s.get('marquee_lists') or [] if it.get('title')]}


def parse_saved_panels(content):
    """Rebuild the tab panels of a content switcher from the page's saved HTML."""
    body = re.split(r'<!--Header Secion End-->', content, maxsplit=1)[-1]
    parts = re.split(r'<style>.*?</style>', body, flags=re.S)
    panels = []
    for part in parts:
        items = []
        for m in re.finditer(r'<h1[^>]*>(.*?)</h1>|<figure>\s*<a href="([^"]+)">\s*<img[^>]*?width="(\d+)"[^>]*?height="(\d+)"[^>]*?src="([^"]+)"[^>]*>.*?</figure>\s*<h3[^>]*>\s*(?:<a[^>]*>)?(.*?)(?:</a>)?\s*</h3>\s*(?:<p>(.*?)</p>)?', part, flags=re.S):
            if m.group(1) is not None:
                items.append({'h': re.sub(r'<[^>]+>', '', m.group(1)).strip()})
            else:
                items.append({'href': fix_url(htmlmod.unescape(m.group(2))), 'w': int(m.group(3)), 'h_': int(m.group(4)), 'src': m.group(5),
                              'title': htmlmod.unescape(re.sub(r'<[^>]+>', '', m.group(6))).strip(),
                              'sub': htmlmod.unescape(re.sub(r'<[^>]+>', '', m.group(7) or '')).strip()})
        if items:
            panels.append(items)
    return panels


def w_switcher(css, sel, s, page):
    v = {'c': s.get('title_color'), 'bg': s.get('title_bg_color'), 'ca': s.get('title_color_active'), 'bga': s.get('title_bg_color_active'),
         'box': s.get('title_box_bg_color')}
    css.add('', sel + ' .sw', ';'.join('--sw-%s:%s' % (k, val) for k, val in v.items() if val))
    typo(css, sel + ' .sw-tab', s, 'typography')
    panels = parse_saved_panels(page.get('content', ''))
    tabs = []
    for i, it in enumerate(s.get('content_list') or []):
        tabs.append({'title': re.sub(r'\s+', ' ', it.get('title', '')).strip(), 'items': panels[i] if i < len(panels) else []})
    return {'tabs': tabs}


def w_media_carousel(css, sel, s, page):
    resp(css, sel + ' .mc-main', s, 'height', lambda v: sz(v) and 'height:' + sz(v))
    imgs = [a for a in (att(it.get('image'), 300) for it in s.get('slides') or []) if a]
    return {'imgs': imgs, 'ms': int(s.get('autoplay_speed') or 5000), 'thumbs': int(s.get('slideshow_slides_per_view') or 5)}


def w_filter_gallery(css, sel, s, page):
    imgs = []
    for grp in s.get('eae_filterable_gallery_content') or []:
        for it in grp.get('eae_img_gallery') or []:
            a = att(it, 480)
            if a:
                a.pop('cap', None)
                imgs.append(a)
    css.add('', sel + ' .gal', 'grid-template-columns:repeat(3,1fr);gap:10px')
    return {'imgs': imgs, 'cols': 3}


def w_divider(css, sel, s, page):
    ln = sel + ' .dv'
    resp(css, ln, s, 'width', lambda v: sz(v, '%') and 'width:' + sz(v, '%'))
    css.add('', ln, 'border-top:%s %s %s' % (sz(s.get('weight')) or '1px', s.get('style') or 'solid', s.get('color') or '#000'))
    resp(css, sel, s, 'align', lambda v: 'text-align:' + v)
    g = sz(s.get('gap'))
    if g:
        css.add('', sel, 'padding-block:' + g)
    return {}


def w_features(css, sel, s, page):
    items = []
    for it in s.get('service_list') or []:
        o = {'title': it.get('title', ''), 'desc': it.get('description', '')}
        im = att(it.get('choose_image'))
        if im:
            o['img'] = im
        items.append(o)
    return {'items': items}


WIDGETS = {
    'heading': w_heading, 'text-editor': w_text, 'image': w_image, 'image-box': w_image_box,
    'image-gallery': w_gallery, 'image-carousel': w_carousel, 'button': w_button, 'shortcode': w_shortcode,
    'solakdownload': w_download, 'solakcounterup': w_counter, 'video': w_video, 'nested-accordion': w_accordion,
    'icon-box': w_icon_box, 'icon-list': w_icon_list, 'call-to-action': w_cta, 'solakimage': w_solakimage,
    'solaksectiontitle': w_sectiontitle, 'html': w_html, 'form': w_form, 'testimonial': w_testimonial,
    'testimonial-carousel': w_testimonial_carousel, 'link-in-bio': w_bio, 'eae-timeline': w_timeline,
    'solakmarquee': w_marquee, 'eae-content-switcher': w_switcher, 'media-carousel': w_media_carousel,
    'eae-filterableGallery': w_filter_gallery, 'divider': w_divider, 'solakfeatures': w_features,
    'maxmegamenu': w_megamenu, 'nav-menu': w_navmenu, 'icon': w_icon, 'solakmenuselect': w_menuselect,
    'solakfooterwidgets': w_footerwidgets, 'social-icons': w_social,
}
ALIAS = {'eae-filterableGallery': 'image-gallery'}


def build(els, css, page, top=True):
    out = []
    for e in els or []:
        s = e.get('settings')
        if not isinstance(s, dict):
            s = {}
        if e.get('elType') == 'container':
            node = container(css, e, s, top)
            node['ch'] = build(e.get('elements'), css, page, False)
            node['_s'] = s
            out.append(node)
        elif e.get('elType') == 'widget':
            wt = e.get('widgetType')
            sel = '.e-' + e['id']
            widget_common(css, sel, s)
            fn = WIDGETS.get(wt)
            if not fn:
                UNHANDLED[wt] = UNHANDLED.get(wt, 0) + 1
                continue
            node = {'k': 'w', 't': ALIAS.get(wt, wt), 'id': e['id'], 'p': fn(css, sel, s, page)}
            if wt == 'shortcode' and isinstance(node['p'], dict) and node['p'].get('kind') == 'wpforms':
                # In WordPress the template pulls this form up under the block before it with
                # negative margins, which cancel the form plugin's own inner spacing. The form
                # rendered here has no such spacing, so those two offsets are dropped and the
                # block before it is marked, so the stylesheet can set the distance itself.
                set_margin_side(css, sel + '>.e-wc', 'top')
                prev = out[-1] if out else None
                if prev and prev.get('k') == 'w' and isinstance(prev.get('p'), dict):
                    set_margin_side(css, '.e-%s>.e-wc' % prev['id'], 'bottom')
                    prev['p']['lead'] = 1
            if e.get('elements'):
                node['ch'] = build(e.get('elements'), css, page, False)
            node['_s'] = s
            out.append(node)
    return out


def strip(nodes):
    """Drop the working copies of the settings before a tree is written out. What is kept of
    them: which elements a phone ("hm") or a wide screen ("hd") does not show, so that neither
    is made to download the other's opening picture."""
    for n in nodes or []:
        s = n.pop('_s', None) or {}
        if s.get('hide_mobile'):
            n['hm'] = 1
        if s.get('hide_desktop'):
            n['hd'] = 1
        strip(n.get('ch'))
    return nodes


# ------------------------------------------------ phones: one layout standard
# On a phone every block of a page is stacked in one column. The page builder's settings give
# each block its own left and right insets (paddings, margins and widths tuned for the desktop
# layout), so on a phone no two blocks line up. This pass reads the finished tree once more and
# gives every element one role; the stylesheet (styles.css, "phones: one layout standard") turns
# the roles into the same left and right edge on every page:
#   containers  s     plain: no side insets of its own
#               card  a box of its own (shadow, frame or its own background): set in from both edges
#               shell a box that only wraps one card: flattened, so the card is not boxed twice
#               bleed holds only a slider or the scrolling strip: edge to edge, nothing around it
#               hide  holds nothing that phones show
#   widgets     t / i text / picture, each at its standard distance from the screen edge
#               ct / ci  text / picture inside a card       f  edge to edge
#               k     keeps its own size (a badge, a portrait)
# It also evens out the tall empty stretches that percentage paddings, screen-height minimums
# and wide row gaps leave on a narrow screen.
PHONE_PICTURES = {'image', 'image-gallery', 'video', 'media-carousel', 'call-to-action', 'solakimage',
                  'image-carousel', 'eae-content-switcher'}
PHONE_BLEED = {'image-carousel', 'solakmarquee'}
PHONE_YELLOW = {'#fdb400', '#ffc537', '#ffbf22'}
V_PAD_CAP, V_MARGIN_CAP, GAP_CAP = 40, 32, 28
# Elements whose role is set by hand: {element id: role}
PHONE_ROLE = {
    '5ccaf9f': 'card', '166c2fb5': 'card',  # Home: "Mission & Vision" and "Quality Policy"
    '448c2bbc': 'tint',                     # Home: the block those two sit in, as a band of its own
}
# Phone-only rules for single pages, added after the standard ones.
PHONE_CSS = {
    '/': (
        # the dark "about" block keeps its own space at the bottom, and the block after it no
        # longer slides up over it (it used to cover the space under the "50 years" badge)
        '.e-7a7be718{margin-bottom:0;padding-top:6px;padding-bottom:8px}'
        '.e-f6a861b{margin-top:0}'
        '.e-28d4531{margin-top:18px;margin-bottom:26px}'
        '.e-1987e49{margin-top:0}.e-cce9b11{margin-top:18px;margin-bottom:0}'
        '.e-448c2bbc{margin-top:30px}.e-2b6058b6{margin-bottom:0}'
        '.e-2b238c8e{margin-top:0}'
    ),
}


def casc(s, key):
    """The value in force on phones: the phone setting, else the tablet one, else the desktop one."""
    for d in ('_mobile', '_tablet', ''):
        v = s.get(key + d)
        if v in (None, '', {}):
            continue
        if isinstance(v, dict):
            keys = [k for k in ('top', 'right', 'bottom', 'left', 'size', 'row', 'column', 'url') if k in v]
            if keys and all(v.get(k) in ('', None) for k in keys):
                continue
        return v
    return None


def lightness(c):
    """0 (black) to 1 (white) for a css hex colour; None when it is not one."""
    c = (c or '').strip().lstrip('#')
    if len(c) == 3:
        c = ''.join(ch * 2 for ch in c)
    if len(c) not in (6, 8) or re.search(r'[^0-9a-fA-F]', c):
        return None
    r, g, b = (int(c[i:i + 2], 16) for i in (0, 2, 4))
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255


def con_bg(s):
    t = s.get('background_background')
    if t == 'classic':
        img = casc(s, 'background_image')
        if isinstance(img, dict) and img.get('url'):
            return 'img'
        return (s.get('background_color') or '').lower() or None
    if t == 'gradient':
        return 'img'
    return None


def same_colour(a, b):
    la, lb = lightness(a), lightness(b)
    if la is None or lb is None:
        return a == b
    return abs(la - lb) < 0.06


def framed(s):
    b = s.get('border_border')
    if not b or b == 'none':
        return False
    w = casc(s, 'border_width')
    if not isinstance(w, dict):
        return True
    return _f(w.get('left')) > 0 and _f(w.get('right')) > 0


def shown(nodes):
    return [c for c in nodes or [] if not (c.get('_s') or {}).get('hide_mobile')]


def card_kind(n, bg, top):
    s = n['_s']
    if PHONE_ROLE.get(n['id']) == 'card':
        return 'soft'
    if top:
        return None
    if s.get('box_shadow_box_shadow_type') == 'yes':
        return 'soft'
    if framed(s):
        return 'frame'
    own = con_bg(s)
    if own and (own == 'img' or not same_colour(own, bg)):
        return 'panel'
    return None


def is_tile(n):
    """A product tile: a picture with a link and, under it, a title."""
    k = shown(n.get('ch'))
    return (len(k) == 2 and k[0].get('t') == 'image' and k[1].get('t') == 'image-box'
            and not (k[1].get('p') or {}).get('img'))


def phone_caps(css, n, top):
    """Even out a container's vertical spacing for a narrow screen."""
    s, sel = n['_s'], '.e-' + n['id']
    inner = sel + '>.e-con-inner' if n.get('b') else sel
    out = []
    for key, cap in (('padding', V_PAD_CAP), ('margin', V_MARGIN_CAP)):
        v = casc(s, key)
        if not isinstance(v, dict):
            continue
        u = v.get('unit') or 'px'
        for side in ('top', 'bottom'):
            f = _f(v.get(side))
            if u == '%' and f > 0:
                out.append('%s-%s:min(%s%%,%dpx)' % (key, side, num(f), cap))  # a share of the width: tall on a phone
            elif u == 'px' and f > 2 * cap:
                out.append('%s-%s:%dpx' % (key, side, 2 * cap))
            elif key == 'margin' and f <= -10:
                # Blocks are pulled up over the one before by a fixed amount tuned against the
                # WordPress theme's own spacing; on a phone that amount no longer fits what it
                # was tuned against, and text ends up on top of pictures.
                out.append('margin-%s:0' % side)
    mh = casc(s, 'min_height')
    if isinstance(mh, dict) and mh.get('unit') in ('vh', 'vw') and mh.get('size') not in ('', None):
        out.append('min-height:0')  # a share of the screen's height: on a phone, an empty stretch
    if out:
        css.phone.append('%s{%s}' % (sel, ';'.join(out)))
    g = casc(s, 'grid_gaps' if n.get('g') else 'flex_gap')
    if isinstance(g, dict):
        row = g.get('row') if g.get('row') not in ('', None) else g.get('size')
        if (g.get('unit') or 'px') == 'px' and _f(row) > GAP_CAP:
            css.phone.append('%s{row-gap:%dpx}' % (inner, GAP_CAP))


def leads_to_card(c):
    """A card, or a plain box or shell that holds nothing but one."""
    if c.get('k') != 'c':
        return False
    if c.get('m') == 'card':
        return True
    k = shown(c.get('ch'))
    return c.get('m') in ('s', 'shell') and len(k) == 1 and leads_to_card(k[0])


def phone_cards(css, n):
    """Cards stacked in one box keep one distance from each other, however each was wrapped."""
    kids = shown(n.get('ch'))
    cards = [c for c in kids if leads_to_card(c)]
    for c in cards:
        if c.get('m') != 'card':
            c['mx'] = ((c.get('mx') or '') + ' wrap').strip()
    if len(cards) > 1:
        inner = '.e-%s>.e-con-inner' % n['id'] if n.get('b') else '.e-' + n['id']
        css.phone.append('%s{row-gap:22px}' % inner)


def phone_caps_widget(css, n):
    """The same evening-out for a block's own margin and padding."""
    s, out = n['_s'], []
    for key, prop in (('_margin', 'margin'), ('_padding', 'padding')):
        v = casc(s, key)
        if not isinstance(v, dict):
            continue
        u = v.get('unit') or 'px'
        for side in ('top', 'bottom'):
            f = _f(v.get(side))
            if u == '%' and f > 0:
                out.append('%s-%s:min(%s%%,%dpx)' % (prop, side, num(f), V_MARGIN_CAP))
            elif prop == 'margin' and f <= -10:
                out.append('margin-%s:0' % side)
    if out:
        css.phone.append('.e-%s>.e-wc{%s}' % (n['id'], ';'.join(out)))


def phone_layout(nodes, css, top=True, bg='#ffffff', inside=None):
    for n in shown(nodes):
        s = n['_s']
        if n['k'] == 'c':
            kids = shown(n.get('ch'))
            role = PHONE_ROLE.get(n['id'])
            own = con_bg(s)
            if not kids and not own and not casc(s, 'min_height'):
                n['m'] = 'hide'
                continue
            if top and kids and all(c['k'] == 'w' and c.get('t') in PHONE_BLEED for c in kids):
                n['m'] = 'bleed'
                for c in kids:
                    c['m'] = 'f'
                continue
            kind = card_kind(n, bg, top)
            if kind is None and is_tile(n) and not inside:
                kind = 'soft'  # a picture and its title always travel as one tile
            nbg = own if own and own != 'img' else ('img' if own == 'img' else bg)
            if kind and len(kids) == 1 and kids[0]['k'] == 'c' and (card_kind(kids[0], nbg, False) or is_tile(kids[0])):
                n['m'] = 'shell'
                phone_caps(css, n, top)
                phone_layout(n.get('ch'), css, False, bg, inside)
                phone_cards(css, n)
                continue
            if kind and not inside:
                n['m'] = 'card'
                first = kids[0] if kids else {}
                pic_first = first.get('k') == 'w' and (first.get('t') == 'image' or (first.get('t') == 'image-box' and (first.get('p') or {}).get('img')))
                n['mx'] = kind + (' tile' if is_tile(n) else '') + (' top' if kind == 'soft' and pic_first else '')
                phone_caps(css, n, top)
                phone_layout(n.get('ch'), css, False, nbg, kind)
                continue
            n['m'] = 's'
            if role == 'tint':
                n['mx'] = 'tint'
                nbg = '#f3f3f3'
            phone_caps(css, n, top)
            phone_layout(n.get('ch'), css, False, nbg, inside)
            phone_cards(css, n)
            if kids and all(c['k'] == 'w' and 'band' in (c.get('mx') or '').split() for c in kids):
                n['m'] = 'bleed'  # a strip that holds only a section's title band
            continue
        # ---- widgets
        t, p = n.get('t'), n.get('p') if isinstance(n.get('p'), dict) else {}
        sel = '.e-' + n['id']
        flags = []
        phone_caps_widget(css, n)
        picture = t in PHONE_PICTURES or (t == 'image-box' and p.get('img')) or (t == 'shortcode' and '<iframe' in (p.get('html') or ''))
        m = casc(s, '_margin')
        side = min(_f(m.get('left')), _f(m.get('right'))) if isinstance(m, dict) and (m.get('unit') or 'px') == 'px' else 0
        if t == 'solakimage' and side >= 40:
            n['m'] = 'k'  # a badge: its side margins are what gives it its size
        else:
            n['m'] = ('ci' if picture else 'ct') if inside else ('i' if picture else 't')
        if t == 'image':
            if s.get('image_box_shadow_box_shadow_type') == 'yes':
                flags.append('sh')
            if p.get('cap'):
                flags.append('cap')
            if p.get('w') and p.get('h') and not 1.45 <= p['w'] / p['h'] <= 1.95:
                flags.append('nat')  # in a tile: far from the usual shape (a certificate), so shown whole
        if t == 'image-box' and p.get('img'):
            isz = casc(s, 'image_size')
            if not (isinstance(isz, dict) and isz.get('unit') == 'px'):
                flags.append('ibw')  # the picture fills the standard width (a portrait set in px keeps its size)
            if s.get('image_box_shadow_box_shadow_type') == 'yes':
                flags.append('sh')
        if t in ('text-editor', 'solaksectiontitle'):
            al = casc(s, 'align') if t == 'text-editor' else s.get('section_align')
            if al in (None, '', 'left', 'start', 'justify'):
                flags.append('j')
        if t == 'heading':
            if s.get('text_shadow_text_shadow_type') == 'yes':
                css.phone.append('%s .h{text-shadow:none}' % sel)
            light = bg != 'img' and (lightness(bg) or 0) > 0.8
            if (s.get('title_color') or '').lower() in PHONE_YELLOW and light and not inside:
                flags.append('band' if casc(s, 'align') == 'center' else 'bar')
        if flags:
            n['mx'] = ' '.join(flags)
        if n.get('ch'):  # an accordion's panels
            phone_layout(n.get('ch'), css, False, bg, inside or 'panel')


def main(data_dir, site_dir):
    pages = json.load(open(os.path.join(data_dir, 'pages.json'), encoding='utf-8'))
    ATT.update(json.load(open(os.path.join(data_dir, 'attachments.json'), encoding='utf-8')))
    for a in ATT.values():
        ATT_BY_URL[a['url']] = a
    for p in pages:
        m = SITE_HOST_RE.match(p['link'])
        path = (m.group(1) if m else '/') or '/'
        if not path.endswith('/'):
            path += '/'
        p['path'] = path
        ROUTES[path] = p
    out_dir = os.path.join(site_dir, 'public', 'data')
    os.makedirs(out_dir, exist_ok=True)
    tpl_path = os.path.join(data_dir, 'templates.json')
    templates = json.load(open(tpl_path, encoding='utf-8')) if os.path.exists(tpl_path) else {}
    chrome = {'headers': {}, 'footers': {}, 'header': None, 'footer': None}
    import collections
    use_h = collections.Counter(str((p.get('page_settings') or {}).get('solak_header_builder_option') or '') for p in pages)
    use_f = collections.Counter(str((p.get('page_settings') or {}).get('solak_footer_builder_option') or '') for p in pages)
    for kind, use, key in (('headers', use_h, 'header'), ('footers', use_f, 'footer')):
        for tid, _n in use.most_common():
            if tid and tid in templates and templates[tid]['elementor']:
                css = Css()
                IN_TEMPLATE[0] = True
                tree = strip(build(templates[tid]['elementor'], css, templates[tid]))
                IN_TEMPLATE[0] = False
                chrome[kind][tid] = {'css': css.render(), 'tree': tree}
                chrome[key] = tid  # the template most pages use
                break
    with open(os.path.join(site_dir, 'src', 'chrome.json'), 'w', encoding='utf-8') as f:
        json.dump(chrome, f, ensure_ascii=False, separators=(',', ':'))
    print('header template', chrome['header'], dict(use_h), '| footer template', chrome['footer'], dict(use_f))
    os.makedirs(os.path.join(site_dir, 'src'), exist_ok=True)
    routes = {}
    total = 0
    for p in pages:
        css = Css()
        tree = build(p['elementor'], css, p)
        phone_layout(tree, css)
        if PHONE_CSS.get(p['path']):
            css.phone.append(PHONE_CSS[p['path']])
        strip(tree)
        title = htmlmod.unescape(p['title']).strip()
        doc = {'id': p['id'], 'path': p['path'], 'title': title, 'tpl': p['template'] or 'default',
               'css': css.render(), 'tree': tree}
        # the theme's own per-page switch for the title banner: "2" turns it off (only Home does)
        if (p.get('meta') or {}).get('_solak_page_breadcrumb_area', '1') != '2':
            doc['bn'] = 1
        if not tree and p.get('content', '').strip():
            body = re.sub(r'\[[a-zA-Z_][^\]]*\]', '', p['content']).strip()
            if body:
                doc['html'] = fix_html(body)
        js = json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
        total += len(js)
        with open(os.path.join(out_dir, 'p%d.json' % p['id']), 'w', encoding='utf-8') as f:
            f.write(js)
        routes[p['path']] = {'id': p['id'], 'title': title, 'tpl': doc['tpl'], 'parent': p['parent']}
    with open(os.path.join(site_dir, 'src', 'routes.json'), 'w', encoding='utf-8') as f:
        json.dump(routes, f, ensure_ascii=False, indent=0)
    # product menu: each category page lists its products as links
    cats = []
    for cp in ('/products/asphalt-mixing-plant/', '/products/concrete-mixing-plant-equipment/', '/products/other-construction-equipment/'):
        pg = ROUTES.get(cp)
        if not pg:
            continue
        seen, kids = set(), []
        for mm in re.finditer(r'"href":\s*"(/[a-z0-9\-/]+/)"', json.dumps(strip(build(pg['elementor'], Css(), pg)))):
            t = mm.group(1)
            if t in ROUTES and t not in seen and t.count('/') == 2 and t not in ('/contact/', '/products/'):
                seen.add(t)
                kids.append({'label': htmlmod.unescape(ROUTES[t]['title']).strip(), 'href': t})
        cats.append({'label': htmlmod.unescape(pg['title']).strip(), 'href': cp, 'children': kids})
    with open(os.path.join(site_dir, 'src', 'nav-products.json'), 'w', encoding='utf-8') as f:
        json.dump(cats, f, ensure_ascii=False, indent=1)
    print('product menu', [(c['label'], len(c['children'])) for c in cats])
    with open(os.path.join(site_dir, 'src', 'fonts.json'), 'w', encoding='utf-8') as f:
        json.dump(sorted(FONTS), f)
    print('pages written', len(pages), 'total bytes', total)
    print('fonts', sorted(FONTS))
    print('unhandled', UNHANDLED)
    print('unknown internal links', len(UNKNOWN_LINKS))
    for u in sorted(UNKNOWN_LINKS)[:40]:
        print('   ', u)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
