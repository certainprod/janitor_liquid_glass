# JanitorAI Tahoe Liquid Glass — Design System Contract

Единый контракт визуальной системы, токенов, компонентов, анимаций и доступности для расширения и юзерскрипта **JanitorAI Liquid Glass** (Chrome, Firefox / Zen, Safari iOS).

Цель контракта — гарантировать, что любой UI-элемент JanitorAI (включая новые, A/B-экспериментальные или ранее не стилизованные разделы сайта) автоматически получает консистентный вид **macOS / iOS Tahoe Liquid Glass**, плавные анимации и читаемый контраст без необходимости писать одноразовые CSS-хаки под каждый хэш CSS-модуля.

---

## 1. Архитектура слоёв и порядок каскада

Базовый оверлей (`src/styles/overlay.css`) подключается статически в [`src/shell/mount-shell.tsx`](../src/shell/mount-shell.tsx), а базовые токены и маршрутные скины подключаются лениво через `RouteStyleManager` ([`src/shell/route-styles.ts`](../src/shell/route-styles.ts), `document.adoptedStyleSheets` с фолбэком на `<style>`) строго в следующем порядке:

1. **`src/styles/overlay.css`** — Tailwind CSS v4 (без Preflight), мини-ресет и фиксированный контейнер `[data-lg-overlay-root]`, стили WebGL2-порталов и плавающего дока.
2. **`src/styles/design-primitives.css`** — **базовый семантический слой**: единый набор CSS-переменных `--lg-*`, низкоспецифичные (`html[data-lg-jai="on"] :where(...)`, специфичность `(0, 1, 1)`) примитивы и кросс-маршрутные глобальные правила. Перебивает одиночные классы JanitorAI `(0, 1, 0)`, но уступает route-скинам `(0, 2, 1)+`.
3. **Route-скины** (активируются только на соответствующем маршруте) — точечная геометрия и маппинг конкретных разделов:
   - `src/styles/chat-skin.css` (`[data-lg-route="chat"]`)
   - `src/styles/character-skin.css` (`[data-lg-route="character"]`)
   - `src/styles/site/{shared,workspace,catalog,profile,scripts}.css` (агрегированы в `src/styles/site-skin.css`, монтируются выборочно под маршрут)
4. **`src/styles/mobile-skin.css`** — адаптация под iOS Safari / узкие вьюпорты (`<= 960px` или touch-mobile: `safe-area-inset-*`, `100dvh`, `font-size: max(16px, 1em)`, 60fps бюджет размытия).

### Состояния на `<html>`

| Атрибут | Значения | Назначение |
| --- | --- | --- |
| `data-lg-jai` | `"on"` | Главный флаг активности темы на странице |
| `data-lg-route` | `chat`, `character`, `catalog`, `my_chats`, `my_characters`, `my_personas`, `create_character`, `scripts`, `profile`, `settings`, `media`, `plus`, `notifications`, `analytics`, `auth` | Активный маршрут (`route-observer.ts`) |
| `data-lg-material` | `"clear"` (по умолчанию) \| `"tinted"` | Прозрачное Tahoe-стекло или плотное дымчатое стекло |
| `data-lg-blur` | `"soft"` \| `"standard"` \| `"deep"` | Интенсивность размытия и насыщенности |
| `data-lg-mode` | `"webgl"` \| `"lite"` | WebGL2-рефракция (`bilalgursen/liquid-glass`) или облегчённый CSS-режим |
| `data-lg-mobile` / `data-lg-ios` | `"on"` | Флаги мобильного окружения (`mobile-env.ts`) |

---

## 2. Единая система токенов (`--lg-*`)

Все токены объявляются в `src/styles/design-primitives.css` на `html[data-lg-jai="on"]` и динамически перенастраиваются модификаторами `data-lg-material`, `data-lg-blur`, `data-lg-mode` и `data-lg-mobile`.

### 2.1 Типографика

