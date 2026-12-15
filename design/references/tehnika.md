# Шаг 2. Техника: приёмы кода

Дизайнить кодом — отдельное ремесло. Кто им не владеет, собирает из кода то же, что нарисовал бы в редакторе: лист, колонку текста и картинку в рамке. Здесь приёмы, которых в редакторе нет. Как поставить кадр и выбрать средство — в `kadr.md`, как выбрать композицию экрана и записать эскиз — в `kompozitsiya.md`; здесь — что в кадре делает код.

Правило **образец — приём, а не вид**: каждый приём показан на чужом материале — пекарня, часовая мастерская, прокат велосипедов. Цвета и шрифты в образцах — переменные без значений: их дают ход и кадр твоего проекта. Квитанция, прилавок и циферблат, перенесённые в другую работу, — уже шаблон.

## Экран — кадр

По привычке первый экран — лист бумаги, на который положили блоки. Кадр занимает окно целиком: в нём сцена из мира проекта — прилавок, приёмная, цех, остановка, улица в тот час, когда сюда приходят, — и слова стоят внутри неё.

```html
<header class="kadr">
  <img class="stsena" src="assets/kadr.webp" alt="">
  <h1>…</h1>
</header>
```

```css
/* Пекарня в шесть утра: тёмный зал, лампа над прилавком. Сцену даёт изображение, слова стоят в её тёмной части */
.kadr { position: relative; min-height: 100svh; display: grid; align-content: end; padding: var(--pole); background: var(--temnota); color: var(--svet); }
.stsena { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 70% 40%; }
.kadr > :not(.stsena) { position: relative; z-index: 1; }
/* тень под словами продолжает темноту кадра, а не затягивает его целиком */
.kadr::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, var(--temnota) 0 28%, transparent 62%); pointer-events: none; }
@media (max-width: 40rem) {
  .stsena { object-position: 62% 30%; }  /* на телефоне кадр высокий: главное остаётся в нём */
  .kadr::after { background: linear-gradient(0deg, var(--temnota) 0 34%, transparent 70%); }
}
```

Фон кадра — цвет изображения у его края: пока оно грузится и там, где кончается, страница того же цвета.

Когда изображения нет и сделать его нечем, ту же сцену собирает код — из того, что у кода выходит точно:

```css
/* Та же пекарня без изображения: свет лампы и доски столешницы */
.kadr {
  min-height: 100svh;
  background:
    radial-gradient(90% 60% at 68% 0%, var(--svet), transparent 70%),
    repeating-linear-gradient(90deg, transparent 0 139px, var(--shov) 139px 140px),
    var(--stoleshnitsa);
}
```

Один-два слоя, каждый что-то значит: откуда свет, из чего поверхность. Слой «для красоты» — декор. Ровное поле тоже кадр, если от края до края на нём стоит то, что есть у проекта: ряд работ, лента, расписание во всю ширину.

## Эскиз в коде

Эскиз направления записан рамками в процентах окна. Код ставит по ним части и строки напрямую: начало рамки — `left` и `top`, её ширина — `width`. Высоту даёт содержимое.

```html
<header class="kadr">
  <img class="fon" src="assets/protiven.webp" alt="">
  <img class="veshch" src="assets/baget.webp" alt="Багет">  <!-- изображение на прозрачном фоне -->
  <h1>…</h1>
  <p class="abzats">…</p>
  <a class="knopka" href="#zakaz">…</a>
</header>
```

```css
/* Эскиз: багет 42–58 × 2–30; главная строка 20–80 × 44–62; абзац 6–34 × 84–94; кнопка 78–94 × 86–93 */
.kadr { position: relative; height: 100svh; min-height: 36rem; overflow: clip; background: var(--protiven); }
.kadr > * { position: absolute; margin: 0; }
.fon { inset: 0; width: 100%; height: 100%; object-fit: cover; }
.veshch { left: 42%; top: 2%;  width: 16%; }
h1      { left: 20%; top: 44%; width: 60%; font-size: 6.2vw; line-height: .95; text-align: center; text-wrap: balance; }
.abzats { left: 6%;  top: 84%; width: 28%; }
.knopka { left: 78%; top: 86%; }
@media (max-width: 40rem) {
  /* узкое окно — свой порядок тех же частей: вещь, главная строка, абзац, кнопка */
  .kadr { height: auto; min-height: 100svh; display: grid; align-content: end; gap: 1.25rem; padding: var(--pole); }
  .kadr > :not(.fon) { position: relative; inset: auto; width: auto; }
  .veshch { width: 46%; justify-self: center; }
  h1 { font-size: 11vw; text-align: start; }
}
```

Размер главной строки задан в `vw`: она занимает свою рамку на любом широком экране. Подбери его на настоящей строке и открой снимок: если строка легла в рамку иначе, чем в эскизе, уточни рамку в файле.

