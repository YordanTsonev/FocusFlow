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
  endsAt: number | null;
  remainingMs: number | null;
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

export const statsItem = storage.defineItem<Record<string, DayStats>>('local:stats', {
  fallback: {},
});

export const allowancesItem = storage.defineItem<Record<string, number>>('session:allowances', {
  fallback: {},
});

export async function getSettings(): Promise<Settings> {
  const raw = (await settingsItem.getValue()) ?? DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...raw, blockedSites: Array.isArray(raw.blockedSites) ? raw.blockedSites : [] };
}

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
