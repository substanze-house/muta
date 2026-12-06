import type { State } from './types';

export const KEY = 'muta-v1';

export function initial(): State {
  return {
    muts: [],
    tasks: [],
    cases: [],
    audits: [],
    engineUrl: 'http://127.0.0.1:8090',
    messages: [],
    events: [],
  };
}

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initial();
    const parsed = JSON.parse(raw) as Partial<State>;
    return { ...initial(), ...parsed, muts: parsed.muts ?? [], tasks: parsed.tasks ?? [], cases: parsed.cases ?? [], audits: parsed.audits ?? [], messages: parsed.messages ?? [], events: parsed.events ?? [] };
  } catch {
    return initial();
  }
}
