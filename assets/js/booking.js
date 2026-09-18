/**
 * Пошаговый конструктор заявки.
 *
 * Данные об услугах — data/services.json (единственный источник правды).
 * Расчёт стоимости — assets/js/pricing.js.
 * Здесь только сценарий и интерфейс.
 */
import {
  buildLineItems,
  calculateTotals,
  formatTotalLabel,
  formatPrice,
  defaultOptionValue,
  pluralServices,
} from './pricing.js';

const STORAGE_KEY = 'zn-booking-draft-v1';
const PHONE = '+79286993391';
const EMAIL = 'info@zolotayanevesta.ru';

const STEPS = [
  { id: 'event', title: 'О событии', short: 'Событие' },
  { id: 'media', title: 'Фото и видео', short: 'Фото и видео' },
  { id: 'extra', title: 'Дополнительно', short: 'Доп. услуги' },
  { id: 'review', title: 'Проверка', short: 'Проверка' },
  { id: 'contact', title: 'Контакты', short: 'Контакты' },
];

const CHANNELS = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'call', label: 'Телефонный звонок' },
  { id: 'telegram', label: 'Telegram' },
];

const ICONS = {
  check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5"/></svg>',
  dot: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="8" r="4"/></svg>',
};

let catalog = null;
let root = null;

const state = {
  step: 0,
  event: { type: '', date: '', region: '', guests: '' },
  selection: {},
  contact: { name: '', phone: '', email: '', channel: 'whatsapp', comment: '', consent: false },
  submitted: false,
};

const ui = {
  openCategories: new Set(),
  visited: new Set([0]),
  errors: {},
  sheetOpen: false,
};

/* ══════════════════════ вспомогательное ══════════════════════ */

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch]);

const el = (selector, scope = root) => scope?.querySelector(selector);
const els = (selector, scope = root) => Array.from(scope?.querySelectorAll(selector) || []);

function findService(serviceId) {
  for (const category of catalog.categories) {
    const service = category.services.find((s) => s.id === serviceId);
    if (service) return { service, category };
  }
  return null;
}

function labelFor(list, id) {
  return list.find((item) => item.id === id)?.label || '';
}

function announce(message) {
  const live = el('[data-live]');
  if (live) live.textContent = message;
}

/* ══════════════════════ сохранение черновика ══════════════════════ */

function saveDraft() {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ event: state.event, selection: state.selection, contact: state.contact, step: state.step })
    );
  } catch (_) { /* приватный режим — просто не сохраняем */ }
}

function loadDraft() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.event) Object.assign(state.event, data.event);
    if (data.contact) Object.assign(state.contact, data.contact);
    if (data.selection && typeof data.selection === 'object') {
      // переносим только услуги, которые есть в актуальном каталоге
      for (const [serviceId, value] of Object.entries(data.selection)) {
        if (findService(serviceId)) state.selection[serviceId] = value;
      }
    }
    if (typeof data.step === 'number' && data.step >= 0 && data.step < STEPS.length) {
      state.step = data.step;
      for (let i = 0; i <= data.step; i += 1) ui.visited.add(i);
    }
  } catch (_) { /* повреждённый черновик игнорируем */ }
}

function clearDraft() {
  try { window.localStorage.removeItem(STORAGE_KEY); } catch (_) { /* no-op */ }
}

/* ══════════════════════ выбор услуг ══════════════════════ */

function selectService(serviceId) {
  const found = findService(serviceId);
  if (!found) return;
  const options = {};
  for (const option of found.service.options || []) {
    options[option.id] = defaultOptionValue(option);
  }
  state.selection[serviceId] = { options };
}

function deselectService(serviceId) {
  delete state.selection[serviceId];
}

function isSelected(serviceId) {
  return Object.prototype.hasOwnProperty.call(state.selection, serviceId);
}

function selectedCountIn(category) {
  return category.services.filter((s) => isSelected(s.id)).length;
}

/* ══════════════════════ разметка: карточка услуги ══════════════════════ */

function optionsMarkup(service) {
  if (!service.options?.length) return '';
  const chosen = state.selection[service.id]?.options || {};

  const groups = service.options.map((option) => {
    let control = '';

    if (option.type === 'checkbox' || option.type === 'radio') {
      const isRadio = option.type === 'radio';
      const name = `opt-${service.id}-${option.id}`;
      const items = option.choices.map((choice) => {
        const checked = isRadio
          ? chosen[option.id] === choice.id
          : Array.isArray(chosen[option.id]) && chosen[option.id].includes(choice.id);
        return `
          <label class="choice choice-pill${isRadio ? ' choice-radio' : ''}">
            <input type="${isRadio ? 'radio' : 'checkbox'}" name="${esc(name)}"
                   data-option-input data-service="${esc(service.id)}" data-option="${esc(option.id)}"
                   data-choice="${esc(choice.id)}" data-kind="${esc(option.type)}"${checked ? ' checked' : ''}>
            <span class="choice-body">
              <span class="choice-check">${isRadio ? ICONS.dot : ICONS.check}</span>
              <span>${esc(choice.label)}</span>
            </span>
          </label>`;
      }).join('');
      control = `<div class="flex flex-wrap gap-2">${items}</div>`;
    }

    if (option.type === 'counter') {
      const value = Number(chosen[option.id]) || option.min || 1;
      const min = option.min ?? 1;
      const max = option.max ?? 99;
      control = `
        <div class="counter" data-counter data-service="${esc(service.id)}" data-option="${esc(option.id)}"
             data-min="${min}" data-max="${max}">
          <button type="button" data-counter-step="-1" aria-label="Уменьшить: ${esc(option.label)}"${value <= min ? ' disabled' : ''}>
            <svg class="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3.5 8h9"/></svg>
          </button>
          <output data-counter-value aria-live="polite">${value}</output>
          <button type="button" data-counter-step="1" aria-label="Увеличить: ${esc(option.label)}"${value >= max ? ' disabled' : ''}>
            <svg class="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9"/></svg>
          </button>
        </div>`;
    }

    return `
      <fieldset class="border-0 p-0 m-0">
        <legend class="text-xs font-semibold uppercase tracking-wider text-secondary mb-2">${esc(option.label)}</legend>
        ${control}
        ${option.hint ? `<p class="hint">${esc(option.hint)}</p>` : ''}
      </fieldset>`;
  }).join('');

  return `<div class="mt-3 ml-3 pl-4 border-l-2 border-primary/25 grid gap-4">${groups}</div>`;
}

