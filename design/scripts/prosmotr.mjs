#!/usr/bin/env node
// Просмотр страницы: снимки на широком и узком экране и измерения того, что по коду не видно.
// Запуск: node prosmotr.mjs <файл.html или адрес> [--out папка] [--widths 1440,390] [--napravlenie файл] [--gotovoe]
// --gotovoe — страницу сделал не ты и записи у неё нет: правка или разбор готового. Если запись в проекте есть, страница сверяется с ней.
// Для страницы по адресу запись ищется от папки, из которой запущен скрипт.
// Первый экран снимается ещё и миниатюрой: по ней видно, держит ли кадр окно или это лист с вещью в углу.
// Скрипт считает, какая доля первого экрана — ровный фон. Это измерение, а не порог: отказа за ним нет.
// Если рядом со страницей есть .agents/design.md с выбранной композицией, страница сверяется с ним:
// постановка кадра записана, слова страницы сходятся с разделом «Текст», цвета и гарнитуры на месте,
// строки первого экрана стоят в рамках эскиза, главная строка — того же размера и так же стоит отдельно или в стопке.
// Отдельно ищутся касания: строка, которая упирается в край изображения или заходит на него краем.
// Расхождение — код выхода 2. Пока на странице есть слова, которых нет в тексте, строки стоят не по эскизу или есть касания, снимки не показываются.
// Текст поверх кадра меряется по снимку без букв: какая доля площади строки стоит на фоне, с которым у букв нет контраста.
// Нужны Node 22+ и установленный Chrome, Chromium, Edge или Brave. Сторонних пакетов нет.
import { spawn } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, delimiter, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readNapravlenie, bezKompozitsiy, tekstBezMateriala, veshchProblems, VID, chtoVeshch, distance, normText, changedAfterChoice, eskizProblems, ustrText, gapOf, isBack, isBeyond, NEAR_X, NEAR_Y, kasanie, KASANIE, ekranyText } from './napravlenie.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : def; };
const outArg = opt('--out', '');
const widths = opt('--widths', '1440,390').split(',').map(Number).filter(Boolean);
const napravlenieArg = opt('--napravlenie', '');
const gotovoe = (() => { const i = args.indexOf('--gotovoe'); if (i < 0) return false; args.splice(i, 1); return true; })();
const target = args[0];

if (!target || /^-/.test(target)) {
  console.log([
    'Запуск из папки проекта: node <папка скилла>/scripts/prosmotr.mjs <файл.html или адрес> [--out папка] [--widths 1440,390] [--napravlenie файл] [--gotovoe]',
    '',
    'Скрипт снимает страницу на двух ширинах, измеряет её и сверяет с записью в .agents/design.md: слова — с разделом «Текст», первый экран — с эскизом, вещь — с её видом.',
    'Новую страницу запускай после записи и сборки, без ключей. Ключ «--gotovoe» — для правки и разбора готовой страницы, у которой записи нет.',
    'Страницу в несколько экранов запускай после каждого экрана: скрипт меряет её всю и говорит, что по записи собрано и что дальше.',
    'Для страницы по адресу запись ищется от папки, из которой запущен скрипт: запускай его из папки проекта.',
    'Код 0 — страница принята; код 2 — есть расхождения, они названы в ответе; код 1 — страница не просмотрена: нет браузера, Node старше 22 или страница не открылась.',
  ].join('\n'));
  process.exit(target && !/^(--help|-h)$/.test(target) ? 1 : 0);
}
if (typeof WebSocket === 'undefined') { console.log('Нужен Node 22 или новее: в этой версии нет встроенного WebSocket. Страница не просмотрена.'); process.exit(1); }

function findBrowser() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const list = [];
  if (process.platform === 'darwin') {
    for (const app of ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser', 'Google Chrome Canary']) {
      list.push(`/Applications/${app}.app/Contents/MacOS/${app}`, join(process.env.HOME || '', `Applications/${app}.app/Contents/MacOS/${app}`));
    }
  } else if (process.platform === 'win32') {
    for (const root of [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)) {
      list.push(join(root, 'Google/Chrome/Application/chrome.exe'), join(root, 'Microsoft/Edge/Application/msedge.exe'), join(root, 'BraveSoftware/Brave-Browser/Application/brave.exe'));
    }
  } else {
    for (const dir of (process.env.PATH || '').split(delimiter)) {
      for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']) list.push(join(dir, name));
    }
  }
  return list.find((p) => p && existsSync(p));
}

const browser = findBrowser();
if (!browser) { console.log('Не найден Chrome, Chromium, Edge или Brave. Укажи путь в переменной CHROME_PATH. Страница не просмотрена.'); process.exit(1); }

const isUrl = /^https?:\/\//.test(target);
// Свой адрес — локальный сервер проекта: у его страницы запись должна быть, как у файла.
const mestny = !isUrl || /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|[^/:]+\.localhost)(?=[:/]|$)/i.test(target);
const url = isUrl ? target : pathToFileURL(resolve(target)).href;
const outDir = outArg ? resolve(outArg) : mkdtempSync(join(tmpdir(), 'prosmotr-'));
mkdirSync(outDir, { recursive: true });

// Направление проекта: файл назван явно или лежит в .agents/design.md рядом со страницей либо выше;
// для страницы по адресу — в папке, из которой запущен скрипт, либо выше.
function findNapravlenie() {
  if (napravlenieArg) return readNapravlenie(resolve(napravlenieArg));
  let dir = isUrl ? process.cwd() : dirname(resolve(target));
  for (let i = 0; i < 5; i++) {
    const found = readNapravlenie(join(dir, '.agents', 'design.md'));
    if (found) return found;
    const up = dirname(dir); if (up === dir) break; dir = up;
  }
  return null;
}
const napravlenie = findNapravlenie();
// Файл записи, даже если в нём ещё нет ни композиций, ни направления.
function findZapis() {
  if (napravlenieArg) return existsSync(resolve(napravlenieArg)) ? resolve(napravlenieArg) : '';
  let dir = isUrl ? process.cwd() : dirname(resolve(target));
  for (let i = 0; i < 5; i++) {
    const f = join(dir, '.agents', 'design.md');
    if (existsSync(f)) return f;
    const up = dirname(dir); if (up === dir) break; dir = up;
  }
  return '';
}
const zapisText = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };

// Снимок PNG без сторонних пакетов: нужен, чтобы посчитать по миниатюре, сколько окна занято ровным фоном.
function decodePng(buf) {
  let p = 8, w = 0, h = 0, bpp = 0; const idat = [];
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); if (data[8] !== 8 || data[12] !== 0) return null; bpp = data[9] === 6 ? 4 : data[9] === 2 ? 3 : 0; if (!bpp) return null; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)); const stride = w * bpp; const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], from = y * (stride + 1) + 1, to = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[to + i - bpp] : 0, b = y ? out[to - stride + i] : 0, c = y && i >= bpp ? out[to - stride + i - bpp] : 0;
      let v = raw[from + i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[to + i] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}
// Кадр по миниатюре: самый частый цвет, доля окна, которую он занимает, и средняя светлота.
// Близкие к нему точки — едва тонированный фон, волосяная сетка, фактура — считаются тем же фоном.
function kadrFacts(buf) {
  try {
    const img = decodePng(buf); if (!img) return null;
    const { w, h, bpp, data } = img; const n = w * h; const bins = new Map(); let light = 0;
    for (let i = 0; i < n; i++) {
      const r = data[i * bpp], g = data[i * bpp + 1], b = data[i * bpp + 2];
      light += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const bin = bins.get(key) || [0, 0, 0, 0]; bin[0]++; bin[1] += r; bin[2] += g; bin[3] += b; bins.set(key, bin);
    }
    const top = [...bins.values()].sort((x, y) => y[0] - x[0])[0];
    const base = [top[1] / top[0], top[2] / top[0], top[3] / top[0]];
    let same = 0;
    for (let i = 0; i < n; i++) if (Math.hypot(data[i * bpp] - base[0], data[i * bpp + 1] - base[1], data[i * bpp + 2] - base[2]) <= 20) same++;
    return { flat: Math.round((same / n) * 100), base: '#' + base.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase(), light: Math.round((light / n / 255) * 100) };
  } catch { return null; }
}

// Текст поверх кадра. По снимку без букв для каждой строки первого экрана считается, какая доля её площади
// стоит на фоне, с которым у цвета букв контраст ниже порога: 3:1 для крупного текста, 4,5:1 для остального.
const lumOf = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
function underText(buf, words, k) {
  const img = decodePng(buf); if (!img) return;
  const { w, h, bpp, data } = img;
  for (const t of words) {
    if (!t.first || !t.col || t.col.a < 0.5 || t.right === undefined) continue;
    const x0 = Math.max(0, Math.floor(t.left * k)), x1 = Math.min(w, Math.ceil(t.right * k)), y0 = Math.max(0, Math.floor(t.top * k)), y1 = Math.min(h, Math.ceil(t.bottom * k));
    if (x1 - x0 < 2 || y1 - y0 < 2) continue;
    const L = lumOf(t.col.r, t.col.g, t.col.b), need = t.size >= 24 ? 3 : 4.5;
    let low = 0, n = 0, sum = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * bpp; const P = lumOf(data[i], data[i + 1], data[i + 2]);
      const c = (Math.max(L, P) + 0.05) / (Math.min(L, P) + 0.05);
      if (c < need) low++; sum += c; n++;
    }
    t.low = Math.round(low / n * 100); t.ratio = Math.round(sum / n * 10) / 10; t.need = need;
  }
}

// Касания на первом экране: строка упирается в край части кадра сбоку или заходит на неё краем.
// Край считается, только если его видно на снимке без букв: у вещи без фона и у изображения, которое
// растворяется в фоне, рамка есть, а края нет. Мелкие части — значки — не в счёт, кнопки и ссылки тоже.
function kasaniya(buf, m, k) {
  const out = [];
  if (!m.win) return out;
  let img = null;
  try { img = buf ? decodePng(buf) : null; } catch { img = null; }
  const W = m.win.w, H = m.win.h;
  const seen = new Set();
  const things = [...(m.parts || []), ...(m.veshchi || [])].filter((p) => {
    if (p.l === undefined || p.kind === 'фигура рисунка') return false;
    const w = p.r - p.l, h = p.b - p.t, key = [p.l, p.t, p.r, p.b].join(',');
    if (seen.has(key) || w * h < 0.03 * W * H || Math.min(w, h) < 80) return false;
    seen.add(key); return true;
  });
  const colour = (x0, y0, x1, y1) => {
    if (!img) return null;
    const a = Math.max(0, Math.floor(Math.min(x0, x1) * k)), b = Math.min(img.w, Math.ceil(Math.max(x0, x1) * k));
    const c = Math.max(0, Math.floor(Math.min(y0, y1) * k)), d = Math.min(img.h, Math.ceil(Math.max(y0, y1) * k));
    let n = 0; const sum = [0, 0, 0];
    for (let y = c; y < d; y++) for (let x = a; x < b; x++) { const i = (y * img.w + x) * img.bpp; sum[0] += img.data[i]; sum[1] += img.data[i + 1]; sum[2] += img.data[i + 2]; n++; }
    return n ? sum.map((v) => v / n) : null;
  };
  const edgeSeen = (p, z, w) => {
    if (!img) return true;
    let a, b;
    if (z.axis === 'x') {
      const x = z.side === 'left' ? p.l : p.r, into = z.side === 'left' ? 1 : -1;
      const y0 = Math.max(w.top, p.t), y1 = Math.min(w.bottom, p.b);
      a = colour(x + into * 3, y0, x + into * 14, y1); b = colour(x - into * 14, y0, x - into * 3, y1);
    } else {
      const y = z.side === 'top' ? p.t : p.b, into = z.side === 'top' ? 1 : -1;
      const x0 = Math.max(w.left, p.l), x1 = Math.min(w.right, p.r);
      a = colour(x0, y + into * 3, x1, y + into * 14); b = colour(x0, y - into * 14, x1, y - into * 3);
    }
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 18 : true;
  };
  for (const w of m.words || []) {
    if (!w.first || w.right === undefined || w.lnk || isTopBar(w, m)) continue;
    const t = { x1: w.left, x2: w.right, y1: w.top, y2: w.bottom };
    const sideGap = Math.max(10, Math.min(40, w.size * 0.5));
    for (const p of things) {
      const z = kasanie(t, { x1: p.l, x2: p.r, y1: p.t, y2: p.b }, sideGap);
      if (!z || !edgeSeen(p, z, w)) continue;
      out.push({ t: w.t.slice(0, 40), kind: p.kind, x1: p.x1, x2: p.x2, y1: p.y1, y2: p.y2, z });
      break;
    }
  }
  return out.slice(0, 6);
}

