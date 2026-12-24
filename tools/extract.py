#!/usr/bin/env python3
"""Extract pages and attachments from a WordPress WXR export into JSON.
Usage: python3 -I extract.py <export.xml> <out_dir>
Only pages and attachments are read. Comments, authors and other records are skipped.
"""
import sys
import os
import re
import json
import xml.etree.ElementTree as ET

NS = {
    "wp": "http://wordpress.org/export/1.2/",
    "content": "http://purl.org/rss/1.0/modules/content/",
    "excerpt": "http://wordpress.org/export/1.2/excerpt/",
}


def t(el, path):
    x = el.find(path, NS)
    return (x.text or "") if x is not None else ""


def php_unserialize(s):
    """Minimal PHP unserialize (arrays, strings, ints, bools, floats, null)."""
    b = s.encode("utf-8")
    pos = 0

    def parse():
        nonlocal pos
        t = chr(b[pos])
        if t == "N":
            pos += 2
            return None
        if t in "ibd":
            end = b.index(b";", pos)
            v = b[pos + 2:end].decode()
            pos = end + 1
            if t == "i":
                return int(v)
            if t == "b":
                return v == "1"
            return float(v)
        if t == "s":
            colon = b.index(b":", pos + 2)
            ln = int(b[pos + 2:colon])
            start = colon + 2
            v = b[start:start + ln].decode("utf-8", "replace")
            pos = start + ln + 2
            return v
        if t == "a":
            colon = b.index(b":", pos + 2)
            n = int(b[pos + 2:colon])
            pos = colon + 2
            d = {}
            for _ in range(n):
                k = parse()
                d[k] = parse()
            pos += 1
            return d
        raise ValueError("unsupported type " + t)

    return parse()


def att_meta(meta):
    """width, height and intermediate sizes from _wp_attachment_metadata."""
    try:
        d = php_unserialize(meta) if meta else {}
    except Exception:
        d = {}
    if not isinstance(d, dict):
        d = {}
    sizes = {}
    for name, v in (d.get("sizes") or {}).items():
        if isinstance(v, dict) and v.get("file") and v.get("width"):
            sizes[name] = [v["file"], v.get("width"), v.get("height")]
    return d.get("width"), d.get("height"), sizes


def main(path, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    pages = []
    atts = {}
    site = {}
    for _ev, el in ET.iterparse(path, events=("end",)):
        if el.tag == "channel":
            continue
        if el.tag in ("title", "link", "description", "language") and not site.get(el.tag) and el.text:
            # first occurrences belong to the channel header
            site[el.tag] = el.text
        if el.tag != "item":
            continue
        ptype = t(el, "wp:post_type")
        metas = {}
        for pm in el.findall("wp:postmeta", NS):
            metas[t(pm, "wp:meta_key")] = t(pm, "wp:meta_value")
        if ptype == "attachment":
            w, h, sizes = att_meta(metas.get("_wp_attachment_metadata"))
            atts[t(el, "wp:post_id")] = {
                "url": t(el, "wp:attachment_url"),
                "title": t(el, "title"),
                "alt": metas.get("_wp_attachment_image_alt", ""),
                "caption": t(el, "excerpt:encoded"),
                "parent": t(el, "wp:post_parent"),
                "w": w,
                "h": h,
                "sizes": sizes,
            }
        elif ptype == "page" and t(el, "wp:status") == "publish":
            raw = metas.get("_elementor_data", "")
            try:
                data = json.loads(raw) if raw else []
            except Exception as e:  # noqa
                data = []
                print("bad elementor json", t(el, "wp:post_id"), e, file=sys.stderr)
            try:
                psettings = json.loads(metas.get("_elementor_page_settings", "") or "null")
            except Exception:
                psettings = metas.get("_elementor_page_settings", "")
            pages.append({
                "id": int(t(el, "wp:post_id")),
                "title": t(el, "title"),
                "slug": t(el, "wp:post_name"),
                "parent": int(t(el, "wp:post_parent") or 0),
                "link": t(el, "link"),
                "menu_order": int(t(el, "wp:menu_order") or 0),
                "template": metas.get("_wp_page_template", ""),
                "edit_mode": metas.get("_elementor_edit_mode", ""),
                "content": t(el, "content:encoded"),
                "excerpt": t(el, "excerpt:encoded"),
                "elementor": data,
                "page_settings": psettings,
                "meta": {k: v for k, v in metas.items() if k.startswith("_solak") or k.startswith("_yoast") or k.startswith("rank_math") or k in ("_thumbnail_id",)},
            })
        el.clear()
    with open(os.path.join(out_dir, "pages.json"), "w", encoding="utf-8") as f:
        json.dump(pages, f, ensure_ascii=False)
    with open(os.path.join(out_dir, "attachments.json"), "w", encoding="utf-8") as f:
        json.dump(atts, f, ensure_ascii=False)
    with open(os.path.join(out_dir, "site.json"), "w", encoding="utf-8") as f:
        json.dump(site, f, ensure_ascii=False)
    print("pages", len(pages), "attachments", len(atts), "site", site)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
