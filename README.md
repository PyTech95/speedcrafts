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
  - `VITE_FORM_ENDPOINT` – address that receives form entries as a JSON POST. If it is empty, forms open the visitor's email app instead.

## Updating content from WordPress

1. In wp-admin: Tools → Export → Pages → Download Export File.
2. Run (the export file itself must never be committed):

```bash
python3 tools/extract.py export.xml /tmp/sc-data
python3 tools/gen.py /tmp/sc-data frontend
cd frontend && npm run build
```

## Things still pending

- Images are loaded from the current WordPress server (`speedcrafts.com/wp-content/uploads`). Before the domain is moved, copy the `uploads` folder into `frontend/public/` and switch the addresses.
- Header, footer and menu are rebuilt by hand: they are not part of a WordPress "Pages" export. The logo is a text placeholder until the logo file is added.
- Forms need `VITE_FORM_ENDPOINT` to deliver entries by email.
- Contact details shown in the footer are in `frontend/src/site.js`.