| Токен | Значение | Применение |
| --- | --- | --- |
| `--lg-font-sans` | `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Helvetica Neue", "Segoe UI", system-ui, sans-serif` | Весь UI-текст, контролы, формы, тултипы, меню |
| `--lg-font-display` | `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Rounded", "Segoe UI Variable Display", "Helvetica Neue", system-ui, sans-serif` | Заголовки `h1`–`h4`, названия разделов и модалок |
| `--lg-font-mono` | `"SF Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | `code`, `pre`, системные ID и скрипты |

**Правила типографики:**
- Заменяет нативный угловатый шрифт JanitorAI (`Jura`) на SF Pro с `-webkit-font-smoothing: antialiased` и `text-rendering: optimizeLegibility`.
- **Спокойная иерархия весов:** `400` — основной текст, бейджи, тултипы, счётчики; `500` — кнопки, табы, подписи полей; `600` — заголовки, `strong`/`b`, активные пункты. Избегать тяжёлого `700`/`800` на мелком UI.
- Числовые счётчики и таймеры используют `font-variant-numeric: tabular-nums`.
- **Исключение:** пользовательский HTML/CSS авторов внутри `[class*="_description_"]` и элементы с явным inline `[style*="font-family"]` не перезаписываются.

### 2.2 Цвета и контраст (WCAG 2.1 AA)

| Токен | Clear (по умолчанию) | Tinted | Контраст / роль |
| --- | --- | --- | --- |
| `--lg-text-primary` | `rgba(255, 255, 255, 0.95)` | `rgba(255, 255, 255, 0.96)` | Основной текст (`>= 12:1` на тёмном стекле) |
| `--lg-text-secondary` | `rgba(255, 255, 255, 0.76)` | `rgba(255, 255, 255, 0.78)` | Вторичный текст, подписи (`>= 7:1`) |
| `--lg-text-muted` | `rgba(255, 255, 255, 0.58)` | `rgba(255, 255, 255, 0.62)` | Подсказки, метаданные (`>= 4.6:1`) |
| `--lg-placeholder` | `rgba(255, 255, 255, 0.56)` | `rgba(255, 255, 255, 0.58)` | Плейсхолдеры `input` / `textarea` / `react-select` |
| `--lg-accent` | `#0a84ff` | `#0a84ff` | Apple System Blue — основной акцент и `accent-color` |
| `--lg-accent-hover` | `#2e96ff` | `#2e96ff` | Hover на primary CTA |
| `--lg-accent-text` | `#64b5ff` | `#64b5ff` | Читаемый синий текст/ссылки на тёмном стекле (`>= 7:1`) |
| `--lg-accent-tint` | `rgba(10, 132, 255, 0.2)` | `rgba(10, 132, 255, 0.24)` | Выбранные опции, мягкие акценты |
| `--lg-accent-border` | `rgba(10, 132, 255, 0.52)` | `rgba(10, 132, 255, 0.58)` | Контур активных/сфокусированных контролов |
| `--lg-focus-ring` | `#64b5ff` | `#64b5ff` | Кольцо `:focus-visible` (`outline: 2px solid`, `>= 3:1`) |
| `--lg-danger` | `#ff453a` | `#ff453a` | Деструктивные действия и ошибки |
| `--lg-danger-tint` | `rgba(255, 69, 58, 0.18)` | `rgba(255, 69, 58, 0.22)` | Мягкий фон деструктивных кнопок |
| `--lg-success` | `#30d158` | `#30d158` | Успешные статусы |
| `--lg-warning` | `#ff9f0a` | `#ff9f0a` | Предупреждения |

### 2.3 Поверхности, границы и размытие

