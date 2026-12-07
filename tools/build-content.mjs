// Переносит тексты из content/site.json в index.html.
// Меняет только куски между <!-- cms:имя --> и <!-- /cms:имя -->, остальная вёрстка не трогается.
// Запуск: node tools/build-content.mjs   (с флагом --check только проверяет, что index.html актуален)
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const htmlPath = root + 'index.html';
const site = JSON.parse(readFileSync(root + 'content/site.json', 'utf8'));

const escape = value => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Правила текста сайта: без точки в конце блока, «№ 1» не разрывается
function plain(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').trim()
    .replace(/(?<![.…])\.$/, '')
    .replace(/№ /g, '№ ');
}
// Каждая строка — отдельный блок, поэтому точка убирается в конце каждой строки
function text(value, lineBreak = '<br>') {
  return plain(value).split('\n').map(line => escape(line.trim().replace(/(?<![.…])\.$/, ''))).join(lineBreak).replace(/ /g, '&nbsp;');
}
function attr(value) {
  return escape(plain(value).replace(/\s*\n\s*/g, ' ')).replace(/ /g, '&nbsp;');
}
// Время: 9.00 → 09:00, дефис между временами → короткое тире
function time(value) {
  return text(value)
    .replace(/\b(\d{1,2})[.:](\d{2})\b/g, (_, h, m) => h.padStart(2, '0') + ':' + m)
    .replace(/(\d)\s*[-−—–]\s*(\d)/g, '$1–$2');
}
const phone = value => String(value ?? '').replace(/[^\d+]/g, '').replace(/^8(?=\d{10}$)/, '+7');
const chip = value => `<span class="chip-copy" data-measure="${attr(value)}"><span>${text(value)}</span></span>`;
const filled = value => plain(value) !== '';

const venueCards = site.venues.cards;
const venueName = id => venueCards.find(card => card.id === id)?.name;

