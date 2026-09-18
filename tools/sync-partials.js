#!/usr/bin/env node
/**
 * Синхронизация общих блоков (components/*.html) во все страницы сайта.
 *
 * Готовый сайт — полностью статический: разметка шапки/подвала физически
 * присутствует в каждом HTML-файле (важно для SEO и скорости первой отрисовки).
 * Этот скрипт нужен только разработчику: он переносит изменения из
 * components/ в страницы, чтобы блоки не расходились между собой.
 *
 * Разметка в странице:
 *   <!-- @include:header -->  ...сгенерированное...  <!-- @end:header -->
 *
 * Запуск: npm run sync
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'components', 'assets', 'data', 'tools']);

function collectPages(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectPages(full, acc);
    else if (entry.isFile() && entry.name.endsWith('.html')) acc.push(full);
  }
  return acc;
}

const components = new Map();
for (const file of fs.readdirSync(path.join(ROOT, 'components'))) {
  if (!file.endsWith('.html')) continue;
  const name = path.basename(file, '.html');
  components.set(name, fs.readFileSync(path.join(ROOT, 'components', file), 'utf8').trim());
}

let changed = 0;
let checked = 0;

for (const page of collectPages(ROOT)) {
  const original = fs.readFileSync(page, 'utf8');
  let updated = original;
  checked++;

  for (const [name, html] of components) {
    const re = new RegExp(
      `([ \\t]*)<!-- @include:${name} -->[\\s\\S]*?<!-- @end:${name} -->`,
      'g'
    );
    updated = updated.replace(re, (_m, indent) => {
      const body = html
        .split('\n')
        .map((line) => (line.trim() ? indent + line : ''))
        .join('\n');
      return `${indent}<!-- @include:${name} -->\n${body}\n${indent}<!-- @end:${name} -->`;
    });
  }

  if (updated !== original) {
    fs.writeFileSync(page, updated);
    changed++;
    console.log('обновлено:', path.relative(ROOT, page));
  }
}

console.log(`Готово. Проверено страниц: ${checked}, обновлено: ${changed}.`);