| Токен | Clear | Tinted | Назначение |
| --- | --- | --- | --- |
| `--lg-surface-subtle` | `rgba(255, 255, 255, 0.055)` | `rgba(14, 17, 26, 0.62)` | Вложенные группы, треки табов, вторичные контейнеры |
| `--lg-surface-control` | `rgba(255, 255, 255, 0.08)` | `rgba(18, 21, 32, 0.72)` | Кнопки, чипы, интерактивные плашки |
| `--lg-surface-control-hover` | `rgba(255, 255, 255, 0.14)` | `rgba(28, 32, 46, 0.82)` | Hover на кнопках и плашках |
| `--lg-surface-input` | `rgba(255, 255, 255, 0.07)` | `rgba(12, 15, 24, 0.76)` | Поля ввода (`input`, `textarea`, `select`) |
| `--lg-surface-input-focus` | `rgba(255, 255, 255, 0.11)` | `rgba(18, 22, 34, 0.86)` | Поля ввода в фокусе |
| `--lg-surface-card` | `rgba(16, 19, 28, 0.52)` | `rgba(12, 14, 22, 0.76)` | Карточки и секции контента |
| `--lg-surface-chrome` | `rgba(24, 28, 40, 0.56)` | `rgba(12, 15, 24, 0.82)` | Плавающие хедеры, нижние бары, композер |
| `--lg-surface-overlay` | `rgba(16, 20, 30, 0.84)` | `rgba(10, 12, 20, 0.92)` | Модалки, поповеры, выпадающие меню, тултипы |
| `--lg-border` | `rgba(255, 255, 255, 0.17)` | `rgba(255, 255, 255, 0.2)` | Базовая 1px рамка стекла |
| `--lg-border-strong` | `rgba(255, 255, 255, 0.3)` | `rgba(255, 255, 255, 0.32)` | Граница на hover / выделенных поверхностях |
| `--lg-rim-top` | `rgba(255, 255, 255, 0.24)` | `rgba(255, 255, 255, 0.2)` | Верхний зеркальный блик (`inset 0 1px 0`) |
| `--lg-rim-bottom` | `rgba(255, 255, 255, 0.08)` | `rgba(255, 255, 255, 0.06)` | Нижний мягкий кант (`inset 0 -1px 0`) |

**Матрица размытия (`data-lg-blur` / `data-lg-mode` / `data-lg-mobile`):**

| Режим | `--lg-blur-surface` | `--lg-blur-overlay` | `--lg-sat` |
| --- | --- | --- | --- |
| Standard (desktop) | `20px` | `26px` | `1.75` |
| Soft | `10px` | `14px` | `1.4` |
| Deep | `32px` | `36px` | `1.95` |
| Lite (`data-lg-mode="lite"`) | `10px` | `14px` | `1.45` |
| Mobile (`data-lg-mobile="on"`, standard) | `14px` | `20px` | `1.6` |

### 2.4 Геометрия, радиусы и ритм

- `--lg-radius-xs: 10px` — компактные бейджи, иконки-аватары.
- `--lg-radius-sm: 12px` — пункты меню, опции списков, компактные кнопки-иконки.
- `--lg-radius-md: 14px` — текстовые поля, `textarea`, `select`, заметки.
- `--lg-radius-lg: 18px` — сгруппированные блоки, аккордеоны, выпадающие меню.
- `--lg-radius-xl: 22px` — карточки каталога, панели, чаты.
- `--lg-radius-sheet: 26px` — модальные окна, поповеры, шторки настроек.
- `--lg-radius-pill: 9999px` — капсульные кнопки, табы, поисковые бары, теги, свитчи.
- **Зазор между стеклянными контролами:** минимум `8px` (`gap: 8px`) между отдельными стеклянными кнопками (правило `liquid-glass`: при `< 6px` два WebGL2-тела сливаются). Связанные действия объединяются в один `GlassButtonGroup`.

---

## 3. Каталог UI-примитивов

