/**
 * Фонов процес (в MV3 – service worker).
 *
 * Той е „единственият източник на истина“ за таймера:
 *  - приема команди от popup-а чрез runtime.onMessage;
 *  - планира края на фазата с browser.alarms (alarm-ите оцеляват, дори когато
 *    service worker-ът бъде спрян от браузъра след ~30 s бездействие);
 *  - пази цялото състояние в storage, а не в променливи, по същата причина;
 *  - показва известия и обновява значката (badge) върху иконата;
 *  - отговаря на content script-а дали текущият сайт трябва да се блокира.
 */
import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import type { Message, Response } from '@/utils/messages';
import {
  allowancesItem,
  getSettings,
  IDLE_STATE,
  PHASE_LABEL,
  phaseMinutes,
  statsItem,
  timerItem,
  type Phase,
  type TimerState,
} from '@/utils/store';
import { dayKey, isHostBlocked } from '@/utils/domain';

const PHASE_END_ALARM = 'phase-end';
const BADGE_ALARM = 'badge-tick';

export default defineBackground(() => {
  // --- Съобщения от popup / options / content script ---
  browser.runtime.onMessage.addListener((msg: Message, _sender, sendResponse) => {
    handleMessage(msg)
      .then(sendResponse)
      .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e) } satisfies Response));
    return true; // казваме на браузъра, че ще отговорим асинхронно
  });

  // --- Alarm-и ---
  browser.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === PHASE_END_ALARM) await completePhase();
    else if (alarm.name === BADGE_ALARM) await updateBadge();
  });

  // --- Жизнен цикъл ---
  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason === 'install') await browser.runtime.openOptionsPage();
    await catchUp();
  });
  browser.runtime.onStartup.addListener(catchUp);

  // При всяка промяна на състоянието на таймера обновяваме значката.
  timerItem.watch(() => void updateBadge());
});

async function handleMessage(msg: Message): Promise<Response> {
  switch (msg.type) {
    case 'GET_STATE':
      await catchUp();
      return { ok: true, state: await timerItem.getValue() };

    case 'START': {
      const t = await timerItem.getValue();
      const phase: Phase = t.phase === 'idle' ? 'focus' : t.phase;
      return { ok: true, state: await startPhase(phase, t.cycleCount, t.remainingMs) };
    }

    case 'RESUME': {
      const t = await timerItem.getValue();
      if (t.phase === 'idle' || t.endsAt !== null) return { ok: false, error: 'Таймерът не е на пауза.' };
      return { ok: true, state: await startPhase(t.phase, t.cycleCount, t.remainingMs) };
    }

    case 'PAUSE': {
      const t = await timerItem.getValue();
      if (t.endsAt === null) return { ok: false, error: 'Таймерът не върви.' };
      await browser.alarms.clear(PHASE_END_ALARM);
      await browser.alarms.clear(BADGE_ALARM);
      const state: TimerState = { ...t, endsAt: null, remainingMs: Math.max(0, t.endsAt - Date.now()) };
      await timerItem.setValue(state);
      return { ok: true, state };
    }

    case 'RESET':
      await browser.alarms.clear(PHASE_END_ALARM);
      await browser.alarms.clear(BADGE_ALARM);
      await timerItem.setValue(IDLE_STATE);
      return { ok: true, state: IDLE_STATE };

    case 'SKIP':
      await completePhase({ skipped: true });
      return { ok: true, state: await timerItem.getValue() };

    case 'CHECK_BLOCK':
      return checkBlock(msg.hostname);

    case 'ALLOW_TEMPORARILY': {
      const minutes = Math.min(Math.max(Math.round(msg.minutes), 1), 15);
      const allowances = await allowancesItem.getValue();
      allowances[msg.domain] = Date.now() + minutes * 60_000;
      await allowancesItem.setValue(allowances);
      return { ok: true };
    }

    default:
      return { ok: false, error: `Непознато съобщение: ${(msg as { type?: string }).type}` };
  }
}

/** Стартира (или продължава) фаза и планира alarm за края ѝ. */
async function startPhase(phase: Phase, cycleCount: number, remainingMs: number | null): Promise<TimerState> {
  const settings = await getSettings();
  const duration = remainingMs ?? phaseMinutes(phase, settings) * 60_000;
  const endsAt = Date.now() + duration;
  const state: TimerState = { phase, endsAt, remainingMs: null, cycleCount };
  await timerItem.setValue(state);
  await browser.alarms.create(PHASE_END_ALARM, { when: endsAt });
  await browser.alarms.create(BADGE_ALARM, { periodInMinutes: 0.5 });
  await updateBadge();
  return state;
}