function serviceCardMarkup(service) {
  const selected = isSelected(service.id);
  const priceLabel = typeof service.basePrice === 'number'
    ? formatPrice(service.basePrice, catalog.currencySymbol)
    : catalog.priceOnRequest;

  return `
    <div data-service-wrap="${esc(service.id)}">
      <label class="choice">
        <input type="checkbox" data-service-toggle value="${esc(service.id)}"${selected ? ' checked' : ''}>
        <span class="choice-body">
          <span class="choice-check">${ICONS.check}</span>
          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 min-w-0">
              <span class="font-heading text-[0.95rem] font-semibold leading-snug break-anywhere min-w-0">${esc(service.title)}</span>
              <span class="chip ${typeof service.basePrice === 'number' ? 'chip-accent' : ''} shrink-0">${esc(priceLabel)}</span>
            </span>
            <span class="mt-1 block text-[0.8125rem] leading-relaxed text-ink-muted">${esc(service.description)}</span>
            <span class="mt-2 text-xs font-semibold text-primary choice-state">
              ${ICONS.check.replace('<svg', '<svg class="w-3 h-3"')} Выбрано
            </span>
            <span class="mt-2 text-xs font-medium text-secondary choice-state-idle">Нажмите, чтобы добавить</span>
          </span>
        </span>
      </label>
      <div data-options-for="${esc(service.id)}"${selected ? '' : ' hidden'}>${selected ? optionsMarkup(service) : ''}</div>
    </div>`;
}

/* ══════════════════════ шаги ══════════════════════ */

function renderStepper() {
  const current = state.step;
  const desktop = STEPS.map((step, index) => {
    const stateName = index === current ? 'current' : (ui.visited.has(index) && index < current ? 'done' : 'todo');
    const clickable = ui.visited.has(index) && index !== current;
    const Tag = clickable ? 'button' : 'div';
    const attrs = clickable ? ` type="button" data-goto-step="${index}"` : '';
    return `
      <li class="step-item" data-state="${stateName}">
        <${Tag}${attrs} class="flex items-center gap-2.5 w-full text-left ${clickable ? 'cursor-pointer group' : ''}"${index === current ? ' aria-current="step"' : ''}>
          <span class="step-dot">${stateName === 'done' ? ICONS.check.replace('<svg', '<svg class="w-3.5 h-3.5"') : index + 1}</span>
          <span class="hidden md:block">
            <span class="step-label block text-[0.8125rem] leading-tight text-secondary ${clickable ? 'group-hover:text-primary' : ''} whitespace-nowrap">${esc(step.short)}</span>
          </span>
        </${Tag}>
      </li>`;
  }).join('<li aria-hidden="true" class="hidden md:block w-5 h-px bg-line shrink-0 self-center"></li>');

  return `
    <nav aria-label="Этапы заявки" class="mb-6">
      <ol class="hidden sm:flex flex-wrap items-center gap-x-3 gap-y-2">${desktop}</ol>
      <div class="sm:hidden">
        <div class="flex items-baseline justify-between gap-3">
          <p class="text-sm font-semibold">Шаг ${current + 1} из ${STEPS.length} — ${esc(STEPS[current].title)}</p>
          <p class="text-xs text-secondary shrink-0">${Math.round(((current + 1) / STEPS.length) * 100)}%</p>
        </div>
        <div class="mt-2 h-1 rounded-full bg-line overflow-hidden">
          <div class="h-full bg-primary transition-all duration-300" style="width:${((current + 1) / STEPS.length) * 100}%"></div>
        </div>
      </div>
    </nav>`;
}

function errorMarkup(field) {
  return ui.errors[field] ? `<p class="error-text" data-error-for="${field}">${esc(ui.errors[field])}</p>` : '';
}

