import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RANGE,
  barGeometry,
  buildHint,
  classify,
  computeQuote,
  errorText,
  inputKey,
  metricsList,
  parseNum,
  productLine,
  readInput,
  validateRange,
  type FormFields,
  type ParsedInput,
} from './calc';
import { formatRangeInput } from './format';

const n = (s: string) => s.replace(/[  ]/g, ' ');

const ref: ParsedInput = { brand: '', price: 45.9, ply: 3, rolls: 32, width: 10, length: 20 };
const fields: FormFields = {
  brand: '  Personal ',
  price: '45,90',
  ply: 3,
  rollsChoice: 32,
  rollsCustom: '',
  width: '10',
  length: '20',
};

describe('parseNum', () => {
  it('parses pt-BR and plain numbers', () => {
    expect(parseNum('45,90')).toBe(45.9);
    expect(parseNum('1.234,5')).toBe(1234.5);
    expect(parseNum('10.5')).toBe(10.5);
    expect(parseNum('1.5')).toBe(1.5);
    expect(parseNum('1.234')).toBe(1234);
    expect(parseNum('12.500')).toBe(12500);
    expect(parseNum('1.234.567')).toBe(1234567);
    expect(parseNum('0.250')).toBe(0.25);
    expect(parseNum(' 2 0 ')).toBe(20);
  });
  it('returns NaN for blank or invalid', () => {
    expect(parseNum('')).toBeNaN();
    expect(parseNum('abc')).toBeNaN();
    expect(parseNum(null)).toBeNaN();
    expect(parseNum(undefined)).toBeNaN();
  });
  it('rejects exponent, hex, Infinity and malformed separators', () => {
    for (const raw of ['1e3', '1E3', '0x10', '0b1', 'Infinity', '-Infinity', '1,2,3', '1.2.3', '+-1', '.', '-']) {
      expect(parseNum(raw)).toBeNaN();
    }
  });
  it('accepts an optional sign and a single decimal separator', () => {
    expect(parseNum('-2,5')).toBe(-2.5);
    expect(parseNum('+3')).toBe(3);
    expect(parseNum(',5')).toBe(0.5);
    expect(parseNum('10.')).toBe(10);
  });
});

describe('readInput', () => {
  it('accepts valid input and trims brand', () => {
    const r = readInput(fields);
    expect(r.invalid).toEqual([]);
    expect(r.input).toEqual({ ...ref, brand: 'Personal' });
  });
  it('lists invalid fields in order', () => {
    const r = readInput({ ...fields, price: '', rollsChoice: 'custom', rollsCustom: '0', width: 'x', length: '-1' });
    expect(r.invalid).toEqual(['price', 'rolls', 'width', 'length']);
    expect(readInput({ ...fields, length: '0' }).invalid).toEqual(['length']);
  });
  it('uses custom rolls when Outro is selected', () => {
    const r = readInput({ ...fields, rollsChoice: 'custom', rollsCustom: '18' });
    expect(r.input.rolls).toBe(18);
    expect(r.invalid).toEqual([]);
    expect(readInput({ ...fields, rollsChoice: 'custom', rollsCustom: '' }).invalid).toEqual(['rolls']);
  });
  it('requires a whole number of rolls', () => {
    expect(readInput({ ...fields, rollsChoice: 'custom', rollsCustom: '2,5' }).invalid).toEqual(['rolls']);
    expect(readInput({ ...fields, rollsChoice: 'custom', rollsCustom: '12' }).invalid).toEqual([]);
  });
  it('ignores stale custom value when a preset is chosen', () => {
    expect(readInput({ ...fields, rollsChoice: 8, rollsCustom: '99' }).input.rolls).toBe(8);
  });
});

describe('errorText', () => {
  it('formats the list', () => {
    expect(errorText(['price', 'width'])).toBe('Confira: preço, largura.');
    expect(errorText(['rolls', 'length'])).toBe('Confira: rolos, comprimento.');
  });
});

