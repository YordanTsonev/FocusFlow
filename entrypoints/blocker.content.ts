/**
 * Content script – изпълнява се във всяка отворена страница.
 *
 * Пита background-а „блокиран ли е този сайт в момента?“ и ако да, покрива
 * страницата с overlay. Overlay-ят живее в Shadow DOM, за да не се смесват
 * стиловете на сайта с нашите (и обратно).
 *
 * Content script-ът следи storage за промени (старт/пауза на таймера, промяна
 * в списъка със сайтове) и проверява отново – така блокирането се включва/
 * изключва веднага, без презареждане на страницата.
 */
import { defineContentScript } from 'wxt/utils/define-content-script';
import { send } from '@/utils/messages';
import { settingsItem, timerItem } from '@/utils/store';
import { formatMs } from '@/utils/domain';

const QUOTES = [
  'Фокусът е да казваш „не“ на хиляда добри идеи.',
  'Малки стъпки всеки ден водят до големи резултати.',
  'Почивката идва скоро – заслужи я.',
  'Дисциплината е мостът между целите и постиженията.',
  'Едно нещо наведнъж. Сега е времето за работа.',
];

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_start',
  main(ctx) {
    let host: HTMLElement | null = null;
    let countdown: number | undefined;
    let recheckTimer: number | undefined;

    async function check() {
      const res = await send({ type: 'CHECK_BLOCK', hostname: location.hostname });
      if (!res.ok) return; // background недостъпен – не блокираме „на сляпо“
      if (res.blocked && res.endsAt) show(res.blocked, res.endsAt);
      else hide();
    }

    function show(domain: string, endsAt: number) {
      if (host) return;
      host = document.createElement('focusflow-blocker');
      const shadow = host.attachShadow({ mode: 'closed' });
      const style = document.createElement('style');
      style.textContent = CSS;
      const root = document.createElement('div');
      // Статичен HTML без интерполация; динамичните текстове се слагат по-долу с textContent.
      root.innerHTML = `
        <div class="backdrop" role="dialog" aria-modal="true" aria-labelledby="ff-title">
          <div class="card">
            <div class="emoji">🧘</div>
            <h1 id="ff-title">Време е за фокус</h1>
            <p class="domain"></p>
            <div class="timer">--:--</div>
            <p class="quote"></p>
            <div class="actions">
              <button class="primary" data-act="back">← Върни ме назад</button>
              <button class="ghost" data-act="allow">Още 5 минути</button>
            </div>
          </div>
        </div>`;
      shadow.append(style, root);
      // textContent вместо innerHTML за динамични стойности – без риск от HTML инжекция.
      shadow.querySelector('.domain')!.textContent = `${domain} е блокиран до края на фокус сесията.`;
      shadow.querySelector('.quote')!.textContent = QUOTES[Math.floor(Math.random() * QUOTES.length)] ?? '';
      const timerEl = shadow.querySelector('.timer')!;

      shadow.querySelector('[data-act="back"]')!.addEventListener('click', () => {
        if (history.length > 1) history.back();
        else location.href = 'about:blank';
      });
      shadow.querySelector('[data-act="allow"]')!.addEventListener('click', async () => {
        const r = await send({ type: 'ALLOW_TEMPORARILY', domain, minutes: 5 });
        if (r.ok) {
          hide();
          clearTimeout(recheckTimer);
          recheckTimer = window.setTimeout(check, 5 * 60_000 + 500);
        }
      });

      const tick = () => {
        const left = endsAt - Date.now();
        timerEl.textContent = formatMs(left);
        if (left <= 0) void check();
      };
      tick();
      countdown = window.setInterval(tick, 1000);

      // При document_start <body> може още да не съществува – закачаме към <html>.
      document.documentElement.appendChild(host);
      document.documentElement.style.setProperty('overflow', 'hidden', 'important');
      pauseMedia();
    }

    function hide() {
      if (!host) return;
      clearInterval(countdown);
      host.remove();
      host = null;
      document.documentElement.style.removeProperty('overflow');
    }

    /** Спира видео/аудио, което може да е започнало под overlay-я. */
    function pauseMedia() {
      document.querySelectorAll<HTMLMediaElement>('video, audio').forEach((m) => m.pause());
    }

    void check();
    // Реагираме на промени, направени от popup/options/background.
    const unwatchTimer = timerItem.watch(() => void check());
    const unwatchSettings = settingsItem.watch(() => void check());

    // WXT ctx: почистваме при обновяване/премахване на разширението.
    ctx.onInvalidated(() => {
      unwatchTimer();
      unwatchSettings();
      clearTimeout(recheckTimer);
      hide();
    });
  },
});

const CSS = `
  :host { all: initial; }
  .backdrop {
    position: fixed; inset: 0; z-index: 2147483647;
    display: grid; place-items: center;
    background: radial-gradient(circle at 30% 20%, #1e1b4b, #0f172a 70%);
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    color: #e2e8f0;
  }
  .card { text-align: center; max-width: 480px; padding: 40px 32px; }
  .emoji { font-size: 56px; }
  h1 { font-size: 32px; margin: 12px 0 8px; color: #fff; }
  .domain { color: #94a3b8; margin: 0 0 24px; font-size: 15px; }
  .timer {
    font-size: 72px; font-weight: 700; letter-spacing: 2px;
    font-variant-numeric: tabular-nums; color: #fb7185;
  }
  .quote { font-style: italic; color: #cbd5e1; margin: 20px 0 32px; font-size: 16px; }
  .actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
  button {
    font: inherit; font-size: 15px; padding: 10px 18px; border-radius: 10px;
    cursor: pointer; border: 1px solid transparent;
  }
  .primary { background: #e11d48; color: #fff; }
  .primary:hover { background: #be123c; }
  .ghost { background: transparent; color: #94a3b8; border-color: #334155; }
  .ghost:hover { color: #e2e8f0; border-color: #64748b; }
`;
