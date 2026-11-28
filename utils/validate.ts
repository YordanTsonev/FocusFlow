/**
 * Валидация на настройки – използва се от формата в options и при импорт на JSON.
 * Не вярваме на входни данни: проверяваме тип, граници и всеки домейн поотделно.
 */
import { DEFAULT_SETTINGS, LIMITS, type Settings } from './store';
import { normalizeDomain } from './domain';

export type ValidationResult = { ok: true; settings: Settings } | { ok: false; errors: string[] };

const NUMBER_LABELS: Record<keyof typeof LIMITS, string> = {
  focusMinutes: 'Фокус',
  shortBreakMinutes: 'Кратка почивка',
  longBreakMinutes: 'Дълга почивка',
  sessionsBeforeLongBreak: 'Сесии до дълга почивка',
};

export function validateSettings(raw: unknown): ValidationResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ['Очаква се JSON обект с настройки.'] };
  }
  const input = raw as Record<string, unknown>;
  const errors: string[] = [];
  const result: Settings = { ...DEFAULT_SETTINGS, blockedSites: [...DEFAULT_SETTINGS.blockedSites] };

  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    if (input[key] === undefined) continue;
    const value = Number(input[key]);
    const [min, max] = LIMITS[key];
    if (!Number.isInteger(value) || value < min || value > max) {
      errors.push(`${NUMBER_LABELS[key]}: въведете цяло число между ${min} и ${max}.`);
    } else {
      result[key] = value;
    }
  }

  for (const key of ['notifications', 'autoStartNext'] as const) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== 'boolean') errors.push(`„${key}“ трябва да е true или false.`);
    else result[key] = input[key] as boolean;
  }

  if (input.blockedSites !== undefined) {
    if (!Array.isArray(input.blockedSites)) {
      errors.push('„blockedSites“ трябва да е списък.');
    } else {
      const sites = new Set<string>();
      for (const item of input.blockedSites) {
        const r = normalizeDomain(String(item));
        if (r.ok) sites.add(r.domain);
        else errors.push(`Сайт „${String(item)}“: ${r.error}`);
      }
      result.blockedSites = [...sites];
    }
  }

  return errors.length ? { ok: false, errors } : { ok: true, settings: result };
}