function stepEvent() {
  const { eventTypes, regions, guestRanges } = catalog.meta;
  const today = new Date().toISOString().slice(0, 10);

  const types = eventTypes.map((type) => `
    <label class="choice">
      <input type="radio" name="event-type" data-event-field="type" value="${esc(type.id)}"${state.event.type === type.id ? ' checked' : ''}>
      <span class="choice-body choice-radio-body items-center">
        <span class="choice-check rounded-full">${ICONS.dot}</span>
        <span class="text-[0.9375rem] font-medium break-words">${esc(type.label)}</span>
      </span>
    </label>`).join('');

  const regionOptions = regions.map((region) =>
    `<option value="${esc(region.id)}"${state.event.region === region.id ? ' selected' : ''}>${esc(region.label)}</option>`).join('');

  const guestOptions = guestRanges.map((range) =>
    `<option value="${esc(range.id)}"${state.event.guests === range.id ? ' selected' : ''}>${esc(range.label)}</option>`).join('');

  return `
    <h2 class="title-lg" tabindex="-1" data-step-heading>О событии</h2>
    <p class="mt-2 lede">Несколько вопросов, чтобы предложить подходящий состав услуг.</p>

    <fieldset class="mt-7 border-0 p-0 m-0">
      <legend class="label mb-3">Формат события <span class="text-accent" aria-hidden="true">*</span></legend>
      <div class="grid gap-2.5 sm:grid-cols-2 choice-radio">${types}</div>
      ${errorMarkup('type')}
    </fieldset>

    <div class="mt-7 grid gap-6 sm:grid-cols-2">
      <div class="field">
        <label class="label" for="event-date">Дата события</label>
        <input class="input" type="date" id="event-date" data-event-field="date" min="${today}" value="${esc(state.event.date)}">
        <p class="hint">Если дата ещё не определена — оставьте поле пустым.</p>
      </div>
      <div class="field">
        <label class="label" for="event-region">Где проходит событие <span class="text-accent" aria-hidden="true">*</span></label>
        <select class="select" id="event-region" data-event-field="region"${ui.errors.region ? ' aria-invalid="true"' : ''}>
          <option value="">Выберите регион</option>
          ${regionOptions}
        </select>
        ${errorMarkup('region')}
      </div>
      <div class="field sm:col-span-2 sm:max-w-xs">
        <label class="label" for="event-guests">Примерное число гостей</label>
        <select class="select" id="event-guests" data-event-field="guests">
          <option value="">Не указывать</option>
          ${guestOptions}
        </select>
      </div>
    </div>`;
}

function stepMedia() {
  const category = catalog.categories.find((c) => c.primary) || catalog.categories[0];
  const cards = category.services.map(serviceCardMarkup).join('');

  return `
    <h2 class="title-lg" tabindex="-1" data-step-heading>Фото и видео</h2>
    <p class="mt-2 lede">${esc(category.summary)} Выберите нужные услуги — настройки появятся сразу под выбранной позицией.</p>
    <div class="mt-6 grid gap-3 lg:grid-cols-2 lg:items-start">${cards}</div>
    <p class="mt-6 text-sm text-secondary">Ничего не подходит? Этот шаг можно пропустить и перейти к дополнительным услугам.</p>`;
}

function stepExtra() {
  const categories = catalog.categories.filter((c) => !c.primary);

  const blocks = categories.map((category) => {
    const count = selectedCountIn(category);
    const open = ui.openCategories.has(category.id) || count > 0;
    const cards = category.services.map(serviceCardMarkup).join('');
    return `
      <details class="card overflow-hidden group" data-category="${esc(category.id)}"${open ? ' open' : ''}>
        <summary class="flex items-center justify-between gap-3 px-4 py-4 cursor-pointer list-none select-none hover:bg-surface transition-colors min-h-14">
          <span class="flex items-center gap-3 min-w-0">
            <span class="font-heading text-[0.95rem] font-semibold truncate">${esc(category.title)}</span>
            ${count ? `<span class="chip chip-accent shrink-0">${count}</span>` : ''}
          </span>
          <svg class="w-5 h-5 text-secondary shrink-0 transition-transform duration-200 group-open:rotate-180" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.19l3.71-3.96a.75.75 0 111.08 1.04l-4.25 4.53a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg>
        </summary>
        <div class="px-4 pb-4 pt-1 border-t border-line">
          <p class="text-sm text-ink-muted mb-3">${esc(category.summary)}</p>
          <div class="grid gap-3 lg:grid-cols-2 lg:items-start">${cards}</div>
        </div>
      </details>`;
  }).join('');

  return `
    <h2 class="title-lg" tabindex="-1" data-step-heading>Дополнительные услуги</h2>
    <p class="mt-2 lede">Добавьте то, что нужно вашему дню. Разделы раскрываются по одному — ничего лишнего на экране.</p>
    <div class="mt-6 grid gap-3">${blocks}</div>
    ${errorMarkup('services')}`;
}

