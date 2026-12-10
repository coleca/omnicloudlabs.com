import './styles.css';

const yearNode = document.querySelector('#year');
if (yearNode) {
  yearNode.textContent = new Date().getFullYear();
}

const menuToggle = document.querySelector('.menu-toggle');
const siteNav = document.querySelector('.site-nav');

if (menuToggle && siteNav) {
  menuToggle.addEventListener('click', () => {
    const isOpen = siteNav.classList.toggle('is-open');
    menuToggle.setAttribute('aria-expanded', String(isOpen));
  });

  siteNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      siteNav.classList.remove('is-open');
      menuToggle.setAttribute('aria-expanded', 'false');
    });
  });
}

const revealNodes = document.querySelectorAll('.reveal');

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.18 }
  );

  revealNodes.forEach((node) => observer.observe(node));
} else {
  revealNodes.forEach((node) => node.classList.add('is-visible'));
}

// Detect internal/agent/automated traffic for GA4 filtering
function isInternalTraffic() {
  try {
    const params = new URLSearchParams(window.location.search || '');
    if (params.get('internal') === '1') {
      window.localStorage.setItem('omnicloud_internal', '1');
      return true;
    }
    if (window.localStorage.getItem('omnicloud_internal') === '1') {
      return true;
    }
  } catch (_) {
    // Ignore storage access errors in restricted browsing contexts
  }
  return typeof navigator !== 'undefined' && navigator.webdriver === true;
}

const INTERNAL_TRAFFIC = isInternalTraffic();

function emitAnalyticsEvent(eventName, params = {}) {
  const payload = INTERNAL_TRAFFIC
    ? { ...params, traffic_type: 'internal' }
    : { ...params };
  if (typeof window.gtag === 'function') {
    window.gtag('event', eventName, payload);
  } else {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: eventName, ...payload });
  }
}

if (INTERNAL_TRAFFIC && typeof window.gtag === 'function') {
  window.gtag('set', { traffic_type: 'internal' });
}

// Track GA4 key events and outbound/contact clicks via GTM dataLayer / gtag
document.querySelectorAll('a[href^="mailto:"], a[data-track]').forEach((link) => {
  link.addEventListener('click', () => {
    const href = link.getAttribute('href') || '';
    const trackKey = link.dataset.track || '';
    const linkText = link.textContent.trim();

    if (trackKey.startsWith('portfolio_')) {
      emitAnalyticsEvent('outbound_portfolio_click', {
        portfolio_property: trackKey.replace(/^portfolio_|_click$/g, ''),
        link_url: href,
        link_text: linkText,
      });
      return;
    }

    if (href.startsWith('mailto:')) {
      emitAnalyticsEvent('contact_submit', {
        contact_method: 'mailto',
        link_url: href,
        link_text: linkText,
      });
      return;
    }

    emitAnalyticsEvent(trackKey || 'cta_click', {
      link_url: href,
      link_text: linkText,
    });
  });
});

document.querySelectorAll('form').forEach((form) => {
  form.addEventListener('submit', () => {
    emitAnalyticsEvent('contact_submit', {
      contact_method: 'form',
      form_id: form.id || 'contact_form',
    });
  });
});
