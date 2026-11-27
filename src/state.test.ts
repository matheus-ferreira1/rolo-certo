import { describe, expect, it } from 'vitest';
import { DEFAULT_RANGE } from './calc';
import {
  initialState,
  invalidFields,
  isStale,
  resetRange,
  setField,
  setPly,
  setRangeInput,
  setRolls,
  submit,
  toggleRef,
  type AppState,
} from './state';

function referenceState(): AppState {
  let s = initialState();
  s = setField(s, 'price', '45,90');
  s = setPly(s, 3);
  s = setRolls(s, 32);
  return s;
}

describe('initialState', () => {
  it('matches the spec defaults', () => {
    const s = initialState();
    expect(s.fields).toEqual({
      brand: '',
      price: '',
      ply: 2,
      rollsChoice: 12,
      rollsCustom: '',
      width: '10',
      length: '20',
    });
    expect(s.calculated).toBeNull();
    expect(s.showErrors).toBe(false);
    expect(s.rangeInputs).toEqual({ cheap: '2,60', pricey: '3,60' });
    expect(s.activeRange).toEqual(DEFAULT_RANGE);
    expect(s.refOpen).toBe(false);
  });

  it('formats a stored range into the inputs', () => {
    const s = initialState({ cheap: 2, pricey: 3.25 });
    expect(s.rangeInputs).toEqual({ cheap: '2,00', pricey: '3,25' });
    expect(s.activeRange).toEqual({ cheap: 2, pricey: 3.25 });
  });
});

describe('submit', () => {
  it('invalid input shows errors and does not calculate', () => {
    const s = submit(initialState());
    expect(s.showErrors).toBe(true);
    expect(s.calculated).toBeNull();
    expect(invalidFields(s)).toEqual(['price']);
  });

  it('valid input stores a snapshot and clears errors', () => {
    const s = submit(referenceState());
    expect(s.showErrors).toBe(false);
    expect(s.calculated).toEqual({ brand: '', price: 45.9, ply: 3, rolls: 32, width: 10, length: 20 });
  });

  it('keeps the previous result when a later submit is invalid', () => {
    let s = submit(referenceState());
    const prev = s.calculated;
    s = submit(setField(s, 'price', ''));
    expect(s.showErrors).toBe(true);
    expect(s.calculated).toBe(prev);
  });

  it('clears showErrors once every field becomes valid', () => {
    let s = submit(initialState());
    s = setField(s, 'width', '');
    expect(invalidFields(s)).toEqual(['price', 'width']);
    expect(s.showErrors).toBe(true);
    s = setField(s, 'price', '10');
    expect(s.showErrors).toBe(true);
    s = setField(s, 'width', '10');
    expect(s.showErrors).toBe(false);
    // breaking a field again does not bring errors back until the next submit
    s = setField(s, 'length', '');
    expect(s.showErrors).toBe(false);
  });

  it('does not mutate the previous state', () => {
    const before = initialState();
    const snapshot = structuredClone(before);
    submit(setField(before, 'price', '1'));
    expect(before).toEqual(snapshot);
  });
});

describe('stale detection', () => {
  it('is not stale right after calculating', () => {
    expect(isStale(initialState())).toBe(false);
    expect(isStale(submit(referenceState()))).toBe(false);
  });

  it('a brand change makes the result stale', () => {
    const s = setField(submit(referenceState()), 'brand', 'Personal');
    expect(isStale(s)).toBe(true);
    expect(isStale(submit(s))).toBe(false);
  });

  it('equivalent number formatting is not stale', () => {
    const s = setField(submit(referenceState()), 'price', '45.9');
    expect(isStale(s)).toBe(false);
  });

  it('a range change does not make the result stale', () => {
    let s = submit(referenceState());
    s = setRangeInput(s, 'cheap', '2');
    expect(s.activeRange).toEqual({ cheap: 2, pricey: 3.6 });
    expect(isStale(s)).toBe(false);
  });
});

describe('range', () => {
  it('invalid input keeps the last valid active range', () => {
    let s = setRangeInput(initialState(), 'cheap', '3');
    expect(s.activeRange).toEqual({ cheap: 3, pricey: 3.6 });
    s = setRangeInput(s, 'pricey', '2');
    expect(s.rangeInvalid).toEqual(['pricey']);
    expect(s.activeRange).toEqual({ cheap: 3, pricey: 3.6 });
    expect(s.rangeInputs).toEqual({ cheap: '3', pricey: '2' });
    s = setRangeInput(s, 'cheap', '');
    expect(s.rangeInvalid).toEqual(['cheap']);
    expect(s.activeRange).toEqual({ cheap: 3, pricey: 3.6 });
    s = setRangeInput(s, 'cheap', '1,5');
    expect(s.rangeInvalid).toEqual([]);
    expect(s.activeRange).toEqual({ cheap: 1.5, pricey: 2 });
  });

  it('resetRange restores defaults and clears the error', () => {
    let s = setRangeInput(initialState({ cheap: 1, pricey: 2 }), 'pricey', 'x');
    s = resetRange(s);
    expect(s.activeRange).toEqual(DEFAULT_RANGE);
    expect(s.rangeInputs).toEqual({ cheap: '2,60', pricey: '3,60' });
    expect(s.rangeInvalid).toEqual([]);
  });

  it('toggleRef flips the panel', () => {
    const s = toggleRef(initialState());
    expect(s.refOpen).toBe(true);
    expect(toggleRef(s).refOpen).toBe(false);
  });
});

describe('custom rolls', () => {
  it('requires a custom value when Outro is selected', () => {
    let s = setRolls(referenceState(), 'custom');
    s = submit(s);
    expect(s.showErrors).toBe(true);
    expect(invalidFields(s)).toEqual(['rolls']);
    s = setField(s, 'rollsCustom', '18');
    expect(s.showErrors).toBe(false);
    s = submit(s);
    expect(s.calculated?.rolls).toBe(18);
  });

  it('switching back to a preset ignores the custom value and marks stale', () => {
    let s = submit(setField(setRolls(referenceState(), 'custom'), 'rollsCustom', '18'));
    s = setRolls(s, 24);
    expect(isStale(s)).toBe(true);
    s = submit(s);
    expect(s.calculated?.rolls).toBe(24);
  });
});
