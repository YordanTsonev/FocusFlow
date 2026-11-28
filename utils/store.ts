/**
 * Всички данни на разширението, дефинирани с WXT storage API
 * (тънка обвивка над browser.storage с типове и стойности по подразбиране).
 *
 *  local:   – пази се между рестартирания на браузъра
 *  session: – изтрива се при затваряне на браузъра (временни разрешения)
 */
import { storage } from 'wxt/utils/storage';

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  blockedSites: string[];
  notifications: boolean;
  autoStartNext: boolean;
}

export type Phase = 'idle' | 'focus' | 'shortBreak' | 'longBreak';

export interface TimerState {
  phase: Phase;
  /** Кога свършва текущата фаза (Date.now() ms); null ако е на пауза или idle. */
  endsAt: number | null;
  /** Оставащо време, когато таймерът е на пауза. */
  remainingMs: number | null;
  /** Колко фокус сесии са завършени в текущия цикъл (за дългата почивка). */
  cycleCount: number;
}

export interface DayStats {
  sessions: number;
  minutes: number;
  blockedAttempts: number;
}

export const DEFAULT_SETTINGS: Settings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  blockedSites: ['youtube.com', 'facebook.com', 'instagram.com', 'reddit.com', 'x.com', 'tiktok.com'],
  notifications: true,
  autoStartNext: false,
};

export const IDLE_STATE: TimerState = { phase: 'idle', endsAt: null, remainingMs: null, cycleCount: 0 };

export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
  version: 1,
});

export const timerItem = storage.defineItem<TimerState>('local:timer', {
  fallback: IDLE_STATE,
});

/** Статистика по дни: { "2026-11-28": { sessions, minutes, blockedAttempts } } */
export const statsItem = storage.defineItem<Record<string, DayStats>>('local:stats', {
  fallback: {},
});

/** Временни разрешения „още 5 минути“: { "youtube.com": timestampДо } */
export const allowancesItem = storage.defineItem<Record<string, number>>('session:allowances', {
  fallback: {},
});

/** Чете настройките и попълва липсващи полета (напр. при стари/повредени данни). */
export async function getSettings(): Promise<Settings> {
  const raw = (await settingsItem.getValue()) ?? DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...raw, blockedSites: Array.isArray(raw.blockedSites) ? raw.blockedSites : [] };
}

/** Граници за валидация на числовите настройки. */
export const LIMITS = {
  focusMinutes: [1, 180],
  shortBreakMinutes: [1, 60],
  longBreakMinutes: [1, 120],
  sessionsBeforeLongBreak: [1, 12],
} as const satisfies Record<string, readonly [number, number]>;

export function phaseMinutes(phase: Phase, s: Settings): number {
  switch (phase) {
    case 'focus':
      return s.focusMinutes;
    case 'shortBreak':
      return s.shortBreakMinutes;
    case 'longBreak':
      return s.longBreakMinutes;
    default:
      return 0;
  }
}

export const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Готов',
  focus: 'Фокус',
  shortBreak: 'Кратка почивка',
  longBreak: 'Дълга почивка',
};