function stepReview() {
  const items = buildLineItems(catalog, state.selection);
  const totals = calculateTotals(catalog, state.selection);

  const eventRows = [
    ['Формат', labelFor(catalog.meta.eventTypes, state.event.type)],
    ['Дата', state.event.date ? formatDate(state.event.date) : 'Не определена'],
    ['Регион', labelFor(catalog.meta.regions, state.event.region)],
    ['Гостей', labelFor(catalog.meta.guestRanges, state.event.guests) || 'Не указано'],
  ].map(([term, value]) => `
      <div class="flex items-baseline justify-between gap-4 py-2 border-b border-line last:border-0">
        <dt class="text-sm text-secondary shrink-0">${esc(term)}</dt>
        <dd class="text-sm font-medium text-right break-words">${esc(value || '—')}</dd>
      </div>`).join('');

  const grouped = new Map();
  for (const item of items) {
    if (!grouped.has(item.categoryTitle)) grouped.set(item.categoryTitle, []);
    grouped.get(item.categoryTitle).push(item);
  }

  const serviceBlocks = grouped.size
    ? Array.from(grouped.entries()).map(([categoryTitle, list]) => `
        <div>
          <h4 class="text-xs font-semibold uppercase tracking-wider text-secondary mb-2">${esc(categoryTitle)}</h4>
          <ul class="grid gap-2">
            ${list.map((item) => `
              <li class="card p-3.5 flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="font-medium text-[0.9375rem] break-words">${esc(item.title)}</p>
                  ${item.details.length ? `<ul class="mt-1 text-[0.8125rem] text-ink-muted grid gap-0.5">${
                    item.details.map((d) => `<li class="break-words">• ${esc(d.label)}</li>`).join('')
                  }</ul>` : ''}
                  <p class="mt-1.5 text-[0.8125rem] font-semibold ${item.price === null ? 'text-secondary' : 'text-primary'}">${
                    item.price === null ? esc(catalog.priceOnRequest) : esc(formatPrice(item.price, catalog.currencySymbol))
                  }</p>
                </div>
                <button type="button" data-remove-service="${esc(item.id)}"
                        class="btn btn-ghost btn-sm shrink-0 !px-2" aria-label="Убрать услугу: ${esc(item.title)}">
                  <svg class="w-4 h-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l8 8M14 6l-8 8"/></svg>
                </button>
              </li>`).join('')}
          </ul>
        </div>`).join('')
    : `<div class="card p-6 text-center">
         <p class="text-sm text-ink-muted">Услуги пока не выбраны.</p>
         <button type="button" data-goto-step="1" class="btn btn-outline btn-sm mt-3">Выбрать услуги</button>
       </div>`;

  return `
    <h2 class="title-lg" tabindex="-1" data-step-heading>Проверьте заявку</h2>
    <p class="mt-2 lede">Всё можно изменить — нажмите «Изменить» в нужном блоке.</p>

    <section class="mt-6 card p-5" aria-labelledby="review-event">
      <div class="flex items-center justify-between gap-3 mb-1">
        <h3 id="review-event" class="font-heading text-base font-semibold">Событие</h3>
        <button type="button" data-goto-step="0" class="btn btn-ghost btn-sm">Изменить</button>
      </div>
      <dl>${eventRows}</dl>
    </section>

    <section class="mt-4 card p-5" aria-labelledby="review-services">
      <div class="flex items-center justify-between gap-3 mb-4">
        <h3 id="review-services" class="font-heading text-base font-semibold">
          Услуги ${totals.count ? `<span class="text-secondary font-body font-normal text-sm">— ${totals.count} ${pluralServices(totals.count)}</span>` : ''}
        </h3>
        <button type="button" data-goto-step="1" class="btn btn-ghost btn-sm">Изменить</button>
      </div>
      <div class="grid gap-5">${serviceBlocks}</div>
    </section>

    <section class="mt-4 rounded-2xl bg-primary-soft border border-primary/20 p-5" aria-label="Предварительный итог">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <p class="font-heading text-base font-semibold">Предварительный итог</p>
        <p class="font-heading text-lg font-semibold text-primary break-words">${esc(formatTotalLabel(catalog, state.selection))}</p>
      </div>
      <p class="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">${esc(catalog.pricingNote)}</p>
    </section>
    ${errorMarkup('services')}`;
}

function stepContact() {
  const channels = CHANNELS.map((channel) => `
    <label class="choice choice-pill choice-radio">
      <input type="radio" name="contact-channel" data-contact-field="channel" value="${esc(channel.id)}"${state.contact.channel === channel.id ? ' checked' : ''}>
      <span class="choice-body">
        <span class="choice-check">${ICONS.dot}</span>
        <span>${esc(channel.label)}</span>
      </span>
    </label>`).join('');

  return `
    <h2 class="title-lg" tabindex="-1" data-step-heading>Контакты</h2>
    <p class="mt-2 lede">Менеджер свяжется с вами, подтвердит свободную дату и итоговую стоимость.</p>

    <div class="mt-7 grid gap-6 sm:grid-cols-2">
      <div class="field">
        <label class="label" for="contact-name">Ваше имя <span class="text-accent" aria-hidden="true">*</span></label>
        <input class="input" type="text" id="contact-name" name="name" autocomplete="name" data-contact-field="name"
               value="${esc(state.contact.name)}"${ui.errors.name ? ' aria-invalid="true" aria-describedby="err-name"' : ''}>
        ${ui.errors.name ? `<p class="error-text" id="err-name">${esc(ui.errors.name)}</p>` : ''}
      </div>
      <div class="field">
        <label class="label" for="contact-phone">Телефон <span class="text-accent" aria-hidden="true">*</span></label>
        <input class="input" type="tel" id="contact-phone" name="phone" autocomplete="tel" inputmode="tel"
               placeholder="+7 928 000-00-00" data-contact-field="phone"
               value="${esc(state.contact.phone)}"${ui.errors.phone ? ' aria-invalid="true" aria-describedby="err-phone"' : ''}>
        ${ui.errors.phone ? `<p class="error-text" id="err-phone">${esc(ui.errors.phone)}</p>` : ''}
      </div>
      <div class="field sm:col-span-2">
        <label class="label" for="contact-email">Email <span class="font-normal text-secondary">— не обязательно</span></label>
        <input class="input" type="email" id="contact-email" name="email" autocomplete="email" data-contact-field="email"
               value="${esc(state.contact.email)}"${ui.errors.email ? ' aria-invalid="true" aria-describedby="err-email"' : ''}>
        ${ui.errors.email ? `<p class="error-text" id="err-email">${esc(ui.errors.email)}</p>` : ''}
      </div>
    </div>

    <fieldset class="mt-7 border-0 p-0 m-0">
      <legend class="label mb-3">Удобный способ связи</legend>
      <div class="flex flex-wrap gap-2">${channels}</div>
    </fieldset>

    <div class="field mt-7">
      <label class="label" for="contact-comment">Комментарий <span class="font-normal text-secondary">— не обязательно</span></label>
      <textarea class="textarea" id="contact-comment" rows="3" data-contact-field="comment"
                placeholder="Расскажите о пожеланиях, площадке, тайминге">${esc(state.contact.comment)}</textarea>
    </div>

    <div class="mt-6">
      <label class="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" class="mt-1 w-5 h-5 accent-primary shrink-0" data-contact-field="consent"${state.contact.consent ? ' checked' : ''}
               ${ui.errors.consent ? 'aria-invalid="true" aria-describedby="err-consent"' : ''}>
        <span class="text-[0.8125rem] leading-relaxed text-ink-muted">
          Я согласен(а) на обработку персональных данных и принимаю
          <a href="/privacy/" class="link">политику конфиденциальности</a>.
        </span>
      </label>
      ${ui.errors.consent ? `<p class="error-text" id="err-consent">${esc(ui.errors.consent)}</p>` : ''}
    </div>`;
}

