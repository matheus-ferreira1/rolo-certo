import { describe, expect, it } from 'vitest';
import { DEFAULT_RANGE } from './calc';
import { RANGE_KEY, clearRange, loadRange, saveRange } from './storage';

function fakeStorage(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const throwing = (): Storage =>
  new Proxy({} as Storage, {
    get() {
      throw new Error('denied');
    },
  });

describe('loadRange', () => {
  it('defaults when missing', () => {
    expect(loadRange(fakeStorage())).toEqual(DEFAULT_RANGE);
  });
  it('loads a valid range', () => {
    expect(loadRange(fakeStorage({ [RANGE_KEY]: '{"cheap":2,"pricey":3.5}' }))).toEqual({ cheap: 2, pricey: 3.5 });
  });
  it.each([
    'not json',
    'null',
    '[]',
    '{}',
    '{"cheap":"2","pricey":3}',
    '{"cheap":0,"pricey":3}',
    '{"cheap":-1,"pricey":3}',
    '{"cheap":3,"pricey":3}',
    '{"cheap":4,"pricey":3}',
    '{"cheap":1,"pricey":null}',
  ])('ignores invalid value %s', (raw) => {
    expect(loadRange(fakeStorage({ [RANGE_KEY]: raw }))).toEqual(DEFAULT_RANGE);
  });
  it('swallows storage errors', () => {
    expect(loadRange(throwing())).toEqual(DEFAULT_RANGE);
    expect(loadRange(null)).toEqual(DEFAULT_RANGE);
  });
  it('falls back safely when localStorage is unavailable', () => {
    expect(loadRange()).toEqual(DEFAULT_RANGE);
  });
});

describe('saveRange / clearRange', () => {
  it('round-trips and clears', () => {
    const s = fakeStorage();
    saveRange({ cheap: 2.1, pricey: 3.3 }, s);
    expect(JSON.parse(s.getItem(RANGE_KEY)!)).toEqual({ cheap: 2.1, pricey: 3.3 });
    expect(loadRange(s)).toEqual({ cheap: 2.1, pricey: 3.3 });
    clearRange(s);
    expect(s.getItem(RANGE_KEY)).toBeNull();
  });
  it('swallows errors', () => {
    expect(() => saveRange(DEFAULT_RANGE, throwing())).not.toThrow();
    expect(() => clearRange(throwing())).not.toThrow();
  });
});