### 3.1 Типографика и inline-элементы
- Заголовки `h1`–`h4`: `--lg-font-display`, `font-weight: 600`, `letter-spacing: -0.02em`, `--lg-text-primary`.
- Основной текст и метки: `--lg-font-sans`, `--lg-text-primary` / `--lg-text-secondary`.
- Код `code` / `pre`: `--lg-font-mono`, фон `--lg-surface-subtle`, рамка `1px solid var(--lg-border)`, скругление `--lg-radius-xs`.
- Клавиатурные подсказки `kbd`: `--lg-font-sans`, `font-weight: 500`, капсульная или компактная рамка.

### 3.2 Поверхности и карточки
- **Обычные layout-контейнеры** (`main`, сайдбары, обёртки списков): без лишнего `backdrop-filter`; прозрачные или `--lg-surface-subtle`.
- **Карточки контента**: `--lg-surface-card`, `1px solid var(--lg-border)`, `inset 0 1px 0 var(--lg-rim-top)`, `border-radius: var(--lg-radius-xl)`.
- **Карточки событий** (`.pp-cc-wrapper:not([class*="_wrapperDefault_"])`, например Halloween): сохраняют авторскую палитру; обнуление градиентов и звёзд строго ограничено `_wrapperDefault_`, тогда как капсулы статистики `.pp-cc-ribbon` / `.pp-cc-ribbon-wrap` стилизуются на всех карточках без клиппинга.
- **Hover-подсветка карточек:** GPU-слой `::after` через `card-spotlight.ts` (кэшированный `DOMRect`, `~0.11ms` на `pointermove`).
- **Мобильный бюджет (<= 768px):** карточки не используют `backdrop-filter` (только плотный полупрозрачный фон + зеркальная рамка) ради стабильных 60fps скролла в WebKit.

### 3.3 Кнопки и группы действий
- **Secondary / Default Glass Button:** `border-radius: var(--lg-radius-pill)`, фон `--lg-surface-control`, рамка `1px solid var(--lg-border)`, верхний блик `--lg-rim-top`, hover -> `--lg-surface-control-hover` + `--lg-border-strong`, active -> `scale(0.97)`.
- **Primary CTA (`button[type="submit"]`, главные действия):** фон `--lg-accent` (`#0a84ff`), `background-image: none`, текст `#ffffff`, рамка `rgba(130, 192, 255, 0.55)`, тень `--lg-shadow-accent`.
- **Destructive:** фон `--lg-danger-tint`, рамка `rgba(255, 105, 97, 0.42)`, текст `#ff9c97` (для подтверждения необратимого действия, выбранного пользователем, используется `solid` по Apple HIG / `liquid-glass`).
- **Disabled (`:disabled`, `[aria-disabled="true"]`):** `opacity: 0.48`, `cursor: not-allowed`, без hover-сдвига.
- **WebGL2-порталы (`bilalgursen/liquid-glass`):** `GlassButton` (одна кнопка), `GlassButtonGroup` + `GlassButtonGroupItem` (панель действий; никогда не вкладывать `GlassButton` внутрь `GlassButtonGroup`).

### 3.4 Инпуты, текстовые поля, селекты и формы
- **Текстовые поля (`input`, `textarea`):** фон `--lg-surface-input`, рамка `1px solid var(--lg-border)`, `border-radius: var(--lg-radius-md)`, текст `--lg-text-primary`, плейсхолдер `--lg-placeholder`. В фокусе: `--lg-surface-input-focus`, рамка `--lg-accent-border`, внешнее мягкое свечение `0 0 0 3px var(--lg-accent-tint)`.
- **Правило составных поисковых пилюль:** если `<input>` находится внутри стеклянной обёртки-пилюли (`header`, модалка персон, `react-select`), сама обёртка несёт фон/рамку/focus-ring, а внутренний `<input>` остаётся полностью прозрачным (`background: transparent; border: 0; box-shadow: none`).
- **Нативные `<select>`:** на десктопе с точным указателем (`(hover: hover) and (pointer: fine)`) адаптер `native-select-glass.ts` заменяет системный OS-попап на Tahoe-меню `[data-lg-select-menu="true"]`, не мутируя React-дерево. На iOS / тач-устройствах сохраняется нативное колесо Safari.
- **iOS anti-zoom:** на `data-lg-ios="on"` поля ввода держат `font-size: max(16px, 1em)`.
- **Валидация:** `:user-invalid` / `[aria-invalid="true"]` подсвечивается `--lg-danger` (никогда не полагаться только на цвет; системные сообщения ошибок остаются видимыми).