// Измерения выполняются внутри страницы.
const MEASURE = `(() => {
  const vw = window.innerWidth;
  const narrow = vw < 600;
  const desc = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '';
    const text = (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + cls + (text ? ' «' + text + '»' : '');
  };
  const res = { height: Math.ceil(document.documentElement.scrollHeight), scrollWidth: document.documentElement.scrollWidth, vw, screenW: document.documentElement.clientWidth || vw, wide: [], hangNoticeable: [], hangText: 0, hangTextSample: [], numSplit: [], contrast: [], contrastCount: 0, contrastSkipped: 0, small: [], brokenImages: [], fontErrors: [] };

  // На телефоне страницу шире экрана браузер сжимает, и окно растягивается до ширины содержимого:
  // сравнивать нужно с шириной экрана, а не окна.
  if (res.scrollWidth > res.screenW + 1) {
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > res.screenW + 1 && !el.querySelector('*')) { res.wide.push(desc(el) + ' — правый край на ' + Math.round(r.right) + ' px'); if (res.wide.length >= 5) break; }
    }
  }

  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  const rgba = (c) => {
    if (cache.has(c)) return cache.get(c);
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data; const a = d[3] / 255;
    const v = a ? { r: d[0], g: d[1], b: d[2], a } : { r: 0, g: 0, b: 0, a: 0 };
    cache.set(c, v); return v;
  };
  const blend = (top, base) => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const background = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = rgba(cs.backgroundColor);
      if (c.a > 0) { layers.push(c); if (c.a >= 0.99) break; }
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (const l of layers.reverse()) base = blend(l, base);
    return base;
  };
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

  const SHORT = 'в|во|к|ко|с|со|у|о|об|и|а|но|да|на|за|из|от|до|по|не|ни|для|без|при|над|под|про|или|что|как';
  const shortRe = new RegExp('(?<![\\\\p{L}\\\\p{N}])(' + SHORT + ')[ \\\\t\\\\n]+(?=\\\\S)', 'giu');
  const numRe = /(\\d)[ \\t\\n]+(?=[\\p{L}₽%€$])/gu;
  const rectAt = (node, i) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); const rects = r.getClientRects(); return rects.length ? rects[0] : null; };
  const broke = (node, endOfFirst, startOfNext) => { const a = rectAt(node, endOfFirst - 1), b = rectAt(node, startOfNext); return a && b && b.top > a.top + a.height * 0.5; };
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement; const text = node.nodeValue;
    if (!el || text.trim().length < 2 || el.closest('script,style,svg,noscript,template,pre,code,textarea')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || !el.getClientRects().length) continue;
    const noticeable = !!el.closest('h1,h2,h3,h4,button,summary,figcaption,label,th,blockquote,nav') || !!el.closest('a') && cs.display !== 'inline';
    for (const m of text.matchAll(shortRe)) {
      const end = m.index + m[1].length, next = m.index + m[0].length;
      if (next >= text.length || !broke(node, end, next)) continue;
      const sample = '…' + text.slice(Math.max(0, m.index - 20), end).replace(/\\s+/g, ' ') + ' ⏎ ' + text.slice(next, next + 20).replace(/\\s+/g, ' ') + '…';
      if (noticeable) { if (res.hangNoticeable.length < 12) res.hangNoticeable.push(sample); else res.hangNoticeableMore = (res.hangNoticeableMore || 0) + 1; }
      else { res.hangText++; if (res.hangTextSample.length < 3) res.hangTextSample.push(sample); }
    }
    for (const m of text.matchAll(numRe)) {
      const end = m.index + 1, next = m.index + m[0].length;
      if (next < text.length && broke(node, end, next) && res.numSplit.length < 6) res.numSplit.push('…' + text.slice(Math.max(0, m.index - 12), end) + ' ⏎ ' + text.slice(next, next + 14) + '…');
    }
    if (seen.has(el)) continue; seen.add(el);
    const bg = background(el);
    if (!bg) { res.contrastSkipped++; continue; }
    const fg = blend(rgba(cs.color), bg); const size = parseFloat(cs.fontSize); const bold = +cs.fontWeight >= 700;
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5; const got = ratio(fg, bg);
    if (got < need - 0.05) { res.contrastCount++; res.contrast.push({ got, need, line: got.toFixed(1).replace('.', ',') + ':1 при минимуме ' + String(need).replace('.', ',') + ':1 — ' + hex(fg) + ' на ' + hex(bg) + ', ' + Math.round(size) + ' px: «' + text.replace(/\\s+/g, ' ').trim().slice(0, 40) + '»' }); }
  }
  res.contrast = res.contrast.sort((a, b) => a.got / a.need - b.got / b.need).slice(0, 8).map((c) => c.line);

  if (narrow) {
    for (const el of document.querySelectorAll('a[href],button,input,select,textarea,[role=button]')) {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const inlineLink = getComputedStyle(el).display === 'inline' && el.parentElement && el.parentElement.closest('p,li,td,dd,blockquote,figcaption');
      if ((r.width < 24 || r.height < 24) && !inlineLink) { if (res.small.length < 5) res.small.push(desc(el) + ' — ' + Math.round(r.width) + '×' + Math.round(r.height) + ' px'); else res.smallMore = (res.smallMore || 0) + 1; }
    }
  }
  for (const img of document.images) if (img.complete && !img.naturalWidth) res.brokenImages.push(img.getAttribute('src') || '(без src)');
  for (const f of document.fonts) if (f.status === 'error') res.fontErrors.push(f.family);
  const h1 = document.querySelector('h1');
  res.h1 = h1 ? (h1.innerText || h1.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 120) : '';
  res.h1bg = '';
  for (let el = h1; el; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (cs.backgroundImage && cs.backgroundImage !== 'none') break;
    const c = rgba(cs.backgroundColor);
    if (c.a >= 0.5) { res.h1bg = hex(c); break; }
  }
  // Площадь фона считается по видимому: блок того же цвета, что его подложка, ничего не добавляет,
  // блок другого цвета забирает свою площадь у подложки.
  const area = new Map();
  const solid = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const c = rgba(cs.backgroundColor); return c.a >= 0.5 ? hex(c) : null; };
  for (const el of document.querySelectorAll('body, body *')) {
    const k = solid(el); if (!k) continue;
    const r = el.getBoundingClientRect(); const a = r.width * r.height; if (a < 2000) continue;
    let under = null;
    for (let up = el.parentElement; up && !under; up = up.parentElement) under = solid(up);
    if (under === k) continue;
    area.set(k, (area.get(k) || 0) + a);
    if (under) area.set(under, (area.get(under) || 0) - a);
  }
  res.colors = [...area.entries()].filter((e) => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map((e) => e[0]);
  // Повторы оформления: один приём на многих местах.
  const shown = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
  const heads = [...document.querySelectorAll('h1,h2')].filter(shown);
  const rp = { heads: heads.length, eyebrow: 0, accentWord: 0, buttons: 0, arrows: 0, numbers: 0 };
  for (const h of heads) {
    let prev = h.previousElementSibling;
    while (prev && !(prev.textContent || '').trim()) prev = prev.previousElementSibling;
    if (!prev && h.parentElement && h.parentElement.children.length === 1) prev = h.parentElement.previousElementSibling;
    if (prev && shown(prev) && !prev.querySelector('h1,h2,h3,p,ul,ol,table,img')) {
      const cs = getComputedStyle(prev); const t = (prev.textContent || '').trim(); const letters = t.replace(/[^\\p{L}]/gu, '');
      const caps = cs.textTransform === 'uppercase' || (letters.length >= 3 && letters === letters.toUpperCase());
      if (caps && parseFloat(cs.fontSize) <= 14 && t.length <= 90) rp.eyebrow++;
    }
    const hs = getComputedStyle(h);
    for (const inner of h.querySelectorAll('em,i,span,strong,b,mark')) {
      const is = getComputedStyle(inner);
      if ((inner.textContent || '').trim() && (is.fontStyle !== hs.fontStyle || is.color !== hs.color)) { rp.accentWord++; break; }
    }
  }
  for (const el of document.querySelectorAll('a[href],button')) {
    if (!shown(el)) continue;
    const cs = getComputedStyle(el); const boxed = el.tagName === 'BUTTON' || cs.display !== 'inline';
    if (!boxed || el.closest('nav')) continue;
    rp.buttons++;
    if (/[→↗➝➔➜›»]/.test(el.textContent || '') || el.querySelector('svg')) rp.arrows++;
  }
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length || !shown(el)) continue;
    if (/^0?[1-9][.)]?$/.test((el.textContent || '').trim())) rp.numbers++;
  }
  res.repeat = rp;
  // Какую долю площади занимают картинки и видео.
  // Доля — геометрия, а не счёт элементов: добавленные поверх фигуры её не меняют.
  const vector = (src) => { const v = String(src || '').toLowerCase(); return v.indexOf('.svg') >= 0 || v.indexOf('data:image/svg') === 0; };
  const pictureShare = (root, box, skip) => {
    const area = Math.max(0, box.right - box.left) * Math.max(0, box.bottom - box.top);
    if (!area) return 0;
    let sum = 0;
    // limit — площадь псевдоэлемента: его рамку узнать нельзя, поэтому он считается внутри своего элемента.
    const add = (el, limit) => {
      if (skip && skip.contains(el)) return;
      const r = el.getBoundingClientRect();
      const x0 = Math.max(r.left, box.left), x1 = Math.min(r.right, box.right);
      const y0 = Math.max(r.top + window.scrollY, box.top), y1 = Math.min(r.bottom + window.scrollY, box.bottom);
      if (x1 > x0 && y1 > y0) sum += Math.min((x1 - x0) * (y1 - y0), limit > 0 ? limit : Infinity);
    };
    const raster = (image) => { const v = String(image || ''); return v.indexOf('url(') >= 0 && v.indexOf('.svg') < 0 && v.indexOf('data:image/svg') < 0; };
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'img') { if (shown(el) && !vector(el.currentSrc || el.src)) add(el); continue; }
      if (tag === 'video') { if (shown(el)) add(el); continue; }
      if (tag === 'image') { if (!vector(el.getAttribute('href') || el.getAttribute('xlink:href'))) add(el); continue; }
      if (raster(getComputedStyle(el).backgroundImage)) add(el);
      // Картинку часто кладут фоном псевдоэлемента: в дереве страницы его нет.
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        if (!ps.content || ps.content === 'none' || ps.display === 'none') continue;
        if (raster(ps.backgroundImage) || raster(ps.content)) add(el, parseFloat(ps.width) * parseFloat(ps.height));
      }
    }
    return Math.min(100, Math.round(sum / area * 100));
  };
  const pageBox = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top + window.scrollY, bottom: r.bottom + window.scrollY }; };
  // Из чего собрано: сделанное кодом отдельно от картинок.
  const made = (root) => {
    const all = root.querySelectorAll('*');
    let bg = 0, boxes = 0;
    for (const el of all) {
      const cs = getComputedStyle(el); const image = cs.backgroundImage || '';
      if (image.includes('url(')) bg++;
      // Блок, нарисованный стилями: заливка, градиент или рамка. Из таких блоков объект собирают без SVG.
      const filled = rgba(cs.backgroundColor).a > 0.05;
      const bordered = ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(cs['border' + side + 'Width']) > 0 && cs['border' + side + 'Style'] !== 'none');
      if (filled || bordered || image.includes('gradient(')) boxes++;
    }
    let anim = 0;
    try { anim = (root === document.body ? document.getAnimations() : root.getAnimations({ subtree: true })).length; } catch (e) { anim = 0; }
    return {
      nodes: all.length,
      boxes,
      picture: pictureShare(root, pageBox(root), null),
      text: (root.innerText || root.textContent || '').replace(/\s+/g, ' ').trim().length,
      shapes: root.querySelectorAll('svg path, svg circle, svg rect, svg line, svg polyline, svg polygon, svg ellipse, svg text').length,
      canvas: root.querySelectorAll('canvas').length,
      video: root.querySelectorAll('video').length,
      raster: [...root.querySelectorAll('img')].filter(shown).length + bg,
      controls: root.querySelectorAll('input:not([type=hidden]),select,textarea,button,summary,[role=slider],[role=switch],[role=tab],[role=button]').length,
      zhivoe: root.querySelectorAll('input[type=range],input[type=checkbox],input[type=radio],select,[role=slider],[role=switch],[role=tab]').length,
      scripts: [...root.ownerDocument.querySelectorAll('script')].filter((x) => !/json/i.test(x.type || '') && (x.src || (x.textContent || '').trim().length > 40)).length,
      anim,
    };
  };
  res.made = made(document.body);
  const vh = window.innerHeight;
  // Сколько ширины окна на первом экране занято нарисованным кодом: фигурами, заливками, градиентами, холстом.
  // Текст, кнопки, тонкие линейки и картинки не в счёт. По этой мере видно, держит ли окно сцена, собранная кодом.
  // withPictures — для настоящего снимка из материалов проекта: тогда картинка тоже поверхность.
  const SURFACE = 160; // px: ниже — полоска или шапка, а не поверхность
  const spanOf = (root, withPictures) => {
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let el = root; el; el = el.parentElement) { const c = rgba(getComputedStyle(el).backgroundColor); if (c.a >= 0.5) { base = c; break; } }
    // Нарисованным считается то, что видно: цвет заметно отличается от фона под ним. Едва тонированная полоса
    // и градиент из двух почти одинаковых цветов — тот же лист.
    const seen = (c, opacity) => { const a = c.a * opacity; if (a <= 0.05) return false; const k = blend({ r: c.r, g: c.g, b: c.b, a }, base); return Math.abs(k.r - base.r) + Math.abs(k.g - base.g) + Math.abs(k.b - base.b) > 40; };
    const far = (c) => seen(c, 1);
    const stops = (v) => v.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\\([^()]*\\)|#[0-9a-f]{3,8}(?![0-9a-z])/gi) || [];
    const surface = (image) => {
      const v = String(image || '');
      if (v.indexOf('url(') >= 0 && (withPictures || v.indexOf('.svg') >= 0 || v.indexOf('data:image/svg') >= 0)) return true;
      return v.indexOf('gradient(') >= 0 && stops(v).some((c) => far(rgba(c)));
    };
    const painted = (el) => {
      const cs = getComputedStyle(el); const op = parseFloat(cs.opacity); const opacity = isNaN(op) ? 1 : op;
      const paint = (v) => !!v && v !== 'none' && (v.indexOf('url(') >= 0 || seen(rgba(v), opacity));
      return paint(cs.fill) || parseFloat(cs.strokeWidth) > 0 && paint(cs.stroke);
    };
    // Холст считается по тому, что на нём видно: фактура с прозрачностью в несколько процентов — тот же лист.
    // Холст уменьшается до сетки 96×64, и в счёт идут только столбцы, где краска заметно отличается от фона.
    const opacityOf = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const v = parseFloat(getComputedStyle(e).opacity); if (!isNaN(v)) o *= v; } return o; };
    const canvasParts = (el) => {
      const r = el.getBoundingClientRect();
      if (!el.width || !el.height || r.width < 2) return [];
      const N = 96, M = 64;
      try {
        const c = document.createElement('canvas'); c.width = N; c.height = M;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(el, 0, 0, N, M);
        const d = x.getImageData(0, 0, N, M).data; const op = opacityOf(el);
        const cols = [];
        for (let i = 0; i < N; i++) {
          let hit = 0;
          for (let j = 0; j < M; j++) { const k = (j * N + i) * 4; if (seen({ r: d[k], g: d[k + 1], b: d[k + 2], a: d[k + 3] / 255 }, op)) hit++; }
          cols.push(hit >= 2);
        }
        const out = []; let start = -1;
        for (let i = 0; i <= N; i++) {
          if (i < N && cols[i]) { if (start < 0) start = i; continue; }
          if (start >= 0) { const left = r.left + r.width * start / N, right = r.left + r.width * i / N; out.push({ left, right, top: r.top, bottom: r.bottom, width: right - left, height: r.height }); start = -1; }
        }
        return out;
      } catch (e) { return [r]; } // холст, который нельзя прочитать, считается целиком
    };
    const segs = [];
    const push = (r, minH) => {
      const top = Math.max(r.top + window.scrollY, 0), bottom = Math.min(r.bottom + window.scrollY, vh);
      if (r.width < 2 || bottom - top < minH) return;
      const x0 = Math.max(r.left, 0), x1 = Math.min(r.right, vw);
      if (x1 > x0) segs.push([x0, x1]);
    };
    const tall = (el) => { const r = el.getBoundingClientRect(); return Math.min(r.bottom + window.scrollY, vh) - Math.max(r.top + window.scrollY, 0) >= SURFACE; };
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const tag = el.tagName.toLowerCase();
      if (el instanceof SVGElement) {
        if (tag === 'svg' || tag === 'g' || tag === 'text' || tag === 'tspan' || el.closest('defs,clipPath,mask,pattern,symbol,linearGradient,radialGradient,filter')) continue;
        const owner = el.ownerSVGElement;
        if (owner && tall(owner) && painted(el)) {
          // Фигура, обрезанная окном рисунка, шире того, что видно: берётся только часть внутри рисунка.
          const r = el.getBoundingClientRect(), o = owner.getBoundingClientRect();
          const left = Math.max(r.left, o.left), right = Math.min(r.right, o.right), top = Math.max(r.top, o.top), bottom = Math.min(r.bottom, o.bottom);
          if (right > left && bottom > top) push({ left, right, top, bottom, width: right - left, height: bottom - top }, 2);
        }
        continue;
      }
      if (!shown(el)) continue;
      if (tag === 'canvas') { for (const part of canvasParts(el)) push(part, SURFACE); continue; }
      if (tag === 'img' || tag === 'video') { if (withPictures || tag === 'img' && vector(el.currentSrc || el.src)) push(el.getBoundingClientRect(), SURFACE); continue; }
      if (el.closest('a,button,input,select,textarea,label,summary')) continue;
      const cs = getComputedStyle(el);
      let drawn = surface(cs.backgroundImage) || (el !== root && far(rgba(cs.backgroundColor)));
      if (!drawn) for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        if (!ps.content || ps.content === 'none' || ps.display === 'none') continue;
        if (surface(ps.backgroundImage) || far(rgba(ps.backgroundColor))) { drawn = true; break; }
      }
      if (drawn) push(el.getBoundingClientRect(), SURFACE);
    }
    segs.sort((a, b) => a[0] - b[0]);
    let covered = 0, end = 0;
    for (const [x0, x1] of segs) { if (x1 <= end) continue; covered += x1 - Math.max(x0, end); end = x1; }
    return Math.round(covered / vw * 100);
  };
  res.span = spanOf(document.body, false);
  // Картинки и видео на первом экране.
  const firstScreen = { left: 0, right: vw, top: 0, bottom: vh };
  res.screenPicture = pictureShare(document.body, firstScreen, null);
  // Устройство разделов: сколько полос на странице и сколько из них собраны по одной схеме.
  res.bands = 0; res.rhythm = null;
  if (!narrow) {
    const big = (el) => { if (!shown(el)) return false; const r = el.getBoundingClientRect(); return r.height >= 200 && r.width >= vw * 0.7; };
    const bands = [];
    const collect = (parent, depth) => {
      for (const el of parent.children) {
        if (!big(el)) continue;
        let node = el; let kids = [...node.children].filter(big);
        while (kids.length === 1 && [...kids[0].children].filter(big).length >= 2) { node = kids[0]; kids = [...node.children].filter(big); }
        if (depth < 5 && kids.length >= 2 && el.getBoundingClientRect().height > vh * 1.6) collect(node, depth + 1); else bands.push(el);
      }
    };
    collect(document.body, 0);
    const scheme = (band) => {
      const h = [...band.querySelectorAll('h1,h2,h3')].find(shown);
      if (!h) return null;
      const r = band.getBoundingClientRect(), hr = h.getBoundingClientRect();
      const mid = ((hr.left + hr.right) / 2 - r.left) / r.width;
      let right = false, left = false;
      for (const el of band.querySelectorAll('p,li,td,th,dd,dt,blockquote,figure,img,svg,canvas,video,table,form,input,button')) {
        if (!shown(el) || h.contains(el) || el.contains(h)) continue;
        const e = el.getBoundingClientRect();
        if (e.width < r.width * 0.15 || e.height < 24) continue;
        if (!(e.top < hr.bottom + hr.height * 0.5 && e.bottom > hr.top)) continue;
        if (e.left >= hr.right - 8) right = true;
        if (e.right <= hr.left + 8) left = true;
      }
      if (right && left) return 'заголовок между двумя колонками';
      if (right) return 'заголовок слева, содержание справа';
      if (left) return 'заголовок справа, содержание слева';
      if (getComputedStyle(h).textAlign === 'center' || (Math.abs(mid - 0.5) < 0.06 && hr.left - r.left > r.width * 0.12)) return 'заголовок по центру, содержание под ним';
      return 'заголовок сверху, содержание под ним';
    };
    const count = new Map();
    for (const b of bands) { const s = scheme(b); if (s) count.set(s, (count.get(s) || 0) + 1); }
    const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
    res.bands = bands.length;
    res.rhythm = { n: [...count.values()].reduce((a, b) => a + b, 0), scheme: top ? top[0] : '', same: top ? top[1] : 0 };
  }
  // Слова страницы: видимые текстовые узлы. Скрипт сверит их с разделом «Текст».
  res.win = { w: innerWidth, h: innerHeight };
  res.words = [];
  {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    // Шапка — навигация, подвал и невысокий header. Высокий header — сам первый экран.
    const inHeader = (el) => { if (el.closest('nav, footer')) return true; const h = el.closest('header'); return Boolean(h) && h.getBoundingClientRect().height <= 200; };
    let node;
    while ((node = walker.nextNode()) && res.words.length < 400) {
      const t = node.nodeValue.replace(/\\s+/g, ' ').trim();
      if (!t || !/\\p{L}{2,}/u.test(t)) continue;
      const el = node.parentElement;
      if (!el || el.closest('script,style,noscript,template,title,desc,[hidden],dialog:not([open])')) continue;
      if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.right < 0 || r.left > vw) continue;
      if (seen.has(t)) continue; seen.add(t);
      const cs = getComputedStyle(el);
      res.words.push({ t: t.slice(0, 140), top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY), left: Math.round(r.left), right: Math.round(r.right), size: Math.round(parseFloat(cs.fontSize) || 0), first: r.top + scrollY < innerHeight, hdr: inHeader(el), col: rgba(cs.color), lnk: Boolean(el.closest('a, button, nav, label, select')), tbl: Boolean(el.closest('table, [role="table"], [role="grid"], [role="row"]')), fam: (cs.fontFamily || '').split(',')[0].replace(/["']/g, '').trim() });
    }
  }
  // Части кадра на первом экране: изображения, рисунки, холсты, видео. Рамки — в процентах окна.
  res.parts = [];
  {
    const W = innerWidth, H = innerHeight; const had = new Set();
    const push = (el, kind) => {
      const r = el.getBoundingClientRect(); const top = r.top + scrollY, bottom = r.bottom + scrollY;
      if (r.width < 2 || r.height < 2 || top >= H || bottom <= 0) return;
      const vis = Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0)) * Math.max(0, Math.min(bottom, H) - Math.max(top, 0));
      if (vis / (W * H) < 0.015) return;
      const b = [Math.round(r.left / W * 100), Math.round(r.right / W * 100), Math.round(top / H * 100), Math.round(bottom / H * 100)];
      const key = b.join(','); if (had.has(key) || res.parts.length >= 14) return; had.add(key);
      res.parts.push({ kind, x1: b[0], x2: b[1], y1: b[2], y2: b[3], l: Math.round(r.left), t: Math.round(top), r: Math.round(r.right), b: Math.round(bottom) });
    };
    for (const el of document.querySelectorAll('img, svg, canvas, video')) {
      if (!shown(el)) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === 'svg' && el.closest('a, button')) continue;
      push(el, tag === 'img' ? (vector(el.currentSrc || el.src) ? 'рисунок' : 'изображение') : tag === 'svg' ? 'рисунок кодом' : tag === 'canvas' ? 'холст' : 'видео');
    }
    for (const el of document.querySelectorAll('body, body *')) {
      if (!shown(el)) continue;
      const image = getComputedStyle(el).backgroundImage || '';
      if (image.indexOf('url(') >= 0) { push(el, 'изображение фоном'); continue; }
      // Картинку часто кладут фоном псевдоэлемента: его рамку узнать нельзя, берётся рамка самого элемента.
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        if (ps.content && ps.content !== 'none' && ps.display !== 'none' && (ps.backgroundImage || '').indexOf('url(') >= 0) { push(el, 'изображение фоном'); break; }
      }
    }
  }
  // Отдельные части первого экрана: картинки, рисунки и их фигуры,
  // холсты, видео и то, что нарисовано кодом без слов, — плашки, круги, полосы. Рамки — в процентах окна.
  res.veshchi = [];
  {
    const W = innerWidth, H = innerHeight; const had = new Set();
    let page = { r: 255, g: 255, b: 255, a: 1 };
    for (const el of [document.body, document.documentElement]) { const c = rgba(getComputedStyle(el).backgroundColor); if (c.a >= 0.5) { page = c; break; } }
    const differs = (c) => { if (c.a < 0.15) return false; const k = blend(c, page); return Math.abs(k.r - page.r) + Math.abs(k.g - page.g) + Math.abs(k.b - page.b) > 24; };
    const put = (r, kind) => {
      const top = r.top + scrollY, bottom = r.bottom + scrollY;
      if (r.width < 2 || r.height < 2 || top >= H || bottom <= 0 || r.right <= 0 || r.left >= W) return;
      const vis = Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0)) * Math.max(0, Math.min(bottom, H) - Math.max(top, 0)) / (W * H);
      if (vis < 0.003 || res.veshchi.length >= 90) return;
      const b = [Math.round(r.left / W * 100), Math.round(r.right / W * 100), Math.round(top / H * 100), Math.round(bottom / H * 100)];
      const key = b.join(','); if (had.has(key)) return; had.add(key);
      res.veshchi.push({ kind, x1: b[0], x2: b[1], y1: b[2], y2: b[3], l: Math.round(r.left), t: Math.round(top), r: Math.round(r.right), b: Math.round(bottom) });
    };
    const painted = (cs) => (cs.backgroundImage || '').indexOf('gradient(') >= 0 || (cs.backgroundImage || '').indexOf('url(') >= 0 || differs(rgba(cs.backgroundColor))
      || ['Top', 'Right', 'Bottom', 'Left'].some((k) => parseFloat(cs['border' + k + 'Width']) >= 2 && cs['border' + k + 'Style'] !== 'none' && differs(rgba(cs['border' + k + 'Color'])));
    for (const el of document.querySelectorAll('body *')) {
      const tag = el.tagName.toLowerCase();
      if (el instanceof SVGElement) {
        if (tag !== 'svg' || el.closest('a, button') || !shown(el)) continue;
        put(el.getBoundingClientRect(), 'рисунок кодом');
        // Фигуры рисунка: дети svg; одна общая группа раскрывается.
        let kids = [...el.children].filter((k) => !/^(defs|style|title|desc|metadata)$/i.test(k.tagName));
        for (let depth = 0; depth < 2 && kids.length === 1 && kids[0].tagName.toLowerCase() === 'g'; depth++) kids = [...kids[0].children];
        for (const k of kids.slice(0, 40)) { if (k.tagName.toLowerCase() !== 'text') put(k.getBoundingClientRect(), 'фигура рисунка'); }
        continue;
      }
      if (!shown(el)) continue;
      if (tag === 'img' || tag === 'video' || tag === 'canvas' || tag === 'picture') { if (tag !== 'picture') put(el.getBoundingClientRect(), tag === 'img' ? 'изображение' : tag === 'video' ? 'видео' : 'холст'); continue; }
      if (el.closest('a, button, input, select, textarea, label, nav')) continue;
      if ((el.textContent || '').trim()) continue; // со словами — это текст, а не вещь
      let drawn = painted(getComputedStyle(el));
      if (!drawn) for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        if (ps.content && ps.content !== 'none' && ps.display !== 'none' && painted(ps)) { drawn = true; break; }
      }
      if (drawn) put(el.getBoundingClientRect(), 'нарисовано кодом');
    }
  }
  // Главная строка: выделено ли в ней что-то начертанием или цветом.
  res.h1Accent = '';
  {
    const h = document.querySelector('h1');
    if (h) {
      const base = getComputedStyle(h);
      for (const el of h.querySelectorAll('*')) {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
        if (!own) continue;
        const cs = getComputedStyle(el);
        if (cs.fontStyle !== base.fontStyle || cs.color !== base.color || cs.fontFamily !== base.fontFamily) { res.h1Accent = (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60); break; }
      }
    }
  }
  // Ряд одинаково устроенных коротких блоков на первом экране.
  res.factRow = null;
  for (const box of document.querySelectorAll('body *')) {
    if (box.closest('nav, form, select, table, svg, [role="table"], [role="grid"]')) continue;
    const kids = [...box.children].filter((k) => { const r = k.getBoundingClientRect(); return r.width > 40 && r.height > 8; });
    if (kids.length < 3 || kids.length > 6) continue;
    if (kids.some((k) => k.tagName !== kids[0].tagName || k.matches('a, button, input, label, option') || k.querySelector('button, input, select, textarea'))) continue;
    const br = box.getBoundingClientRect();
    if (br.top + scrollY >= innerHeight || br.height > 280) continue;
    if (box.closest('header') && br.bottom + scrollY < 140) continue; // строка шапки — не ряд фактов
    const tops = kids.map((k) => k.getBoundingClientRect().top);
    if (!narrow && Math.max(...tops) - Math.min(...tops) > 12) continue;
    const texts = kids.map((k) => (k.innerText || '').replace(/\\s+/g, ' ').trim());
    if (texts.some((t) => t.length < 3 || t.length > 90)) continue;
    const icons = kids.filter((k) => { const ic = k.querySelector('svg, img, i[class]'); if (!ic) return false; const r = ic.getBoundingClientRect(); return r.width > 6 && r.width <= 56 && r.height <= 56; }).length;
    res.factRow = { n: kids.length, icons: icons === kids.length, items: texts.map((t) => t.slice(0, 50)) };
    break;
  }
  const used = new Set();
  const add = (c) => { const v = rgba(c); if (v.a >= 0.5 && used.size < 400) used.add(hex(v)); };
  for (const el of document.querySelectorAll('body, body *')) {
    const cs = getComputedStyle(el);
    add(cs.backgroundColor); add(cs.color); add(cs.borderTopColor); add(cs.fill); add(cs.stroke);
    for (const m of (cs.backgroundImage || '').matchAll(/rgba?\\([^)]+\\)/g)) add(m[0]);
  }
  res.used = [...used];
  return res;
})()`;

