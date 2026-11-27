import { brl, brlFine, num } from './format';

export type Ply = 1 | 2 | 3 | 4;
export type RollsChoice = number | 'custom';

export interface FormFields {
  brand: string;
  price: string;
  ply: Ply;
  rollsChoice: RollsChoice;
  rollsCustom: string;
  width: string;
  length: string;
}

export type FieldKey = 'price' | 'rolls' | 'width' | 'length';

export interface ParsedInput {
  brand: string;
  price: number;
  ply: Ply;
  rolls: number;
  width: number;
  length: number;
}

export const PLY_OPTIONS: { value: Ply; label: string; name: string }[] = [
  { value: 1, label: 'Simples', name: 'folha simples' },
  { value: 2, label: 'Dupla', name: 'folha dupla' },
  { value: 3, label: 'Tripla', name: 'folha tripla' },
  { value: 4, label: 'Quádrupla', name: 'folha quádrupla' },
];

export const ROLL_PRESETS = [4, 8, 12, 16, 20, 24, 32];

export const FIELD_LABELS: Record<FieldKey, string> = {
  price: 'preço',
  rolls: 'rolos',
  width: 'largura',
  length: 'comprimento',
};

// Plain decimal only: optional sign, digits, at most one decimal point (no exponent/hex/Infinity).
const NUMERIC_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

const DOT_THOUSANDS_RE = /^[+-]?[1-9]\d{0,2}(\.\d{3})+$/;

export function parseNum(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  let s = raw.replace(/\s+/g, '');
  if (s === '') return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  // Dot-grouped thousands without a comma ("1.234", "12.500"); a leading "0" group is a decimal ("0.250").
  else if (DOT_THOUSANDS_RE.test(s)) s = s.replace(/\./g, '');
  if (!NUMERIC_RE.test(s)) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const isPositive = (n: number) => n > 0;

export function readInput(f: FormFields): { input: ParsedInput; invalid: FieldKey[] } {
  const input: ParsedInput = {
    brand: f.brand.trim(),
    price: parseNum(f.price),
    ply: f.ply,
    rolls: f.rollsChoice === 'custom' ? parseNum(f.rollsCustom) : f.rollsChoice,
    width: parseNum(f.width),
    length: parseNum(f.length),
  };
  const invalid: FieldKey[] = [];
  if (!isPositive(input.price)) invalid.push('price');
  if (!isPositive(input.rolls) || !Number.isInteger(input.rolls)) invalid.push('rolls');
  if (!isPositive(input.width)) invalid.push('width');
  if (!isPositive(input.length)) invalid.push('length');
  return { input, invalid };
}

export function errorText(invalid: FieldKey[]): string {
  return `Confira: ${invalid.map((k) => FIELD_LABELS[k]).join(', ')}.`;
}

export interface Quote {
  linear: number;
  layer: number;
  areaM2: number;
  perRoll: number;
  perMeter: number;
  per100Layer: number;
  perM2: number;
}

export function computeQuote(i: ParsedInput): Quote {
  const linear = i.rolls * i.length;
  const layer = linear * i.ply;
  const areaM2 = linear * (i.width / 100) * i.ply;
  return {
    linear,
    layer,
    areaM2,
    perRoll: i.price / i.rolls,
    perMeter: i.price / linear,
    per100Layer: (i.price / layer) * 100,
    perM2: i.price / areaM2,
  };
}

export interface Range {
  cheap: number;
  pricey: number;
}

export const DEFAULT_RANGE: Range = { cheap: 2.6, pricey: 3.6 };

export type VerdictKey = 'cheap' | 'fair' | 'pricey';

export function classify(per100: number, r: Range): { key: VerdictKey; label: string } {
  if (per100 <= r.cheap) return { key: 'cheap', label: 'Barato' };
  if (per100 <= r.pricey) return { key: 'fair', label: 'Preço justo' };
  return { key: 'pricey', label: 'Caro' };
}

export function buildHint(key: VerdictKey, price: number, layer: number, r: Range): string {
  const cheapPack = (r.cheap / 100) * layer;
  const priceyPack = (r.pricey / 100) * layer;
  switch (key) {
    case 'cheap':
      if (cheapPack - price < 0.005) return 'No limite de barato para este pacote. Pode estocar.';
      return `Bom negócio: ${brl.format(cheapPack - price)} abaixo do limite de barato para este pacote. Pode estocar.`;
    case 'fair':
      return `Preço dentro do normal. Para ser barato, este pacote deveria custar até ${brl.format(cheapPack)}.`;
    case 'pricey':
      return `Acima do normal. Um preço justo para este pacote seria até ${brl.format(priceyPack)}; barato, até ${brl.format(cheapPack)}.`;
  }
}

export function inputKey(i: ParsedInput): string {
  return [i.brand, i.price, i.ply, i.rolls, i.width, i.length].join('|');
}

export function validateRange(
  cheapRaw: string,
  priceyRaw: string,
): { ok: true; range: Range } | { ok: false; invalid: ('cheap' | 'pricey')[] } {
  const cheap = parseNum(cheapRaw);
  const pricey = parseNum(priceyRaw);
  const cheapOk = isPositive(cheap);
  const invalid: ('cheap' | 'pricey')[] = [];
  if (!cheapOk) invalid.push('cheap');
  if (!isPositive(pricey) || (cheapOk && pricey <= cheap)) invalid.push('pricey');
  if (invalid.length > 0) return { ok: false, invalid };
  return { ok: true, range: { cheap, pricey } };
}

export function barGeometry(
  per100: number,
  r: Range,
): { zoneCheap: number; zoneFair: number; markerPct: number } {
  const scaleMax = r.pricey * 1.5;
  const markerPct = Math.min(98, Math.max(2, (per100 / scaleMax) * 100));
  return {
    zoneCheap: (r.cheap / scaleMax) * 100,
    zoneFair: ((r.pricey - r.cheap) / scaleMax) * 100,
    markerPct,
  };
}

export function metricsList(q: Quote): { label: string; value: string }[] {
  return [
    { label: 'Preço por rolo', value: brl.format(q.perRoll) },
    { label: 'Preço por metro', value: brlFine.format(q.perMeter) },
    { label: 'Papel no pacote', value: `${num.format(q.linear)} m` },
    { label: 'Metros de camada', value: `${num.format(q.layer)} m` },
    { label: 'Área total de papel', value: `${num.format(q.areaM2)} m²` },
    { label: 'Preço por m²', value: brl.format(q.perM2) },
  ];
}

export function productLine(i: ParsedInput): string {
  const name = PLY_OPTIONS.find((p) => p.value === i.ply)?.name ?? '';
  const head = i.brand ? `${i.brand} · ` : '';
  return `${head}${name} · ${num.format(i.rolls)} rolos × ${num.format(i.length)} m`;
}