### 3.5 Свитчи, чекбоксы, радиокнопки и слайдеры
- **Базовый CSS-слой:** `color-scheme: dark` + `accent-color: var(--lg-accent)` на `html[data-lg-jai="on"]` для нативных `checkbox`, `radio`, `range`, `progress` (по Modern Web Guidance: Brand-Consistent Forms).
- **ARIA-свитчи (`[role="switch"]`):** капсульный трек `border-radius: var(--lg-radius-pill)`, выключенный — `--lg-surface-control`, включённый (`[aria-checked="true"]`, `[data-checked]`, `[data-state="checked"]`) — `--lg-accent`.
- **WebGL2-мосты:** `SiteSwitchesBridge.tsx` и `NativeControlsBridge.tsx` заменяют поддерживаемые свитчи/слайдеры на нативные `Switch` и `RangeSlider` из `src/components/liquid-glass/controls/`.
- **Нативный `input[type="range"]`:** тонкий трек `5px` (`border-radius: 9999px`) и круглый белый ползунок `18px` с тенью и мягким увеличением при перетаскивании.

### 3.6 Табы, меню, поповеры, модалки и аккордеоны
- **Табы и сегментированные контролы (`[role="tablist"]`, `[role="radiogroup"]`):** стеклянный трек `--lg-surface-subtle` + `border-radius: var(--lg-radius-pill)`. Адаптер `segmented-slider.ts` добавляет скользящую капсулу `.lg-sliding-thumb` с пружинным переходом (горизонтальным или вертикальным).
- **Выпадающие меню и списки (`[role="menu"]`, `[role="listbox"]`, `[data-lg-select-menu="true"]`):** `--lg-surface-overlay`, `backdrop-filter: blur(var(--lg-blur-overlay)) saturate(var(--lg-sat))`, `border-radius: var(--lg-radius-lg)` / `--lg-radius-sheet`, пункты с `border-radius: var(--lg-radius-sm)` и hover `--lg-surface-control-hover`.
- **Модалки и поповеры (`dialog`, `[popover]`, `[role="dialog"]`, `[role="alertdialog"]`, `.chakra-modal__content`):**
  - Единая поверхность `--lg-surface-overlay` с `backdrop-filter` только на внешнем слое диалога (внутренние панели/инпуты внутри диалога — без `backdrop-filter`).
  - Нативные `<dialog>` и `[popover]` поддерживают плавное появление/исчезновение через `@starting-style`, `transition-behavior: allow-discrete` и `overlay` (по Modern Web Guidance: Animate to/from Top Layer), с graceful fallback для Firefox/Safari.
  - Стек `z-index`: плавающий хедер `<= 3000`, оверлей модалки `3200`, контент модалки `3201`, exit-ghost модалки `3202`, кастомный `<select>` поповер `3300`, док/настройки расширения `9998–9999`.
- **Аккордеоны (`details` / `summary` и ARIA `[aria-expanded]`):** единая стеклянная карточка `--lg-surface-subtle`, плавная высота и раскрытие контента через `details-animator.ts` (WAAPI / пружина `stiffness: 300, damping: 20`).

### 3.7 Система анимаций и движения