/** Край на фаза: статистика, известие, преминаване към следващата фаза. */
async function completePhase({ skipped = false } = {}): Promise<void> {
  const t = await timerItem.getValue();
  if (t.phase === 'idle') return;
  const settings = await getSettings();

  await browser.alarms.clear(PHASE_END_ALARM);
  await browser.alarms.clear(BADGE_ALARM);

  let next: Phase;
  let cycle = t.cycleCount;
  if (t.phase === 'focus') {
    if (!skipped) {
      cycle += 1;
      await addStats({ sessions: 1, minutes: settings.focusMinutes });
    }
    next = !skipped && cycle % settings.sessionsBeforeLongBreak === 0 ? 'longBreak' : 'shortBreak';
  } else {
    if (t.phase === 'longBreak') cycle = 0;
    next = 'focus';
  }

  if (!skipped && settings.notifications) {
    await notify(
      t.phase === 'focus' ? '🎉 Фокус сесията приключи!' : '⏰ Почивката свърши',
      t.phase === 'focus'
        ? `Време е за ${PHASE_LABEL[next].toLowerCase()} (${phaseMinutes(next, settings)} мин).`
        : `Да се върнем към работата – ${settings.focusMinutes} минути фокус.`,
    );
  }

  if (settings.autoStartNext) {
    await startPhase(next, cycle, null);
  } else {
    // Следващата фаза чака потребителя да натисне „Старт“.
    await timerItem.setValue({
      phase: next,
      endsAt: null,
      remainingMs: phaseMinutes(next, settings) * 60_000,
      cycleCount: cycle,
    });
  }
  await updateBadge();
}

/**
 * Ако браузърът е бил затворен/заспал и крайният момент е минал,
 * без alarm-ът да се е изпълнил – приключваме фазата сега.
 */
async function catchUp(): Promise<void> {
  const t = await timerItem.getValue();
  if (t.endsAt !== null && t.endsAt <= Date.now()) await completePhase();
  else if (t.endsAt !== null) {
    // Гарантираме, че alarm-ът съществува (напр. след обновяване на разширението).
    const alarm = await browser.alarms.get(PHASE_END_ALARM);
    if (!alarm) await browser.alarms.create(PHASE_END_ALARM, { when: t.endsAt });
    await browser.alarms.create(BADGE_ALARM, { periodInMinutes: 0.5 });
  }
  await updateBadge();
}

async function checkBlock(hostname: string): Promise<Response> {
  const t = await timerItem.getValue();
  const focusRunning = t.phase === 'focus' && t.endsAt !== null && t.endsAt > Date.now();
  if (!focusRunning) return { ok: true, blocked: null };

  const settings = await getSettings();
  const match = isHostBlocked(hostname, settings.blockedSites);
  if (!match) return { ok: true, blocked: null };

  const allowances = await allowancesItem.getValue();
  if ((allowances[match] ?? 0) > Date.now()) return { ok: true, blocked: null };

  await addStats({ blockedAttempts: 1 });
  return { ok: true, blocked: match, endsAt: t.endsAt };
}

async function addStats(delta: Partial<{ sessions: number; minutes: number; blockedAttempts: number }>) {
  const stats = await statsItem.getValue();
  const key = dayKey();
  const day = stats[key] ?? { sessions: 0, minutes: 0, blockedAttempts: 0 };
  stats[key] = {
    sessions: day.sessions + (delta.sessions ?? 0),
    minutes: day.minutes + (delta.minutes ?? 0),
    blockedAttempts: day.blockedAttempts + (delta.blockedAttempts ?? 0),
  };
  await statsItem.setValue(stats);
}

async function notify(title: string, message: string) {
  try {
    await browser.notifications.create({
      type: 'basic',
      iconUrl: browser.runtime.getURL('/icon/128.png'),
      title,
      message,
    });
  } catch (e) {
    console.warn('[FocusFlow] Неуспешно известие:', e);
  }
}

const BADGE_COLORS: Record<Phase, string> = {
  idle: '#64748b',
  focus: '#e11d48',
  shortBreak: '#16a34a',
  longBreak: '#0284c7',
};

/** Значката върху иконата показва оставащите минути (или „II“ при пауза). */
async function updateBadge() {
  const t = await timerItem.getValue();
  let text = '';
  if (t.phase !== 'idle') {
    if (t.endsAt !== null) text = String(Math.max(1, Math.ceil((t.endsAt - Date.now()) / 60_000)));
    else text = 'II';
  }
  // MV3 (Chrome) използва `action`, MV2 (Firefox) – `browserAction`.
  const action = browser.action ?? browser.browserAction;
  await action.setBadgeText({ text });
  await action.setBadgeBackgroundColor({ color: BADGE_COLORS[t.phase] });
}
