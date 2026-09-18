/**
 * Форма обратной связи.
 * Сайт статический и не имеет серверной части, поэтому форма собирает
 * сообщение на устройстве пользователя и предлагает отправить его
 * в WhatsApp, Telegram или на почту.
 */
const PHONE = '79286993391';
const EMAIL = 'info@zolotayanevesta.ru';

function initContactForm() {
  const form = document.querySelector('[data-contact-form]');
  if (!form) return;

  const result = document.querySelector('[data-contact-result]');
  const preview = document.querySelector('[data-message-preview]');
  const live = form.querySelector('[data-form-live]');

  const showError = (name, message) => {
    const holder = form.querySelector(`[data-error-for="${name}"]`);
    const field = form.elements[name];
    if (holder) {
      holder.textContent = message || '';
      holder.hidden = !message;
    }
    if (field) {
      if (message) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    }
  };

  const validate = () => {
    const values = {
      name: form.elements.name.value.trim(),
      phone: form.elements.phone.value.trim(),
      email: form.elements.email.value.trim(),
      message: form.elements.message.value.trim(),
      consent: form.elements.consent.checked,
    };

    const errors = {};
    if (values.name.length < 2) errors.name = 'Укажите имя.';
    if (values.phone.replace(/\D/g, '').length < 10) errors.phone = 'Укажите телефон в формате +7 928 000-00-00.';
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) errors.email = 'Проверьте адрес электронной почты.';
    if (values.message.length < 5) errors.message = 'Напишите, чем мы можем помочь.';
    if (!values.consent) errors.consent = 'Нужно согласие на обработку данных.';

    ['name', 'phone', 'email', 'message', 'consent'].forEach((key) => showError(key, errors[key]));
    return { values, errors };
  };

  const buildText = (values) => {
    const lines = ['Сообщение с сайта zolotayanevesta.ru', '', `Имя: ${values.name}`, `Телефон: ${values.phone}`];
    if (values.email) lines.push(`Email: ${values.email}`);
    lines.push('', values.message);
    return lines.join('\n');
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const { values, errors } = validate();

    if (Object.keys(errors).length) {
      if (live) live.textContent = 'Проверьте заполненные поля формы.';
      const firstKey = Object.keys(errors)[0];
      form.elements[firstKey]?.focus();
      return;
    }

    const text = buildText(values);
    const encoded = encodeURIComponent(text);

    document.querySelector('[data-send-whatsapp]')?.setAttribute('href', `https://wa.me/${PHONE}?text=${encoded}`);
    document.querySelector('[data-send-email]')?.setAttribute(
      'href',
      `mailto:${EMAIL}?subject=${encodeURIComponent('Сообщение с сайта — Золотая Невеста')}&body=${encoded}`
    );
    if (preview) preview.textContent = text;

    if (result) {
      result.hidden = false;
      result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    if (live) live.textContent = 'Сообщение подготовлено. Выберите способ отправки.';
  });

  // Снимаем ошибку, как только пользователь исправляет поле
  form.addEventListener('input', (event) => {
    const name = event.target.name;
    if (name) showError(name, '');
  });

  document.querySelector('[data-copy-message]')?.addEventListener('click', (event) => {
    const button = event.currentTarget;
    const text = preview?.textContent || '';
    if (!text) return;
    const done = () => {
      const original = button.textContent;
      button.textContent = 'Текст скопирован';
      if (live) live.textContent = 'Текст сообщения скопирован.';
      window.setTimeout(() => { button.textContent = original; }, 2200);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {});
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initContactForm);
} else {
  initContactForm();
}