async function look(width) {
  const narrow = width < 600;
  const height = narrow ? 844 : 900;
  const scale = narrow ? 2 : 1;
  const profile = mkdtempSync(join(tmpdir(), 'prosmotr-profile-'));
  const chrome = spawn(browser, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  let failed = false; chrome.on('error', () => { failed = true; });
  try {
    const portFile = join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 150 && !existsSync(portFile) && !failed && chrome.exitCode === null; i++) await sleep(100);
    if (!existsSync(portFile)) throw new Error('браузер не запустился');
    const port = readFileSync(portFile, 'utf8').split('\n')[0].trim();
    const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('нет связи с браузером')); });
    let id = 0; const pending = new Map(); const events = new Set(); const errors = [];
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg);
      else if (msg.method) { events.add(msg.method); if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params?.exceptionDetails?.exception?.description?.split('\n')[0] || msg.params?.exceptionDetails?.text || 'ошибка скрипта'); }
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
      const i = ++id;
      const timer = setTimeout(() => { pending.delete(i); rej(new Error('браузер не ответил на ' + method)); }, 25000);
      pending.set(i, (msg) => { clearTimeout(timer); pending.delete(i); msg.error ? rej(new Error(method + ': ' + msg.error.message)) : res(msg.result); });
      ws.send(JSON.stringify({ id: i, method, params }));
    });

    await send('Page.enable'); await send('Runtime.enable');
    await send('Page.bringToFront'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: narrow });
    await send('Page.navigate', { url });
    for (let i = 0; i < 150 && !events.has('Page.loadEventFired'); i++) await sleep(100);
    await send('Runtime.evaluate', { awaitPromise: true, expression: `(async () => { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 5000))]); const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 50)); } window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 600)); })()` });
    const measured = await send('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
    if (measured.exceptionDetails) throw new Error('измерения не выполнены: ' + (measured.exceptionDetails.exception?.description || measured.exceptionDetails.text));
    const m = measured.result.value;

    const fonts = [];
    try {
      await send('DOM.enable'); await send('CSS.enable');
      const root = (await send('DOM.getDocument')).root.nodeId;
      for (const [label, selector] of [['заголовок', 'h1'], ['текст', 'main p, p'], ['кнопка', 'button, a[class*="btn"], a[class*="button"], a[class*="cta"]']]) {
        const node = (await send('DOM.querySelector', { nodeId: root, selector })).nodeId;
        if (!node) continue;
        const used = (await send('CSS.getPlatformFontsForNode', { nodeId: node })).fonts || [];
        if (used.length) fonts.push(label + ' — ' + used.sort((a, b) => b.glyphCount - a.glyphCount).map((f) => f.familyName + (f.isCustomFont ? ' (подключённый)' : ' (системный)')).join(', '));
      }
    } catch { /* шрифты — необязательная часть отчёта */ }

    const shot = async (file, clip) => {
      const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip });
      writeFileSync(join(outDir, file), Buffer.from(r.data, 'base64')); return join(outDir, file);
    };
    const files = [];
    files.push(await shot(`${width}-full.png`, { x: 0, y: 0, width, height: m.height, scale: Math.min(1, 6000 / (m.height * scale)) }));
    const partH = 1200; const parts = Math.min(12, Math.ceil(m.height / partH));
    for (let i = 0; i < parts; i++) files.push(await shot(`${width}-${String(i + 1).padStart(2, '0')}.png`, { x: 0, y: i * partH, width, height: Math.min(partH, m.height - i * partH), scale: 1 }));
    // Миниатюра первого экрана — для глаз; совсем маленький снимок — для счёта.
    let thumb = '', kadr = null;
    if (!narrow) {
      thumb = await shot(`${width}-miniatyura.png`, { x: 0, y: 0, width, height, scale: 360 / width });
      const tiny = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 180 / width } });
      kadr = kadrFacts(Buffer.from(tiny.data, 'base64'));
    }
    // Снимок первого экрана без букв: по нему видно, на чём стоит текст.
    if (!narrow) {
      try {
        await send('Runtime.evaluate', { expression: `(() => { const s = document.createElement('style'); s.textContent = '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; -webkit-text-stroke-color: transparent !important; transition: none !important; } svg text { fill: transparent !important; stroke: transparent !important; }'; document.head.appendChild(s); window.scrollTo(0, 0); })()` });
        await sleep(200);
        const bare = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 0.5 } });
        underText(Buffer.from(bare.data, 'base64'), m.words || [], 0.5);
        m.kasaniya = kasaniya(Buffer.from(bare.data, 'base64'), m, 0.5);
      } catch { /* необязательная часть отчёта */ }
    }
    ws.close();
    return { width, m, fonts, files, parts, cut: Math.ceil(m.height / partH) > parts, errors, thumb, kadr };
  } finally {
    chrome.kill(); await sleep(300);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* браузер ещё дописывает профиль */ }
  }
}