## Вещь без фона

Вещь на прозрачном фоне — отдельный слой: её можно поставить в любую рамку, положить на неё строку, спрятать строку за неё, обвести текстом по контуру, подвинуть на узком окне.

```css
/* Тень вещи падает туда же, куда свет кадра */
.veshch { filter: drop-shadow(0 2.5rem 2rem var(--ten)); }
/* Абзац обтекает вещь по её очертанию, а не по прямоугольнику */
.veshch.v-tekste { float: right; width: 38%; shape-outside: ellipse(46% 48%); shape-margin: 1.5rem; }
```

Прозрачный фон проси у генератора прямо: вещь целиком, без тени, на прозрачном фоне. Открой файл на цвете кадра: светлая кайма по краю выдаёт вырезку — переделай. Прозрачного слоя сделать нечем — рисунок на светлом поле кладут на цвет страницы наложением `mix-blend-mode: multiply`, на тёмном — `screen`.

## Ряд из одинаковых частей

Количество, регулярность и выбор показывает повтор. Ряд собирает код: части стоят точно, одна из них может быть крупнее, и ряд перестраивается на узком окне.

```css
/* Семь выпечек недели во всю ширину окна, сегодняшняя крупнее и ближе */
.ryad { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; align-items: end; gap: 1.5vw; }
.ryad > .segodnya { scale: 1.6; transform-origin: 50% 100%; z-index: 1; }
@media (max-width: 40rem) { .ryad { grid-auto-flow: row; grid-template-columns: repeat(4, 1fr); } }
```

## Слова между планами

У кадра есть глубина: что-то ближе, что-то дальше. Слова, поставленные между планами, оказываются внутри сцены, а не поверх неё.

```html
<header class="kadr">
  <img class="fon" src="assets/zal.webp" alt="">
  <h1>Хлеб выходит в шесть</h1>
  <img class="pered" src="assets/lampa.webp" alt="">  <!-- передний план с прозрачным фоном -->
</header>
```

```css
.kadr { position: relative; isolation: isolate; min-height: 100svh; }
.fon, .pered { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.fon { z-index: -1; }
.pered { z-index: 1; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .pered { animation: kachaetsya 9s ease-in-out infinite alternate; transform-origin: 50% 0; }
  @keyframes kachaetsya { to { rotate: 1.5deg; } }
}
```

Передний план — вещь без фона из эскиза или то же изображение под маской. Заголовок, закрытый планом наполовину, перестаёт читаться — закрывай край, а не слово.

Короткое крупное слово может само стать окном в сцену:

```css
/* Корка видна сквозь буквы: строка и есть кадр. Годится одному-двум словам очень крупного набора */
.okno { background: url(assets/korka.webp) center / cover; -webkit-background-clip: text; background-clip: text; color: transparent; font-size: 22vw; font-weight: 800; line-height: .82; }
```

## Крупное рядом с мелким

Привычная страница набрана в трёх соседних размерах, и взгляду не за что зацепиться. Выразительность даёт разрыв: одно огромное, остальное мелкое и точное. Крупным может быть слово, число, строка расписания.

```css
.krupno { font-size: clamp(4rem, 14vw, 14rem); line-height: .86; letter-spacing: -.04em; text-wrap: balance; }
.melko  { font-size: .8125rem; line-height: 1.4; max-width: 30ch; font-variant-numeric: tabular-nums; }
```

Размер привязан к ширине окна, поэтому строка держит экран на любом устройстве. Проверь на настоящей строке проекта: длинное слово при таком кегле может не поместиться на телефоне.

## Вещь из разметки

Документ, прибор, экран программы, переписка собираются из обычных элементов и остаются текстом: их читает диктор и находит поиск. Вещь узнают по подробностям — номер, дата, позиции, сумма.

```html
<article class="kvitantsiya" aria-label="Квитанция часовой мастерской">
  <header><b>№ 0418</b> <time datetime="2026-03-14">14 марта, суббота</time></header>
  <dl>
    <div><dt>Чистка механизма</dt><dd>3 200 ₽</dd></div>
    <div><dt>Стекло, сапфировое</dt><dd>900 ₽</dd></div>
    <div class="itog"><dt>Готово в пятницу</dt><dd>4 100 ₽</dd></div>
  </dl>
</article>
```

```css
.kvitantsiya { width: min(22rem, 100%); padding: 1.5rem 1.5rem 2rem; background: var(--bumaga); font-variant-numeric: tabular-nums;
  /* отрывной край снизу */
  mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / 14px 100%; }
.kvitantsiya dl div { display: flex; justify-content: space-between; gap: 1rem; padding: .5rem 0; border-bottom: 1px dashed currentColor; }
.kvitantsiya .itog { border-bottom: 0; font-size: 1.5rem; }
```

