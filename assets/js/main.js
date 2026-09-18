/**
 * Общие скрипты сайта: мобильное меню, активный пункт навигации, год в подвале.
 * Всё остальное на страницах работает без JavaScript.
 */

/* ---------- Мобильное меню ---------- */
function initMobileNav() {
  const toggle = document.querySelector('[data-nav-toggle]');
  const panel = document.querySelector('[data-nav-panel]');
  if (!toggle || !panel) return;

  const iconOpen = toggle.querySelector('[data-nav-icon-open]');
  const iconClose = toggle.querySelector('[data-nav-icon-close]');

  const setOpen = (open) => {
    panel.classList.toggle('hidden', !open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    iconOpen?.classList.toggle('hidden', open);
    iconClose?.classList.toggle('hidden', !open);
  };

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });

  // Клик вне меню закрывает его
  document.addEventListener('click', (event) => {
    if (toggle.getAttribute('aria-expanded') !== 'true') return;
    if (panel.contains(event.target) || toggle.contains(event.target)) return;
    setOpen(false);
  });

  // При переходе на десктоп — сбрасываем состояние
  const desktop = window.matchMedia('(min-width: 1024px)');
  const onChange = (e) => { if (e.matches) setOpen(false); };
  desktop.addEventListener('change', onChange);
}

/* ---------- Активный пункт меню ---------- */
function initActiveNav() {
  const here = window.location.pathname.replace(/index\.html$/, '');
  document.querySelectorAll('.nav-link').forEach((link) => {
    const target = new URL(link.getAttribute('href'), window.location.origin).pathname;
    const isActive = target === '/' ? here === '/' : here.startsWith(target);
    if (!isActive) return;
    link.setAttribute('aria-current', 'page');
    link.classList.remove('text-ink-muted', 'text-ink');
    link.classList.add('text-primary', 'font-semibold');
  });
}

/* ---------- Год в подвале ---------- */
function initYear() {
  const year = String(new Date().getFullYear());
  document.querySelectorAll('[data-current-year]').forEach((el) => {
    el.textContent = year;
  });
}

/* ---------- Плавные якоря с учётом фиксированной шапки ---------- */
function initAnchors() {
  document.querySelectorAll('a[href^="#"]:not([href="#"])').forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.getAttribute('href').slice(1);
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      const header = document.querySelector('[data-site-header]');
      const offset = (header?.offsetHeight || 0) + 16;
      const top = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top, behavior: 'smooth' });
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });
  });
}

function init() {
  initMobileNav();
  initActiveNav();
  initYear();
  initAnchors();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