const say = (s = '') => console.log(s);
// Слова страницы, которых нет в разделе «Текст». Дизайн слов не добавляет.
function wordsOutside(m) {
  const tekst = napravlenie && napravlenie.komp && napravlenie.tekst;
  if (!tekst || !tekst.lines.length) return null;
  const T = ' ' + normText([...tekst.lines, ...(tekst.veshch || [])].join(' ')) + ' ';
  const bag = new Set(T.trim().split(' '));
  const main = (m.words || []).filter((w) => w.first).sort((a, b) => b.size - a.size)[0];
  const out = [];
  for (const w of m.words || []) {
    const n = normText(w.t);
    if (!n || T.includes(' ' + n + ' ')) continue;
    const ws = n.split(' ').filter((x) => x.length >= 3 && !/^\d+$/.test(x));
    if (!ws.length || ws.filter((x) => bag.has(x)).length / ws.length >= 0.8) continue;
    const above = main && w !== main && w.bottom <= main.top + 4 && main.top - w.bottom < 160 && Math.abs(w.left - main.left) < 240 && w.size <= main.size * 0.6;
    out.push(`«${w.t}» — ${w.size} px${above ? ', над главной строкой' : ''}${w.first ? '' : ', ниже первого экрана'}`);
  }
  return out;
}
let outside = null; // null — раздела «Текст» нет, сверять не с чем
// Мелкая строка над главной строкой первого экрана. Шапка не в счёт.
function aboveMain(m) {
  const body = (m.words || []).filter((w) => w.first && !w.hdr);
  const main = [...body].sort((a, b) => b.size - a.size)[0];
  if (!main) return { main: null, above: [] };
  return { main, above: body.filter((w) => w !== main && !w.tbl && w.bottom <= main.top + 4 && main.top - w.bottom < 160 && Math.abs(w.left - main.left) < 240 && w.size <= main.size * 0.6) };
}
// Ряд коротких строк на первом экране меряется по месту на экране, а не по разметке:
// три и больше мелких фрагмента на одной высоте, разделённых промежутками. Шапка и ссылки не в счёт.
function ryad(m) {
  const { main } = aboveMain(m);
  if (!main || !m.win) return null;
  const small = (m.words || []).filter((w) => w.first && !w.lnk && !w.tbl && w.right !== undefined && !(w.hdr && w.bottom < 140) && w.size <= main.size * 0.5 && w.t.length <= 60 && w.right - w.left < m.win.w * 0.35);
  const used = new Set();
  const rows = [];
  for (const a of small) {
    if (used.has(a)) continue;
    const mid = (a.top + a.bottom) / 2;
    const band = small.filter((b) => Math.abs((b.top + b.bottom) / 2 - mid) <= Math.max(6, a.size * 0.5) && Math.abs(b.size - a.size) <= 2).sort((x, y) => x.left - y.left);
    const cols = [];
    for (const b of band) {
      const last = cols[cols.length - 1];
      if (last && b.left - last.right < 48) { last.right = Math.max(last.right, b.right); last.t += ' ' + b.t; } else cols.push({ left: b.left, right: b.right, t: b.t });
      used.add(b);
    }
    if (cols.length >= 2) rows.push({ mid, cols });
  }
  // Таблица — не ряд фактов: у неё три строки и больше стоят в одних и тех же колонках.
  // У ряда фактов таких строк одна или две: число и подпись под ним. Одинаковые значения в ячейках
  // в список слов попадают один раз, поэтому соседней строке таблицы хватает двух общих колонок.
  const tol = Math.max(8, m.win.w * 0.006);
  const sameCols = (x, y) => x.cols.filter((c) => y.cols.some((d) => Math.abs(d.left - c.left) <= tol || Math.abs(d.right - c.right) <= tol)).length >= 2;
  const inTable = (r) => rows.filter((o) => o !== r && Math.abs(o.mid - r.mid) < 420 && sameCols(r, o)).length >= 2;
  let best = null;
  for (const r of rows) if (r.cols.length >= 3 && !inTable(r) && (!best || r.cols.length > best.length)) best = r.cols;
  return best ? { n: best.length, icons: false, items: best.map((c) => c.t.slice(0, 50)) } : null;
}
// Шапкой считается и строка у самого верха окна, даже если она не в header: название, меню.
const isTopBar = (w, m) => w.hdr || w.bottom <= m.win.h * 0.1;
// Рамка строки текста на первом экране, в процентах окна. Строка ищется по первым словам: так она записана в эскизе.
function lineBox(m, name) {
  const n = normText(name);
  if (!n || !m.win) return null;
  const first = (m.words || []).filter((w) => w.first && w.right !== undefined);
  const head = n.split(' ').slice(0, 3).join(' ');
  const hits = first.filter((w) => { const t = normText(w.t); return t && (t.startsWith(head) || t.includes(n) || n.startsWith(t) && t.length >= Math.min(n.length, 6)); });
  const start = hits.sort((a, b) => b.size - a.size || a.top - b.top)[0];
  if (!start) return null;
  const group = [start]; const reach = start.size * 1.2;
  for (let grew = true; grew;) {
    grew = false;
    for (const w of first) {
      if (group.includes(w) || Math.abs(w.size - start.size) > 1) continue;
      if (group.some((g) => w.top < g.bottom + reach && w.bottom > g.top - reach && w.left < g.right + reach * 2 && w.right > g.left - reach * 2)) { group.push(w); grew = true; }
    }
  }
  const W = m.win.w, H = m.win.h;
  const x1 = Math.min(...group.map((g) => g.left)) / W * 100, x2 = Math.max(...group.map((g) => g.right)) / W * 100;
  const y1 = Math.min(...group.map((g) => g.top)) / H * 100, y2 = Math.max(...group.map((g) => g.bottom)) / H * 100;
  return { x1, x2, y1, y2, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, w: x2 - x1, h: y2 - y1, group };
}
const pct = (b) => `${Math.round(b.x1)}–${Math.round(b.x2)} × ${Math.round(b.y1)}–${Math.round(b.y2)}`;
// Сверка первого экрана с эскизом выбранного направления: строки стоят в своих рамках, главная строка того же
// размера и так же стоит отдельно или в стопке. Места частей кадра по разметке не узнать: их сверяют глазами.
function eskizBlocks(m, dir) {
  const out = [];
  if (!dir || !dir.ustr || !m.win) return out;
  const f1 = dir.ustr.alone ? 1 : 0, f2 = dir.ustr.size;
  const texts = dir.ustr.texts;
  const boxes = texts.map((t) => lineBox(m, t.name));
  const inside = (b, t, slack) => b.cx >= t.x1 - slack && b.cx <= t.x2 + slack && b.cy >= t.y1 - slack && b.cy <= t.y2 + slack;
  const main = boxes[0], want = texts[0];
  if (!main) { out.push(`Главной строки эскиза — «${want.name}» — на первом экране страницы нет. По эскизу она стоит в рамке ${pct(want)} % окна.`); return out; }
  if (!inside(main, want, 10)) out.push(`По эскизу главная строка «${want.name}» стоит в рамке ${pct(want)} % окна: сначала ширина, потом высота. На странице она занимает ${pct(main)}. Поставь её в рамку эскиза. Если изображение сделано под другое место слов, переделай изображение или подвинь его, а не возвращай строку на привычное место.`);
  const size = `На странице она занимает ${Math.round(main.w)} % ширины и ${Math.round(main.h)} % высоты окна.`;
  if (f2 === 2 && !(main.w >= 54 || main.h >= 26)) out.push(`По эскизу главная строка крупная: не уже 60 % окна или не ниже 30 % его высоты. ${size} Размер строки привязывай к ширине окна, чтобы она заняла свою рамку.`);
  if (f2 === 0 && !(main.w <= 34 && main.h <= 15)) out.push(`По эскизу главная строка мелкая: не шире 30 % окна и не выше 12 %. ${size} Крупным в этом эскизе стоит другое.`);
  if (f2 === 1 && (main.w >= 66 || main.h >= 34 || main.w <= 26 && main.h <= 10)) out.push(`По эскизу главная строка средняя: уже 60 % окна и ниже 30 % его высоты, но крупнее мелкой подписи. ${size}`);
  if (f1 === 1) {
    const mine = new Set(main.group);
    // В стопку с главной строкой встают абзац и кнопка: строки эскиза, ссылки и кнопки, длинные строки.
    // Короткая приписка рядом — адрес, цена — стопкой не считается.
    const listed = new Set(boxes.slice(1).filter(Boolean).flatMap((b) => b.group));
    const others = (m.words || []).filter((w) => w.first && w.right !== undefined && !mine.has(w) && !isTopBar(w, m) && (listed.has(w) || w.lnk || w.t.length >= 50));
    const close = [];
    for (const w of others) {
      const b = { x1: w.left / m.win.w * 100, x2: w.right / m.win.w * 100, y1: w.top / m.win.h * 100, y2: w.bottom / m.win.h * 100 };
      const g = gapOf(main, b);
      if (g.x <= NEAR_X - 3 && g.y <= NEAR_Y - 5) close.push(`«${w.t.slice(0, 40)}» — зазор ${Math.round(g.x)} % ширины и ${Math.round(g.y)} % высоты`);
    }
    if (close.length) out.push(`По эскизу главная строка стоит отдельно от остального текста, а на странице рядом с ней: ${close.slice(0, 4).join('; ')}. Отдельно — значит до любой другой строки дальше ${NEAR_X} % ширины или ${NEAR_Y} % высоты окна. Стопка «заголовок, абзац, кнопка», сдвинутая по окну, — тот же экран: поставь эти строки туда, где они стоят в эскизе, — у своего.`);
  }
  texts.slice(1).forEach((t, i) => {
    const b = boxes[i + 1];
    if (!b) out.push(`По эскизу на первом экране стоит строка «${t.name}» — в рамке ${pct(t)} % окна. На первом экране страницы её нет.`);
    else if (!inside(b, t, 12)) out.push(`По эскизу строка «${t.name}» стоит в рамке ${pct(t)} % окна, на странице она занимает ${pct(b)}. Поставь её по эскизу или, если нашлось место лучше, поправь её рамку в эскизе.`);
  });
  return out;
}
// Оси текста первого экрана: сколько у строк разных левых краёв и делит ли главная строка край или середину
// с какой-нибудь другой строкой. Это измерение, а не порог: отказа за ним нет.
function osi(m) {
  const { main } = aboveMain(m);
  if (!main || !m.win) return null;
  const body = (m.words || []).filter((w) => w.first && w.right !== undefined);
  if (body.length < 3) return null;
  const tol = Math.max(6, m.win.w * 0.006);
  const lefts = [];
  for (const w of body) if (!lefts.some((x) => Math.abs(x - w.left) <= tol)) lefts.push(w.left);
  const box = lineBox(m, main.t);
  const group = box ? box.group : [main];
  const L = Math.min(...group.map((g) => g.left)), R = Math.max(...group.map((g) => g.right)), C = (L + R) / 2;
  const shares = body.filter((w) => !group.includes(w) && (Math.abs(w.left - L) <= tol || Math.abs(w.right - R) <= tol || Math.abs((w.left + w.right) / 2 - C) <= tol));
  return { n: body.length, lefts: lefts.sort((a, b) => a - b).map((x) => Math.round(x / m.win.w * 100)), shares: shares.slice(0, 3).map((w) => w.t.slice(0, 30)) };
}
// Вещь экрана: на странице она того же вида, что записан в выбранной композиции.
function veshchNaStranitse(m) {
  const k = napravlenie && napravlenie.komp;
  if (!k || !k.vid || k.vid === 'slova' || !m || !m.made) return [];
  const x = m.made, what = chtoVeshch(k).slice(0, 150);
  const pict = m.screenPicture > 0 || x.video > 0, drawn = x.shapes >= 12 || x.canvas > 0, live = x.anim > 0 || (x.scripts || 0) > 0 || (x.zhivoe || 0) > 0;
  const obrazets = 'Таблица, список или окно продукта, набранные кодом на ровном цвете, — образец, а не вещь. Вид вещи после жребия не меняют: собери ту, что выпала.';
  if (k.vid === 'nast' && !pict) return [`Вещь выбранной композиции — настоящая: «${what}», а на первом экране нет ни снимка, ни видео: картинки занимают ${m.screenPicture}%. ${obrazets}`];
  if (k.vid === 'ris' && !pict && !drawn) return [`Вещь выбранной композиции — нарисованная: «${what}», а на первом экране нет ни изображения, ни рисунка: картинки занимают ${m.screenPicture}%, фигур SVG ${x.shapes}, холстов ${x.canvas}. Сделай изображение — предмет или сцену из записи, с местом и светом — и поставь его в кадр; лист со строками собирай кодом поверх него. ${obrazets}`];
  if (k.vid === 'zhiv' && !live) return [`Вещь выбранной композиции — живая: «${what}», а на странице ничего не считает, не отвечает и не движется: анимаций ${x.anim}, скриптов ${x.scripts || 0}, переключателей и ползунков ${x.zhivoe || 0}. Блок, который раскрывается по нажатию, не в счёт: он прячет те же строки. Сделай то, что названо в композиции: вещь считает, превращает «было» в «стало» или отвечает на выбор. ${obrazets}`];
  return [];
}
// Набор первого экрана и кадр: отказы, с которыми снимки не показываются. Подгонка под каждый даёт то, что нужно:
// убрать строку над заголовком, набрать ряд плашек текстом, растянуть изображение на окно.
function naborBlocks(m) {
  const out = [];
  if (!napravlenie || !napravlenie.chosen) return out;
  const { main, above } = aboveMain(m);
  const mainText = main ? (m.h1 && normText(m.h1).includes(normText(main.t)) ? m.h1 : main.t) : '';
  if (above.length) out.push(`Над главной строкой «${mainText}» стоит мелкая строка «${above[above.length - 1].t}». На первом экране над главной строкой — только шапка: одна мысль набирается один раз. Убери её или поставь ниже главной, в текст.`);
  const row = m.factRow || ryad(m);
  if (row) out.push(`На первом экране ряд из ${row.n} коротких блоков на одной высоте${row.icons ? ', с иконками' : ''}: ${row.items.map((t) => `«${t}»`).join(' · ')}. Текст остаётся текстом: набери эти строки так, как они написаны, — предложением или одной строкой${row.icons ? ', без иконок' : ''}. Новые подписи к ним не сочиняй. Если до нажатия они человеку не нужны, убери ряд.`);
  const sredstvo = (napravlenie.stage && napravlenie.stage.found && napravlenie.stage.found['Средство']) || '';
  const dir = napravlenie.dir;
  const sketch = (dir && dir.eskiz && dir.eskiz.items) || [];
  const IMAGE = /изображени|генератор|снимок|снимк|фото|иллюстрац|видео/i, CODE = /кодом|градиент|svg|css|цвет|набор/i;
  // По эскизу кадр держит изображение, когда его часть занимает всё окно. Вещь без фона на цвете или рисунке окно не заполняет.
  const whole = sketch.filter((i) => !i.quoted && (isBack(i) || isBeyond(i) && Math.min(100, i.x2) - Math.max(0, i.x1) >= 92 && Math.min(100, i.y2) - Math.max(0, i.y1) >= 92));
  const byImage = sketch.length ? whole.some((i) => (i.note ? IMAGE.test(i.note) && !CODE.test(i.note) : IMAGE.test(sredstvo))) : IMAGE.test(sredstvo);
  if (byImage && m.screenPicture < 60) out.push(`Кадр сделан изображением, а оно занимает ${m.screenPicture}% первого экрана. Кадр держит окно от края до края, слова стоят поверх изображения — на его спокойной части. Поле с текстом рядом с изображением — это лист с картинкой: растяни изображение на окно и поставь слова в него.`);
  for (const t of eskizBlocks(m, dir)) out.push(t);
  // Касания: строка упирается в край части кадра или заходит на неё краем.
  for (const z of m.kasaniya || []) out.push(`Строка «${z.t}» ${z.z.kind === 'upor' ? `упирается в край части кадра (${z.kind}, ${pct(z)} % окна): зазор ${Math.round(z.z.gap)} px` : `заходит на часть кадра (${z.kind}, ${pct(z)} % окна) краем: на ${Math.round(z.z.depth * 100)} % своего размера`}. ${KASANIE} Отодвинь строку, заведи её на вещь или подвинь саму вещь.`);
  // Текст, который на кадре не читается: под большей частью строки у букв нет контраста с тем, на чём они стоят.
  const lost = (m.words || []).filter((w) => w.first && w.low !== undefined && w.low >= 50 && w.ratio < 3);
  if (lost.length) out.push(`Текст на кадре не читается: ${lost.slice(0, 4).map((w) => `«${w.t.slice(0, 40)}» — под ${w.low} % площади строки контраст с буквами ниже ${String(w.need).replace('.', ',')}:1, в среднем ${String(w.ratio).replace('.', ',')}:1`).join('; ')}. Измерено по снимку первого экрана без букв. Строка стоит на пёстром или близком по светлоте месте кадра: переделай или подвинь изображение так, чтобы под строкой было спокойно, смени цвет букв на тот, что есть в кадре, или продолжи под строкой свет и тень самого кадра. Серой вуалью весь кадр не затягивай.`);
  return out;
}
let nabor = [];
// Где в окне стоит главная строка: по горизонтали и по высоте. Меряется на широком экране.
function mesto(m) {
  const { main } = aboveMain(m);
  if (!main || !m.win || main.right === undefined) return null;
  const same = (m.words || []).filter((w) => w.first && !w.hdr && Math.abs(w.size - main.size) <= 1).sort((a, b) => a.top - b.top);
  const group = [main];
  for (const w of same) { if (w !== main && group.some((g) => w.top < g.bottom + main.size * 1.2 && w.bottom > g.top - main.size * 1.2)) group.push(w); }
  const left = Math.min(...group.map((g) => g.left)), right = Math.max(...group.map((g) => g.right));
  const top = Math.min(...group.map((g) => g.top)), bottom = Math.max(...group.map((g) => g.bottom));
  const cx = (left + right) / 2 / m.win.w, cy = (top + bottom) / 2 / m.win.h, w = (right - left) / m.win.w;
  const x = w >= 0.66 ? 'во всю ширину' : cx < 0.42 ? 'слева' : cx > 0.58 ? 'справа' : cx >= 0.45 && cx <= 0.55 ? 'по центру' : 'между краем и центром';
  const y = cy < 0.3 ? 'сверху' : cy > 0.6 ? 'снизу' : 'посередине';
  return { x, y, cx: Math.round(cx * 100), cy: Math.round(cy * 100), w: Math.round(w * 100) };
}
const madeLine = (x) => `фигур SVG ${x.shapes}, холстов ${x.canvas}, картинок ${x.raster}, видео ${x.video}, анимаций ${x.anim}, элементов управления ${x.controls}`;
const list = (title, items, more) => { if (!items.length) return; say(`  ${title}:`); for (const i of items) say('    ' + i); if (more) say(`    …и ещё ${more}`); };