describe('computeQuote reference case', () => {
  const q = computeQuote(ref);
  it('computes raw values', () => {
    expect(q.linear).toBe(640);
    expect(q.layer).toBe(1920);
    expect(q.areaM2).toBeCloseTo(192, 10);
    expect(q.per100Layer).toBeCloseTo(2.3906, 4);
  });
  it('formats metrics', () => {
    const m = metricsList(q).map((x) => ({ label: x.label, value: n(x.value) }));
    expect(m).toEqual([
      { label: 'Preço por rolo', value: 'R$ 1,43' },
      { label: 'Preço por metro', value: 'R$ 0,072' },
      { label: 'Papel no pacote', value: '640 m' },
      { label: 'Metros de camada', value: '1.920 m' },
      { label: 'Área total de papel', value: '192 m²' },
      { label: 'Preço por m²', value: 'R$ 0,24' },
    ]);
  });
});

describe('classify', () => {
  const r = DEFAULT_RANGE;
  it('handles boundaries', () => {
    expect(classify(2.6, r)).toEqual({ key: 'cheap', label: 'Barato' });
    expect(classify(2.61, r)).toEqual({ key: 'fair', label: 'Preço justo' });
    expect(classify(3.6, r)).toEqual({ key: 'fair', label: 'Preço justo' });
    expect(classify(3.61, r)).toEqual({ key: 'pricey', label: 'Caro' });
    expect(classify(2.3906, r).key).toBe('cheap');
  });
});

describe('buildHint', () => {
  const r = DEFAULT_RANGE;
  it('cheap', () => {
    expect(n(buildHint('cheap', 45.9, 1920, r))).toBe(
      'Bom negócio: R$ 4,02 abaixo do limite de barato para este pacote. Pode estocar.',
    );
  });
  it('cheap at the exact limit', () => {
    const msg = 'No limite de barato para este pacote. Pode estocar.';
    expect(buildHint('cheap', 49.92, 1920, r)).toBe(msg);
    expect(buildHint('cheap', 49.918, 1920, r)).toBe(msg);
  });
  it('fair', () => {
    expect(n(buildHint('fair', 60, 1920, r))).toBe(
      'Preço dentro do normal. Para ser barato, este pacote deveria custar até R$ 49,92.',
    );
  });
  it('pricey', () => {
    expect(n(buildHint('pricey', 80, 1920, r))).toBe(
      'Acima do normal. Um preço justo para este pacote seria até R$ 69,12; barato, até R$ 49,92.',
    );
  });
});

describe('inputKey', () => {
  it('joins fields and reacts to brand', () => {
    expect(inputKey(ref)).toBe('|45.9|3|32|10|20');
    expect(inputKey({ ...ref, brand: 'X' })).not.toBe(inputKey(ref));
  });
});

describe('validateRange', () => {
  it('accepts valid', () => {
    expect(validateRange('2,60', '3,60')).toEqual({ ok: true, range: { cheap: 2.6, pricey: 3.6 } });
  });
  it('flags invalid fields', () => {
    expect(validateRange('', '3')).toEqual({ ok: false, invalid: ['cheap'] });
    expect(validateRange('0', '')).toEqual({ ok: false, invalid: ['cheap', 'pricey'] });
    expect(validateRange('3', '3')).toEqual({ ok: false, invalid: ['pricey'] });
    expect(validateRange('4', '3')).toEqual({ ok: false, invalid: ['pricey'] });
    expect(validateRange('abc', '1')).toEqual({ ok: false, invalid: ['cheap'] });
  });
});

describe('barGeometry', () => {
  const r = DEFAULT_RANGE;
  it('computes zones', () => {
    const g = barGeometry(2.7, r);
    expect(g.zoneCheap).toBeCloseTo((2.6 / 5.4) * 100, 6);
    expect(g.zoneFair).toBeCloseTo((1 / 5.4) * 100, 6);
    expect(g.markerPct).toBeCloseTo(50, 6);
  });
  it('clamps the marker to 2-98', () => {
    expect(barGeometry(0.01, r).markerPct).toBe(2);
    expect(barGeometry(100, r).markerPct).toBe(98);
  });
});

describe('productLine', () => {
  it('includes brand', () => {
    expect(productLine({ ...ref, brand: 'Personal' })).toBe('Personal · folha tripla · 32 rolos × 20 m');
  });
  it('omits empty brand and formats decimals', () => {
    expect(productLine({ ...ref, ply: 2, rolls: 12, length: 30.5 })).toBe('folha dupla · 12 rolos × 30,5 m');
  });
});

describe('formatRangeInput', () => {
  it('uses 2 decimals pt-BR', () => {
    expect(formatRangeInput(2.6)).toBe('2,60');
    expect(formatRangeInput(3)).toBe('3,00');
  });
});
