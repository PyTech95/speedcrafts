import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import App, { pageTitle } from './App.jsx';
import { primePage } from './data.js';
import { routes, SITE } from './site.js';

export { routes, SITE, pageTitle };

// Used by prerender.mjs: returns the HTML of one page.
export function render(path, doc) {
  if (doc) primePage(doc);
  return renderToString(
    <StaticRouter location={path}>
      <App />
    </StaticRouter>,
  );
}