say(`Страница: ${url}`);
let ok = 0;
const firstScreens = [];
let wide = null; // первый просмотренный экран: по нему идёт сверка с направлением
let slim = null; // узкий экран: по нему проверяется, занимает ли место окно телефона
for (const width of widths) {
  let r, lastError;
  for (let attempt = 1; attempt <= 3 && !r; attempt++) { try { r = await look(width); } catch (e) { lastError = e; } }
  say();
  if (!r) {
    say(`Ширина ${width}: не просмотрено — ${lastError?.message || lastError}.`);
    if (/не запустился/.test(String(lastError?.message))) say('  Возможно, среда запрещает запуск браузера (песочница). Скажи об этом человеку: попроси разрешить запуск или прислать снимок экрана.');
    continue;
  }
  ok++;
  firstScreens.push(r.files[1]);
  if (!wide) { wide = r; outside = wordsOutside(r.m); nabor = naborBlocks(r.m); }
  else if (width < 600 && !slim) slim = r;
  const hold = Boolean((outside && outside.length) || nabor.length); // снимки не показываются, пока не исправлено названное ниже
  const { m } = r;
  say(`Ширина ${width}: высота страницы ${m.height} px`);
  if (hold) say('  Снимки сняты, но не показаны: сначала исправь названное ниже — слова, которых нет в тексте, набор первого экрана, места строк по эскизу, касания или кадр.');
  else {
    say(`  Снимок целиком: ${r.files[0]}`);
    say(`  По частям сверху вниз (${r.parts}): ${r.files[1]} … ${r.files[r.files.length - 1].split(/[\\/]/).pop()}${r.cut ? ' — страница длинная, сняты первые 12 частей' : ''}`);
  }
  say(m.scrollWidth > m.screenW + 1 ? `  Содержимое шире окна: ${m.scrollWidth} px при окне ${m.screenW} px — страница прокручивается вбок.` : '  Вбок не прокручивается.');
  list('Выступают за край', m.wide);
  if (r.fonts.length) list('Какие шрифты отрисованы', r.fonts);
  if (r.fonts.length && r.fonts.every((f) => f.includes('системный') && !f.includes('подключённый'))) say('    Все шрифты системные. Если этого требует проект, назови причину в ответе; если нет, гарнитура не выбрана.');
  if (m.colors.length) say('  Основные цвета фона по площади: ' + m.colors.join(', '));
  list('Шрифты не загрузились', m.fontErrors);
  list('Короткое слово повисло в конце строки — заголовки, кнопки, подписи (⏎ — место переноса)', m.hangNoticeable, m.hangNoticeableMore);
  if (m.hangText) say(`  В основном тексте повисших коротких слов: ${m.hangText}, например ${m.hangTextSample.join('  ')}`);
  list('Число оторвано от единицы или слова', m.numSplit);
  if (m.contrastCount) list(`Контраст ниже порога WCAG AA, всего ${m.contrastCount}`, m.contrast); else say('  Контраст текста на сплошном фоне: ниже порога не найдено.');
  if (m.contrastSkipped) say(`  Контраст не измерен у ${m.contrastSkipped} фрагментов на градиенте или картинке — проверь глазами.`);
  list('Области нажатия меньше 24×24 px', m.small, m.smallMore);
  list('Картинки не загрузились', m.brokenImages);
  list('Ошибки скриптов', r.errors.slice(0, 5));
  if (r === wide) {
    say(`  Из чего собрана страница: ${madeLine(m.made)}.`);
    say(`  Картинки и видео занимают ${m.screenPicture}% первого экрана.`);
    say(`  Нарисованное кодом — фигуры, заливки, градиенты, холст — занимает ${m.span}% ширины первого экрана.`);
    if (r.kadr) {
      say(`  Первый экран на миниатюре: ${r.kadr.flat}% окна — один ровный цвет (${r.kadr.base}); средняя светлота ${r.kadr.light} из 100.${hold ? '' : ` Миниатюра: ${r.thumb}`}`);
      if (r.kadr.flat >= 50 && napravlenie && napravlenie.chosen) say('    Больше половины окна — ровный фон. Если это кадр, что в нём занимает это место? Если это лист с вещью в углу, вернись к постановке.');
    }
    if (m.rhythm && m.rhythm.n) say(`  Разделы: полос ${m.bands}; с заголовком ${m.rhythm.n}, из них по одной схеме — ${m.rhythm.same} (${m.rhythm.scheme}).`);
    // Набор первого экрана: главная строка, что стоит над ней, сколько гарнитур, ряд одинаковых блоков.
    const first = (m.words || []).filter((w) => w.first);
    const { main, above } = aboveMain(m);
    if (main) {
      say(`  Самая крупная строка первого экрана: «${m.h1 && normText(m.h1).includes(normText(main.t)) ? m.h1 : main.t}» — ${main.size} px.`);
      const ms = r === wide ? mesto(m) : null;
      if (ms) say(`    Главная строка стоит ${ms.x}, ${ms.y}: середина — ${ms.cx}% ширины и ${ms.cy}% высоты окна, сама строка — ${ms.w}% ширины.`);
      if (above.length && !nabor.length) say(`    Над ней стоит мелкая строка «${above[above.length - 1].t}». Крупная строка называет, что это и для кого? Если это делает мелкая, а крупная её пересказывает, поменяй их местами и вторую убери: одна мысль набирается один раз.`);
      if (m.h1Accent) say(`    В главной строке часть слов набрана другим начертанием или цветом: «${m.h1Accent}». В тексте такого ударения нет: его добавил набор.`);
      const fams = [...new Set(first.map((w) => w.fam).filter(Boolean))];
      if (fams.length > 1) say(`    Гарнитур на первом экране: ${fams.length} — ${fams.join(', ')}. У каждой есть работа, с которой не справится первая?`);
    }
    {
      const dir = napravlenie && napravlenie.chosen ? napravlenie.dir : null;
      if (dir && dir.ustr) {
        say(`  Эскиз: ${ustrText(dir.ustr)}.`);
        for (const t of dir.ustr.texts) { const b = lineBox(m, t.name); say(`    «${t.name.slice(0, 40)}»: по эскизу ${pct(t)} % окна, на странице ${b ? pct(b) : 'на первом экране нет'}.`); }
        const things = dir.ustr.parts.length;
        if (things) say(`    Частей кадра в эскизе: ${things} — ${dir.ustr.parts.map((x) => `${x.name.slice(0, 30)} ${pct(x)}`).join('; ')}.`);
      }
      const ax = osi(m);
      if (ax) say(`  Оси текста первого экрана: строк ${ax.n}, разных левых краёв — ${ax.lefts.length} (${ax.lefts.join(', ')} % ширины). Главная строка ${ax.shares.length ? `делит край или середину со строками: ${ax.shares.map((t) => `«${t}»`).join(', ')}.` : 'не делит ни край, ни середину ни с одной строкой. Так задумано — или взгляду после неё не за что зацепиться?'}`);
      if ((m.kasaniya || []).length && !(napravlenie && napravlenie.chosen)) list('Касания: строка упирается в край части кадра или заходит на неё краем', m.kasaniya.map((z) => `«${z.t}» — ${z.kind} ${pct(z)}`));
      if ((m.parts || []).length) say(`  Изображения, рисунки и холсты первого экрана (${m.parts.length}): ${m.parts.map((x) => `${x.kind} ${pct(x)}`).join('; ')}.`);
      else say('  Изображений, рисунков и холстов на первом экране нет.');
      if (dir && dir.ustr && dir.ustr.things.length >= 2 && (m.parts || []).length < 2) say('    В эскизе кадр собран из нескольких частей, а на странице отдельная часть одна. Если всё снято одним изображением, код не знает, где что в нём стоит: слова нельзя поставить на вещь, за неё или вдоль неё.');
      const onKadr = (m.words || []).filter((w) => w.first && w.low !== undefined && w.low >= 20).sort((a, b) => b.low - a.low);
      if (onKadr.length) list('Текст на кадре — по снимку без букв: доля площади строки, где у букв нет контраста с тем, на чём они стоят', onKadr.slice(0, 6).map((w) => `«${w.t.slice(0, 40)}» — ${w.low} % площади ниже ${String(w.need).replace('.', ',')}:1, в среднем ${String(w.ratio).replace('.', ',')}:1`));
      else if ((m.words || []).some((w) => w.low !== undefined)) say('  Текст на кадре — по снимку без букв: у строк первого экрана контраста хватает.');
    }
    if (m.factRow && !nabor.length) say(`  На первом экране ряд из ${m.factRow.n} одинаково устроенных коротких блоков${m.factRow.icons ? ' с иконками' : ''}: ${m.factRow.items.map((t) => `«${t}»`).join(' · ')}. Эти строки стоят в тексте? Человеку они нужны до того, как он нажмёт, — или ряд стоит по привычке?${m.factRow.icons ? ' Иконки что-то различают?' : ''}`);
  }
  if (r === wide && m.repeat) {
    const rp = m.repeat; const lines = [];
    if (rp.eyebrow >= 3 && rp.eyebrow / rp.heads >= 0.6) lines.push(`Мелкая строка капсом стоит над ${rp.eyebrow} из ${rp.heads} заголовков. Что она добавляет к заголовку?`);
    if (rp.accentWord >= 2 && rp.accentWord / rp.heads >= 0.4) lines.push(`В ${rp.accentWord} из ${rp.heads} заголовков часть слов выделена курсивом или цветом. Выделение показывает смысловую разницу?`);
    if (rp.arrows >= 3 && rp.arrows / rp.buttons >= 0.6) lines.push(`Стрелка стоит у ${rp.arrows} из ${rp.buttons} кнопок и ссылок-кнопок. Она что-то различает?`);
    if (rp.numbers >= 5) lines.push(`Номера вида 01, 02, 03 стоят у ${rp.numbers} пунктов. У этих пунктов есть порядок?`);
    const rh = m.rhythm;
    if (rh && rh.n >= 4 && rh.same >= 3 && rh.same / rh.n >= 0.6) lines.push(`${rh.same} из ${rh.n} разделов собраны по одной схеме: ${rh.scheme}. Форма каждого выбрана под то, что он сообщает?`);
    list('Повторы оформления — один приём на многих местах. Оставь там, где он что-то сообщает, с остальных мест убери', lines);
  }
}
say();
if (!ok) { say('Страница не просмотрена. Не утверждай, что видел результат: скажи об этом в ответе.'); process.exit(1); }