function stepDone() {
  const text = buildRequestText();
  const encoded = encodeURIComponent(text);
  return `
    <div class="card p-6 sm:p-8 text-center">
      <span class="mx-auto grid place-items-center w-14 h-14 rounded-full bg-primary-soft text-primary">
        <svg class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>
      </span>
      <h2 class="title-lg mt-5" tabindex="-1" data-step-heading>Заявка готова</h2>
      <p class="mt-3 lede measure mx-auto">
        Осталось отправить её удобным способом. Мы ответим и подтвердим стоимость и свободную дату.
      </p>

      <div class="mt-6 grid gap-2.5 sm:grid-cols-2 max-w-md mx-auto">
        <a href="https://wa.me/${PHONE.replace('+', '')}?text=${encoded}" target="_blank" rel="noopener" class="btn btn-primary btn-block">
          Отправить в WhatsApp
        </a>
        <a href="mailto:${EMAIL}?subject=${encodeURIComponent('Заявка с сайта — Золотая Невеста')}&body=${encoded}" class="btn btn-outline btn-block">
          Отправить на email
        </a>
        <a href="https://t.me/zolotayanevesta" target="_blank" rel="noopener" class="btn btn-outline btn-block">
          Написать в Telegram
        </a>
        <button type="button" data-copy-request class="btn btn-outline btn-block">
          Скопировать текст заявки
        </button>
      </div>
      <p class="mt-3 text-xs text-secondary">Для Telegram текст заявки удобно скопировать и вставить в чат.</p>

      <details class="mt-7 text-left">
        <summary class="cursor-pointer text-sm font-semibold text-primary min-h-11 flex items-center">Показать текст заявки</summary>
        <pre class="mt-3 p-4 rounded-xl bg-surface border border-line text-[0.8125rem] leading-relaxed whitespace-pre-wrap break-words font-body text-ink-muted" data-request-text>${esc(text)}</pre>
      </details>

      <div class="mt-7 pt-6 border-t border-line flex flex-col sm:flex-row gap-2 sm:justify-center">
        <button type="button" data-restart class="btn btn-ghost btn-sm">Составить новую заявку</button>
        <a href="/" class="btn btn-ghost btn-sm">На главную</a>
      </div>
    </div>`;
}

/* ══════════════════════ итоговая панель ══════════════════════ */

