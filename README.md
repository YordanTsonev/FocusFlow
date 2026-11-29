<div align="center">

<img src="public/icon/128.png" width="96" alt="FocusFlow logo" />

# FocusFlow – Pomodoro & Site Blocker

**Pomodoro таймер в браузъра, който блокира разсейващите сайтове, докато работиш.**

![WXT](https://img.shields.io/badge/built%20with-WXT-67D55E) ![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6) ![Manifest](https://img.shields.io/badge/Chrome-MV3-4285F4) ![Firefox](https://img.shields.io/badge/Firefox-MV2-FF7139) ![License](https://img.shields.io/badge/license-MIT-green)

<img src="docs/demo.gif" alt="Демо на FocusFlow" width="800" />

</div>

##  Какъв проблем решава?

Започваш да учиш, отваряш нов таб „само за секунда“ и след 40 минути още гледаш YouTube.
FocusFlow съчетава **техниката Pomodoro** (25 мин работа → 5 мин почивка) с **блокиране на сайтове**,
но само по време на фокус сесията. В почивката всичко е отново достъпно – без да трябва да
включваш/изключваш блокер ръчно.

## Функционалности

*  * таймер** – фокус, кратка и дълга почивка (след всеки N сесии); пауза, продължаване, пропускане, нулиране
*  **Блокиране на сайтове** само по време на фокус – с обратно броене, мотивиращ цитат и бутон „Върни ме назад“
*  **Поддомейни** – `youtube.com` блокира и `m.youtube.com`, `www.youtube.com`, но не и `notyoutube.com`
*  **Мигновена реакция** – старт/пауза или добавен сайт се отразяват на вече отворените табове без презареждане
*  **„Още 5 минути“** – временно разрешение за конкретен сайт (изтрива се при затваряне на браузъра)
*  **„Блокирай този сайт“** – с един клик от popup-а добавя текущия сайт в списъка
*  **Известия** при край на фаза и **значка (badge)** с оставащите минути върху иконата
*  **Статистика** – сесии, минути фокус и спрени разсейвания за деня и графика за последните 7 дни
*  **Експорт / импорт** на настройките като JSON (с пълна валидация на файла)
*  **Валидация на входа** – невалидни домейни, числа извън граници, повреден JSON файл
*  **Минимални разрешения** и **никакви външни заявки** – всички данни остават локално

##  Снимки

| Popup (готов · фокус · пауза · почивка) |
| :---: |
| <img src="docs/popups.png" alt="Popup в различни състояния" /> |

| Блокиран сайт по време на фокус |
| :---: |
| <img src="docs/blocked.png" alt="Блокиран сайт" width="800" /> |

| Настройки | Валидация на невалиден вход |
| :---: | :---: |
| <img src="docs/options.png" alt="Настройки" width="400" /> | <img src="docs/options-invalid.png" alt="Валидация" width="400" /> |

##  Инсталация (готов Release)

Изтегли последния архив от [**Releases**](../../releases).

**Chrome / Edge / Brave / Opera**
1. Изтегли `focusflow-1.0.0-chrome.zip` и го разархивирай.
2. Отвори `chrome://extensions` и включи **Developer mode** (горе вдясно).
3. Натисни **Load unpacked** и избери разархивираната папка.

**Firefox (142+)**
1. Изтегли `focusflow-1.0.0-firefox.zip`.
2. Отвори `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…**
3. Избери zip файла (или `manifest.json` от разархивираната папка).

##  Разработка

```bash
npm install          # инсталира зависимостите и генерира типовете на WXT (.wxt/)
npm run dev          # Chrome с hot reload
npm run dev:firefox  # Firefox с hot reload
npm run compile      # проверка на типовете (tsc)
npm test             # unit тестове (Vitest)
npm run zip          # .output/focusflow-<версия>-chrome.zip
npm run zip:firefox  # .output/focusflow-<версия>-firefox.zip + sources.zip
```

```mermaid
flowchart LR
  P[Popup] -- "START / PAUSE / SKIP / RESET" --> B[Background<br/>service worker]
  C[Content script<br/>във всяка страница] -- "CHECK_BLOCK / ALLOW_TEMPORARILY" --> B
  B -- "alarms" --> B
  B -- "notifications, badge" --> U((Потребител))
  B <--> S[(storage.local<br/>storage.session)]
  P <-. "watch()" .-> S
  C <-. "watch()" .-> S
  O[Options] <--> S
```

### Разрешения (permissions)

| Разрешение | За какво се ползва |
| --- | --- |
| `storage` | Настройки, състояние на таймера, статистика, временни разрешения |
| `alarms` | Надеждно засичане на края на фазата и обновяване на значката |
| `notifications` | Известие при край на фаза |
| `activeTab` | Бутонът „Блокирай този сайт“ – дава достъп до адреса на текущия таб **само** когато потребителят кликне иконата. Затова не ни трябва широкото разрешение `tabs`. |
| content script на `http(s)://*/*` | Необходимо, за да може overlay-ят да се покаже на всеки блокиран сайт. Скриптът не чете съдържанието на страниците и не изпраща данни никъде. |

### Обработка на грешки и невалиден вход

* Домейните се нормализират (`https://www.YouTube.com/watch?v=1` → `youtube.com`) и се проверяват с регулярен израз; отхвърлят се интервали, `localhost`, `chrome://`, `ftp://`, дублирани записи; лимит от 200 сайта.
* Числовите настройки трябва да са цели числа в граници (напр. фокус 1–180 мин); невалидните полета се оцветяват.
* Импортираният JSON се проверява поле по поле (тип, граници, всеки домейн); файлове > 100 KB се отказват.
* Ако background-ът не отговори, `send()` връща грешка вместо да хвърли изключение, а content script-ът **не блокира** „на сляпо“.
* Динамичните текстове в overlay-я се задават с `textContent`, никога с `innerHTML` – без риск от HTML инжекция.
* `ctx.onInvalidated` (WXT) почиства таймерите и overlay-я, ако разширението бъде обновено/премахнато, докато страницата е отворена.

##  Тестове

```bash
npm test
```

Unit тестовете (Vitest + `WxtVitest` плъгин) покриват нормализирането на домейни, съвпадението с поддомейни, форматирането на времето и валидацията на настройки. Ръчно тествано в Chrome (MV3); Firefox build-ът минава `web-ext lint` без грешки и предупреждения.

##  Технологии

* [WXT](https://wxt.dev) – framework за разширения (file-based entrypoints, генериране на manifest, MV2/MV3, dev режим с HMR, `storage` API, `zip`)
* TypeScript, ванилов DOM (без UI framework – разширението е малко и така няма нужда от допълнителни библиотеки)
* [Vitest](https://vitest.dev) – unit тестове

## Лиценз

[MIT](LICENSE)
