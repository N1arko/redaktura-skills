# redaktura-skills

Набор Agent Skills на русском языке: редполитика, редактура, статьи, посты, промотексты, UX-тексты и дизайн страниц и интерфейсов.

Текстовые скиллы основаны на практиках Людмилы Сарычевой ([gladlax.ru](https://gladlax.ru)) и собраны совместно с Никитой Архиповым ([niar42.com](https://niar42.com)). Скилл `design` собрал Никита Архипов.

Папки совместимы с клиентами, которые читают скиллы в формате `SKILL.md`: Claude Code, Codex и другие агенты с поддержкой Agent Skills. Для Claude Code репозиторий сам служит marketplace: набор ставится из него одним плагином. Для Codex в каждой папке есть `agents/openai.yaml`.

## Быстрая установка через агента

Скопируйте агенту этот промт. Если обновления не нужны, хватит части до слов «Настрой обновления».

```text
Установи набор скиллов из https://github.com/N1arko/redaktura-skills для текущего пользователя.

В Claude Code этот репозиторий подключается как marketplace плагинов. Добавь его и установи плагин: `claude plugin marketplace add N1arko/redaktura-skills`, затем `claude plugin install redaktura-skills@redaktura-skills --scope user`.

В Codex и других клиентах с поддержкой Agent Skills установи как личные скиллы пользователя папки redpolitika, redaktura, statya, post, promo, ux-copy и design.

Проверь, что доступны все семь скиллов.

Настрой обновления.

В Claude Code обновления приходят через тот же marketplace, но автообновление для него изначально выключено. Включи его: в пользовательском settings.json, в записи extraKnownMarketplaces для redaktura-skills, поставь "autoUpdate": true. Если менять настройки нельзя, дай человеку один завершающий шаг: `/plugin` → `Marketplaces` → `redaktura-skills` → `Enable auto-update`. Задачу по расписанию для Claude Code не создавай.

В Codex и других клиентах набор стоит обычными папками и сам не обновляется. Сохрани Git-копию репозитория в постоянной служебной папке пользователя и подключи скиллы из неё: ссылками на папки, если клиент и операционная система их поддерживают, иначе копированием с сохранением предыдущей версии. Создай постоянную локальную задачу «Обновление redaktura-skills» на 1-е число каждого месяца в 10:00 по местному времени. На каждом запуске задача проверяет origin/main и применяет обновление только через fast-forward, если локальная копия не изменена и в новой версии есть все семь скиллов. Результат — одна короткая сводка. При локальных изменениях, конфликте или ошибке оставь текущую версию и попроси человека проверить вручную.

После настройки сразу проверь обновления. Если в клиенте нельзя создать постоянную задачу, установи скиллы и скажи об этом ограничении.
```

Для установки одного скилла:

```text
Установи ux-copy из https://github.com/N1arko/redaktura-skills.
```

Лучше ставить весь набор: `statya`, `post`, `promo` и `ux-copy` используют справочники `redaktura` на финальной проверке, а `design` берёт текст страницы у `promo` и `ux-copy`.

## Ручная установка

### Claude Code

Добавьте marketplace из этого репозитория и установите плагин для текущего пользователя:

```bash
claude plugin marketplace add N1arko/redaktura-skills
claude plugin install redaktura-skills@redaktura-skills --scope user
```

Внутри Claude Code marketplace также можно добавить командой `/plugin marketplace add N1arko/redaktura-skills`.

В уже открытой сессии выполните `/reload-plugins`. Скиллы будут доступны во всех проектах:

```text
/redaktura-skills:redpolitika
/redaktura-skills:redaktura
/redaktura-skills:statya
/redaktura-skills:post
/redaktura-skills:promo
/redaktura-skills:ux-copy
/redaktura-skills:design
```

Чтобы получать обновления после запусков Claude Code, откройте `/plugin` → `Marketplaces` → `redaktura-skills` → `Enable auto-update`. У сторонних marketplace автообновление изначально выключено. Обновлённый плагин подключится после `/reload-plugins` или при следующем запуске Claude Code.

Обновить набор вручную:

```bash
claude plugin marketplace update redaktura-skills
claude plugin update redaktura-skills@redaktura-skills
```

Если набор уже установлен отдельными папками в `~/.claude/skills`, сначала проверьте плагин. Затем удалите старые копии, чтобы в Claude не осталось двух версий одних скиллов.

#### Установка отдельными папками

Этот способ сохраняет короткие команды `/redaktura`, `/statya` и другие. Обновления для него нужно настраивать отдельно.

Личные скиллы, доступные во всех проектах:

macOS / Linux:

```bash
git clone https://github.com/N1arko/redaktura-skills.git
mkdir -p ~/.claude/skills
cp -R redaktura-skills/{redpolitika,redaktura,statya,post,promo,ux-copy,design} ~/.claude/skills/
```

Windows PowerShell:

```powershell
git clone https://github.com/N1arko/redaktura-skills.git
New-Item -ItemType Directory -Force -Path "$HOME\.claude\skills"
Copy-Item -Recurse -Force ".\redaktura-skills\redpolitika" "$HOME\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\redaktura" "$HOME\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\statya" "$HOME\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\post" "$HOME\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\promo" "$HOME\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\ux-copy" "$HOME\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\design" "$HOME\.claude\skills\"
```

Проектные скиллы:

macOS / Linux:

```bash
mkdir -p .claude/skills
cp -R redaktura-skills/{redpolitika,redaktura,statya,post,promo,ux-copy,design} .claude/skills/
```

Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force -Path ".\.claude\skills"
Copy-Item -Recurse -Force ".\redaktura-skills\redpolitika" ".\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\redaktura" ".\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\statya" ".\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\post" ".\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\promo" ".\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\ux-copy" ".\.claude\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\design" ".\.claude\skills\"
```

При установке отдельными папками скиллы вызываются напрямую: `/redaktura`, `/redpolitika`, `/statya`, `/post`, `/promo`, `/ux-copy`, `/design`.

### Codex

Попросите Codex установить набор из репозитория:

```text
Установи все скиллы из https://github.com/N1arko/redaktura-skills: redpolitika, redaktura, statya, post, promo, ux-copy, design.
```

Или запустите установочный скрипт, который идёт вместе с Codex. Он кладёт папки в `~/.codex/skills`:

```bash
python3 ~/.codex/skills/.system/skill-installer/scripts/install-skill-from-github.py --repo N1arko/redaktura-skills --path redpolitika redaktura statya post promo ux-copy design
```

Ручная установка:

macOS / Linux:

```bash
git clone https://github.com/N1arko/redaktura-skills.git
mkdir -p ~/.codex/skills
cp -R redaktura-skills/{redpolitika,redaktura,statya,post,promo,ux-copy,design} ~/.codex/skills/
```

Windows PowerShell:

```powershell
git clone https://github.com/N1arko/redaktura-skills.git
New-Item -ItemType Directory -Force -Path "$HOME\.codex\skills"
Copy-Item -Recurse -Force ".\redaktura-skills\redpolitika" "$HOME\.codex\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\redaktura" "$HOME\.codex\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\statya" "$HOME\.codex\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\post" "$HOME\.codex\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\promo" "$HOME\.codex\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\ux-copy" "$HOME\.codex\skills\"
Copy-Item -Recurse -Force ".\redaktura-skills\design" "$HOME\.codex\skills\"
```

### Другие агенты

Скопируйте нужные папки в директорию, где агент ищет skills. Каждая папка автономна по формату: внутри есть `SKILL.md`, а дополнительные материалы лежат в `references/`, `assets/` или `scripts/`.

## Скиллы

| Скилл | Что делает |
|---|---|
| `redpolitika` | Создаёт и обновляет `.agents/redpolitika.md`: читатель, площадки, регистр, словарь, фактура |
| `redaktura` | Редактирует готовые тексты: смысл, структура, тональность, предложения, слова, ритм |
| `statya` | Ведёт статью с нуля: бриф, фактура, структура, черновик, самопроверка |
| `post` | Пишет и усиливает короткие посты: одна мысль, хук, тело, финал, площадка |
| `promo` | Собирает лендинги, промостраницы, тексты о себе, страницы компании и пресс-релизы |
| `ux-copy` | Пишет и правит тексты интерфейса: кнопки, ошибки, формы, пустые состояния, уведомления |
| `design` | Собирает и правит страницы и интерфейсы целиком: материал проекта, ход и первый экран, структура разделов, типографика, просмотр готовой страницы |

## Пример: одна новость, три результата

Мы дали агенту новость NASA о снимке Hubble и попросили телеграм-пост — без скиллов, со скиллом `redaktura` и со скиллом `post`. Полные тексты лежат в [examples/hubble-news](examples/hubble-news).

Без скиллов получается аккуратная справка: факты верные, читать незачем.

> NASA показала новый снимок Hubble к 4 июля: шаровое скопление NGC 6426 на тёмном небе выглядит как красно-бело-синий бенгальский огонь. NGC 6426 находится во внешнем гало Млечного Пути. Это плотная сферическая группа звёзд, связанных гравитацией…

`redaktura` правит черновик и объясняет каждую правку по имени правила. Например, канцелярит:

> Было: плотная сферическая группа звёзд, связанных гравитацией
> Стало: плотный шар из звёзд, которые удерживает общая гравитация

`post` пишет с нуля: выбирает одну мысль, ставит живой хук и убирает нейрошаблоны вроде «не просто X, а Y».

> Hubble снял для 4 июля звёздный «бенгальский огонь».
>
> NASA опубликовала новый снимок шарового скопления NGC 6426: на тёмном небе оно выглядит как россыпь красных, белых и синих точек…

Вместе с текстом скиллы возвращают вопросы по фактуре — то, что агент не вправе выдумать: будет ли приложен снимок, какая аудитория у канала.

## Пример: лендинг с `design` и без

Мы дали агенту заметки тренера по плаванию и попросили начать лендинг с первого экрана — без `design` и с ним. Задание выполнили две модели: GPT-6.1 Terra в Codex и Claude Sonnet 5.5 в Claude Code. В каждой паре модель, задание и текстовые скиллы одни и те же; тренер вымышлен.

| Без `design` | С `design` |
|---|---|
| ![Тренер по плаванию без скилла, GPT-6.1 Terra: заголовок «Научиться плавать можно в любом возрасте», справа карточка с нарисованной водой](examples/design-landing/plavanie-bez-skilla.png)<br><sub>GPT-6.1 Terra в Codex</sub> | ![Тренер по плаванию со скиллом, GPT-6.1 Terra: заголовок «На шестом занятии переплыла бассейн», под ним вода с разделительной дорожкой во всю ширину экрана](examples/design-landing/plavanie-so-skillom.jpg)<br><sub>GPT-6.1 Terra в Codex</sub> |
| ![Тренер по плаванию без скилла, Claude Sonnet 5.5: заголовок «Научу плавать, даже если вы боитесь воды», справа карточка пробного занятия](examples/design-landing/plavanie-claude-bez-skilla.png)<br><sub>Claude Sonnet 5.5 в Claude Code</sub> | ![Тренер по плаванию со скиллом, Claude Sonnet 5.5: бортик с шапочкой, очками и сланцами, ниже вода и заголовок «Сначала минут 10 разговариваем на бортике — что пугает, чего хочется»](examples/design-landing/plavanie-claude-so-skillom.jpg)<br><sub>Claude Sonnet 5.5 в Claude Code</sub> |

Каждый экран — ответ на один запрос: агента никто не поправлял и ничего не уточнял. Тексты на экранах со скиллом мы бы ещё отредактировали, но разница видна и так.

Без скилла обе модели собирают один экран: обещание слева, карточка справа. У Terra «Научиться плавать можно в любом возрасте» — заголовок всех трёх прогонов.

Со скиллом главной строкой встают слова из заметок: что сказала ученица, как тренер начинает пробное занятие. Кадр ставится из тех же заметок: бассейн, который ученица переплыла, и бортик, на котором идёт разговор. Генератора изображений у Claude не было, поэтому бортик нарисован кодом.

Первый экран показан потому, что по нему разница видна сразу. У Terra экраны выбраны из шести прогонов со скиллом и трёх без, у Claude в каждой группе по одному прогону. Страницу скилл ведёт до конца — [лендинг тренера целиком, со скиллом и без](examples/design-landing/README.md#страница-целиком) лежит в [examples/design-landing](examples/design-landing). Там же вторая задача, сервис для садовых товариществ, а ещё все прогоны, задания, условия и сколько времени это стоит.

## Как устроена работа

`redpolitika` создаёт файл `.agents/redpolitika.md`, который читают остальные скиллы.

```text
redpolitika -> redaktura
             -> statya
             -> post
             -> promo
             -> ux-copy
             -> design
```

Для разовой задачи можно начинать сразу с нужного скилла. Для постоянной работы с одним проектом полезно сначала создать редполитику.

### Дизайн

`design` ведёт страницу целиком — лендинг, сайт, экран интерфейса: собирает с нуля и правит готовую. Слова экрана он не сочиняет: берёт текст человека или отдаёт его `promo`, `ux-copy` и `statya`.

До кода новой страницы скилл ведёт запись в `.agents/design.md`. Он выписывает из материалов проекта слова клиентов, случаи и числа, составляет список композиций первого экрана и выбирает между ними жребием. Главной строкой экрана встают слова из материалов, а не название категории. Если агент умеет создавать изображения, кадр первого экрана ставится изображением по записанной постановке; если нет — собирается кодом.

Страницу в несколько экранов скилл начинает с первого экрана и показывает его: если экран не тот, лучше узнать это до того, как собрана вся страница. Потом называет экраны, которые пойдут следом, и спрашивает, как их делать — по одному за ответ или все сразу. Советует по одному: так каждому экрану достаётся столько же внимания, сколько первому, а поправить работу можно после любого.

Разделы идут в том порядке, в каком человек принимает решение, и устроены по-разному: сравнению — таблица, процессу — шаги. Готовую страницу скилл снимает в браузере на ширине компьютера и телефона, считает повторы оформления и одинаково устроенные разделы и сверяет слова, цвета и шрифты с записью.

Двум скриптам `design` нужны Node.js 22 или новее и Chrome, Chromium, Edge или Brave; сторонних пакетов нет. Агенту нужно право писать в папку проекта и запускать браузер. В песочнице Codex CLI скилл работает не полностью: в нашей пробе запись в `.agents/` была закрыта, а браузер не запускался.

## Структура репозитория

```text
redaktura-skills/
├── .claude-plugin/
│   ├── marketplace.json
│   └── plugin.json
├── redpolitika/
│   ├── SKILL.md
│   ├── agents/
│   ├── assets/
│   └── references/
├── redaktura/
│   ├── SKILL.md
│   ├── agents/
│   └── references/
├── statya/
│   ├── SKILL.md
│   ├── agents/
│   └── references/
├── post/
│   ├── SKILL.md
│   ├── agents/
│   └── references/
├── promo/
│   ├── SKILL.md
│   ├── agents/
│   └── references/
├── ux-copy/
│   ├── SKILL.md
│   ├── agents/
│   └── references/
├── design/
│   ├── SKILL.md
│   ├── agents/
│   ├── assets/
│   ├── references/
│   └── scripts/
├── examples/
│   ├── design-landing/
│   └── hubble-news/
├── LICENSE
└── README.md
```

## Лицензия

[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) © 2026 Людмила Сарычева, Никита Архипов. Используйте и адаптируйте свободно, указывая авторство и ссылку: для текстовых скиллов — на [gladlax.ru](https://gladlax.ru), для `design` — на [niar42.com](https://niar42.com). Полный текст — в файле [LICENSE](LICENSE).
