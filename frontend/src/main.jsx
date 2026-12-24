import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { primePage, loadPage } from './data.js';
import { routes, norm } from './site.js';
import './styles.css';

const root = document.getElementById('root');
const tree = (
  <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <App />
  </BrowserRouter>
);

// Pre-rendered pages carry their own data, so they hydrate without a network call.
const el = document.getElementById('__PAGE__');
let primed = false;
if (el) {
  try { primePage(JSON.parse(el.textContent)); primed = true; } catch (e) { /* fall through */ }
}

const route = routes[norm(location.pathname)];
if (primed && root.firstElementChild) {
  hydrateRoot(root, tree);
} else if (route) {
  loadPage(route.id).catch(() => {}).then(() => createRoot(root).render(tree));
} else {
  createRoot(root).render(tree);
}
