// Site-wide settings. Change contact details here.
import routes from './routes.json';
import products from './nav-products.json';

export const SITE = {
  name: 'Speedcrafts Pvt. Ltd.',
  short: 'Speedcrafts',
  // Logo used in the header (300x92, on black). Replace with a file in public/ when the uploads are moved.
  logo: 'https://customer-assets.emergentagent.com/job_preview-speedcrafts/artifacts/e14a6yen_image.png',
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