| Слой / Адаптер | Что анимирует | Кривая / длительность |
| --- | --- | --- |
| `--lg-ease-spring` | Скользящие капсулы табов, свитч-тамбы, поповеры | `cubic-bezier(0.22, 1.18, 0.36, 1)`, `260–360ms` |
| `--lg-ease-out` | Вход модалок, меню, аккордеонов, карточек | `cubic-bezier(0.22, 1, 0.36, 1)`, `180–280ms` |
| `--lg-ease-in` | Выход попапов (`exit-animator.ts`) | `cubic-bezier(0.4, 0, 1, 1)`, `180–190ms` |
| `details-animator.ts` | `<details>` и ARIA-аккордеоны | Пружина `300 / 20` или compositor `translate3d + scaleY` |
| `exit-animator.ts` | Вход и exit-ghost отмонтированных меню/модалок | WAAPI `opacity + transform`, `pointer-events: none` |
| `segmented-slider.ts` | Горизонтальные и вертикальные табы/навигация | GPU `transform: translate3d` + `width` |
| `card-spotlight.ts` | Блик на карточках по курсору | GPU `::after`, кэшированный `DOMRect` |

**Обязательный контракт `prefers-reduced-motion: reduce`:**
- В CSS: все переходы и анимации сокращаются до `0.01ms` (кроме короткого `100ms` fade на top-layer `<dialog>`/`[popover]` без `scale`/`translate`, где transform включается только при `prefers-reduced-motion: no-preference`).
- В JS-адаптерах (`segmented-slider.ts`, `details-animator.ts`, `exit-animator.ts`, `TahoeSilkCanvas.tsx`): явная проверка `matchMedia('(prefers-reduced-motion: reduce)')` отключает пружины, ghost-анимации и фоновое движение.

---

## 4. Доступность (Accessibility)

- **Видимый фокус:** все интерактивные элементы получают `:focus-visible { outline: 2px solid var(--lg-focus-ring); outline-offset: 2px; }` (в `@media (forced-colors: active)` — `outline: 2px solid CanvasText`). Запрещено убирать `outline` без эквивалентного высококонтрастного кольца.
- **Размер целей (WCAG 2.5.8):** минимум `24×24px` на десктопе и `44×44px` на `@media (pointer: coarse)` через `min-block-size` / `min-inline-size` или padding.
- **Контраст на стекле:** текст `>= 4.5:1`, плейсхолдеры `>= 0.56` alpha на тёмном стекле, границы интерактивных контролов `>= 0.17` alpha (`>= 0.3` на hover).
- **Семантика:** при замене контролов порталами (`[data-lg-replaced-select]`, `[data-lg-replaced-switch]`) исходные элементы не ломают React-состояние; декоративные слои (`.lg-sliding-thumb`, exit-ghosts) всегда помечены `aria-hidden="true"` и `pointer-events: none`.

---

## 5. Жёсткие инварианты и антипаттерны

1. **Не редактировать `src/components/liquid-glass/`:** кастомизация только через пропсы, классы и `--glass-tint`.
2. **Никаких искусственных линейных градиентов фона:** стекло преломляет реальный DOM и `SiteBackdropLayer` / `TahoeSilkCanvas`.
3. **Запрет стыковки двух `backdrop-filter` контейнеров:** никогда не вкладывать и не стыковать вплотную два элемента с `backdrop-filter` (вызывает мерцание и швы композитора в Chrome/WebKit/WebRender). Вложенные элементы внутри хедера, модалки, поповера или панели обязаны использовать `backdrop-filter: none` и полупрозрачный tint + блик.
4. **Неприкосновенность виртуализатора чата:** никогда не менять `padding`, `margin`, `overflow` или `clip-path` на `LI[class*="_messageDisplayWrapper_"]` и `[class*="_scroller_"]`.
5. **Неприкосновенность Cloudflare Turnstile / CAPTCHA:** никогда не применять фильтры, скругления, `backdrop-filter`, `opacity` или скрытие к `iframe[src*="challenges.cloudflare.com"]`, `.cf-turnstile`, `#cf-wrapper`, `#challenge-running`.
6. **Сохранность авторского контента:** не перекрашивать и не менять шрифт внутри пользовательских описаний `[class*="_description_"]` и не перезаписывать фоны профилей авторов (`data-lg-route="profile"`).