## Чертёж в настоящих единицах

В SVG единица `viewBox` может быть сантиметром или минутой. Тогда пропорции честные, а размерные линии и подписи ставятся по числам из проекта, а не на глаз.

```html
<!-- Рама велосипеда: 1 единица = 1 см -->
<svg viewBox="0 0 120 80" role="img" aria-label="Рама размера M: верхняя труба 54 см">
  <g fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke">
    <path d="M20 70 L45 25 L99 25 L74 70 Z M45 25 L74 70"/>
    <path d="M45 14 v5 M99 14 v5 M45 16.5 H99" stroke-width="1"/>
  </g>
  <text x="72" y="11" text-anchor="middle" font-size="5">54 см</text>
</svg>
```

Толщина линии не зависит от размера рисунка, подпись остаётся текстом. Людей и лица так не рисуют — см. `kadr.md`.

## Страница знает, который час

Код знает то, чего не знает картинка: день недели, время, сколько осталось до события. Справка «работаем с 6:00» становится ответом «багеты выйдут через 20 минут».

```html
<p class="seychas">Следующая выпечка — <b id="chto">багеты</b> <span id="kogda">в 7:00</span></p>
<script>
  const vypechka = [[6, 0, 'хлеб на закваске'], [7, 0, 'багеты'], [8, 30, 'булочки с корицей']];
  const now = new Date(), minutes = now.getHours() * 60 + now.getMinutes();
  const next = vypechka.find(([h, m]) => h * 60 + m > minutes);
  if (next) {
    const left = next[0] * 60 + next[1] - minutes;
    chto.textContent = next[2];
    kogda.textContent = left < 60 ? `через ${left} мин` : `в ${next[0]}:${String(next[1]).padStart(2, '0')}`;
  }
</script>
```

Без скрипта в разметке стоит осмысленное значение. Часы и дни бери из материалов проекта.

## Счёт на глазах

Число, которое зависит от человека, считается при нём. Он двигает, выбирает, вычёркивает — и видит ответ про себя, а не про «среднего клиента».

```html
<label for="gosti">Гостей за столом</label>
<input id="gosti" type="range" min="2" max="12" value="6">
<output for="gosti" aria-live="polite"><b id="hleb">2 буханки</b> к субботе</output>
<script>
  const slovo = (n) => n === 1 ? 'буханка' : n < 5 ? 'буханки' : 'буханок';
  gosti.oninput = () => { const n = Math.ceil(gosti.value / 3); hleb.textContent = `${n} ${slovo(n)}`; };
</script>
```

Управление — настоящий элемент формы: он работает с клавиатуры и на телефоне. Формулу и числа бери из проекта, а не из головы.

## Движение показывает, как идёт дело

Движение уместно, когда сообщает процесс: стрелка идёт, стопка худеет, строка гаснет. Оно выключается у тех, кто просил его не показывать, и без него объект сообщает то же самое.

```css
@media (prefers-reduced-motion: no-preference) {
  .strelka { transform-origin: 50% 100%; animation: hod 60s linear infinite; }
  @keyframes hod { to { rotate: 1turn; } }
  /* по прокрутке — там, где браузер умеет */
  @supports (animation-timeline: view()) {
    .stopka { animation: hudeet linear both; animation-timeline: view(); animation-range: entry 30% cover 70%; }
    @keyframes hudeet { to { scale: 1 .2; } }
  }
}
```

## Другая форма на узком экране

Вещь, которую на телефоне просто уменьшили, не читается. Она перестраивается по своей ширине, а не по ширине окна: тогда её можно переставить в любое место страницы.

```css
.veshch { container-type: inline-size; }
.tablo { display: grid; grid-template-columns: 5rem 1fr auto; }
@container (max-width: 30rem) {
  .tablo { grid-template-columns: 1fr auto; }
  .tablo .put { display: none; }
}
```

## Проверка

1. Приём выбран по тому, что должен сообщить ход, а не потому, что он есть в этом файле?
2. Части и строки стоят по эскизу — числами, а не на глаз?
3. Первый экран — кадр из мира проекта или лист с блоками?
4. Есть на экране одно крупное и рядом с ним мелкое и точное?
5. В вещи стоят настоящие подробности проекта?
6. Страница отвечает на «сейчас» и на действие там, где это отвечает на мысль человека?
7. Кадр работает без движения, с клавиатуры и на ширине 390 px?

## Без фанатизма

Один приём, доведённый до конца, сильнее семи, собранных вместе. Рабочему интерфейсу, форме и статье кадр, крупный набор и движение не нужны: там лучший дизайн незаметен. Приём, который ничего не сообщает о проекте, — декор, даже если он написан кодом.
