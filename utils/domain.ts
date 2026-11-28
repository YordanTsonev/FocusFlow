/**
 * Помощни функции за работа с домейни.
 * Чисти функции (без browser API), затова се тестват лесно с Vitest.
 */

const DOMAIN_RE = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*\.[a-z]{2,63}$/;

export type DomainResult = { ok: true; domain: string } | { ok: false; error: string };

/**
 * Приема свободен текст от потребителя ("https://www.YouTube.com/watch?v=1",
 * "reddit.com", " facebook.com/ ") и връща нормализиран домейн ("youtube.com").
 */
export function normalizeDomain(input: string): DomainResult {
  let value = (input ?? '').trim().toLowerCase();
  if (!value) return { ok: false, error: 'Въведете домейн.' };
  if (/\s/.test(value)) return { ok: false, error: 'Домейнът не може да съдържа интервали.' };

  // Ако липсва протокол, добавяме такъв, за да може URL парсерът да работи.
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(value)) value = `https://${value}`;

  let host: string;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { ok: false, error: 'Поддържат се само http/https сайтове.' };
    }
    host = url.hostname;
  } catch {
    return { ok: false, error: 'Невалиден адрес.' };
  }

  host = host.replace(/^www\./, '').replace(/\.$/, '');
  if (!DOMAIN_RE.test(host)) {
    return { ok: false, error: `„${host}“ не е валиден домейн (пример: youtube.com).` };
  }
  return { ok: true, domain: host };
}

/** Дали hostname попада в блокирания списък (включително поддомейни). */
export function isHostBlocked(hostname: string, blocked: string[]): string | null {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  for (const d of blocked) {
    if (host === d || host.endsWith(`.${d}`)) return d;
  }
  return null;
}

/** Форматира милисекунди като MM:SS. */
export function formatMs(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Ключ за деня в локално време, напр. "2026-11-28". */
export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
