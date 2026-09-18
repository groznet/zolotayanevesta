/**
 * Расчёт стоимости заявки — единая точка логики.
 * ------------------------------------------------------------------
 * Все цены берутся ТОЛЬКО из data/services.json. Значение `null`
 * означает «цена по запросу» — такая позиция не участвует в сумме,
 * а показывается отдельно и подтверждается менеджером.
 *
 * Чтобы включить предварительный расчёт, достаточно проставить числа
 * в data/services.json (basePrice / choices[].price / options[].unitPrice).
 * Менять код при этом не нужно.
 */

const PRICE_FORMATTER = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 0,
});

/** Число → «12 000 ₽» (с неразрывными пробелами). */
export function formatPrice(value, symbol = '₽') {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  return `${PRICE_FORMATTER.format(value).replace(/\s/g, ' ')} ${symbol}`;
}

/** Плоский индекс каталога: быстрый доступ к услуге/категории по id. */
export function indexCatalog(catalog) {
  const services = new Map();
  const categories = new Map();
  for (const category of catalog.categories) {
    categories.set(category.id, category);
    for (const service of category.services) {
      services.set(service.id, { service, category });
    }
  }
  return { services, categories };
}

/** Значение опции по умолчанию для только что выбранной услуги. */
export function defaultOptionValue(option) {
  switch (option.type) {
    case 'checkbox':
      return [];
    case 'radio':
      return null;
    case 'counter':
      return typeof option.default === 'number' ? option.default : option.min || 1;
    default:
      return null;
  }
}

/**
 * Стоимость одной опции.
 * @returns {{sum: number, hasUnknown: boolean, details: Array}}
 */
function priceOption(option, value) {
  const details = [];
  let sum = 0;
  let hasUnknown = false;

  if (option.type === 'checkbox') {
    const selected = Array.isArray(value) ? value : [];
    for (const choiceId of selected) {
      const choice = option.choices.find((c) => c.id === choiceId);
      if (!choice) continue;
      if (typeof choice.price === 'number') sum += choice.price;
      else hasUnknown = true;
      details.push({ label: choice.label, price: choice.price ?? null, qty: 1 });
    }
  } else if (option.type === 'radio') {
    const choice = option.choices.find((c) => c.id === value);
    if (choice) {
      if (typeof choice.price === 'number') sum += choice.price;
      else hasUnknown = true;
      details.push({ label: choice.label, price: choice.price ?? null, qty: 1 });
    }
  } else if (option.type === 'counter') {
    const qty = Number(value) || 0;
    if (qty > 0) {
      if (typeof option.unitPrice === 'number') sum += option.unitPrice * qty;
      else hasUnknown = true;
      details.push({
        label: `${option.label}: ${qty}`,
        price: typeof option.unitPrice === 'number' ? option.unitPrice * qty : null,
        qty,
      });
    }
  }

  return { sum, hasUnknown, details };
}

/**
 * Позиции заявки.
 * @param {object} catalog  — разобранный data/services.json
 * @param {object} selection — { [serviceId]: { options: { [optionId]: value } } }
 * @returns {Array<{id,title,categoryId,categoryTitle,price:number|null,details:Array}>}
 */
export function buildLineItems(catalog, selection) {
  const { services } = indexCatalog(catalog);
  const items = [];

  for (const category of catalog.categories) {
    for (const service of category.services) {
      if (!selection[service.id]) continue;

      const chosen = selection[service.id];
      let sum = 0;
      let hasUnknown = false;
      const details = [];

      if (typeof service.basePrice === 'number') sum += service.basePrice;
      else hasUnknown = true;

      for (const option of service.options || []) {
        const result = priceOption(option, chosen.options?.[option.id]);
        sum += result.sum;
        if (result.hasUnknown) hasUnknown = true;
        details.push(...result.details);
      }

      items.push({
        id: service.id,
        title: service.title,
        categoryId: category.id,
        categoryTitle: category.title,
        price: hasUnknown ? null : sum,
        details,
      });
    }
  }

  // Порядок как в каталоге — предсказуемо для пользователя.
  void services;
  return items;
}

/**
 * Итоги по заявке.
 * @returns {{count:number, known:number, unknownCount:number, allKnown:boolean, hasAnyPrice:boolean}}
 */
export function calculateTotals(catalog, selection) {
  const items = buildLineItems(catalog, selection);
  let known = 0;
  let unknownCount = 0;

  for (const item of items) {
    if (typeof item.price === 'number') known += item.price;
    else unknownCount += 1;
  }

  return {
    count: items.length,
    known,
    unknownCount,
    allKnown: items.length > 0 && unknownCount === 0,
    hasAnyPrice: known > 0,
  };
}

/**
 * Человекочитаемая строка итога — используется и в панели, и в тексте заявки.
 */
export function formatTotalLabel(catalog, selection) {
  const t = calculateTotals(catalog, selection);
  const symbol = catalog.currencySymbol || '₽';

  if (t.count === 0) return 'Услуги не выбраны';
  if (t.allKnown) return formatPrice(t.known, symbol);
  if (t.hasAnyPrice) {
    return `от ${formatPrice(t.known, symbol)} + ${t.unknownCount} ${pluralServices(t.unknownCount)} по запросу`;
  }
  return 'Рассчитывается менеджером';
}

/** «1 услуга / 2 услуги / 5 услуг» */
export function pluralServices(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'услуга';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'услуги';
  return 'услуг';
}

/** «1 позиция / 2 позиции / 5 позиций» */
export function pluralItems(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'позиция';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'позиции';
  return 'позиций';
}
