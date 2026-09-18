#!/usr/bin/env node
/**
 * Генерация статических блоков каталога из data/services.json.
 *
 * Список услуг хранится в одном месте (data/services.json) и используется
 * и конструктором заявки, и статическими страницами. Этот скрипт переносит
 * данные в готовую разметку, чтобы страницы оставались быстрыми
 * и индексируемыми — без загрузки JSON в браузере.
 *
 * Регионы в HTML:
 *   <!-- @catalog:featured -->   ... <!-- @end:catalog:featured -->   — главная, ключевые услуги
 *   <!-- @catalog:categories --> ... <!-- @end:catalog:categories --> — главная, категории
 *   <!-- @catalog:full -->       ... <!-- @end:catalog:full -->       — страница услуг
 *
 * Запуск: npm run catalog (входит в npm run build)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'services.json'), 'utf8'));

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch]);

const ICONS = {
  camera: '<path d="M4 7h2.5l1.2-2h6.6l1.2 2H18a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2z"/><circle cx="11" cy="12.5" r="3.2"/>',
  mic: '<rect x="8" y="2.5" width="6" height="11" rx="3"/><path d="M5 11.5a6 6 0 0012 0M11 17.5v3"/>',
  car: '<path d="M3 13l1.6-4.6A2 2 0 016.5 7h9a2 2 0 011.9 1.4L19 13v4.5h-3V16H6v1.5H3V13z"/><circle cx="7" cy="13" r="1"/><circle cx="15" cy="13" r="1"/>',
  flower: '<circle cx="11" cy="8" r="2.4"/><path d="M11 10.4V19M11 5.6a2.6 2.6 0 10-2.6 2.6M11 5.6a2.6 2.6 0 112.6 2.6M8.4 8a2.6 2.6 0 102.6 2.6M13.6 8a2.6 2.6 0 11-2.6 2.6"/>',
  plate: '<circle cx="11" cy="11.5" r="7"/><circle cx="11" cy="11.5" r="3.2"/>',
  sparkles: '<path d="M11 3l1.6 4.4L17 9l-4.4 1.6L11 15l-1.6-4.4L5 9l4.4-1.6L11 3z"/><path d="M17 14l.8 2.2L20 17l-2.2.8L17 20l-.8-2.2L14 17l2.2-.8L17 14z"/>',
  clipboard: '<rect x="4.5" y="4" width="13" height="15" rx="2"/><path d="M8.5 4V2.8h5V4M8 10h6M8 13.5h4"/>',
};

const icon = (name) =>
  `<svg class="w-5 h-5" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.sparkles}</svg>`;

const priceLabel = (service) =>
  typeof service.basePrice === 'number'
    ? new Intl.NumberFormat('ru-RU').format(service.basePrice).replace(/\s/g, ' ') + ' ' + (catalog.currencySymbol || '₽')
    : catalog.priceOnRequest;

/* ── Главная: ключевые услуги ── */
function renderFeatured() {
  const featured = [];
  for (const category of catalog.categories) {
    for (const service of category.services) {
      if (service.featured) featured.push({ service, category });
    }
  }

  return featured.slice(0, 6).map(({ service, category }) => `
<article class="card card-hover p-5 flex flex-col">
  <div class="flex items-start justify-between gap-3">
    <span class="grid place-items-center w-10 h-10 rounded-full bg-primary-soft text-primary shrink-0">${icon(category.icon)}</span>
    <span class="chip shrink-0">${esc(priceLabel(service))}</span>
  </div>
  <h3 class="title-md mt-4 break-words">${esc(service.title)}</h3>
  <p class="mt-2 text-sm leading-relaxed text-ink-muted flex-1">${esc(service.description)}</p>
  <a href="/booking/" class="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-dark transition-colors">
    Добавить в заявку
    <svg class="w-4 h-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5l5 5-5 5"/></svg>
  </a>
</article>`).join('\n');
}

/* ── Главная: категории ── */
function renderCategories() {
  return catalog.categories.map((category) => `
<a href="/services/#${esc(category.id)}" class="card card-hover p-4 flex items-start gap-3">
  <span class="grid place-items-center w-9 h-9 rounded-full bg-white border border-line text-primary shrink-0">${icon(category.icon)}</span>
  <span class="min-w-0">
    <span class="block font-heading text-[0.9375rem] font-semibold break-words">${esc(category.title)}</span>
    <span class="block mt-0.5 text-xs text-secondary">${category.services.length} ${pluralServices(category.services.length)}</span>
  </span>
</a>`).join('\n');
}

/* ── Страница услуг: полный каталог ── */
function renderFull() {
  return catalog.categories.map((category) => `
<section id="${esc(category.id)}" aria-labelledby="cat-${esc(category.id)}" class="scroll-mt-24">
  <div class="flex items-start gap-3">
    <span class="grid place-items-center w-11 h-11 rounded-full bg-primary-soft text-primary shrink-0">${icon(category.icon)}</span>
    <div class="min-w-0">
      <h2 id="cat-${esc(category.id)}" class="title-lg break-words">${esc(category.title)}</h2>
      <p class="mt-1.5 text-sm text-ink-muted">${esc(category.summary)}</p>
    </div>
  </div>

  <ul class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
${category.services.map((service) => `    <li class="card card-hover p-5 flex flex-col">
      <div class="flex items-start justify-between gap-3">
        <h3 class="font-heading text-[0.95rem] font-semibold leading-snug break-anywhere min-w-0">${esc(service.title)}</h3>
        <span class="chip shrink-0">${esc(priceLabel(service))}</span>
      </div>
      <p class="mt-2 text-sm leading-relaxed text-ink-muted flex-1">${esc(service.description)}</p>
    </li>`).join('\n')}
  </ul>

  <div class="mt-5">
    <a href="/booking/" class="btn btn-outline btn-sm">Собрать заявку с этими услугами</a>
  </div>
</section>`).join('\n');
}

function pluralServices(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'услуга';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'услуги';
  return 'услуг';
}

const REGIONS = {
  'catalog:featured': renderFeatured,
  'catalog:categories': renderCategories,
  'catalog:full': renderFull,
};

const TARGETS = ['index.html', 'services/index.html'];
let changed = 0;

for (const relative of TARGETS) {
  const file = path.join(ROOT, relative);
  if (!fs.existsSync(file)) continue;

  const original = fs.readFileSync(file, 'utf8');
  let updated = original;

  for (const [name, render] of Object.entries(REGIONS)) {
    const re = new RegExp(`([ \\t]*)<!-- @${name} -->[\\s\\S]*?<!-- @end:${name} -->`, 'g');
    updated = updated.replace(re, (_m, indent) => {
      const body = render()
        .split('\n')
        .map((line) => (line.trim() ? indent + line : ''))
        .join('\n');
      return `${indent}<!-- @${name} -->\n${body}\n${indent}<!-- @end:${name} -->`;
    });
  }

  if (updated !== original) {
    fs.writeFileSync(file, updated);
    changed += 1;
    console.log('обновлено:', relative);
  }
}

console.log(`Каталог перенесён в разметку. Обновлено файлов: ${changed}.`);
