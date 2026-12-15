#!/usr/bin/env node
// Композиция первого экрана: список композиций, жребий и проверка направления.
// Запуск: node napravlenie.mjs <файл, обычно .agents/design.md> [--chelovek номер]
// Сторонних пакетов нет. В файле скрипт меняет только раздел «Выбрано».
//
// Экран делают из материала проекта. До композиций автор выписывает в раздел «Материал» живое: слова
// людей, случаи, вещи из их рук, числа с парой «было — стало» — дословно и с источником. Скрипт сверяет
// выписанное с файлами проекта: пересказ стирает подробность, ради которой материал берут.
//
// Композиции называет автор, а не скрипт. В раздел «Композиции» он записывает, как может быть устроен
// экран: не меньше шести решений своими словами. У каждого — запись материала, на которой оно построено,
// чем его собрать и что в нём трудно сделать чисто, итог «беру» или «не беру» и, если «беру», набросок
// в три-четыре рамки. У каждой композиции с итогом «беру» своя запись материала: в жребий идут экраны
// о разном. Готового перечня композиций в скилле нет: перечень стал бы меню.
//
// Первый запуск — когда записаны материал и композиции. Скрипт проверяет запись и бросает жребий
// между композициями с итогом «беру». Почему жребий: из своих вариантов автор берёт привычный — он
// кажется самым обоснованным, и доводы для него находятся сами.
//
// Главная строка экрана — слова записи, на которой построена композиция: дословно, целиком или главной
// частью. Их называют уже в списке. После жребия остальные слова экрана пишет текстовый скилл; текст,
// который дал человек, остаётся как есть. Второй запуск — когда записаны текст и направление: ход, кадр
// и эскиз. Скрипт проверяет, что главная строка — слова записи, сверяет эскиз с наброском композиции
// и ищет в нём касания: строку, которая упирается в край вещи или заходит на неё краем.
// Шрифта нет: после проверки кадр ставят (раздел «Постановка»), а оформление выводят из готового кадра.
import { readFileSync, writeFileSync, existsSync, realpathSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomInt } from 'node:crypto';

// Эскиз: что где стоит на первом экране широкого окна и какого оно размера. Единица — процент окна:
// по ширине слева направо, по высоте сверху вниз. Строка эскиза: «что: от–до × от–до — чем сделана».
// Строки текста записаны в ёлочках, первой — главная; остальное — части кадра.
const NUMBER = '[-−–]?\\d+(?:[.,]\\d+)?';
const RANGE = `(${NUMBER})\\s*%?\\s*(?:–|—|-|−|…|\\.{2,3}|до)\\s*(${NUMBER})\\s*%?(?:\\s*(?:ширин[аы]|высот[аы])(?:\\s+окна)?)?`;
const ITEM = new RegExp(`^(.*?)\\s*[:=]\\s*${RANGE}\\s*(?:×|x|х|X|Х|\\*|на|;|,)\\s*${RANGE}\\s*(?:[—–\\-,;.]\\s*(.*))?$`);
const numberOf = (t) => parseFloat(String(t).replace(/[−–]/g, '-').replace(',', '.'));
export const isEskizLine = (line) => ITEM.test(String(line || '').replace(/^[\s>*•]*(?:[-–—]\s+)?/, '').replace(/\*\*/g, '').trim());
export function parseEskiz(text) {
  const items = [], bad = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.replace(/^[\s>*•]*(?:[-–—]\s+)?/, '').replace(/\*\*/g, '').trim();
    if (!line || /^\[[^\]]*\]$/.test(line) || /^<!--/.test(line)) continue;
    const m = line.match(ITEM);
    if (!m) { bad.push(line); continue; }
    const name = m[1].trim();
    const q = name.match(/[«"“„]\s*([^»"”“]+?)\s*[»"”“]/);
    items.push({ name: q ? q[1].replace(/\s*(?:…|\.{3})\s*$/, '').trim() : name.replace(/^\[|\]$/g, '').replace(/[.,;:\s]+$/, ''), quoted: Boolean(q), x1: numberOf(m[2]), x2: numberOf(m[3]), y1: numberOf(m[4]), y2: numberOf(m[5]), note: (m[6] || '').trim() });
  }
  return { items, bad };
}
// Рядом — значит в одной стопке: зазор между рамками не больше этого, в процентах окна.
export const NEAR_X = 10, NEAR_Y = 18;
const clipBox = (b) => ({ ...b, x1: Math.max(0, b.x1), x2: Math.min(100, b.x2), y1: Math.max(0, b.y1), y2: Math.min(100, b.y2) });
const areaOf = (b) => Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1) / 100; // в процентах окна
export const gapOf = (a, b) => ({ x: Math.max(0, Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2)), y: Math.max(0, Math.max(a.y1, b.y1) - Math.min(a.y2, b.y2)) });
export const isBeyond = (p) => p.x1 <= -5 || p.x2 >= 105 || p.y1 <= -5 || p.y2 >= 105;
// Фон — рамка на всё окно, которая не выходит за его края. Рамка больше окна — вещь, обрезанная краями.
export const isBack = (p) => areaOf(clipBox(p)) >= 85 && !isBeyond(p);
export const fmtBox = (b) => `${Math.round(b.x1)}–${Math.round(b.x2)} × ${Math.round(b.y1)}–${Math.round(b.y2)}`;
const cxOf = (b) => (b.x1 + b.x2) / 2, cyOf = (b) => (b.y1 + b.y2) / 2;
const centreIn = (b, t, slack) => cxOf(b) >= t.x1 - slack && cxOf(b) <= t.x2 + slack && cyOf(b) >= t.y1 - slack && cyOf(b) <= t.y2 + slack;
// Размер главной строки по её рамке: 0 — мелкая, 1 — средняя, 2 — крупная.
export const sizeOf = (b) => { const c = clipBox(b), w = c.x2 - c.x1, h = c.y2 - c.y1; return w >= 58 || h >= 30 ? 2 : w <= 32 && h <= 16 ? 0 : 1; };
export const RAZMER = ['мелкая', 'средняя', 'крупная'];
// Вещи эскиза: всё, кроме строк текста и фона.
export const veshchiOf = (items) => (items || []).filter((i) => !i.quoted && !isBack(i));
// Что записано в эскизе о главной строке: её размер и стоит ли она отдельно от остального текста.
export function ustroystvo(items) {
  const texts = (items || []).filter((i) => i.quoted), parts = (items || []).filter((i) => !i.quoted);
  const main = texts[0];
  if (!main) return null;
  const near = texts.slice(1).filter((t) => { const g = gapOf(main, t); return g.x <= NEAR_X && g.y <= NEAR_Y; });
  return { main, near, texts, parts, things: veshchiOf(items), alone: near.length === 0, size: sizeOf(main) };
}
export const ustrText = (u) => `главная строка ${RAZMER[u.size]}, ${u.alone ? 'стоит отдельно от остального текста' : 'стоит в стопке с другими строками'}; частей кадра, кроме фона, — ${u.things.length}`;

// Касание. Строка стоит либо на вещи, либо в стороне от неё. Плохо третье: она упирается в край вещи сбоку
// или заходит на неё краем — меньше чем на четверть. Единица любая, лишь бы у обеих рамок одна;
// sideGap — зазор сбоку, меньше которого строка считается упёршейся.
export function kasanie(t, p, sideGap) {
  const tw = t.x2 - t.x1, th = t.y2 - t.y1, pw = p.x2 - p.x1, ph = p.y2 - p.y1;
  if (!(tw > 0 && th > 0 && pw > 0 && ph > 0)) return null;
  const ox = Math.min(t.x2, p.x2) - Math.max(t.x1, p.x1), oy = Math.min(t.y2, p.y2) - Math.max(t.y1, p.y1);
  if (ox > 0 && oy > 0) {
    const dx = ox / Math.min(tw, pw), dy = oy / Math.min(th, ph);
    if (Math.min(dx, dy) >= 0.25) return null;
    return dx < dy ? { kind: 'kraem', axis: 'x', depth: dx, side: t.x1 < p.x1 ? 'left' : 'right' } : { kind: 'kraem', axis: 'y', depth: dy, side: t.y1 < p.y1 ? 'top' : 'bottom' };
  }
  if (ox <= 0 && -ox < sideGap && oy > 0.3 * Math.min(th, ph)) return { kind: 'upor', axis: 'x', gap: -ox, side: t.x1 < p.x1 ? 'left' : 'right' };
  return null;
}
export const KASANIE = 'Строка стоит либо в стороне от вещи — с зазором, который видно, — либо на ней уверенно, не меньше чем на четверть. У самого края она выглядит прилипшей.';
export function kasaniyaEskiza(items) {
  const out = [];
  const texts = (items || []).filter((i) => i.quoted);
  for (const p of veshchiOf(items)) for (const t of texts) {
    const k = kasanie(t, clipBox(p), 2);
    if (!k) continue;
    out.push(`В эскизе строка «${t.name.slice(0, 40)}» (${fmtBox(t)}) ${k.kind === 'upor' ? `упирается в край вещи «${p.name.slice(0, 40)}» (${fmtBox(p)}): зазор между рамками — ${Math.round(k.gap)} % ширины окна` : `заходит на вещь «${p.name.slice(0, 40)}» (${fmtBox(p)}) краем: на ${Math.round(k.depth * 100)} % своего размера`}. ${KASANIE} Поправь рамки.`);
  }
  return out;
}
// Эскиз уточняет набросок выбранной композиции, а не заменяет его: главная строка на том же месте
// и того же размера, вещи наброска стоят на своих местах. Новые части добавлять можно.
export function poNabrosku(komp, items) {
  const out = [];
  const nb = (komp.nabrosok && komp.nabrosok.items) || [];
  const want = nb.find((i) => i.quoted), main = (items || []).find((i) => i.quoted);
  if (!want || !main) return out;
  const tail = 'Эскиз уточняет набросок, а не заменяет его: жребий выбрал эту композицию, и собирается она.';
  if (!centreIn(main, want, 10)) out.push(`В наброске композиции ${komp.n} главная строка стоит в рамке ${fmtBox(want)}, в эскизе — в рамке ${fmtBox(main)}. ${tail}`);
  else if (sizeOf(main) !== sizeOf(want)) out.push(`В наброске композиции ${komp.n} главная строка ${RAZMER[sizeOf(want)]} — рамка ${fmtBox(want)}, в эскизе она ${RAZMER[sizeOf(main)]} — рамка ${fmtBox(main)}. ${tail}`);
  const things = veshchiOf(nb), have = veshchiOf(items);
  if (things.length) {
    const used = new Set(); let hit = 0;
    for (const t of things) {
      const a = areaOf(clipBox(t));
      const m = have.find((p) => { if (used.has(p)) return false; const b = areaOf(clipBox(p)); return centreIn(p, t, 12) && b >= a * 0.4 && b <= a * 2.5; });
      if (m) { used.add(m); hit++; }
    }
    const need = things.length >= 4 ? things.length - 1 : things.length;
    if (hit < need) out.push(`В наброске композиции ${komp.n} ${things.length === 1 ? 'вещь стоит в рамке' : `вещей ${things.length}, их рамки —`} ${things.map(fmtBox).join('; ')}. В эскизе на этих местах ${hit ? `найдено только ${hit}` : 'нет ни одной'}. Запиши каждую отдельной строкой в её рамке: что это в проекте и чем сделана. ${tail}`);
  }
  return out;
}
// Два наброска — один экран: главная строка на том же месте и того же размера, вещи на тех же местах.
function odinEkran(a, b) {
  const ma = a.find((i) => i.quoted), mb = b.find((i) => i.quoted);
  if (!ma || !mb) return false;
  if (Math.abs(cxOf(ma) - cxOf(mb)) > 8 || Math.abs(cyOf(ma) - cyOf(mb)) > 8 || sizeOf(ma) !== sizeOf(mb)) return false;
  const ta = veshchiOf(a), tb = veshchiOf(b);
  if (ta.length !== tb.length) return false;
  const used = new Set();
  for (const t of ta) {
    const s = areaOf(clipBox(t));
    const m = tb.find((p) => { if (used.has(p)) return false; const q = areaOf(clipBox(p)); return Math.abs(cxOf(p) - cxOf(t)) <= 10 && Math.abs(cyOf(p) - cyOf(t)) <= 10 && q >= s * 0.6 && q <= s * 1.6; });
    if (!m) return false;
    used.add(m);
  }
  return true;
}