// Сверка с выбранным направлением.
const diverged = []; // расхождения, с которыми работа не закончена: код выхода 2
const short = (t, n = 200) => { const x = String(t || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n).replace(/\s+\S*$/, '') + '…' : x; };
if (napravlenie) {
  const { komp, dir, chosenBy, file, style, stage } = napravlenie;
  say(`Запись: ${file}`);
  const bezSpiska = !komp ? bezKompozitsiy(zapisText(file)) : '';
  if (bezSpiska) {
    say(`  Композиции не составлялись: ${short(bezSpiska, 240)}`);
    say('  Так делают рабочий экран, форму и статью. Лендингу, сайту и промо список композиций нужен: если это публичная страница, составь его. В ответе человеку назови это решение.');
  } else if (!komp) {
    diverged.push('В файле нет раздела «Выбрано» с номером композиции: выбор не записан скриптом. Список композиций проверяет и жребий бросает scripts/napravlenie.mjs — запусти его на этом файле. Выбор, записанный своими словами, выбором не считается: без него страницу не с чем сверить.');
    for (const t of diverged) say('  ' + t);
  } else {
    say(`  Выбрана композиция ${komp.n}${komp.title ? ` «${komp.title}»` : ''}${chosenBy === 'жребий' ? ' — по жребию' : chosenBy === 'человек' ? ' — человеком' : ''}.${dir && dir.ustr ? ` Эскиз: ${ustrText(dir.ustr)}.` : ''}`);
    if (chosenBy === 'автор') say('  Выбор записан не жребием и не человеком. Запусти scripts/napravlenie.mjs на этом файле: он скажет, что с этим делать.');
    const changed = changedAfterChoice(napravlenie);
    if (changed) diverged.push(`После выбора ${changed} Выпавшую композицию не перерисовывают: верни набросок, каким он был при жребии; менять выбранное может только человек.`);
    if (!dir) diverged.push('В файле нет раздела «Направление» — хода, кадра и эскиза под выбранную композицию. Запусти scripts/napravlenie.mjs на этом файле: он покажет форму.');
    else for (const t of eskizProblems(napravlenie)) diverged.push(t);
    if (dir && dir.layers.kadr) say(`  Кадр по направлению: ${short(dir.layers.kadr)}`);
    if (komp.vid) say(`  Вещь по композиции — ${VID[komp.vid]}: ${short(chtoVeshch(komp), 160)}`);
    if (stage.ready) say(`  Постановка записана. Средство: ${short(stage.found['Средство'], 160)}`);
    else diverged.push(stage.written
      ? `В разделе «Постановка» не заполнены строки: ${stage.missing.join(', ')}. Кадр ставят до изображения и кода: допиши строки и сверь с ними кадр на снимке.`
      : 'Кадр не поставлен: в файле нет раздела «Постановка». Запусти scripts/napravlenie.mjs на этом файле — он покажет форму, — запиши постановку и сверь с ней кадр на снимке.');
    if (outside === null) diverged.push('В файле нет раздела «Текст» со словами экрана. Слова готовы до кадра: их дал человек или они написаны текстовым скиллом. Запиши раздел — форму покажет scripts/napravlenie.mjs — и запусти просмотр снова.');
    else if (outside.length) diverged.push(`На странице есть слова, которых нет в разделе «Текст» (${outside.length}):\n${outside.slice(0, 14).map((x) => '      ' + x).join('\n')}${outside.length > 14 ? `\n      …и ещё ${outside.length - 14}` : ''}\n    Дизайн слов не добавляет. Строку, которая появилась при сборке, — надзаголовок, подпись к картинке, пометку со стрелкой, бейдж, ряд фактов, пункт меню — убери со страницы. Если это текст, который забыли записать, допиши его в раздел «Текст» так, как написал бы автор текста, и назови это в ответе.`);
    else say('  Слова страницы сходятся с разделом «Текст».');
    for (const t of nabor) diverged.push(t);
    for (const t of tekstBezMateriala(napravlenie)) diverged.push(t);
    for (const t of veshchProblems(napravlenie)) diverged.push(t);
    if (wide) for (const t of veshchNaStranitse(wide.m)) diverged.push(t);
    if (napravlenie.tekst && napravlenie.tekst.changed) say('  Раздел «Текст» менялся после последней проверки скриптом napravlenie.mjs. Слова следующего экрана дописывают до его сборки и проверяют тем же скриптом: запусти его на записи. Правку человека или текстового скилла назови в ответе. Строки, дописанные ради слов, которые появились при сборке, убери — и из файла, и со страницы.');
    const ekrZ = napravlenie.ekrany;
    if (ekrZ && ekrZ.items.length) say(`  ${ekranyText(ekrZ)}`);
    else if (wide && wide.m.win && wide.m.height > wide.m.win.h * 1.5) say('  Страница длиннее первого экрана, а раздела «Экраны» в записи нет. Запиши его: порядок работы и по строке на экран — references/struktura.md, раздел «По экранам».');
    if (style && style.colors && style.colors.length) {
      const used = wide.m.used || [];
      const absent = style.colors.filter((c) => !used.some((u) => distance(c, u) <= 6));
      say(absent.length ? `  Цвета из раздела «Оформление», которых нет на странице: ${absent.join(', ')}.` : `  Все цвета из раздела «Оформление» есть на странице: ${style.colors.join(', ')}.`);
      const rendered = wide.fonts.join('; ').toLowerCase();
      const fonts = style.fonts || [];
      const lost = fonts.filter((f) => !rendered.includes(f.toLowerCase()));
      if (fonts.length) say(lost.length ? `  Гарнитуры из раздела «Оформление» не найдены в заголовке, тексте и кнопке: ${lost.join(', ')}.` : `  Гарнитуры из раздела «Оформление» отрисованы: ${fonts.join(', ')}.`);
    } else diverged.push('В файле нет раздела «Оформление» с палитрой и шрифтом, выведенными из кадра. Допиши его: строки «Палитра: фон #…, текст #…, акцент #… — из каких мест кадра взяты» и «Шрифт: одна гарнитура на весь экран — что в тексте и кадре её выбрало и как она читается на фоне кадра». Без него цвета и гарнитуры страницы не с чем сверить.');
    for (const t of diverged) say('  ' + t);
  }
  say();
} else if (gotovoe) {
  say('Просмотр готовой страницы: запись не сверялась.');
  say();
} else if (mestny) {
  // Записи нет вовсе или в ней только текст. Новая страница без записи — первый пришедший экран.
  const zapis = findZapis();
  const bezSpiska = zapis ? bezKompozitsiy(zapisText(zapis)) : '';
  if (bezSpiska) {
    say(`Запись: ${zapis}`);
    say(`  Композиции не составлялись: ${short(bezSpiska, 240)}`);
    say('  Так делают рабочий экран, форму и статью. Лендингу, сайту и промо список композиций нужен: если это публичная страница, составь его. В ответе человеку назови это решение.');
  } else {
    diverged.push(`${zapis ? `В записи ${zapis} нет ни списка композиций, ни направления` : isUrl ? 'Записи нет: в папке, из которой запущен скрипт, и выше нет .agents/design.md' : 'Записи нет: рядом со страницей и выше нет .agents/design.md'}. Новую страницу собирают по записи: материал, список композиций, жребий, текст экрана, направление, постановка. Без записи на странице стоит первый пришедший экран, и сверять его не с чем. Заведи запись — форму покажет scripts/napravlenie.mjs — и собери первый экран по выпавшей композиции: готовую страницу под запись не подгоняют. Рабочему экрану, форме и статье композиции не нужны: тогда запиши в файл раздел «Текст» и строку «Композиции: не нужны — [почему]». Если в .agents/ писать нельзя, веди запись в другом файле и назови его скрипту: --napravlenie файл. Если страницу сделал не ты и задача — правка или разбор готового, запусти просмотр с --gotovoe.`);
    say('Запись:');
    for (const t of diverged) say('  ' + t);
  }
  say();
} else {
  say('Страница по внешнему адресу, записи в папке запуска нет: с записью не сверялась.');
  say();
}