const render = {
  hero(indent) {
    const h = site.hero;
    return [
      `<p class="forum-date"><span>${text(h.date)}</span><span class="forum-place">${text(h.place)}</span></p>`,
      `<h1 id="forum-title">${text(h.title, '<br> ')}</h1>`,
      `<p class="forum-deck">${text(h.deck)}</p>`
    ].map(line => indent + line);
  },

  'history-cards'(indent) {
    const total = site.history.length;
    return site.history.flatMap((item, i) => [
      `<article class="hs-card" data-year="${attr(item.year)}" style="--hs-start:${i};--hs-copy:${attr(item.width) || '32rem'}" aria-hidden="${i ? 'true' : 'false'}" aria-roledescription="слайд" aria-label="${i + 1} из ${total}">`,
      `  <h2 class="hs-year">${text(item.year)}</h2><p>${text(item.text)}</p>`,
      `</article>`
    ]).map(line => indent + line);
  },

  'history-captions'(indent) {
    return site.history.map((item, i) => {
      const label = `${attr(item.photo_description)}. Источник — ${attr(item.photo_source)}. Открыть в новой вкладке.`;
      return indent + `<a class="hs-credit" href="${escape(String(item.photo_link ?? '').trim())}" target="_blank" rel="noopener noreferrer" title="${attr(item.photo_source)}" aria-label="${label}"${i ? ' hidden' : ''}><span>${text(item.photo_caption)}</span> <span>${text(item.photo_place)}</span></a>`;
    });
  },

  programme(indent) {
    const p = site.programme;
    const ids = p.days.map((day, i) => String(day.date).match(/\d+/)?.[0] ?? String(i + 1));
    const out = [
      `<h2 id="programme-heading">${text(p.heading)}</h2>`,
      `<div class="programme-tabs" role="tablist" aria-label="Дни форума">`,
      ...p.days.map((day, i) => `  <button class="programme-day" id="programme-day-${ids[i]}" data-day="${ids[i]}" role="tab" aria-controls="programme-panel-${ids[i]}" aria-selected="${i ? 'false' : 'true'}" tabindex="${i ? '-1' : '0'}" type="button"><span class="programme-weekday">${text(day.weekday)}</span><span class="programme-date">${text(day.date)}</span></button>`),
      `</div>`
    ];
    p.days.forEach((day, i) => {
      out.push(`<div id="programme-panel-${ids[i]}" role="tabpanel" aria-labelledby="programme-day-${ids[i]}" class="programme-panel" tabindex="0"${i ? ' hidden' : ''}>`);
      out.push(`  <ol class="programme-list">`);
      for (const event of day.events ?? []) {
        out.push(`    <li class="programme-row">`);
        out.push(`      <span class="programme-time">${time(event.time)}</span>`);
        out.push(`      <div class="programme-details">`);
        if (filled(event.place)) {
          const name = venueName(event.map);
          if (name) {
            const parts = plain(event.place).split(', ');
            parts.splice(1, 0, plain(name));
            out.push(`        <a class="programme-location" href="#venue-${escape(event.map)}" aria-label="${attr(parts.join(', '))} на карте">${chip(event.place)}</a>`);
          } else {
            out.push(`        <span class="programme-location">${chip(event.place)}</span>`);
          }
        }
        out.push(`        <h3>${text(event.title)}</h3>`);
        if (filled(event.text)) out.push(`        <p>${text(event.text)}</p>`);
        out.push(`      </div>`);
        out.push(`    </li>`);
      }
      out.push(`  </ol>`);
      out.push(`</div>`);
    });
    return out.map(line => indent + line);
  },

  venues(indent) {
    const out = [];
    for (const card of venueCards) {
      const id = escape(card.id);
      out.push(`<article class="venue-card">`);
      out.push(`  <div id="venue-gallery-${id}" class="venue-gallery" role="group" aria-label="Фотографии объекта «${attr(card.name)}»" hidden></div>`);
      out.push(`  <button type="button" class="venue-card-trigger" data-venue="${id}" id="venue-${id}" aria-controls="venue-gallery-${id}" aria-expanded="false">`);
      out.push(`  <span class="venue-tags">${(card.tags ?? []).filter(filled).map(tag => `<span>${chip(tag)}</span>`).join('')}</span>`);
      out.push(`  <span class="venue-name">${text(card.name)}</span>`);
      for (const description of (card.descriptions ?? []).filter(filled)) {
        out.push(`  <span class="venue-description">${text(description)}</span>`);
      }
      out.push(`</button>`);
      out.push(`</article>`);
    }
    if (filled(site.venues.note)) out.push(`<p class="venue-note">${text(site.venues.note)}</p>`);
    return out.map(line => indent + line);
  },

  address(indent) {
    return [indent + `<address>${text(site.address, '<br> ')}</address>`];
  },

  contacts(indent) {
    return site.contacts.flatMap(person => [
      `<li class="footer-person">`,
      `  <div class="footer-person-copy">`,
      `    <h3>${text(person.topic)}</h3>`,
      `    <p class="footer-contact-name">${text(person.name)}</p>`,
      `  </div>`,
      `  <div class="footer-actions">`,
      ...(phone(person.phone) ? [`    <a href="tel:${escape(phone(person.phone))}">Позвонить</a>`] : []),
      ...(filled(person.chat) ? [`    <a href="${escape(String(person.chat).trim())}" target="_blank" rel="noopener">Написать</a>`] : []),
      `  </div>`,
      `</li>`
    ]).map(line => indent + line);
  }
};

const html = readFileSync(htmlPath, 'utf8');
const seen = new Set();
const next = html.replace(/^([ \t]*)(<!-- cms:([\w-]+)[^>]*-->\n)[\s\S]*?^([ \t]*<!-- \/cms:\3 -->)$/gm,
  (_, indent, open, name, close) => {
    if (!render[name]) throw new Error(`Неизвестный блок cms:${name}`);
    seen.add(name);
    return indent + open + render[name](indent).join('\n') + '\n' + close;
  });
const missing = Object.keys(render).filter(name => !seen.has(name));
if (missing.length) throw new Error('В index.html не найдены блоки: ' + missing.join(', '));

if (process.argv.includes('--check')) {
  if (next !== html) { console.error('index.html не совпадает с content/site.json'); process.exit(1); }
  console.log('index.html актуален');
} else if (next !== html) {
  writeFileSync(htmlPath, next);
  console.log('index.html обновлён');
} else {
  console.log('Изменений нет');
}