// Эскиз знаками: окно 48×14, части кадра — строчными буквами, строки текста — прописными, фон — точками.
export function drawEskiz(items, cols = 48, rows = 14) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill(' '));
  const legend = [];
  const put = (it, ch) => {
    const x1 = Math.max(0, Math.min(cols - 1, Math.round(it.x1 / 100 * cols))), x2 = Math.max(x1 + 1, Math.min(cols, Math.round(it.x2 / 100 * cols)));
    const y1 = Math.max(0, Math.min(rows - 1, Math.round(it.y1 / 100 * rows))), y2 = Math.max(y1 + 1, Math.min(rows, Math.round(it.y2 / 100 * rows)));
    for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) grid[y][x] = ch;
  };
  const box = (it) => `${it.x1}–${it.x2} × ${it.y1}–${it.y2}`;
  const parts = (items || []).filter((i) => !i.quoted).sort((a, b) => areaOf(clipBox(b)) - areaOf(clipBox(a)));
  let k = 0;
  for (const p of parts) {
    const back = isBack(p);
    const ch = back ? '·' : 'abcdefghijklmnopqrstuvwxyz'[k++ % 26];
    put(p, ch); legend.push(`${ch} — ${p.name}: ${box(p)}${p.note ? ` — ${p.note}` : ''}`);
  }
  (items || []).filter((i) => i.quoted).forEach((t, i) => { const ch = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i % 26]; put(t, ch); legend.push(`${ch} — «${t.name}»: ${box(t)}`); });
  return ['+' + '-'.repeat(cols) + '+', ...grid.map((r) => '|' + r.join('') + '|'), '+' + '-'.repeat(cols) + '+', ...legend];
}
const wordCount = (t) => (String(t || '').match(/[\p{L}\p{N}]+/gu) || []).length;
// Строка заполнена, когда в ней есть что-то кроме подсказки в квадратных скобках.
const filled = (t) => String(t || '').replace(/\[[^\]]*\]/g, '').replace(/^[\s.:—–-]+/, '').trim();

// Сколько композиций нужно в списке и между сколькими бросают жребий.
export const MIN_KOMP = 6, MIN_BERU = 4;
const HEAD_FORM = `Человек: [кто открывает страницу и с какой мыслью — его словами, из материалов проекта]
Сообщение: [что в этой мысли должно измениться после первого экрана — одно предложение]`;
const MATERIAL_FORM = `## Материал

${HEAD_FORM}

1. «[дословно из материалов: слова человека, случай, вещь из его рук, число с парой «было — стало»]» — [чьё это и откуда: файл, отзыв, переписка, готовый экран, разговор]
2. «[следующая запись — и так всё живое, что есть]» — [откуда]`;
const KOMP_FORM = `### 1. [название своими словами]
Экран: [как устроен первый экран: что в нём главное, что крупно и что мелко, что с чем стоит]
Материал: [номер записи из раздела «Материал»] — главной строкой «[её слова дословно: целиком или главная часть, не короче четырёх слов подряд]»
Вещь: [первым словом — какая она, после тире — что это. «настоящая — [снимок или запись из материалов: какой файл]»; «нарисованная — [что на изображении: предмет или сцена из записи, где он лежит, висит или в чьих руках, откуда свет]»; «живая — [что она делает при человеке: что считает, что превращает из «было» в «стало», на какой выбор отвечает; раскрыть спрятанные строки — не в счёт]»; «слова — [вещи нет: чем набор один держит окно]»]
Исполнение: [чем собрать каждую часть — снимок, изображение, изображение без фона, рисунок кодом, набор, живое — и что здесь трудно сделать чисто; как упростишь, если не выйдет]
Итог: [«беру» — или «не беру — нечему: …», когда в материале нет того, что встаёт на главные места, — или «не беру — нечем: …», когда нужен настоящий снимок, документ или запись, которых нет]
Набросок:
- «главная строка»: [от–до % ширины окна] × [от–до % высоты]
- [вещь или изображение, без ёлочек: что это]: [от–до] × [от–до]
- «действие»: [от–до] × [от–до]`;
const LIST_FORM = `## Композиции

${KOMP_FORM}

### 2. [название]
[те же строки; набросок — только у тех, что берёшь]`;
const dirForm = (k, lead) => {
  const nb = (k && k.nabrosok && k.nabrosok.items) || [];
  const main = nb.find((i) => i.quoted), things = veshchiOf(nb), back = nb.find((i) => !i.quoted && isBack(i));
  return `## Направление
Опора: ${lead ? `материал ${lead.n} — «${String(lead.body || lead.text).replace(/\s+/g, ' ').slice(0, 160)}»` : '[запись материала, на которой построена выпавшая композиция, — дословно]'}
Ход: [сцена первого экрана: что человек видит или делает — и что после этого понимает о себе]
Кадр: [первый экран как одна картина: что занимает окно, что в ней главное и крупное, что мелкое, откуда свет и какой цвет её держит]
Эскиз:
- «[главная строка текста — первыми словами]»: ${main ? fmtBox(main) : '[от–до % ширины окна] × [от–до % высоты]'}
- «[каждая следующая строка текста, которая стоит на первом экране]»: [от–до % ширины окна] × [от–до % высоты]
${things.length ? things.map((t) => `- [${t.name.slice(0, 50)}: что это в проекте]: ${fmtBox(t)} — [${k && k.vid === 'ris' ? 'чем сделана: изображение или изображение без фона; лист со строками — набор кодом поверх изображения места' : k && k.vid === 'zhiv' ? 'чем сделана: живое — и что она делает при человеке' : k && k.vid === 'nast' ? 'чем сделана: снимок — какой файл' : 'чем сделана: снимок, изображение, изображение без фона, рисунок кодом, набор, живое'}]`).join('\n') : '- [часть кадра: что это]: [от–до] × [от–до] — [чем сделана: снимок, изображение, изображение без фона, рисунок кодом, набор, живое]'}
- [фон${back ? ` — ${back.name.slice(0, 40)}` : ', если он есть: что это'}]: 0–100 × 0–100 — [${k && k.vid === 'ris' ? 'чем сделан: изображение — место, где вещь лежит, висит или стоит; или цвет, если вещь сама изображение' : 'чем сделан: изображение, цвет, рисунок кодом'}]`;
};

// Постановка кадра: записывается после выбора, до изображения и до кода.
const STAGE = ['Средство', 'Сюжет', 'Манера', 'Композиция', 'Цвет', 'Код'];
export const STAGE_FORM = `## Постановка
Средство: [чем сделана каждая часть эскиза: настоящий снимок из материалов — файл; изображение из генератора; изображение без фона; рисунок кодом; набор; живое — и почему здесь оно сильнейшее]
Сюжет: [что в кадре: подробность этого проекта, которой нет у соседа по отрасли; что главное и крупное, что на втором плане]
Манера: [как снято или нарисовано и что в проекте даёт этому причину; чем кадр не похож на первую картинку по названию отрасли]
Композиция: [эскиз словами: что с чем связано и почему строки стоят у своего; что меняется на узком окне — что остаётся в первом экране, что уходит ниже]
Цвет: [три-четыре цвета кадра словами; из них выйдет палитра страницы]
Код: [что в кадре делает код: ставит части и строки по эскизу, какие слои разведены, что движется, что отвечает, что считается при человеке; новых слов код не добавляет]`;
// Строка постановки заполнена, когда в ней есть что-то кроме подсказки в квадратных скобках.
function stageOf(lines) {
  const found = {};
  for (const l of lines) {
    const name = STAGE.find((n) => new RegExp(`^${n}(?![а-яё])`, 'i').test(l));
    if (name && !(name in found)) found[name] = l.replace(new RegExp(`^${name}`, 'i'), '').replace(/^[\s.:—–-]+/, '').trim();
  }
  const missing = STAGE.filter((n) => !(found[n] || '').replace(/\[[^\]]*\]/g, '').trim());
  return { found, missing, written: lines.length > 0, ready: lines.length > 0 && !missing.length };
}
// Сцена доведена до конца, когда сказано, что человек после увиденного понимает.
const UNDERSTANDS = /поним|пойм|узна[ёею]|убежда|убеди|осозна|выясня|обнаруж|чувству|перестаёт|перестает|успока|вер[ия]т|знает|замеча|решает|соглаша|получает ответ|отвеча/i;

const NOT_FONTS = new Set(['google fonts', 'google', 'fonts', 'css', 'html', 'cta', 'telegram', 'h1', 'h2', 'px', 'ui']);

