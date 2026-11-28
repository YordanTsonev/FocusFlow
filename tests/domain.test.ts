import { describe, expect, it } from 'vitest';
import { formatMs, isHostBlocked, normalizeDomain } from '../utils/domain';
import { validateSettings } from '../utils/validate';

describe('normalizeDomain', () => {
  it.each([
    ['youtube.com', 'youtube.com'],
    ['  YouTube.COM  ', 'youtube.com'],
    ['https://www.reddit.com/r/programming?x=1', 'reddit.com'],
    ['http://m.facebook.com/', 'm.facebook.com'],
    ['news.ycombinator.com', 'news.ycombinator.com'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeDomain(input)).toEqual({ ok: true, domain: expected });
  });

  it.each(['', '   ', 'not a domain', 'localhost', 'ftp://example.com', 'chrome://extensions', '-bad-.com', 'a..b.com'])(
    'отхвърля „%s“',
    (input) => {
      expect(normalizeDomain(input).ok).toBe(false);
    },
  );
});

describe('isHostBlocked', () => {
  const list = ['youtube.com', 'reddit.com'];
  it('съвпада с домейн, www и поддомейни', () => {
    expect(isHostBlocked('youtube.com', list)).toBe('youtube.com');
    expect(isHostBlocked('www.youtube.com', list)).toBe('youtube.com');
    expect(isHostBlocked('m.youtube.com', list)).toBe('youtube.com');
  });
  it('не блокира подобни, но различни домейни', () => {
    expect(isHostBlocked('notyoutube.com', list)).toBeNull();
    expect(isHostBlocked('github.com', list)).toBeNull();
  });
});

describe('formatMs', () => {
  it('форматира MM:SS и не става отрицателно', () => {
    expect(formatMs(25 * 60_000)).toBe('25:00');
    expect(formatMs(61_000)).toBe('01:01');
    expect(formatMs(-5000)).toBe('00:00');
  });
});

describe('validateSettings', () => {
  it('приема валидни настройки и нормализира сайтовете', () => {
    const r = validateSettings({ focusMinutes: 50, blockedSites: ['https://www.YouTube.com', 'youtube.com'] });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.settings.focusMinutes).toBe(50);
      expect(r.settings.blockedSites).toEqual(['youtube.com']);
    }
  });
  it('връща грешки за невалидни стойности', () => {
    const r = validateSettings({ focusMinutes: 0, shortBreakMinutes: 'abc', notifications: 'yes', blockedSites: ['@@'] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(4);
  });
  it('отхвърля не-обекти', () => {
    expect(validateSettings(null).ok).toBe(false);
    expect(validateSettings([1, 2]).ok).toBe(false);
  });
});
