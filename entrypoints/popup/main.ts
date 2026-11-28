/**
 * Popup – показва се при клик върху иконата на разширението.
 * Не пази собствено състояние: чете го от storage и изпраща команди към background.
 * Popup-ът се унищожава при затваряне, затова таймерът „живее“ в background.
 */
import { browser } from 'wxt/browser';
import { send, type Message } from '@/utils/messages';
import {
  getSettings,
  PHASE_LABEL,
  phaseMinutes,
  settingsItem,
  statsItem,
  timerItem,
  type Settings,
  type TimerState,
} from '@/utils/store';
import { dayKey, formatMs, normalizeDomain } from '@/utils/domain';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const timeEl = $('time');
const phaseEl = $('phase');
const progressEl = document.getElementById('progress') as unknown as SVGCircleElement;
const primaryBtn = $<HTMLButtonElement>('primary');
const skipBtn = $<HTMLButtonElement>('skip');
const resetBtn = $<HTMLButtonElement>('reset');
const cycleEl = $('cycle');
const messageEl = $('message');

const CIRCUMFERENCE = 2 * Math.PI * 52;
progressEl.style.strokeDasharray = String(CIRCUMFERENCE);

let state: TimerState | null = null;
let settings: Settings;

function showMessage(text: string, kind: 'ok' | 'error' = 'ok') {
  messageEl.textContent = text;
  messageEl.className = `message ${kind}`;
  if (text) setTimeout(() => messageEl.textContent === text && (messageEl.textContent = ''), 3500);
}

function render() {
  if (!state) return;
  const total = (state.phase === 'idle' ? settings.focusMinutes : phaseMinutes(state.phase, settings)) * 60_000;
  const left =
    state.endsAt !== null ? state.endsAt - Date.now() : state.remainingMs ?? settings.focusMinutes * 60_000;
  const running = state.endsAt !== null;

  timeEl.textContent = formatMs(left);
  const paused = state.phase !== 'idle' && !running && left < total;
  phaseEl.textContent = PHASE_LABEL[state.phase] + (paused ? ' · пауза' : '');
  document.body.dataset.phase = state.phase;

  const ratio = total > 0 ? Math.min(1, Math.max(0, left / total)) : 1;
  progressEl.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - ratio));

  if (running) primaryBtn.textContent = 'Пауза';
  else if (state.phase !== 'idle' && left < total) primaryBtn.textContent = 'Продължи';
  else primaryBtn.textContent = 'Старт';

  skipBtn.disabled = state.phase === 'idle';
  resetBtn.disabled = state.phase === 'idle';

  // Точки за сесиите в текущия цикъл до дългата почивка.
  const n = settings.sessionsBeforeLongBreak;
  const done = state.cycleCount % n;
  cycleEl.replaceChildren();
  for (let i = 0; i < n; i++) {
    const dot = document.createElement('span');
    dot.className = i < done ? 'dot done' : 'dot';
    cycleEl.appendChild(dot);
  }
}

async function renderStats() {
  const stats = await statsItem.getValue();
  const today = stats[dayKey()] ?? { sessions: 0, minutes: 0, blockedAttempts: 0 };
  $('stat-sessions').textContent = String(today.sessions);
  $('stat-minutes').textContent = String(today.minutes);
  $('stat-blocked').textContent = String(today.blockedAttempts);
}

async function command(msg: Message) {
  primaryBtn.disabled = true;
  const res = await send(msg);
  primaryBtn.disabled = false;
  if (!res.ok) return showMessage(res.error, 'error');
  if (res.state) state = res.state;
  render();
}

primaryBtn.addEventListener('click', () => {
  if (!state) return;
  if (state.endsAt !== null) return command({ type: 'PAUSE' });
  return command({ type: state.phase === 'idle' ? 'START' : 'RESUME' });
});
skipBtn.addEventListener('click', () => command({ type: 'SKIP' }));
resetBtn.addEventListener('click', () => command({ type: 'RESET' }));
$('open-options').addEventListener('click', () => browser.runtime.openOptionsPage());

$('block-site').addEventListener('click', async () => {
  try {
    // activeTab ни дава достъп до URL-а на текущия таб, защото потребителят кликна иконата.
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return showMessage('Няма достъп до адреса на този таб.', 'error');
    const result = normalizeDomain(tab.url);
    if (!result.ok) return showMessage('Тази страница не може да бъде блокирана.', 'error');
    const s = await getSettings();
    if (s.blockedSites.includes(result.domain)) return showMessage(`${result.domain} вече е в списъка.`);
    await settingsItem.setValue({ ...s, blockedSites: [...s.blockedSites, result.domain] });
    showMessage(`✓ ${result.domain} е добавен към блокираните.`);
  } catch (e) {
    showMessage(`Грешка: ${e instanceof Error ? e.message : e}`, 'error');
  }
});

async function init() {
  settings = await getSettings();
  const res = await send({ type: 'GET_STATE' }); // background наваксва, ако е пропуснал alarm
  state = res.ok && res.state ? res.state : await timerItem.getValue();
  render();
  await renderStats();

  // Живо обновяване – когато background промени нещо, popup-ът го показва веднага.
  timerItem.watch((v) => {
    state = v;
    render();
  });
  settingsItem.watch(async () => {
    settings = await getSettings();
    render();
  });
  statsItem.watch(renderStats);
  setInterval(render, 250);
}

init().catch((e) => showMessage(`Грешка при зареждане: ${e}`, 'error'));
