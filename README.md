# Speedcrafts website (React)

React version of the Speedcrafts website, built from the site's own WordPress export.

- **Stack:** React 18 + React Router + Vite. Every page is pre-rendered to its own HTML file at build time, so each address opens directly and search engines get real content.
- **Pages:** 128, at the same addresses as on WordPress (for example `/asphalt-batch-mix-plant/`).
- **Content:** `public/data/p<ID>.json`, one file per page (layout tree + page styles). `src/routes.json` maps addresses to pages.

## Run

```bash
npm install
npm run dev      # local development
npm run build    # production build into dist/
```

## Deploy (Render static site)

- Build command: `npm ci && npm run build`
- Publish directory: `dist`
- Environment variables:
  - `SITE_URL` – the real site address, used for canonical links and the sitemap (for example `https://speedcrafts.com`)
  - `NOINDEX=1` – keeps a test copy out of search engines. **Remove it when the real domain points to this site.**
  - `VITE_FORM_ENDPOINT` – address that receives form entries as a JSON POST. If it is empty, forms open the visitor's email app instead.

## Updating content from WordPress

1. In wp-admin: Tools → Export → Pages → Download Export File.
2. Run (the export file itself must never be committed):

```bash
python3 tools/extract.py export.xml /tmp/sc-data
python3 tools/gen.py /tmp/sc-data .
npm run build
```

## Things still pending

- Images are loaded from the current WordPress server (`speedcrafts.com/wp-content/uploads`). Before the domain is moved, copy the `uploads` folder into `public/` and switch the addresses.
- Header, footer and menu are rebuilt by hand: they are not part of a WordPress "Pages" export. The logo is a text placeholder until the logo file is added.
- Forms need `VITE_FORM_ENDPOINT` to deliver entries by email.
- Contact details shown in the footer are in `src/site.js`.
