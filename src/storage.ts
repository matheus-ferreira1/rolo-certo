import { DEFAULT_RANGE, type Range } from './calc';

export const RANGE_KEY = 'rolo-certo:range';

function resolve(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadRange(storage?: Storage | null): Range {
  try {
    const raw = resolve(storage)?.getItem(RANGE_KEY);
    if (!raw) return { ...DEFAULT_RANGE };
    const v: unknown = JSON.parse(raw);
    if (typeof v === 'object' && v !== null) {
      const { cheap, pricey } = v as Record<string, unknown>;
      if (
        typeof cheap === 'number' &&
        typeof pricey === 'number' &&
        Number.isFinite(cheap) &&
        Number.isFinite(pricey) &&
        cheap > 0 &&
        pricey > cheap
      ) {
        return { cheap, pricey };
      }
    }
  } catch {
    // fall through to defaults
  }
  return { ...DEFAULT_RANGE };
}

export function saveRange(r: Range, storage?: Storage | null): void {
  try {
    resolve(storage)?.setItem(RANGE_KEY, JSON.stringify({ cheap: r.cheap, pricey: r.pricey }));
  } catch {
    // ignore
  }
}

export function clearRange(storage?: Storage | null): void {
  try {
    resolve(storage)?.removeItem(RANGE_KEY);
  } catch {
    // ignore
  }
}