function summaryMarkup({ compact = false } = {}) {
  const items = buildLineItems(catalog, state.selection);
  const totals = calculateTotals(catalog, state.selection);
  const totalLabel = formatTotalLabel(catalog, state.selection);

  const eventLine = [
    labelFor(catalog.meta.eventTypes, state.event.type),
    state.event.date ? formatDate(state.event.date) : '',
    labelFor(catalog.meta.regions, state.event.region),
  ].filter(Boolean).join(' · ');

  const list = items.length
    ? `<ul class="grid gap-2.5">${items.map((item) => `
        <li class="flex items-start justify-between gap-2.5">
          <div class="min-w-0">
            <p class="text-[0.875rem] font-medium leading-snug break-words">${esc(item.title)}</p>
            ${item.details.length ? `<p class="text-xs text-secondary leading-relaxed break-words">${esc(item.details.map((d) => d.label).join(', '))}</p>` : ''}
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <span class="text-xs font-semibold ${item.price === null ? 'text-secondary' : 'text-primary'} whitespace-nowrap">${
              item.price === null ? 'по запросу' : esc(formatPrice(item.price, catalog.currencySymbol))
            }</span>
            <button type="button" data-remove-service="${esc(item.id)}" class="grid place-items-center w-7 h-7 rounded-md text-secondary hover:text-primary hover:bg-surface transition-colors" aria-label="Убрать услугу: ${esc(item.title)}">
              <svg class="w-3.5 h-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l8 8M14 6l-8 8"/></svg>
            </button>
          </div>
        </li>`).join('')}</ul>`
    : `<p class="text-sm text-secondary">Пока ничего не выбрано. Отметьте нужные услуги — они появятся здесь.</p>`;

  return `
    <div class="${compact ? '' : 'card'} p-5">
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-heading text-base font-semibold">Ваша заявка</h2>
        ${totals.count ? `<span class="chip">${totals.count} ${pluralServices(totals.count)}</span>` : ''}
      </div>
      ${eventLine ? `<p class="mt-1.5 text-xs text-secondary break-words">${esc(eventLine)}</p>` : ''}
      <div class="mt-4 pt-4 border-t border-line">${list}</div>
      <div class="mt-4 pt-4 border-t border-line">
        <div class="flex items-baseline justify-between gap-3">
          <span class="text-sm text-ink-muted">Предварительно</span>
          <span class="font-heading text-base font-semibold text-primary text-right break-words">${esc(totalLabel)}</span>
        </div>
        <p class="mt-2 text-[0.75rem] leading-relaxed text-secondary">${esc(catalog.pricingNote)}</p>
      </div>
    </div>`;
}

function mobileBarMarkup() {
  const totals = calculateTotals(catalog, state.selection);
  const totalLabel = formatTotalLabel(catalog, state.selection);
  if (state.submitted) return '';
  return `
    <div class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-line">
      <div class="container-page py-2.5 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[0.6875rem] uppercase tracking-wider text-secondary">${totals.count} ${pluralServices(totals.count)}</p>
          <p class="text-[0.875rem] font-heading font-semibold text-primary truncate">${esc(totalLabel)}</p>
        </div>
        <button type="button" data-open-sheet class="btn btn-outline btn-sm shrink-0" aria-haspopup="dialog">
          Заявка
        </button>
      </div>
    </div>`;
}

/* ══════════════════════ текст заявки ══════════════════════ */

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: 'long', year: 'numeric' });
}

function buildRequestText() {
  const items = buildLineItems(catalog, state.selection);
  const lines = ['Заявка с сайта zolotayanevesta.ru', ''];

  lines.push('СОБЫТИЕ');
  lines.push(`Формат: ${labelFor(catalog.meta.eventTypes, state.event.type) || 'не указан'}`);
  lines.push(`Дата: ${state.event.date ? formatDate(state.event.date) : 'не определена'}`);
  lines.push(`Регион: ${labelFor(catalog.meta.regions, state.event.region) || 'не указан'}`);
  const guests = labelFor(catalog.meta.guestRanges, state.event.guests);
  if (guests) lines.push(`Гостей: ${guests}`);

  lines.push('', 'УСЛУГИ');
  if (items.length) {
    items.forEach((item, index) => {
      const price = item.price === null ? catalog.priceOnRequest : formatPrice(item.price, catalog.currencySymbol);
      lines.push(`${index + 1}. ${item.title} — ${price}`.replace(/ /g, ' '));
      item.details.forEach((detail) => lines.push(`   - ${detail.label}`));
    });
  } else {
    lines.push('Не выбраны');
  }

  lines.push('', `ПРЕДВАРИТЕЛЬНО: ${formatTotalLabel(catalog, state.selection).replace(/ /g, ' ')}`);

  lines.push('', 'КОНТАКТЫ');
  lines.push(`Имя: ${state.contact.name}`);
  lines.push(`Телефон: ${state.contact.phone}`);
  if (state.contact.email) lines.push(`Email: ${state.contact.email}`);
  lines.push(`Способ связи: ${labelFor(CHANNELS, state.contact.channel)}`);
  if (state.contact.comment) lines.push(`Комментарий: ${state.contact.comment}`);

  return lines.join('\n');
}

/* ══════════════════════ валидация ══════════════════════ */

function validateStep(index) {
  ui.errors = {};

  if (index === 0) {
    if (!state.event.type) ui.errors.type = 'Выберите формат события.';
    if (!state.event.region) ui.errors.region = 'Укажите регион проведения.';
  }

  if (index === 2 || index === 3) {
    if (Object.keys(state.selection).length === 0) {
      ui.errors.services = 'Выберите хотя бы одну услугу, чтобы продолжить.';
    }
  }

  if (index === 4) {
    if (state.contact.name.trim().length < 2) ui.errors.name = 'Укажите имя.';
    const digits = state.contact.phone.replace(/\D/g, '');
    if (digits.length < 10) ui.errors.phone = 'Укажите телефон в формате +7 928 000-00-00.';
    if (state.contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(state.contact.email)) {
      ui.errors.email = 'Проверьте адрес электронной почты.';
    }
    if (!state.contact.consent) ui.errors.consent = 'Нужно согласие на обработку данных.';
  }

  return Object.keys(ui.errors).length === 0;
}

/* ══════════════════════ отрисовка ══════════════════════ */

function stepContent() {
  if (state.submitted) return stepDone();
  switch (STEPS[state.step].id) {
    case 'event': return stepEvent();
    case 'media': return stepMedia();
    case 'extra': return stepExtra();
    case 'review': return stepReview();
    case 'contact': return stepContact();
    default: return '';
  }
}

