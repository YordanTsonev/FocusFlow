import { browser } from 'wxt/browser';
import type { TimerState } from './store';

export type Message =
  | { type: 'START' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'RESET' }
  | { type: 'SKIP' }
  | { type: 'GET_STATE' }
  | { type: 'CHECK_BLOCK'; hostname: string }
  | { type: 'ALLOW_TEMPORARILY'; domain: string; minutes: number };

export type Response =
  | { ok: true; state?: TimerState; blocked?: string | null; endsAt?: number | null }
  | { ok: false; error: string };

export async function send(msg: Message): Promise<Response> {
  try {
    const res = (await browser.runtime.sendMessage(msg)) as Response | undefined;
    return res ?? { ok: false, error: 'Няма отговор от фоновия процес.' };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