const hexToRgb = (hex) => { let h = hex.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const toLab = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const [R, G, B] = [f(r), f(g), f(b)];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const q = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * q(Y) - 16, 500 * (q(X) - q(Y)), 200 * (q(Y) - q(Z))];
};
export const distance = (a, b) => { const x = toLab(hexToRgb(a)), y = toLab(hexToRgb(b)); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

// Словесное описание цвета: светлота и тон. По нему видно, когда две палитры — оттенки одной.
export function describe(hex) {
  const [L, a, b] = toLab(hexToRgb(hex));
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI; if (h < 0) h += 360;
  const tone = L >= 80 ? 'светлый' : L <= 35 ? 'тёмный' : 'средний';
  const hue = h >= 345 || h < 40 ? 'красный' : h < 70 ? 'оранжевый' : h < 105 ? 'жёлтый' : h < 165 ? 'зелёный' : h < 215 ? 'бирюзовый' : h < 290 ? 'синий' : 'фиолетовый';
  if (tone === 'светлый' && C < 15) return `светлый ${C < 2 ? 'нейтральный' : b >= 2 && a > -b ? 'тёплый' : 'холодный'}`;
  return `${tone} ${C < 4 ? 'нейтральный' : hue}`;
}

function roles(segment) {
  const found = [...segment.matchAll(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/g)].map((m) => ({ hex: m[0].toUpperCase(), at: m.index, end: m.index + m[0].length }));
  const colors = [...new Set(found.map((f) => f.hex))];
  if (!colors.length) return { colors };
  const clause = (from, to) => segment.slice(from, to);
  const before = found.map((f, i) => clause(i ? found[i - 1].end : 0, f.at).split(/[,;.\n]/).pop());
  const after = found.map((f, i) => clause(f.end, i + 1 < found.length ? found[i + 1].at : segment.length).split(/[,;.\n]/)[0]);
  // Роль названа либо перед значением («фон #F4F1EA»), либо после него («#F4F1EA — фон»).
  const [named, other] = before.some((t) => /фон|текст|кноп|акцент/i.test(t)) ? [before, after] : [after, before];
  const pick = (re, list) => { const i = list.findIndex((t) => re.test(t)); return i >= 0 ? found[i].hex : null; };
  const bg = pick(/фон/i, named) || colors[0];
  const rest = colors.filter((c) => c !== bg);
  const light = (c) => toLab(hexToRgb(c))[0];
  const ink = pick(/текст/i, named) || pick(/текст/i, other) || [...rest].sort((x, y) => Math.abs(light(y) - light(bg)) - Math.abs(light(x) - light(bg)))[0] || null;
  const chroma = (c) => { const [, a, b] = toLab(hexToRgb(c)); return Math.hypot(a, b); };
  const accent = pick(/кноп|акцент/i, named) || pick(/кноп|акцент/i, other) || rest.filter((c) => c !== ink).sort((x, y) => chroma(y) - chroma(x))[0] || null;
  return { colors, bg, ink, accent };
}

function fontNames(segment) {
  const names = [];
  segment = segment.split(/вместо|в отличие|отлича/i)[0];
  for (const m of segment.matchAll(/[A-Z][A-Za-z]+(?:[ -][A-Z][A-Za-z]+){0,3}/g)) {
    const name = m[0].trim();
    if (!NOT_FONTS.has(name.toLowerCase()) && !names.some((n) => n.toLowerCase() === name.toLowerCase())) names.push(name);
  }
  return names;
}

// Текст экрана — вход для дизайна: его дал человек или написал текстовый скилл. Он записан в разделе
// «Текст»: новой публичной странице — после жребия, до направления. Просмотр сверяет со словами этого раздела слова страницы: дизайн слов не добавляет.
export const normText = (t) => String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function tekstPrint(lines) {
  let h = 0x811c9dc5;
  for (const ch of normText(lines.join(' '))) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const strok = (n) => { const a = n % 10, b = n % 100; return `${n} ${a === 1 && b !== 11 ? 'строка' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'строки' : 'строк'}`; };
export const TEKST_FORM = `## Текст
Источник: [текст дал человек — где он лежит; написан по скиллу promo, ux-copy или statya; написан напрямую — текстового скилла в среде нет]

[слова экрана как их прочитает человек: по строке на элемент, в порядке чтения]`;
export const sameText = (a, b) => {
  const words = (t) => new Set(t.toLowerCase().replace(/ё/g, 'е').match(/[\p{L}\p{N}]{3,}/gu) || []);
  const x = words(a), y = words(b); if (!x.size || !y.size) return false;
  const common = [...x].filter((w) => y.has(w)).length;
  return common / Math.min(x.size, y.size) >= 0.7;
};


// Отпечаток наброска выбранной композиции: скрипт записывает его рядом с выбором и потом сверяет,
// чтобы выпавшую композицию нельзя было незаметно перерисовать в привычную.
const fnv = (s) => { let h = 0x811c9dc5; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
export const nabrosokPrint = (k) => fnv(((k.nabrosok && k.nabrosok.items) || []).map((i) => `${i.quoted ? 't' : 'p'}:${Math.round(i.x1)},${Math.round(i.x2)},${Math.round(i.y1)},${Math.round(i.y2)}`).join('|'));

const KLINES = [
  ['ekran', 'Экран', /^Экран(?![а-яё])/i],
  ['proekt', 'Материал', /^(?:Материал|Проект)(?![а-яё])/i],
  ['veshch', 'Вещь', /^Вещь(?![а-яё])/i],
  ['isp', 'Исполнение', /^Исполнени[ея](?![а-яё])/i],
  ['itog', 'Итог', /^Итог(?![а-яё])/i],
  ['nabrosok', 'Набросок', /^Наброс(?:о)?к(?![а-яё])/i],
];
const DLINES = [
  ['hod', 'Ход', /^Ход(?![а-яё])/i],
  ['kadr', 'Кадр', /^Кадр(?![а-яё])/i],
  ['eskiz', 'Эскиз', /^Эскиз(?![а-яё])/i],
];
const SERVICE = /^(Материал|Текст|Композиции|Выбрано|Направление|Постановка|Оформление|Экраны)(?![а-яё])/i;

// Строка «Экран 2: …» в разделе «Текст» открывает слова следующего экрана и закрывает блок «На вещи» предыдущего.
const EKRAN_MARK = /^Экран\s+[1-9][0-9]?\s*(?:[.:(—–-].*)?$/i;
// Раздел «Экраны»: порядок работы над страницей в несколько экранов и план — по строке на экран с состоянием.
// Строка с квадратными скобками — незаполненная форма.
export function ekranyOf(lines) {
  const items = []; let mode = '';
  for (const l of lines) {
    const p = l.match(/^Порядок(?:\s+работы)?\s*[:—–-]\s*(.+)$/i);
    if (p) { mode = /\[[^\]]*\]/.test(p[1]) || /не\s+выбран/i.test(p[1]) ? '' : /по\s+экранам|поэкранн|по\s+одному/i.test(p[1]) ? 'po-ekranam' : /вс[её]\s+сразу|целиком/i.test(p[1]) ? 'srazu' : ''; continue; }
    const m = l.match(/^([1-9][0-9]?)\s*[.)]\s*(.+)$/);
    if (!m || /\[[^\]]*\]/.test(m[2])) continue;
    const t = m[2].trim();
    items.push({ n: +m[1], text: t.replace(/\s*[—–-]\s*(?:не\s+начат|собран|принят)[^—–]*$/i, '').trim() || t, state: /не\s+начат/i.test(t) ? 'net' : /не\s+принят/i.test(t) ? 'sobran' : /принят/i.test(t) ? 'prinyat' : /собран/i.test(t) ? 'sobran' : 'net' });
  }
  return { written: lines.length > 0, mode, items };
}
export const ekranyText = (e) => {
  const c = (s) => e.items.filter((i) => i.state === s).length;
  return `Экраны по записи: ${e.items.length} — принято ${c('prinyat')}, собрано ${c('sobran')}, не начато ${c('net')}. Порядок: ${e.mode === 'po-ekranam' ? 'по экранам, один за ответ' : e.mode === 'srazu' ? 'все сразу' : 'не выбран'}.`;
};

// Разбор файла: разделы «Материал», «Композиции», «Выбрано», «Текст», «Направление», «Постановка», «Оформление».
// Строки после пометки «На вещи:» в разделе «Текст» — содержимое вещи: это не строки экрана.
export function parse(text) {
  const lines = text.split(/\r?\n/);
  const kompozitsii = [];
  const chosenLines = [], styleLines = [], stageLines = [], tekstLines = [], tekstAll = [], veshchLines = [], material = [], ekranyLines = [];
  let tekstWritten = false, tekstSource = '', naVeshchi = false;
  let section = null, item = null, layer = null, message = '', person = '', dir = null;
  const strip = (line) => line.replace(/^[\s#>*\-–•]+/, '').replace(/^(\*\*|__)/, '').trim();
  for (const line of lines) {
    const bare = strip(line), clean = bare.replace(/\*\*/g, '').replace(/__/g, '').trim();
    const isHeading = /^\s{0,3}#{1,4}\s/.test(line) || /^\s*\*\*[^*]+\*\*\s*$/.test(line);
    const top = /^\s{0,3}#{1,2}\s/.test(line);
    const numbered = isHeading ? clean.match(/^(?:Композиция\s*)?(?:№\s*)?([1-9][0-9]?)\s*[.):—–-]\s*(.*)$/i) : null;
    // Раздел «Текст» кончается на следующем заголовке первого-второго уровня или на заголовке с номером.
    if (section === 'tekst' && !top && !numbered) {
      const src = clean.match(/^Источник\s*[:—–-]\s*(.*)$/i);
      if (src && !tekstSource) tekstSource = src[1].trim();
      else if (clean && !/^<!--/.test(clean) && !/^\[[^\]]*\]$/.test(clean)) {
        tekstAll.push(clean);
        const nv = clean.match(/^На вещи\s*(?:[:—–-]\s*(.*))?$/i);
        if (EKRAN_MARK.test(clean)) naVeshchi = false;
        else if (nv) { naVeshchi = true; if (nv[1] && nv[1].trim()) veshchLines.push(nv[1].trim()); }
        else (naVeshchi ? veshchLines : tekstLines).push(clean);
      }
      continue;
    }
    // Раздел «Экраны»: его строки не выбор и не композиции, с каких бы слов и цифр они ни начинались.
    if (section === 'ekrany' && !isHeading) { if (clean && !/^<!--/.test(clean)) ekranyLines.push(clean); continue; }
    if (/^Выбрано/i.test(clean)) { section = 'chosen'; item = null; layer = null; }
    else if (numbered && section !== 'dir' && section !== 'material' && section !== 'ekrany') { item = { n: +numbered[1], title: numbered[2].trim(), layers: {} }; kompozitsii.push(item); section = 'komp'; layer = null; continue; }
    else if (isHeading && SERVICE.test(clean)) {
      item = null; layer = null;
      if (/^Текст(\s+(первого\s+)?(экрана|страницы))?\s*$/i.test(clean)) { section = 'tekst'; tekstWritten = true; naVeshchi = false; }
      else if (/^Материал\s*$/i.test(clean)) section = 'material';
      else if (/^Композиции\s*$/i.test(clean)) section = 'komp';
      else if (/^Направление(?![а-яё])/i.test(clean)) { section = 'dir'; if (!dir) dir = { title: clean.replace(/^Направление\s*[.:—–-]?\s*/i, '').trim(), layers: {} }; }
      else if (/^Постановка(?:\s+кадра)?\s*$/i.test(clean)) section = 'stage';
      else if (/^Оформление\s*$/i.test(clean)) section = 'style';
      else if (/^Экраны\s*$/i.test(clean)) section = 'ekrany';
      else section = null;
      continue;
    } else if (top) { section = null; item = null; layer = null; continue; }
    if (section === 'ekrany') { if (clean && !/^<!--/.test(clean)) ekranyLines.push(clean); continue; }
    if (section === 'chosen') { if (clean && !/^<!--/.test(clean)) chosenLines.push(clean); continue; }
    if (section === 'style') { if (clean && !/^<!--/.test(clean)) styleLines.push(clean); continue; }
    if (section === 'stage') { if (clean && !/^<!--/.test(clean)) stageLines.push(clean); continue; }
    if (!message) { const m = clean.match(/^Сообщение\s*[:—–-]\s*(.+)$/i); if (m) { message = m[1].trim(); continue; } }
    if (!person && !item) { const m = clean.match(/^Человек\s*[:—–-]\s*(.+)$/i); if (m) { person = m[1].trim(); continue; } }
    if (section === 'material') {
      const m = clean.match(/^(?:Материал\s*)?(?:№\s*)?([1-9][0-9]?)\s*[.):]\s*(.+)$/i);
      if (m) material.push({ n: +m[1], text: m[2].trim() });
      else if (clean && material.length && !/^<!--/.test(clean) && !/^\[[^\]]*\]$/.test(clean)) material[material.length - 1].text += ' ' + clean;
      continue;
    }
    if (section === 'dir') {
      if (isHeading) { if (!dir.title) dir.title = (numbered ? numbered[2] : clean).trim(); continue; }
      if (layer === 'eskiz' && isEskizLine(line)) { dir.layers.eskiz += '\n' + line; continue; }
      const hit = DLINES.find(([key, , re]) => re.test(clean) && !(key in dir.layers));
      if (hit) { layer = hit[0]; dir.layers[layer] = clean.replace(hit[2], '').replace(/^[\s.:*_—–-]+/, ''); continue; }
      if (/^Опора(?![а-яё])/i.test(clean)) { layer = null; continue; }
      if (layer) dir.layers[layer] += '\n' + line;
      continue;
    }
    if (!item) continue;
    if (layer === 'nabrosok' && isEskizLine(line)) { item.layers.nabrosok += '\n' + line; continue; }
    const hit = KLINES.find(([key, , re]) => re.test(clean) && !(key in item.layers));
    if (hit) { layer = hit[0]; item.layers[layer] = clean.replace(hit[2], '').replace(/^\s*\([^)]*\)/, '').replace(/^[\s.:*_—–-]+/, ''); continue; }
    if (layer) item.layers[layer] += '\n' + line;
  }
  for (const k of kompozitsii) {
    k.nabrosok = parseEskiz(k.layers.nabrosok || '');
    const it = filled(k.layers.itog).replace(/^[«"“„\s]+/, '');
    k.beru = /^(?:не|нет)(?![а-яё])/i.test(it) ? false : /^(?:беру|да|годится|подходит)(?![а-яё])/i.test(it) ? true : null;
    k.prichina = k.beru === false ? (/нечему(?![а-яё])/i.test(it) ? 'нечему' : /нечем(?![а-яё])/i.test(it) ? 'нечем' : '') : '';
    k.missing = KLINES.filter(([key]) => ['ekran', 'proekt', 'isp', 'itog'].includes(key) && !filled(k.layers[key])).map(([, label]) => label);
    // Запись материала, на которой построен экран: номер в начале строки «Материал».
    const lead = filled(k.layers.proekt).match(/^\s*(?:(?:материал[а-яё]*|запис[а-яё]*)\s*)?(?:№\s*)?((?:[1-9][0-9]?)(?:\s*(?:,|и|\+)\s*(?:№\s*)?[1-9][0-9]?)*)(?![0-9])/i);
    k.materialy = lead ? (lead[1].match(/[1-9][0-9]?/g) || []).map(Number) : [];
    k.opora = k.materialy.length ? k.materialy[0] : null;
    k.slova = [...filled(k.layers.proekt).matchAll(/«([^«»]+)»/g)].map((x) => x[1].trim());
    // Какая у экрана вещь: первое слово строки «Вещь».
    const v = filled(k.layers.veshch).replace(/^[«"“„\s]+/, '');
    k.vid = /^настоящ/i.test(v) ? 'nast' : /^нарисован/i.test(v) ? 'ris' : /^жив/i.test(v) ? 'zhiv' : /^слов/i.test(v) ? 'slova' : null;
  }
  // Материал: дословная часть записи — в ёлочках, после тире — откуда она.
  for (const m of material) {
    const open = m.text.indexOf('«'), cut = m.text.search(/»\s*(?:[—–-]|\(|$)/), last = m.text.lastIndexOf('»');
    const close = open >= 0 && cut > open ? cut : last;
    if (open >= 0 && close > open) { m.body = m.text.slice(open + 1, close).replace(/[«»]/g, ' ').replace(/\s+/g, ' ').trim(); m.src = m.text.slice(close + 1).replace(/^[\s—–\-:,.()]+/, '').trim(); }
    else { const q = m.text.match(/["“]([^"”]{6,})["”]\s*(.*)$/); m.body = q ? q[1].trim() : ''; m.src = (q ? q[2] : m.text).replace(/^[\s—–\-:,.()]+/, '').trim(); }
  }
  // Раздел «Направление» написан, когда в нём заполнена хотя бы одна строка: пустой заголовок из заготовки файла не в счёт.
  if (dir && !DLINES.some(([key]) => filled(dir.layers[key]))) dir = null;
  if (dir) {
    dir.eskiz = parseEskiz(dir.layers.eskiz || '');
    dir.ustr = ustroystvo(dir.eskiz.items);
    dir.missing = DLINES.filter(([key]) => !filled(dir.layers[key])).map(([, label]) => label);
  }
  // Оформление: палитра и шрифт, выведенные из готового кадра.
  const pick = (re) => styleLines.filter((l) => re.test(l)).join(' ');
  const style = styleLines.length ? { ...roles(pick(/^(Палитра|Цвета?)(?![а-яё])/i) || styleLines.join(' ')), fonts: fontNames(pick(/^(Шрифты?|Гарнитуры?|Типографика)(?![а-яё])/i)) } : null;
  // Кем сделан выбор и что записано рядом с ним.
  const chosenText = chosenLines.join(' ').replace(/^Выбрано[\s:—–-]*/i, '');
  const cm = chosenText.match(/Композици[а-яё]*\s*(?:№\s*)?([1-9][0-9]?)(?![0-9])/i);
  const chosen = cm ? +cm[1] : null;
  const who = '(?:человек|заказчик|клиент|пользовател[а-яё]*)';
  const chosenBy = chosen === null ? '' : /жреби/i.test(chosenText) ? 'жребий' : new RegExp(`выбра[а-яё]*\\s+${who}|${who}\\s+выбра`, 'i').test(chosenText) ? 'человек' : 'автор';
  const np = chosenText.match(/Набросок\s*[—–-]\s*отпечаток\s+([0-9a-f]{8})/i);
  const tp = chosenText.match(/Текст\s*[—–-][^.]*?отпечаток\s+([0-9a-f]{8})/i);
  const tekst = { written: tekstWritten, source: /^\[[^\]]*\]$/.test(tekstSource) ? '' : tekstSource, lines: tekstLines, veshch: veshchLines, print: tekstPrint(tekstAll), chosenPrint: tp ? tp[1].toLowerCase() : '' };
  tekst.changed = Boolean(tekst.chosenPrint && tekst.chosenPrint !== tekst.print);
  const komp = chosen === null ? null : kompozitsii.find((k) => k.n === chosen) || null;
  return { kompozitsii, material, komp, dir, chosen, chosenWhy: chosenText, chosenBy, chosenNabrosok: np ? np[1].toLowerCase() : '', message, person, style, stage: stageOf(stageLines), tekst, ekrany: ekranyOf(ekranyLines) };
}

// Слова для сверки: строчные, без «ё» и знаков.
export const normWords = (t) => String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
// Текстовые файлы проекта: по ним видно, выписан материал дословно или пересказан.
export function projectCorpus(file) {
  let root = dirname(resolve(file));
  if (/^\.agents$/i.test(root.split(/[\\/]/).pop())) root = dirname(root);
  const parts = [], files = [];
  let total = 0;
  const walk = (dir, depth) => {
    let names = [];
    try { names = readdirSync(dir).sort(); } catch { return; }
    for (const name of names) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const p = join(dir, name);
      let st;
      try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (depth < 3) walk(p, depth + 1); continue; }
      if (!/\.(txt|md|markdown|csv|tsv|json|html?|rtf|ya?ml)$/i.test(name) || st.size > 1500000 || total > 6000000) continue;
      try {
        let t = readFileSync(p, 'utf8');
        if (/\.html?$/i.test(name)) t = t.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
        parts.push(normWords(t)); files.push(name); total += st.size;
      } catch { /* не текст */ }
    }
  };
  walk(root, 0);
  return { text: ' ' + parts.join(' \n ') + ' ', files, root };
}
// Самая длинная цепочка слов записи, которая стоит в файлах проекта подряд.
function longestRun(words, corpus) {
  let best = 0;
  for (let i = 0; i < words.length && words.length - i > best; i++) {
    let j = i + 1;
    while (j <= words.length && corpus.includes(' ' + words.slice(i, j).join(' ') + ' ')) j++;
    best = Math.max(best, j - 1 - i);
  }
  return best;
}
const NOT_IN_FILES = /разговор|со слов|созвон|в чате|сказал[а-яё]*\s+(?:в|по|на)\s|снимк|фото|скриншот|видео|аудио|\.(png|jpe?g|webp|gif|svg|pdf|docx?|xlsx?|pptx?|mp4|mov|mp3|m4a)(?![a-zа-я])/i;
// Чем раздел «Материал» плох: пересказ вместо дословного, слова не из материалов, записей мало.
export function materialProblems({ material }, file) {
  const out = [];
  if (!material.length) return out;
  const corpus = projectCorpus(file);
  const twice = [...new Set(material.filter((m) => material.filter((o) => o.n === m.n).length > 1).map((m) => m.n))];
  if (twice.length) out.push(`Номера записей материала не повторяются. Дважды стоит: ${twice.join(', ')}.`);
  for (const m of material) {
    const words = normWords(m.body).split(' ').filter(Boolean);
    if (!m.body) { if (!NOT_IN_FILES.test(m.text)) out.push(`Материал ${m.n} записан пересказом: дословных слов в ёлочках нет. Выпиши так, как сказано в материалах: пересказ стирает подробность, ради которой материал берут. То, что видно на снимке, назови вместе с именем файла.`); continue; }
    if (words.length < 2) { out.push(`Материал ${m.n} — одно слово. Запись материала — слова человека, случай, вещь с её подробностью или число вместе с тем, что оно считает.`); continue; }
    if (!corpus.files.length || NOT_IN_FILES.test(m.src)) continue;
    if (longestRun(words, corpus.text) < Math.min(4, words.length)) out.push(`Материал ${m.n}: слов «${m.body.slice(0, 70)}${m.body.length > 70 ? '…' : ''}» в файлах проекта нет (смотрел: ${corpus.files.slice(0, 4).join(', ')}${corpus.files.length > 4 ? ` и ещё ${corpus.files.length - 4}` : ''}). Материал выписывают дословно — так, как сказано. Если это из разговора с человеком или со снимка, скажи это после тире.`);
  }
  return out;
}
const wordsOf = (t) => normWords(t).split(' ').filter(Boolean);
// Сколько слов записи подряд должно стоять в строке, чтобы она была её словами, а не пересказом.
export const needOf = (rec) => Math.min(4, wordsOf(rec && rec.body).length);
export const slovaZapisi = (line, rec) => Boolean(rec && rec.body) && longestRun(wordsOf(line), ' ' + wordsOf(rec.body).join(' ') + ' ') >= needOf(rec);
const GIVEN = /дал[аи]?\s+(?:человек|заказчик|клиент|пользовател)|(?:человек|заказчик|клиент|пользовател)[а-яё]*\s+дал|текст\s+(?:человека|заказчика|клиента|пользователя)/i;
// Стоят ли слова записи главной строкой экрана.
export function tekstBezMateriala({ komp, material, tekst, dir }) {
  const lead = komp && material ? material.find((m) => m.n === komp.opora) : null;
  if (!lead || !lead.body || !needOf(lead) || !tekst || !tekst.lines.length || GIVEN.test(tekst.source || '')) return [];
  const what = `запись материала ${lead.n} — «${lead.body.slice(0, 120)}${lead.body.length > 120 ? '…' : ''}»`;
  const rule = 'Главная строка экрана — слова записи: дословно, целиком или главной частью, не короче четырёх слов подряд. Пересказ делает из неё название функции. Что это за продукт и для кого, человек читает рядом — эти строки пишет текстовый скилл.';
  const has = tekst.lines.filter((l) => slovaZapisi(l, lead));
  if (!has.length) return [`В словах экрана нет слов, на которых построена выбранная композиция: ${what}. ${rule} Если текст дал человек и менять его нельзя, скажи это в строке «Источник».`];
  const first = dir && dir.eskiz && dir.eskiz.items[0] && dir.eskiz.items[0].quoted ? dir.eskiz.items[0] : null;
  const mainLine = first ? tekst.lines.find((l) => normText(l).includes(normText(first.name))) : '';
  if (mainLine && !slovaZapisi(mainLine, lead)) return [`Главной строкой стоит «${mainLine.slice(0, 90)}», а слова записи — в строке «${has[0].slice(0, 90)}». ${rule} Поставь слова записи главной строкой: первой в эскизе и самой крупной на экране.`];
  return [];
}

// Вещь экрана бывает настоящей, нарисованной или живой; или её нет, и окно держит набор.
// Образец — условная таблица или окно продукта, набранные кодом на ровном цвете, — не вещь.
export const VID = { nast: 'настоящая', ris: 'нарисованная', zhiv: 'живая', slova: 'слова' };
// Что это за вещь — строка «Вещь» без первого слова, которое называет её вид.
export const chtoVeshch = (k) => String(filled(k && k.layers && k.layers.veshch)).replace(/\s+/g, ' ').replace(/^[«"“„\s]*[а-яё]+\s*[—–:-]\s*/i, '').trim();
const M_SNIMOK = /снимок|снимк|фотограф|фото(?![а-яё])|видео/i;
const M_IZO = /изображени|иллюстрац|генератор/i;
const M_RISUNOK = /рисун|нарисован|svg|холст|canvas/i;
const M_ZHIV = /жив(?:ое|ая|ой|ые|ым)(?![а-яё])|считает|пересчит|отвеча|движ|анимац/i;
const NECHEM = /не\s+созда|нечем|нет\s+инструмент|не\s+умее|не\s+умею|недоступ/i;
const OBRAZETS = 'Таблица, список или окно продукта, набранные кодом на ровном цвете, — образец: он не настоящий, не нарисован и ничего не делает.';
// Чем эскиз расходится с видом вещи выбранной композиции.
export function veshchProblems({ komp, dir }) {
  if (!komp || !komp.vid || komp.vid === 'slova' || !dir || !dir.eskiz || dir.eskiz.bad.length) return [];
  const notes = dir.eskiz.items.filter((i) => !i.quoted).map((p) => p.note || '');
  const what = chtoVeshch(komp).slice(0, 150);
  const own = filled(komp.layers.veshch) + ' ' + filled(komp.layers.isp) + ' ' + notes.join(' ');
  if (komp.vid === 'nast' && !notes.some((n) => M_SNIMOK.test(n))) return [`Вещь выбранной композиции — настоящая: «${what}», а в эскизе ни одна часть не сделана снимком или записью из материалов. Назови у части после тире «снимок» и файл. ${OBRAZETS} Вид вещи после жребия не меняют.`];
  if (komp.vid === 'ris') {
    if (notes.some((n) => M_SNIMOK.test(n) || M_IZO.test(n))) return [];
    if (!notes.some((n) => M_RISUNOK.test(n))) return [`Вещь выбранной композиции — нарисованная: «${what}», а в эскизе все части — набор, таблица и цвет. Нарисованную вещь делает изображение: предмет или сцена из записи с местом, светом и материалом. Место — стол, стену, доску — проси изображением на всё окно; лист или документ на нём собирай кодом, бумагой с тенью и краем. ${OBRAZETS} Вид вещи после жребия не меняют.`];
    if (!NECHEM.test(own)) return [`Вещь выбранной композиции — нарисованная: «${what}», а в эскизе она — рисунок кодом. Людей, свет, материал и пространство код рисует неловко: если ты умеешь создавать изображения, сделай её изображением. Рисунок кодом — запасной путь, когда изображений среда не создаёт: тогда допиши это к части после тире — «рисунок кодом: изображений среда не создаёт» — и рисуй сцену, а не блок с таблицей.`];
    return [];
  }
  if (komp.vid === 'zhiv' && !notes.some((n) => M_ZHIV.test(n))) return [`Вещь выбранной композиции — живая: «${what}», а в эскизе ни у одной части не сказано «живое». Назови у части после тире «живое» и что она делает при человеке: что считает, на что отвечает, что движется. ${OBRAZETS} Вид вещи после жребия не меняют.`];
  return [];
}

// Запись без композиций: автор явно решил, что это рабочий экран, форма или статья, и сказал почему.
export function bezKompozitsiy(text) {
  const m = String(text || '').match(/^[ \t>*-]*Композиции:\s*не нужны\s*[—–-]\s*(\S.{7,})$/mi);
  return m ? m[1].trim() : '';
}
export function readNapravlenie(file) {
  if (!file || !existsSync(file)) return null;
  try { const parsed = parse(readFileSync(file, 'utf8')); return parsed.kompozitsii.length || parsed.dir ? { file, ...parsed } : null; } catch { return null; }
}

// Изменён ли после выбора набросок выпавшей композиции.
export function changedAfterChoice({ komp, chosenNabrosok }) {
  if (!komp || !chosenNabrosok) return '';
  return nabrosokPrint(komp) === chosenNabrosok ? '' : `набросок композиции ${komp.n} изменён.`;
}
// Чем эскиз направления расходится с выбранной композицией и какие в нём касания.
export function eskizProblems({ komp, dir }) {
  if (!komp || !dir || !dir.eskiz || dir.eskiz.bad.length) return [];
  return [...poNabrosku(komp, dir.eskiz.items), ...kasaniyaEskiza(dir.eskiz.items)];
}

// Служебный раздел файла: если он уже есть, заменяется его содержимое; иначе раздел дописывается в конец.
export function writeSection(file, title, line) {
  const text = readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => new RegExp(`^\\s{0,3}#{1,4}\\s*${title}\\s*$`, 'i').test(l));
  if (at < 0) { writeFileSync(file, text.replace(/\s*$/, '') + `\n\n## ${title}\n${line}\n`); return; }
  let end = at + 1;
  while (end < lines.length && !/^\s{0,3}#{1,4}\s/.test(lines[end])) end++;
  lines.splice(at + 1, end - at - 1, '', line, ...(end < lines.length ? [''] : []));
  writeFileSync(file, lines.join('\n').replace(/\s*$/, '') + '\n');
}

function main() {
  const say = (s = '') => console.log(s);
  const args = process.argv.slice(2);
  const at = args.indexOf('--chelovek');
  const byHuman = at >= 0 ? args.splice(at, 2)[1] : null;
  const file = args[0];
  const SPRAVKA = [
    'Запуск из папки проекта: node <папка скилла>/scripts/napravlenie.mjs .agents/design.md [--chelovek номер]',
    '',
    'Скрипт запускают дважды, одной и той же командой.',
    '1. До первого запуска запиши в .agents/design.md разделы «Материал» и «Композиции». Заготовка файла — assets/design-template.md, как писать — references/soderzhanie.md и references/kompozitsiya.md. Скрипт сверит материал с файлами проекта, проверит список, бросит жребий между композициями с итогом «беру», запишет раздел «Выбрано» и скажет, что писать дальше.',
    '2. До второго запуска допиши разделы «Текст» и «Направление» под выпавшую композицию. Скрипт проверит главную строку, вещь и эскиз.',
    'Потом — постановка, страница и проверка готового: node <папка скилла>/scripts/prosmotr.mjs <файл страницы>.',
    'У страницы в несколько экранов первый экран показывают человеку, остальные собирают после его ответа. Перед каждым следующим экраном допиши его слова в конец раздела «Текст», под строкой «Экран 2: …» с его номером, и запусти скрипт ещё раз: он проверит строки и примет текст.',
    '',
    'Ключ «--chelovek номер» — когда композицию назвал человек, а не жребий.',
    'Страницу до первого запуска не собирай: без записи выходит первый пришедший экран, и просмотр её не примет.',
  ].join('\n');
  if (!file || /^-/.test(file)) { say(SPRAVKA); process.exit(file && !/^(--help|-h)$/.test(file) ? 1 : 0); }
  if (!existsSync(file)) { say(`Файл не найден: ${resolve(file)}. Путь к файлу считается от папки, из которой запущен скрипт: запускай его из папки проекта. Сначала запиши в файл материал и композиции.`); process.exit(1); }
  const parsed = parse(readFileSync(file, 'utf8'));
  const { kompozitsii, material, dir, chosen, chosenWhy, chosenBy, message, person, tekst } = parsed;
  const leadOf = (k) => (k ? material.find((m) => m.n === k.opora) || null : null);
  say(`Файл: ${resolve(file)}`);

  const indent = (t, pad = '    ') => t.split('\n').map((l) => pad + l).join('\n');
  const short = (t, n = 160) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; };
  const fmt = (it) => `${it.x1}–${it.x2} × ${it.y1}–${it.y2}`;
  const badBox = (it) => !(it.x1 < it.x2 && it.y1 < it.y2) || it.x1 < -80 || it.x2 > 180 || it.y1 < -80 || it.y2 > 180;
  const BOX = 'Запись рамки: «что: от–до × от–до», числа — проценты окна: сначала ширина слева направо, потом высота сверху вниз; за край окна — меньше 0 или больше 100.';
  const now = new Date();
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((v) => String(v).padStart(2, '0')).join('-');
  const name = (k) => `${k.n}${k.title ? ` «${k.title}»` : ''}`;

  const textProblems = [];
  if (!tekst.written || !tekst.lines.length) textProblems.push(`Нет раздела «Текст» со словами экрана. Слова готовы до эскиза: их дал человек или они написаны текстовым скиллом — от материала, на котором построена выбранная композиция. Дизайн слов не сочиняет: без текста ставить нечего. Запиши раздел:\n${indent(TEKST_FORM)}`);
  else {
    const cut = tekst.lines.filter((l) => /^[а-яё]/.test(l) && !/^[а-яё]{1,4}\./.test(l));
    if (cut.length) textProblems.push(`В разделе «Текст» есть строки, которые начинаются со строчной буквы: ${cut.slice(0, 4).map((l) => `«${l.slice(0, 40)}»`).join(', ')}. Это куски вёрстки, а не текст. Запиши слова так, как их написал бы автор текста: целыми строками и предложениями. Как их поделить на экране, решается при наборе.`);
  }
  if (tekst.written && tekst.lines.length && !tekst.source) textProblems.push('В разделе «Текст» нет строки «Источник: …»: кто написал слова экрана — человек (где они лежат), текстовый скилл (какой) или ты сам, потому что текстового скилла в среде нет.');

  const beru = kompozitsii.filter((k) => k.beru === true);
  const record = (k, how) => `Композиция ${name(k)} — ${how} ${date}${how === 'жребий' ? ` из ${beru.length}: ${beru.map((b) => b.n).join(', ')}` : ''}. Набросок — отпечаток ${nabrosokPrint(k)}.`;
  const showChoice = (k) => {
    say(`   экран: ${short(k.layers.ekran, 300)}`);
    say(`   материал: ${short(k.layers.proekt, 300)}`);
    const lead = leadOf(k);
    if (lead) say(`   запись ${lead.n}: ${short(lead.text, 300)}`);
    if (filled(k.layers.veshch)) say(`   вещь: ${short(k.layers.veshch, 300)}`);
    say(`   исполнение: ${short(k.layers.isp, 300)}`);
    if (k.nabrosok.items.length) { say('   набросок:'); for (const l of drawEskiz(k.nabrosok.items)) say('   ' + l); }
  };
  const nextDir = (k) => {
    const lead = leadOf(k);
    const given = tekst.written && tekst.lines.length && GIVEN.test(tekst.source || '');
    let n = 1;
    say();
    say('Дальше по порядку:');
    if (lead && given) say(`${n++}. Слова экрана дал человек: они остаются как есть. Экран построен на материале ${lead.n} — «${short(lead.body || lead.text, 200)}»: он встаёт на экран вещью и кадром.`);
    else if (lead) {
      const slova = (k.slova || []).find((f) => slovaZapisi(f, lead)) || lead.body || lead.text;
      say(`${n++}. Слова экрана. Главная строка уже есть: это слова записи ${lead.n} — «${short(slova, 240)}». Их не пересказывают и не «улучшают»: можно взять запись целиком или её главную часть, не короче четырёх слов подряд. У слов человека назови автора так, как он назван в материалах.`);
      say(`   ${tekst.written && tekst.lines.length ? 'Раздел «Текст» написан до выбора: перепиши первый экран под эту главную строку.' : 'Остальное отдай текстовому скиллу — страницу и лендинг пишут по promo; если текстового скилла в среде нет, пиши прямо.'} Что ему сказать: кто открывает страницу и с какой мыслью, сообщение и какая строка стоит главной. От него нужны строки рядом с ней: что это за продукт и для кого, условия, надпись на кнопке. Название категории главной строкой не ставь. После записи текста новых слов не добавляй. Запиши в файл:`);
      say(indent(TEKST_FORM, '     '));
    }
    say(`${n++}. Запиши в файл раздел «Направление» под композицию ${k.n} — по форме ниже. Ход — сцена первого экрана: что человек видит или делает и что после этого понимает о себе. Эскиз — тот же набросок, но с настоящими строками текста и названными частями кадра: рамки наброска уточняй, главную строку и вещи с их мест не снимай.`);
    say('   Если композицию трудно собрать чисто, упрощай исполнение, а не её саму: меньше частей, проще сцена.');
    if (k.vid === 'ris') say(`   Вещь этого экрана — нарисованная: ${short(chtoVeshch(k), 220)}. Её делает изображение. Место, свет и материал — стол, стену, доску — проси изображением; лист или документ на нём собирай кодом, бумагой с тенью и краем: его строки читают. Таблица на ровном цвете вместо сцены — образец, а не эта композиция.`);
    else if (k.vid === 'zhiv') say(`   Вещь этого экрана — живая: ${short(chtoVeshch(k), 220)}. Её собирает код, и при человеке она делает то, что названо: считает, превращает «было» в «стало», отвечает на выбор. Она занимает место главной вещи, а не строку под абзацем; блок, который раскрывается по нажатию, не живёт. У её части в эскизе после тире напиши «живое» и что она делает.`);
    else if (k.vid === 'nast') say(`   Вещь этого экрана — настоящая: ${short(chtoVeshch(k), 220)}. У её части в эскизе после тире напиши «снимок» и файл.`);
    else if (k.vid === 'slova') say(`   Вещи у этого экрана нет: окно держит набор. Значит, держать его набору есть чем — размером, гарнитурой, местом.`);
    if (k.vid && k.vid !== 'slova') say('   Вещь собирай в полный рост: в списке столько строк, сколько их у человека на самом деле; что не помещается, режет край окна. Строки вещи запиши в раздел «Текст» после слов экрана, под пометкой «На вещи:».');
    say(`${n++}. Проверь эскиз на касания. Строка стоит либо в стороне от вещи — с зазором, который видно, — либо на ней уверенно. У самого края вещи она выглядит прилипшей. Строки, которые читают подряд, держи на одной оси или у своего.`);
    say(`${n++}. Запусти скрипт снова: он проверит, что главная строка — слова записи, сверит эскиз с наброском и покажет, что делать дальше.`);
    say();
    say(indent(dirForm(k, lead), '  '));
  };

  // Список не нужен: рабочий экран, форма, статья. Автор говорит это прямо и называет причину.
  const noList = !kompozitsii.length && !dir && chosen === null ? bezKompozitsiy(readFileSync(file, 'utf8')) : '';
  if (noList) {
    if (textProblems.length) { say(); say('Раздел «Текст» не готов:'); for (const t of textProblems) say('  — ' + t); process.exit(1); }
    say(`Композиции не составлялись: ${short(noList, 240)}`);
    say('Жребий не бросается. Так делают рабочий экран, форму и статью: там знакомое — достоинство. Лендингу, сайту и промо список композиций нужен, даже когда они рассказывают о рабочем инструменте: если это публичная страница, убери строку «Композиции: не нужны» и составь список.');
    say('В ответе человеку назови это решение и его причину.');
    process.exit(0);
  }

  // Выбора ещё нет: скрипт проверяет список композиций и бросает жребий.
  if (chosen === null) {
    const problems = tekst.written && tekst.lines.length ? [...textProblems] : [];
    if (!material.length) problems.push(`Нет раздела «Материал». До композиций выпиши из материалов проекта — заметок, отзывов, переписки, готовых экранов, снимков — живое: слова людей, случаи, вещи из их рук, числа с парой «было — стало». Дословно, в ёлочках, и откуда это. Название категории и перечень функций — не материал: они есть у каждого в отрасли. Форма:\n${indent(MATERIAL_FORM)}`);
    else {
      for (const t of materialProblems(parsed, file)) problems.push(t);
      if (material.length < MIN_BERU && byHuman === null) problems.push(`В разделе «Материал» записей: ${material.length}. Жребий бросают между четырьмя экранами о разном, и каждому нужна своя запись. Перечитай материалы: слова людей, случаи, вещи из их рук, числа «было — стало». Если в проекте их правда нет, спроси у человека историю, отзывы, случаи и снимки; когда спросить некого, допиши то конкретное, что есть, — условие, цену, срок, имя — тоже дословно.`);
    }
    if (!person) problems.push('Нет строки «Человек: …» в разделе «Материал»: кто открывает страницу и с какой мыслью — его словами, из материалов проекта.');
    if (!message) problems.push('Нет строки «Сообщение: …» в разделе «Материал»: одно предложение о том, что в мысли человека должно измениться после первого экрана. По нему видно, какая композиция подходит проекту.');
    if (kompozitsii.length < MIN_KOMP) problems.push(`Композиций в списке ${kompozitsii.length}, нужно не меньше ${MIN_KOMP}. Сначала вспомни, как вообще бывает устроен экран, который смотрят целиком, — шире привычных сайтов этой отрасли, — и запиши каждое решение своими словами. Готового перечня нет: его составляешь ты. Те, что приходят первыми, в список войдут, но ими он не кончается. Форма:\n${indent(LIST_FORM)}`);
    const twice = [...new Set(kompozitsii.filter((k) => kompozitsii.filter((o) => o.n === k.n).length > 1).map((k) => k.n))];
    if (twice.length) problems.push(`Номера композиций не повторяются. Дважды стоит: ${twice.join(', ')}.`);
    for (const k of kompozitsii) {
      if (k.missing.length) { problems.push(`В композиции ${k.n} не заполнены строки: ${k.missing.join(', ')}. Строка начинается с названия.\n${indent(KOMP_FORM)}`); continue; }
      if (wordCount(filled(k.layers.ekran)) < 8) problems.push(`Экран композиции ${k.n} описан слишком коротко. Запиши, как он устроен: что в нём главное, что крупно и что мелко, что с чем стоит.`);
      if (k.beru === null) problems.push(`В композиции ${k.n} итог не назван. Строка «Итог» начинается со слова «беру» или «не беру»; у «не беру» после тире — причина: «нечему» или «нечем».`);
      if (k.beru === false && !k.prichina) problems.push(`В композиции ${k.n} итог «не беру» без причины из двух. «Нечему» — в материале нет того, что встаёт на её главные места. «Нечем» — нужен настоящий снимок, документ или запись, которых нет. «Заслоняет», «уводит внимание», «лучше ниже», «слишком необычно» — не причины: какая композиция лучше, решает не автор, для этого и жребий. Трудное в исполнении упрощают, а не вычёркивают. Назови причину из двух или бери.`);
      if (/#[0-9a-fA-F]{6}\b/.test(Object.values(k.layers).join(' '))) problems.push(`В композиции ${k.n} записаны значения цветов. Композиция — про расстановку и размер; палитра выводится из готового кадра.`);
      if (k.beru !== true) continue;
      if (/^нечему(?![а-яё])/i.test(filled(k.layers.proekt))) problems.push(`В композиции ${k.n} материалу нечего поставить на главные места, а итог — «беру». Либо назови запись материала и что из неё там встаёт, либо не бери её.`);
      else if (material.length && k.opora === null) problems.push(`В композиции ${k.n} не названа запись материала. Строка «Материал» начинается с номера записи из раздела «Материал», на которой построен экран; после тире — её слова, которые встают главной строкой, в ёлочках.`);
      else if (material.length && !material.some((m) => m.n === k.opora)) problems.push(`В композиции ${k.n} названа запись материала ${k.opora}, а такой в разделе «Материал» нет.`);
      else if (material.length && !(tekst.written && tekst.lines.length && GIVEN.test(tekst.source || ''))) {
        const rec = material.find((m) => m.n === k.opora);
        if (rec && rec.body && needOf(rec) && !k.slova.some((f) => slovaZapisi(f, rec))) problems.push(`В композиции ${k.n} не названы слова записи ${rec.n}, которые встают главной строкой экрана. После номера запиши их в ёлочках — дословно, целиком или главной частью, не короче четырёх слов подряд из «${short(rec.body, 90)}». «Запись онлайн» или «учёт заказов» вместо слов записи — уже название функции, а не материал.`);
      }
      if (!filled(k.layers.veshch)) problems.push(`В композиции ${k.n} нет строки «Вещь»: на что человек смотрит на этом экране. Первым словом — какая она, после тире — что это: «настоящая» — снимок или запись из материалов; «нарисованная» — изображение предмета или сцены из записи, с местом и светом; «живая» — её собрал код, и она при человеке считает, превращает «было» в «стало» или отвечает на выбор; «слова» — вещи нет, окно держит набор. ${OBRAZETS}`);
      else if (!k.vid) problems.push(`В композиции ${k.n} строка «Вещь» не говорит, какая она: «${short(k.layers.veshch, 90)}». Начни её одним из четырёх слов — «настоящая», «нарисованная», «живая» или «слова» — и после тире назови, что это. ${OBRAZETS}`);
      const { items, bad } = k.nabrosok;
      if (!items.length && !bad.length) { problems.push(`У композиции ${k.n} итог «беру», а наброска нет. Набросок — три-четыре рамки: главная строка в ёлочках, вещь или изображение, действие. ${BOX}`); continue; }
      if (bad.length) problems.push(`В наброске композиции ${k.n} не разобраны строки: ${bad.slice(0, 3).map((l) => `«${l.slice(0, 60)}»`).join(', ')}. ${BOX}`);
      if (items.length && !items[0].quoted) problems.push(`Набросок композиции ${k.n} начинается не с главной строки. Первой идёт главная строка в ёлочках: «главная строка»: от–до × от–до.`);
      for (const it of items) if (badBox(it)) problems.push(`В наброске композиции ${k.n} рамка «${it.name}» записана неверно: ${fmt(it)}. ${BOX}`);
    }
    if (kompozitsii.length >= MIN_KOMP && beru.length < MIN_BERU && byHuman === null) problems.push(`Жребий бросают между четырьмя композициями и больше, а «беру» стоит у ${beru.length}. Допиши решения, которых в списке ещё нет, — такие, для которых в материале есть что поставить на главные места. Если в материале правда нет четырёх экранов о разном, останови работу и покажи список человеку: его выбор записывает «--chelovek номер».`);
    if (material.length) {
      const byOpora = new Map();
      for (const k of beru) if (k.opora !== null) byOpora.set(k.opora, [...(byOpora.get(k.opora) || []), k.n]);
      for (const [n, ks] of byOpora) if (ks.length > 1) problems.push(`Композиции ${ks.join(' и ')} построены на одной записи материала — ${n}. В жребий идут экраны о разном: у каждой композиции с итогом «беру» своя запись на главном месте. Одну из них построй на другой записи: материала больше, чем на один экран.`);
    }
    const slovesnye = beru.filter((k) => k.vid === 'slova');
    if (slovesnye.length > 1) problems.push(`У композиций ${slovesnye.map((k) => k.n).join(', ')} вещь — «слова»: смотреть не на что, окно держит набор. Это одно решение, как бы ни стояли строки, и в жребий идёт одна такая композиция. У остальных найди в записи вещь: настоящую, нарисованную или живую.`);
    const pustye = beru.filter((k) => k.nabrosok.items.length && !k.nabrosok.bad.length && !veshchiOf(k.nabrosok.items).length);
    if (pustye.length > 1) problems.push(`В набросках композиций ${pustye.map((k) => k.n).join(', ')} нет ни одной вещи: только строки и фон. Экран из фона и слов — одна композиция, где бы слова ни стояли и что бы ни было на фоне. В жребий идёт одна такая: оставь «беру» у одной. У остальных на главных местах стоит вещь проекта — предмет, число, документ, человек — отдельной частью наброска; если такой вещи нет, это не другая композиция.`);
    if (!problems.length) {
      for (let i = 0; i < kompozitsii.length; i++) for (let j = i + 1; j < kompozitsii.length; j++) {
        const a = kompozitsii[i], b = kompozitsii[j];
        if (sameText(filled(a.layers.ekran), filled(b.layers.ekran))) problems.push(`Композиции ${a.n} и ${b.n} описаны почти теми же словами. Это одно решение: оставь одну и допиши ту, которой в списке ещё нет.`);
        else if (a.beru === true && b.beru === true && odinEkran(a.nabrosok.items, b.nabrosok.items)) problems.push(`Наброски композиций ${a.n} и ${b.n} — один экран: главная строка на том же месте и того же размера, вещи на тех же местах. Если это одно решение, оставь одну; если разные — покажи разницу в наброске.`);
      }
    }
    if (problems.length) {
      say(); say('Запись неполная:'); for (const p of problems) say('  — ' + p);
      say(); say('Допиши файл и запусти скрипт снова. Жребий будет после этого.');
      process.exit(1);
    }
    let k;
    if (byHuman !== null) {
      k = kompozitsii.find((o) => String(o.n) === String(byHuman));
      if (!k) { say(`Композиции с номером «${byHuman}» в файле нет. Есть: ${kompozitsii.map((o) => o.n).join(', ')}.`); process.exit(1); }
      if (!k.nabrosok.items.length) { say(`У композиции ${k.n} нет наброска. Допиши его — три-четыре рамки — и запусти скрипт снова.`); process.exit(1); }
      writeSection(file, 'Выбрано', record(k, 'выбрал человек'));
      say(`Записан выбор человека: композиция ${name(k)}.`);
    } else {
      k = beru[randomInt(beru.length)];
      writeSection(file, 'Выбрано', record(k, 'жребий'));
      say(`Композиций в списке ${kompozitsii.length}, с итогом «беру» — ${beru.length}: ${beru.map((b) => name(b)).join('; ')}.`);
      say(`Жребий: композиция ${name(k)}. Выбор записан в файл, второй раз жребий не бросают.`);
      say('Почему жребий: из своих вариантов автор берёт привычный и находит ему доводы. Если человек назовёт другую композицию, запиши его выбор: «--chelovek номер».');
    }
    showChoice(k);
    if (dir) { say(); say('В файле уже есть раздел «Направление». Он написан до выбора: перепиши его под выпавшую композицию.'); }
    nextDir(k);
    return;
  }

  // Выбор записан.
  let komp = parsed.komp;
  let chosenLine = chosenWhy;
  if (byHuman !== null) {
    const k = kompozitsii.find((o) => String(o.n) === String(byHuman));
    if (!k) { say(`Композиции с номером «${byHuman}» в файле нет. Есть: ${kompozitsii.map((o) => o.n).join(', ')}.`); process.exit(1); }
    if (!k.nabrosok.items.length) { say(`У композиции ${k.n} нет наброска. Допиши его — три-четыре рамки — и запусти скрипт снова.`); process.exit(1); }
    chosenLine = record(k, 'выбрал человек');
    writeSection(file, 'Выбрано', chosenLine);
    say(`Записан выбор человека: композиция ${name(k)}.`);
    if (!komp || komp.n !== k.n) { showChoice(k); say(); say('Разделы «Направление», «Постановка» и «Оформление», если они есть, написаны под прежнюю композицию: перепиши их.'); nextDir(k); return; }
    komp = k;
  } else {
    say(`В файле записано: ${chosenWhy}`);
    if (!komp) { say(`Композиции ${chosen} в списке нет. Убери раздел «Выбрано» и запусти скрипт снова.`); process.exit(1); }
    if (chosenBy === 'автор') {
      say('Этот выбор сделан не жребием и не человеком. Автор списка сам не выбирает: своё привычное кажется ему самым обоснованным.');
      say(`Если композицию назвал человек, запусти скрипт с «--chelovek ${chosen}». Иначе убери раздел «Выбрано» и запусти скрипт снова: он бросит жребий.`);
      process.exit(1);
    }
    const changed = changedAfterChoice(parsed);
    if (changed) { say(`После выбора ${changed} Выпавшую композицию не перерисовывают: верни набросок, каким он был при жребии. Место под уточнения — эскиз направления. Менять выбранное может только человек.`); process.exit(1); }
    say(chosenBy === 'жребий' ? 'Жребий уже брошен, второй раз его не бросают.' : 'Выбор человека в силе.');
  }
  if (tekst.changed) say('Раздел «Текст» изменён после выбора. Если текст правил человек или правка сделана по текстовому скиллу, назови её в ответе. Строки, дописанные ради слов, которые появились при сборке, убери — и из файла, и со страницы.');

  if (!dir) { say(); say(`Раздела «Направление» в файле ещё нет. Композиция ${name(komp)}:`); showChoice(komp); nextDir(komp); process.exit(1); }

  const problems = [...textProblems];
  if (dir.missing.length) problems.push(`В разделе «Направление» не найдены строки: ${dir.missing.join(', ')}. Строка начинается с названия.\n${indent(dirForm(komp))}`);
  if (filled(dir.layers.hod) && wordCount(dir.layers.hod) < 10) problems.push('Ход описан слишком коротко. Это сцена: что человек видит или делает и что после этого понимает о себе.');
  else if (filled(dir.layers.hod) && !UNDERSTANDS.test(dir.layers.hod)) problems.push('В строке «Ход» названо, что на экране, но не сказано, что человек после этого понимает о себе или о своём деле. Допиши сцену до конца: «…видит или делает … — и понимает, что …». Факт, показанный на экране, ещё не ход: ход отвечает на мысль человека.');
  if (filled(dir.layers.kadr) && wordCount(dir.layers.kadr) < 12) problems.push('Кадр описан слишком коротко. Это первый экран как одна картина: что занимает окно, что в ней главное и крупное, откуда свет и какой цвет её держит.');
  if (/#[0-9a-fA-F]{6}\b/.test(Object.values(dir.layers).join(' '))) problems.push('В направлении записаны значения цветов. Цвет кадра называй словами; палитра со значениями выводится из готового кадра.');
  if (filled(dir.layers.eskiz)) {
    const { items, bad } = dir.eskiz;
    const T = ' ' + normText([...tekst.lines, ...tekst.veshch].join(' ')) + ' ';
    if (bad.length) problems.push(`В эскизе не разобраны строки: ${bad.slice(0, 3).map((l) => `«${l.slice(0, 60)}»`).join(', ')}. ${BOX} После рамки через тире — чем часть сделана.`);
    const texts = items.filter((i) => i.quoted);
    if (!items.length || !items[0].quoted) problems.push('Эскиз начинается не с главной строки. Первой идёт главная строка текста в ёлочках, первыми словами; за ней — остальные строки текста, которые стоят на первом экране; потом части кадра.');
    else {
      if (texts.length < 2 && tekst.lines.length >= 3) problems.push('В эскизе из текста стоит одна строка. Запиши место каждой строки текста, которая стоит на первом экране: абзаца, кнопки, условия.');
      for (const t of texts) if (!T.includes(' ' + normText(t.name) + ' ') && !T.includes(normText(t.name))) problems.push(`В эскизе стоит строка «${t.name}», которой нет в разделе «Текст». Эскиз ставит слова текста, новых не сочиняет: запиши строку теми словами, какими она начинается в тексте.`);
      for (const it of items) if (badBox(it)) problems.push(`В эскизе рамка «${it.name}» записана неверно: ${fmt(it)}. ${BOX}`);
      if (!bad.length) for (const t of eskizProblems({ komp, dir })) problems.push(t);
    }
  }
  for (const t of tekstBezMateriala({ komp, material, tekst, dir })) problems.push(t);
  for (const t of veshchProblems({ komp, dir })) problems.push(t);
  if (problems.length) {
    say(); say('Запись неполная:'); for (const p of problems) say('  — ' + p);
    say(); say(`Поправь запись и запусти скрипт снова. Композиция выбрана: ${name(komp)}; набросок её не меняй.`);
    process.exit(1);
  }

  // Слова экрана приняты: с этого места их правка видна просмотру.
  if (!tekst.chosenPrint && !/Текст\s*[—–-][^.]*отпечаток/i.test(chosenLine)) writeSection(file, 'Выбрано', `${chosenLine.replace(/\s+$/, '')} Текст — ${strok(tekst.lines.length)}, отпечаток ${tekst.print}.`);
  // Текст страницы в несколько экранов растёт: слова следующего экрана дописывают до его сборки, и скрипт принимает их этим запуском.
  let tekstNote = '';
  if (tekst.changed) {
    const was = (chosenLine.match(/Текст\s*[—–-]\s*(\d+)\s+строк/i) || [])[1];
    writeSection(file, 'Выбрано', `${chosenLine.replace(/\s*Текст\s*[—–-][^.]*отпечаток\s+[0-9a-f]{8}\.?/i, '').replace(/\s+$/, '')} Текст — ${strok(tekst.lines.length)}, отпечаток ${tekst.print}.`);
    tekstNote = `Раздел «Текст» изменился с прошлой проверки${was ? `: было ${strok(+was)}, стало ${strok(tekst.lines.length)}` : ''}. Строки проверены, текст принят заново. Так дописывают слова следующего экрана — до его сборки, в конец раздела, под строкой «Экран 2: …» с его номером. Слова, которые появились на странице при сборке, в раздел не дописывают: их убирают со страницы.`;
  }
  const leadM = leadOf(komp);
  say(`Человек: ${short(person, 220)}`);
  say(`Сообщение: ${short(message, 220)}`);
  if (leadM) say(`Материал ${leadM.n}: ${short(leadM.text, 240)}`);
  say(`Текст экрана: ${strok(tekst.lines.length)}, источник — ${short(tekst.source, 120)}.`);
  if (tekstNote) say(tekstNote);
  say();
  say(`Композиция ${name(komp)}: ${short(komp.layers.ekran, 260)}`);
  say(`   ход: ${short(dir.layers.hod, 260)}`);
  say(`   кадр: ${short(dir.layers.kadr, 260)}`);
  if (komp.vid) say(`   вещь — ${VID[komp.vid]}: ${short(chtoVeshch(komp), 220)}`);
  say(`   эскиз — ${ustrText(dir.ustr)}:`);
  for (const l of drawEskiz(dir.eskiz.items)) say('   ' + l);
  say();

  const prosmotr = join(dirname(fileURLToPath(import.meta.url)), 'prosmotr.mjs');
  const done = (flag, t) => (flag ? t.replace(/^(\d\.) /, '$1 Сделано. Было: ') : t);
  const stage = parsed.stage;
  const rest = beru.filter((o) => o.n !== komp.n);
  const ekr = parsed.ekrany;
  if (stage.ready && parsed.style && ekr.items.length > 1) {
    const next = ekr.items.find((i) => i.state === 'net');
    say(`Первый экран записан. ${ekranyText(ekr)}`);
    say('Дальше:');
    if (next) {
      say(`1. Собери экран ${next.n} — ${short(next.text, 220)}. Его слова стоят в разделе «Текст» до сборки — в конце раздела, под строкой «Экран ${next.n}: …»; если их ещё нет, допиши и запусти скрипт снова. Форму бери под операцию, ход и оформление — от первого экрана.`);
      say(`2. Запусти просмотр: node "${prosmotr}" <файл страницы>. Он меряет всю страницу: одинаково собранные разделы видны сразу.`);
      say(ekr.mode === 'srazu' ? '3. Отметь экран в разделе «Экраны» и переходи к следующему: порядок — все сразу.' : '3. Отметь экран в разделе «Экраны» и ответь человеку: один экран за ответ. Следующий — после его слова.');
    } else say(`1. Не начатых экранов в записи нет. Запусти просмотр: node "${prosmotr}" <файл страницы> — и открой снимок страницы во всю длину: разделы различаются весом и устройством, ход дошёл до конца?`);
    return;
  }
  say(stage.ready && parsed.style ? 'Постановка и оформление записаны. Осталось:' : 'Дальше по порядку:');
  say(done(stage.ready, `1. Поставь кадр: допиши в ${resolve(file)} раздел по форме — до изображения и до кода.${stage.written && stage.missing.length ? ` Сейчас не заполнены строки: ${stage.missing.join(', ')}.` : ''}\n${STAGE_FORM.split('\n').map((l) => '     ' + l).join('\n')}`));
  say(`2. Сделай части кадра по эскизу, каждую — сильнейшим средством, какое есть: настоящий снимок из материалов проекта; изображение из генератора, если ты умеешь их создавать; рисунок или набор кодом. Кадр: ${short(dir.layers.kadr, 300)}`);
  say(`   ${dir.ustr.things.length > 1 ? 'Каждая вещь эскиза — отдельная часть страницы на своём месте: одна картинка, на которой нарисованы все сразу, не даёт коду поставить строку на вещь или рядом с ней. ' : ''}Часть заказывай под её рамку: формат, где в ней главное, с какой стороны она открыта словам. Вещь, которая встаёт поверх фона или слов, проси без фона — отдельным слоем. Изображения проси по постановке и без текста внутри: слова набираются в коде. Открой каждое и сверь с эскизом и постановкой: сюжет из проекта или из отрасли, главное стоит там, где в эскизе? Не то — поправь запрос и сделай заново. Файлы положи в проект.`);
  say(done(parsed.style, '3. Выведи из готового кадра палитру и шрифт и допиши раздел «Оформление»: строки «Палитра: фон #…, текст #…, акцент #… — из каких мест кадра взяты» и «Шрифт: одна гарнитура на весь экран — что в тексте и кадре её выбрало и как она читается на фоне кадра».'));
  say(`4. Собери экран по эскизу: окно — сетка процентов, части и строки встают в свои рамки числами из эскиза; размер главной строки привязывай к ширине окна; фон страницы — цвет кадра. Просмотр сверит на широком экране: строки текста стоят в рамках эскиза; ${ustrText(dir.ustr).split(';')[0]}; ни одна строка не упирается в край изображения и не заходит на него краем — либо зазор, который видно, либо уверенное наложение. Слова бери из раздела «Текст» как есть: надзаголовков, подписей к вещам, пометок, бейджей и строк с фактами, которых в тексте нет, не добавляй. Если изображение вышло с другой композицией, переделай изображение, а не возвращай слова на привычное место. На узком окне части идут по порядку чтения.`);
  say(`5. Запусти просмотр: node "${prosmotr}" <файл страницы>. Сначала открой миниатюру первого экрана, потом снимки. Смотри на композицию: взгляд идёт от главного к действию или блуждает? Что-нибудь прилипло, упёрлось, повисло отдельно от своего? Исправь и посмотри ещё раз.`);
  say('6. Страница длиннее первого экрана? Остановись на нём: покажи экран человеку, назови экраны, которые пойдут следом, и спроси, как их делать — по экранам, один за ответ, или все сразу; посоветуй по экранам. Экраны ниже собирают после его ответа, если он заранее не просил всю страницу сразу. Как вести — references/struktura.md, раздел «По экранам».');
  if (rest.length) say(`В ответе человеку назови композиции, которые подходили, но не выпали, — ${rest.map((o) => name(o)).join('; ')} — одной строкой каждую: он может выбрать любую.`);
}

const self = fileURLToPath(import.meta.url);
let invoked = '';
try { invoked = realpathSync(resolve(process.argv[1] || '')); } catch { /* запущено не как файл */ }
if (invoked && invoked === realpathSync(self)) main();
