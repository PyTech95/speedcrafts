# Speedcrafts website (React)

React version of the Speedcrafts website, built from the site's own WordPress export.

- **Stack:** React 18 + React Router + Vite. Every page is pre-rendered to its own HTML file at build time, so each address opens directly and search engines get real content.
- **Pages:** 128, at the same addresses as on WordPress (for example `/asphalt-batch-mix-plant/`).
- **Content:** `frontend/public/data/p<ID>.json`, one file per page (layout tree + page styles). `frontend/src/routes.json` maps addresses to pages.

## Run

```bash
cd frontend
npm install
npm run dev      # local development
npm run build    # production build into frontend/build/
```

## Deploy (Render static site)

- Root directory: `frontend`
- Build command: `npm install && npm run build`
- Publish directory: `build`
- Environment variables (all optional):
  - `ALLOW_INDEX=1` – lets search engines index the site. Leave it unset on test copies; **set it when the real domain points to this site.**
  - `SITE_URL` – the real site address for canonical links and the sitemap. Defaults to `https://speedcrafts.com`.
  - `VITE_FORM_ENDPOINT` – address that receives form entries as a JSON POST (as a multipart POST when the visitor attaches a file, as on the Career form). If it is empty, forms open the visitor's email app instead.

## Updating content from WordPress

1. In wp-admin: Tools → Export, download three files: **Pages**, **Header** and **Footer**.
2. Run (the export files themselves must never be committed):

```bash
python3 tools/extract.py /tmp/sc-data pages.xml header.xml footer.xml
python3 tools/gen.py /tmp/sc-data frontend
cd frontend && npm run build
```

The header and footer are the theme's own builder templates (`frontend/src/chrome.json`); each page says which template it uses.

## Things still pending

- Images are loaded from the current WordPress server (`speedcrafts.com/wp-content/uploads`). Before the domain is moved, copy the `uploads` folder into `frontend/public/` and switch the addresses.
- The menu items (main menu and the footer's "Our Products" list) are rebuilt from the page list, because WordPress menus are not part of these exports. They live in `frontend/src/site.js`.
- Forms need `VITE_FORM_ENDPOINT` to deliver entries by email.
- The WhatsApp number and the email address used by the floating button and the phone menu are in `frontend/src/site.js`; the call button uses the number of the header template.

## Phones

Below 768px the site shows an app-style bar at the bottom of the screen (`frontend/src/components/BottomNav.jsx`): Home, Products, Gallery, Contact and Menu, which slides the whole menu up from the bottom. The header's own menu button is hidden there; tablets keep it. The four tab pages are fetched ahead on phones, so a tab opens at once.

### One layout standard on phones

The page builder gives every block its own side insets, tuned for the wide layout; stacked in one column on a phone no two blocks lined up. `tools/gen.py` (`phone_layout`) therefore gives every element of every page a role, and `frontend/src/styles.css` ("phones: one layout standard") turns the roles into the same edges on all pages:

| | distance from the screen edge | set in |
|---|---|---|
| text (headings, paragraphs, lists, tables, forms) | 10px | `--gx` |
| pictures, galleries, videos, maps and boxed cards | 20px | `--gi` |
| text inside a card | 12px from the card's edge | `--gc` |
| opening slider and the scrolling strip | edge to edge | |

Change a number in that one `:root` rule and every page follows. The same pass also

- sets running text justified (long words may break at the line end),
- turns a picture with its title into one tile, the same size everywhere (Home, Products, Product Gallery, category pages),
- shows a section's title as a band in the logo's colours (centred yellow titles on a light background),
- drops the "pull up" offsets and evens out tall gaps (percentage paddings, screen-height minimums, wide row gaps) that were tuned against the WordPress theme's spacing and left text on top of pictures or long empty stretches.

Single elements can be given a role by hand (`PHONE_ROLE`) and single pages their own phone rules (`PHONE_CSS`), both at the top of that section of `tools/gen.py`.

### Checking a page at phone width from a desktop

`/phone-preview.html?p=/products/&w=360` shows one page of the site in a row of phone-sized frames, each scrolled one screen further than the one before (`w` = 320, 360, 390, 414 or 430). It is a checking aid only and is marked noindex.
