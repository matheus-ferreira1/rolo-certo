import {
  DEFAULT_RANGE,
  inputKey,
  readInput,
  validateRange,
  type FieldKey,
  type FormFields,
  type ParsedInput,
  type Ply,
  type Range,
  type RollsChoice,
} from './calc';
import { formatRangeInput } from './format';

export type TextField = 'brand' | 'price' | 'rollsCustom' | 'width' | 'length';
export type RangeField = 'cheap' | 'pricey';

export interface AppState {
  fields: FormFields;
  /** Snapshot of the last successfully calculated input. */
  calculated: ParsedInput | null;
  /** True after a failed Calcular, until every field is valid again. */
  showErrors: boolean;
  /** Raw text of the range inputs, exactly as typed. */
  rangeInputs: Record<RangeField, string>;
  /** Last valid range; drives the verdict, bar, labels and hint. */
  activeRange: Range;
  rangeInvalid: RangeField[];
  refOpen: boolean;
}

export const INITIAL_FIELDS: FormFields = {
  brand: '',
  price: '',
  ply: 2,
  rollsChoice: 12,
  rollsCustom: '',
  width: '10',
  length: '20',
};

export function rangeInputsFor(r: Range): Record<RangeField, string> {
  return { cheap: formatRangeInput(r.cheap), pricey: formatRangeInput(r.pricey) };
}

export function initialState(range: Range = DEFAULT_RANGE): AppState {
  return {
    fields: { ...INITIAL_FIELDS },
    calculated: null,
    showErrors: false,
    rangeInputs: rangeInputsFor(range),
    activeRange: { ...range },
    rangeInvalid: [],
    refOpen: false,
  };
}

// --- selectors ---

export function invalidFields(s: AppState): FieldKey[] {
  return readInput(s.fields).invalid;
}

export function isStale(s: AppState): boolean {
  if (!s.calculated) return false;
  return inputKey(s.calculated) !== inputKey(readInput(s.fields).input);
}

// --- actions (pure) ---

function withFields(s: AppState, fields: FormFields): AppState {
  const showErrors = s.showErrors && readInput(fields).invalid.length > 0;
  return { ...s, fields, showErrors };
}

export function setField(s: AppState, key: TextField, value: string): AppState {
  return withFields(s, { ...s.fields, [key]: value });
}

export function setPly(s: AppState, ply: Ply): AppState {
  return withFields(s, { ...s.fields, ply });
}

export function setRolls(s: AppState, rollsChoice: RollsChoice): AppState {
  return withFields(s, { ...s.fields, rollsChoice });
}

export function submit(s: AppState): AppState {
  const { input, invalid } = readInput(s.fields);
  if (invalid.length > 0) return { ...s, showErrors: true };
  return { ...s, calculated: { ...input }, showErrors: false };
}

export function setRangeInput(s: AppState, key: RangeField, value: string): AppState {
  const rangeInputs = { ...s.rangeInputs, [key]: value };
  const res = validateRange(rangeInputs.cheap, rangeInputs.pricey);
  if (res.ok) return { ...s, rangeInputs, activeRange: res.range, rangeInvalid: [] };
  return { ...s, rangeInputs, rangeInvalid: res.invalid };
}

export function resetRange(s: AppState): AppState {
  return {
    ...s,
    rangeInputs: rangeInputsFor(DEFAULT_RANGE),
    activeRange: { ...DEFAULT_RANGE },
    rangeInvalid: [],
  };
}

export function toggleRef(s: AppState): AppState {
  return { ...s, refOpen: !s.refOpen };
}