function navMarkup() {
  if (state.submitted) return '';
  const isFirst = state.step === 0;
  const isLast = state.step === STEPS.length - 1;
  return `
    <div class="mt-8 pt-6 border-t border-line flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
      <button type="button" data-prev class="btn btn-ghost sm:w-auto"${isFirst ? ' disabled' : ''}>
        <svg class="w-4 h-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15l-5-5 5-5"/></svg>
        Назад
      </button>
      <button type="button" data-next class="btn btn-primary sm:w-auto">
        ${isLast ? 'Отправить заявку' : 'Далее'}
        ${isLast ? '' : '<svg class="w-4 h-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5l5 5-5 5"/></svg>'}
      </button>
    </div>`;
}

function render({ focusHeading = false } = {}) {
  el('[data-stepper]').innerHTML = state.submitted ? '' : renderStepper();
  el('[data-step-region]').innerHTML = stepContent() + navMarkup();
  el('[data-summary-desktop]').innerHTML = state.submitted ? '' : summaryMarkup();
  el('[data-mobile-bar]').innerHTML = mobileBarMarkup();
  root.classList.toggle('pb-24', !state.submitted);
  root.classList.toggle('lg:pb-0', !state.submitted);

  if (focusHeading) {
    const heading = el('[data-step-heading]');
    heading?.focus({ preventScroll: true });
    const header = document.querySelector('[data-site-header]');
    const top = root.getBoundingClientRect().top + window.scrollY - (header?.offsetHeight || 0) - 16;
    window.scrollTo({ top: Math.max(top, 0), behavior: 'smooth' });
  }
  saveDraft();
}

/** Обновляет только итоговые панели — без перерисовки шага (сохраняет фокус). */
function refreshSummaries() {
  el('[data-summary-desktop]').innerHTML = state.submitted ? '' : summaryMarkup();
  el('[data-mobile-bar]').innerHTML = mobileBarMarkup();
  const sheetBody = el('[data-sheet-body]');
  if (sheetBody) sheetBody.innerHTML = summaryMarkup({ compact: true });
  saveDraft();
}

/** Обновляет счётчик выбранного в заголовке категории. */
function refreshCategoryBadge(categoryId) {
  const category = catalog.categories.find((c) => c.id === categoryId);
  const details = el(`[data-category="${categoryId}"]`);
  if (!category || !details) return;
  const count = selectedCountIn(category);
  const holder = details.querySelector('summary > span');
  const chip = holder.querySelector('.chip');
  if (count && chip) chip.textContent = String(count);
  else if (count) holder.insertAdjacentHTML('beforeend', `<span class="chip chip-accent shrink-0">${count}</span>`);
  else chip?.remove();
}

/* ══════════════════════ шаги: переходы ══════════════════════ */

function goToStep(index, { validate = false } = {}) {
  if (validate && !validateStep(state.step)) {
    render();
    const firstError = el('[data-error-for], .error-text');
    firstError?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    announce('Проверьте заполненные поля.');
    return;
  }
  ui.errors = {};
  state.step = Math.max(0, Math.min(index, STEPS.length - 1));
  ui.visited.add(state.step);
  render({ focusHeading: true });
  announce(`Шаг ${state.step + 1} из ${STEPS.length}: ${STEPS[state.step].title}`);
}

function submit() {
  if (!validateStep(4)) {
    render();
    el('.error-text')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    announce('Проверьте заполненные поля.');
    return;
  }
  state.submitted = true;
  closeSheet();
  render({ focusHeading: true });
  announce('Заявка сформирована. Выберите способ отправки.');
}

function restart() {
  state.step = 0;
  state.submitted = false;
  state.event = { type: '', date: '', region: '', guests: '' };
  state.selection = {};
  state.contact = { name: '', phone: '', email: '', channel: 'whatsapp', comment: '', consent: false };
  ui.visited = new Set([0]);
  ui.openCategories.clear();
  ui.errors = {};
  clearDraft();
  render({ focusHeading: true });
}

/* ══════════════════════ панель заявки на мобильных ══════════════════════ */

function openSheet() {
  const sheet = el('[data-sheet]');
  if (!sheet) return;
  el('[data-sheet-body]').innerHTML = summaryMarkup({ compact: true });
  sheet.hidden = false;
  ui.sheetOpen = true;
  document.body.style.overflow = 'hidden';
  el('[data-close-sheet]')?.focus();
}

function closeSheet() {
  const sheet = el('[data-sheet]');
  if (!sheet || sheet.hidden) return;
  sheet.hidden = true;
  ui.sheetOpen = false;
  document.body.style.overflow = '';
  el('[data-open-sheet]')?.focus();
}

/* ══════════════════════ обработчики ══════════════════════ */