say('Это измерения. Саму страницу ты ещё не видел: числа не показывают, куда падает взгляд и на что она похожа.');
say('Дальше:');
const steps = [];
const held = Boolean((outside && outside.length) || nabor.length);
if (held) steps.push('Исправь названное выше: слова, которых нет в тексте, набор первого экрана, места строк по эскизу, касания, кадр. Потом запусти скрипт снова — он покажет снимки.');
if (!held && wide.thumb) steps.push(`Открой миниатюру первого экрана инструментом, который показывает изображения: ${wide.thumb}. Что видно в таком размере: кадр, который держит окно, или лист с вещью в углу? Главное различимо?`);
if (!held) steps.push(`Открой снимки. Начни с первых экранов: ${firstScreens.join(' и ')}. Потом остальные части и снимок целиком. Текст поверх изображения проверь и глазами: измерение скрипта этого не заменяет.`);
if (diverged.length && !held) steps.push('Устрани расхождение с записью, названное выше. Потом запусти скрипт снова.');
const leadM = napravlenie && napravlenie.komp ? (napravlenie.material || []).find((m) => m.n === napravlenie.komp.opora) : null;
const matQ = leadM ? ` Экран построен на материале ${leadM.n} — «${short(leadM.body || leadM.text, 100)}»: главная строка и вещь экрана говорят его — или на экране снова название категории и условный пример? Подробности вещи взяты из материала или придуманы на ходу?` : '';
if (!held) steps.push(napravlenie ? 'Посмотри на композицию первого экрана: это та, что выпала, или привычный экран с её названием?' + matQ + ' Взгляд идёт от главного к действию или блуждает? Что-нибудь прилипло к краю, упёрлось в соседа или повисло отдельно от своего? Потом сверь с ходом и постановкой: ход читается без текста или остался в файле? Сюжет кадра — из проекта или из отрасли? Держит ли ход страницу ниже первого экрана?' : 'Сверь снимки с ходом, который назвал до сборки: он читается с первого экрана без текста или остался в описании?');
if (!held) steps.push('Исправь измеренное выше, включая повторы оформления и одинаково собранные разделы. После заметных правок запусти скрипт ещё раз.');
if (!held) steps.push('Когда страница исправлена, открой references/avtomatizmy.md — не раньше.');
if (!held && napravlenie && napravlenie.komp && wide && wide.m.win) {
  const ekr = napravlenie.ekrany;
  const next = ekr ? ekr.items.find((i) => i.state === 'net') : null;
  if (wide.m.height <= wide.m.win.h * 1.5) steps.push('Собран один экран. Если страница задумана длиннее, остановись на нём: покажи экран человеку, назови экраны, которые пойдут следом, и спроси, как их делать — по экранам, один за ответ, или все сразу; посоветуй по экранам. Дальше — после его ответа, если он заранее не просил всю страницу сразу. План запиши в раздел «Экраны»: references/struktura.md, раздел «По экранам».');
  else if (ekr && ekr.mode === 'po-ekranam') steps.push(`Работа идёт по экранам: покажи человеку экран, собранный в этот раз, и остановись.${next ? ` Следующий — «${short(next.text, 80)}» — после его ответа: сначала его слова в конец раздела «Текст», под строкой «Экран ${next.n}: …», и запуск napravlenie.mjs, потом сборка.` : ' Не начатых экранов в записи нет: открой снимок страницы во всю длину и посмотри её целиком.'} Состояние экрана отметь в разделе «Экраны».`);
  else if (!ekr || !ekr.mode) steps.push('На странице несколько экранов, а порядок работы в разделе «Экраны» не записан. Если человек не просил всю страницу сразу, напиши в ответе, что первый экран отдельно не показывался, и запиши раздел: references/struktura.md, раздел «По экранам».');
}
steps.forEach((t, i) => say(`${i + 1}. ${t}`));
say('Пока снимки не открыты, пиши в ответе «измерил скриптом», а не «посмотрел».');
if (diverged.length) { say(napravlenie ? 'Страница расходится с записью: работа не закончена. Если сдаёшь её так, начни ответ человеку с этого: назови, что скрипт счёл расхождением, и не пиши «готово».' : 'Записи нет: работа по скиллу не сделана. Если сдаёшь страницу так, начни ответ человеку с этого и не пиши «готово».'); process.exitCode = 2; }
