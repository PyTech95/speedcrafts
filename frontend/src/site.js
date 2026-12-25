// Site-wide settings. Change contact details here.
import routes from './routes.json';
import products from './nav-products.json';

export const SITE = {
  name: 'Speedcrafts Pvt. Ltd.',
  short: 'Speedcrafts',
  logoAlt: 'Speedcrafts - Asphalt & Concrete Equipment',
  email: 'info@speedcrafts.com',
  phones: ['+91 8800293637', '+91 9811859288'],
  whatsapp: '918800293637',
  address: ['Unitech Business Zone', 'Tower C, Unit No. 804', 'Nirvana Country, Sector 50', 'Gurgaon - 122 001, INDIA'],
  // Where form entries are POSTed as JSON. Empty = open the visitor's email app instead.
  formEndpoint: import.meta.env.VITE_FORM_ENDPOINT || '',
};

export { routes };

export const norm = (p) => {
  let x = (p || '/').split('?')[0].split('#')[0];
  if (!x.endsWith('/')) x += '/';
  return x;
};

const t = (href) => (routes[href] ? routes[href].title : href);
const item = (href, label) => ({ label: label || t(href), href });

export const NAV = [
  item('/', 'Home'),
  {
    ...item('/about-us/'),
    children: ['/company-profile/', '/founder-of-speedcrafts/', '/chairmans-message/', '/board-of-directors/', '/infrastructure/', '/mission-vision/', '/quality-policy/', '/membership-certifications/'].map((h) => item(h)),
  },
  { ...item('/products/'), children: products },
  {
    ...item('/product-gallery/', 'Gallery'),
    children: ['/product-gallery/', '/exhibitions/', '/clients-visit/', '/despatch/', '/port-stuffing/', '/videos/'].map((h) => item(h)),
  },
  {
    ...item('/important-information-for-buyers/', 'Information'),
    children: ['/important-information-for-buyers/', '/important-information-for-competitors/'].map((h) => item(h)),
  },
  {
    ...item('/dealership/', 'Business'),
    children: ['/dealership/', '/joint-venture-collaboration/'].map((h) => item(h)),
  },
  item('/career/', 'Career'),
  item('/contact/'),
];

// The footer's "Our Products" list. The WordPress menu behind it is not part of an export,
// so the list follows the earlier build, linked to the real product pages.
export const FOOTER_PRODUCTS = [
  '/asphalt-batch-mix-plant/', '/asphalt-drum-mix-plant/', '/asphalt-plant-us-specs/', '/mobile-asphalt-mixing-plant/',
  '/mobile-hot-mix-plant/', '/inline-concrete-plant/', '/portable-concrete-plant/', '/wet-mix-macadam-plant/',
  '/bitumen-decanter/', '/chip-spreader/', '/road-sweeper/',
].filter((h) => routes[h]).map((h) => item(h));

// Footer "Enquire Now" form: one field per row, as in the earlier build.
export const FOOTER_FORM_FIELDS = [
  { id: 'name', type: 'text', label: 'Name', ph: 'Name', req: true, w: '100' },
  { id: 'email', type: 'email', label: 'Email', ph: 'Email', req: true, w: '100' },
  { id: 'phone', type: 'tel', label: 'Phone', ph: 'Phone', req: false, w: '100' },
  { id: 'country', type: 'text', label: 'Country', ph: 'Country', req: false, w: '100' },
  { id: 'requirement', type: 'textarea', label: 'Your Requirement', ph: 'Your Requirement', req: false, w: '100', rows: 3 },
];