function onChange(event) {
  const target = event.target;

  // Поля шага «Событие»
  const eventField = target.closest('[data-event-field]');
  if (eventField) {
    state.event[eventField.dataset.eventField] = eventField.value;
    if (ui.errors[eventField.dataset.eventField]) {
      ui.errors = {};
      render();
    } else {
      refreshSummaries();
    }
    return;
  }

  // Контактные поля
  const contactField = target.closest('[data-contact-field]');
  if (contactField) {
    const key = contactField.dataset.contactField;
    state.contact[key] = contactField.type === 'checkbox' ? contactField.checked : contactField.value;
    saveDraft();
    return;
  }

  // Выбор услуги
  if (target.matches('[data-service-toggle]')) {
    const serviceId = target.value;
    const found = findService(serviceId);
    if (!found) return;

    if (target.checked) selectService(serviceId);
    else deselectService(serviceId);

    const holder = el(`[data-options-for="${serviceId}"]`);
    if (holder) {
      holder.innerHTML = target.checked ? optionsMarkup(found.service) : '';
      holder.hidden = !target.checked;
    }
    if (ui.errors.services) { ui.errors.services = null; el('[data-error-for="services"]')?.remove(); }
    refreshCategoryBadge(found.category.id);
    refreshSummaries();
    announce(`${found.service.title}: ${target.checked ? 'добавлено' : 'убрано'}. ${formatTotalLabel(catalog, state.selection)}`);
    return;
  }

  // Опции услуги
  if (target.matches('[data-option-input]')) {
    const { service: serviceId, option: optionId, choice, kind } = target.dataset;
    const entry = state.selection[serviceId];
    if (!entry) return;

    if (kind === 'radio') {
      entry.options[optionId] = target.checked ? choice : null;
    } else {
      const current = Array.isArray(entry.options[optionId]) ? entry.options[optionId] : [];
      entry.options[optionId] = target.checked
        ? [...current, choice]
        : current.filter((id) => id !== choice);
    }
    refreshSummaries();
  }
}

function onClick(event) {
  const target = event.target;

  const goto = target.closest('[data-goto-step]');
  if (goto) { goToStep(Number(goto.dataset.gotoStep)); return; }

  if (target.closest('[data-next]')) {
    if (state.step === STEPS.length - 1) submit();
    else goToStep(state.step + 1, { validate: true });
    return;
  }

  if (target.closest('[data-prev]')) { goToStep(state.step - 1); return; }

  const remove = target.closest('[data-remove-service]');
  if (remove) {
    const serviceId = remove.dataset.removeService;
    const found = findService(serviceId);
    deselectService(serviceId);

    // синхронизируем чекбокс, если карточка услуги сейчас на экране
    const input = els('[data-service-toggle]').find((i) => i.value === serviceId);
    if (input) {
      input.checked = false;
      const holder = el(`[data-options-for="${serviceId}"]`);
      if (holder) { holder.innerHTML = ''; holder.hidden = true; }
    }
    if (found) refreshCategoryBadge(found.category.id);

    if (STEPS[state.step].id === 'review') render();
    else refreshSummaries();
    announce(`${found ? found.service.title : 'Услуга'} убрана. ${formatTotalLabel(catalog, state.selection)}`);
    return;
  }

  const counterBtn = target.closest('[data-counter-step]');
  if (counterBtn) {
    const counter = counterBtn.closest('[data-counter]');
    const { service: serviceId, option: optionId } = counter.dataset;
    const min = Number(counter.dataset.min);
    const max = Number(counter.dataset.max);
    const output = counter.querySelector('[data-counter-value]');
    const next = Math.min(max, Math.max(min, Number(output.textContent) + Number(counterBtn.dataset.counterStep)));
    output.textContent = String(next);
    counter.querySelector('[data-counter-step="-1"]').disabled = next <= min;
    counter.querySelector('[data-counter-step="1"]').disabled = next >= max;
    if (state.selection[serviceId]) state.selection[serviceId].options[optionId] = next;
    refreshSummaries();
    return;
  }

  if (target.closest('[data-open-sheet]')) { openSheet(); return; }
  if (target.closest('[data-close-sheet]') || target.closest('[data-sheet-backdrop]')) { closeSheet(); return; }
  if (target.closest('[data-restart]')) { restart(); return; }

  const copyBtn = target.closest('[data-copy-request]');
  if (copyBtn) {
    const text = buildRequestText();
    const done = () => {
      const original = copyBtn.textContent;
      copyBtn.textContent = 'Текст скопирован';
      announce('Текст заявки скопирован.');
      window.setTimeout(() => { copyBtn.textContent = original; }, 2200);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }
}

function fallbackCopy(text, done) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try { document.execCommand('copy'); done(); } catch (_) { /* no-op */ }
  document.body.removeChild(area);
}

function onToggle(event) {
  const details = event.target.closest('[data-category]');
  if (!details) return;
  if (details.open) ui.openCategories.add(details.dataset.category);
  else ui.openCategories.delete(details.dataset.category);
}

/* ══════════════════════ запуск ══════════════════════ */

async function init() {
  root = document.querySelector('[data-booking]');
  if (!root) return;

  const fallback = el('[data-booking-fallback]');
  try {
    const response = await fetch('/data/services.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    catalog = await response.json();
  } catch (error) {
    el('[data-booking-loading]')?.setAttribute('hidden', '');
    if (fallback) fallback.hidden = false;
    el('[data-booking-app]')?.setAttribute('hidden', '');
    return;
  }

  loadDraft();
  el('[data-booking-loading]')?.setAttribute('hidden', '');
  el('[data-booking-app]')?.removeAttribute('hidden');
  render();

  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);
  root.addEventListener('toggle', onToggle, true);
  root.addEventListener('input', (event) => {
    if (event.target.matches('[data-contact-field]')) onChange(event);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && ui.sheetOpen) closeSheet();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
