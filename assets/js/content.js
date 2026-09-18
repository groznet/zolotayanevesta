/**
 * Отрисовка контента из data/*.json: портфолио, блог, отзывы.
 * Скрипт подключается только на соответствующих страницах и корректно
 * показывает пустые состояния, если данных ещё нет.
 */

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch]);

async function loadJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function emptyState(title, text, ctaHref, ctaLabel) {
  return `
    <div class="card p-8 sm:p-12 text-center">
      <h2 class="font-heading text-lg font-semibold">${esc(title)}</h2>
      <p class="mt-2 text-sm leading-relaxed text-ink-muted measure mx-auto">${esc(text)}</p>
      ${ctaHref ? `<a href="${esc(ctaHref)}" class="btn btn-primary mt-5">${esc(ctaLabel)}</a>` : ''}
    </div>`;
}

/* ─────────── Портфолио ─────────── */

async function initPortfolio() {
  const grid = document.querySelector('[data-portfolio-grid]');
  if (!grid) return;

  let data;
  try {
    data = await loadJson('/data/portfolio.json');
  } catch (_) {
    grid.innerHTML = emptyState('Не удалось загрузить работы', 'Обновите страницу или свяжитесь с нами напрямую.', '/contact/', 'Контакты');
    return;
  }

  const items = data.items || [];
  if (!items.length) {
    grid.innerHTML = emptyState('Портфолио скоро появится', 'Мы готовим подборку работ. Напишите нам — покажем примеры съёмок лично.', '/contact/', 'Запросить примеры');
    return;
  }

  const filters = document.querySelector('[data-portfolio-filters]');
  const categories = [
    { id: 'all', label: 'Все работы' },
    { id: 'photo', label: 'Фото' },
    { id: 'video', label: 'Видео' },
    { id: 'print', label: 'Печать' },
  ].filter((c) => c.id === 'all' || items.some((item) => item.category === c.id));

  if (filters && categories.length > 2) {
    filters.innerHTML = categories.map((category, index) => `
      <button type="button" data-filter="${esc(category.id)}"
              class="btn btn-sm ${index === 0 ? 'btn-primary' : 'btn-outline'}"
              aria-pressed="${index === 0}">${esc(category.label)}</button>`).join('');
  }

  const cardMarkup = (item) => {
    const ratio = item.orientation === 'portrait' ? '3 / 4' : '3 / 2';
    return `
      <figure class="mb-4 break-inside-avoid" data-item-category="${esc(item.category)}">
        <div class="media rounded-xl" style="aspect-ratio:${ratio}">
          <img src="${esc(item.image)}" alt="${esc(item.alt)}" loading="lazy" decoding="async" width="1200" height="800">
        </div>
        <figcaption class="mt-2.5 flex items-baseline justify-between gap-3">
          <span class="text-sm font-medium break-words">${esc(item.title)}</span>
          <span class="text-xs text-secondary shrink-0">${esc(item.service)}</span>
        </figcaption>
      </figure>`;
  };

  grid.innerHTML = items.map(cardMarkup).join('');

  filters?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    const value = button.dataset.filter;

    filters.querySelectorAll('[data-filter]').forEach((btn) => {
      const active = btn === button;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('btn-primary', active);
      btn.classList.toggle('btn-outline', !active);
    });

    let visible = 0;
    grid.querySelectorAll('[data-item-category]').forEach((figure) => {
      const show = value === 'all' || figure.dataset.itemCategory === value;
      figure.hidden = !show;
      if (show) visible += 1;
    });

    const status = document.querySelector('[data-portfolio-status]');
    if (status) status.textContent = `Показано работ: ${visible}`;
  });
}

/* ─────────── Блог ─────────── */

async function initBlog() {
  const list = document.querySelector('[data-blog-list]');
  if (!list) return;

  let data;
  try {
    data = await loadJson('/data/blog.json');
  } catch (_) {
    list.innerHTML = emptyState('Не удалось загрузить статьи', 'Обновите страницу позже.', '/contact/', 'Контакты');
    return;
  }

  const posts = (data.posts || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!posts.length) {
    list.innerHTML = emptyState(
      'Первые материалы готовятся',
      'Здесь будут советы по подготовке к свадьбе и новости студии. А пока — вопросы можно задать напрямую, мы всегда на связи.',
      '/faq/',
      'Смотреть частые вопросы'
    );
    return;
  }

  list.innerHTML = posts.map((post) => `
    <article class="card card-hover p-5">
      <div class="flex items-center gap-2 text-xs text-secondary">
        <time datetime="${esc(post.date)}">${esc(formatDate(post.date))}</time>
        ${post.readingTime ? `<span aria-hidden="true">·</span><span>${esc(post.readingTime)}</span>` : ''}
      </div>
      <h2 class="title-md mt-2 break-words">
        <a href="${esc(post.url || '#')}" class="hover:text-primary transition-colors">${esc(post.title)}</a>
      </h2>
      <p class="mt-2 text-sm leading-relaxed text-ink-muted">${esc(post.excerpt || '')}</p>
    </article>`).join('');
}

/* ─────────── Отзывы ─────────── */

async function initTestimonials() {
  const list = document.querySelector('[data-testimonials-list]');
  if (!list) return;

  let data;
  try {
    data = await loadJson('/data/testimonials.json');
  } catch (_) {
    list.innerHTML = emptyState('Не удалось загрузить отзывы', 'Обновите страницу позже.', '/contact/', 'Контакты');
    return;
  }

  const items = data.items || [];
  if (!items.length) {
    list.innerHTML = emptyState(
      'Здесь будут отзывы наших пар',
      'Мы публикуем только реальные отзывы клиентов. Если вы работали с нами — поделитесь впечатлениями, нам это важно.',
      'https://wa.me/79286993391',
      'Оставить отзыв'
    );
    return;
  }

  list.innerHTML = items.map((item) => `
    <figure class="card p-5">
      <blockquote class="text-[0.9375rem] leading-relaxed text-ink-muted">${esc(item.text)}</blockquote>
      <figcaption class="mt-4 pt-4 border-t border-line flex items-baseline justify-between gap-3">
        <span class="text-sm font-semibold break-words">${esc(item.name)}</span>
        <span class="text-xs text-secondary shrink-0">${esc(item.event || '')}</span>
      </figcaption>
    </figure>`).join('');
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

function init() {
  initPortfolio();
  initBlog();
  initTestimonials();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
