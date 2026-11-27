import {
  barGeometry,
  buildHint,
  classify,
  computeQuote,
  errorText,
  metricsList,
  productLine,
  type FieldKey,
} from './calc';
import { brl } from './format';
import { invalidFields, isStale, type AppState, type RangeField } from './state';

export interface Dom {
  form: HTMLFormElement;
  brand: HTMLInputElement;
  price: HTMLInputElement;
  rollsCustom: HTMLInputElement;
  width: HTMLInputElement;
  length: HTMLInputElement;
  plyButtons: HTMLButtonElement[];
  rollButtons: HTMLButtonElement[];
  rollsCustomWrap: HTMLElement;
  fieldBoxes: Record<FieldKey, HTMLElement>;
  formError: HTMLElement;
  hintCard: HTMLElement;
  result: HTMLElement;
  staleNotice: HTMLElement;
  productLine: HTMLElement;
  resultTitle: HTMLElement;
  verdict: HTMLElement;
  zoneCheap: HTMLElement;
  zoneFair: HTMLElement;
  marker: HTMLElement;
  cheapLabel: HTMLElement;
  priceyLabel: HTMLElement;
  hint: HTMLElement;
  metrics: { label: HTMLElement; value: HTMLElement }[];
  rangeToggle: HTMLButtonElement;
  rangeChevron: HTMLElement;
  rangePanel: HTMLElement;
  rangeInputs: Record<RangeField, HTMLInputElement>;
  rangeError: HTMLElement;
  rangeReset: HTMLButtonElement;
}

function byId<T extends HTMLElement>(root: ParentNode, id: string): T {
  const el = root.querySelector<T>(`#${id}`);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
}

export function queryDom(root: ParentNode = document): Dom {
  const metricEls = Array.from(byId(root, 'metrics').querySelectorAll<HTMLElement>('.metric'));
  return {
    form: byId(root, 'pack-form'),
    brand: byId(root, 'brand'),
    price: byId(root, 'price'),
    rollsCustom: byId(root, 'rolls-custom'),
    width: byId(root, 'width'),
    length: byId(root, 'length'),
    plyButtons: Array.from(root.querySelectorAll<HTMLButtonElement>('.seg-btn[data-ply]')),
    rollButtons: Array.from(root.querySelectorAll<HTMLButtonElement>('.roll-btn[data-rolls]')),
    rollsCustomWrap: byId(root, 'rolls-custom-wrap'),
    fieldBoxes: {
      price: byId(root, 'price-box'),
      // rolls can only be invalid when "Outro" is selected, so the custom box carries the error
      rolls: byId(root, 'rolls-custom-wrap'),
      width: byId(root, 'width-box'),
      length: byId(root, 'length-box'),
    },
    formError: byId(root, 'form-error'),
    hintCard: byId(root, 'hint-card'),
    result: byId(root, 'result'),
    staleNotice: byId(root, 'stale-notice'),
    productLine: byId(root, 'product-line'),
    resultTitle: byId(root, 'result-title'),
    verdict: byId(root, 'verdict'),
    zoneCheap: byId(root, 'zone-cheap'),
    zoneFair: byId(root, 'zone-fair'),
    marker: byId(root, 'marker'),
    cheapLabel: byId(root, 'cheap-label'),
    priceyLabel: byId(root, 'pricey-label'),
    hint: byId(root, 'hint'),
    metrics: metricEls.map((m) => ({
      label: m.querySelector<HTMLElement>('.metric__label')!,
      value: m.querySelector<HTMLElement>('.metric__value')!,
    })),
    rangeToggle: byId(root, 'range-toggle'),
    rangeChevron: byId(root, 'range-chevron'),
    rangePanel: byId(root, 'range-panel'),
    rangeInputs: { cheap: byId(root, 'cheap'), pricey: byId(root, 'pricey') },
    rangeError: byId(root, 'range-error'),
    rangeReset: byId(root, 'range-reset'),
  };
}

// Small idempotent setters: only touch the DOM when something changes, so live regions
// and alerts are not re-announced on every keystroke.
function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

function setHidden(el: HTMLElement, hidden: boolean): void {
  if (el.hidden !== hidden) el.hidden = hidden;
}

function setAttr(el: HTMLElement, name: string, value: string): void {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

export const STALE_TEXT = 'Você alterou os dados. Toque em Calcular para atualizar.';
export const RANGE_ERROR_TEXT =
  'Use valores maiores que zero, com “Caro acima de” maior que “Barato até”.';

/** Show a message element with text, or hide it and clear its text (so AT never reads stale copy). */
function setMessage(el: HTMLElement, text: string | null): void {
  if (text) {
    setText(el, text);
    setHidden(el, false);
  } else {
    setHidden(el, true);
    setText(el, '');
  }
}

const VERDICT_CLASSES = ['verdict--cheap', 'verdict--fair', 'verdict--pricey'] as const;

export function render(s: AppState, dom: Dom): void {
  renderForm(s, dom);
  renderResult(s, dom);
  renderRange(s, dom);
}

function renderForm(s: AppState, dom: Dom): void {
  const { ply, rollsChoice } = s.fields;
  for (const b of dom.plyButtons) {
    setAttr(b, 'aria-pressed', String(Number(b.dataset.ply) === ply));
  }
  for (const b of dom.rollButtons) {
    const v = b.dataset.rolls === 'custom' ? 'custom' : Number(b.dataset.rolls);
    setAttr(b, 'aria-pressed', String(v === rollsChoice));
  }
  setHidden(dom.rollsCustomWrap, rollsChoice !== 'custom');

  const invalid = s.showErrors ? invalidFields(s) : [];
  for (const key of Object.keys(dom.fieldBoxes) as FieldKey[]) {
    dom.fieldBoxes[key].classList.toggle('is-error', invalid.includes(key));
  }
  setMessage(dom.formError, invalid.length > 0 ? errorText(invalid) : null);
}

function renderResult(s: AppState, dom: Dom): void {
  const calc = s.calculated;
  setHidden(dom.hintCard, calc !== null);
  setHidden(dom.result, calc === null);
  if (!calc) return;

  const stale = isStale(s);
  dom.result.classList.toggle('is-stale', stale);
  setMessage(dom.staleNotice, stale ? STALE_TEXT : null);

  const q = computeQuote(calc);
  const r = s.activeRange;
  const verdict = classify(q.per100Layer, r);
  const geo = barGeometry(q.per100Layer, r);

  setText(dom.productLine, productLine(calc));
  setText(dom.resultTitle, brl.format(q.per100Layer));
  setText(dom.verdict, verdict.label);
  for (const c of VERDICT_CLASSES) {
    dom.verdict.classList.toggle(c, c === `verdict--${verdict.key}`);
  }
  dom.zoneCheap.style.width = `${geo.zoneCheap}%`;
  dom.zoneFair.style.width = `${geo.zoneFair}%`;
  dom.marker.style.left = `${geo.markerPct}%`;
  setText(dom.cheapLabel, `Barato ≤ ${brl.format(r.cheap)}`);
  setText(dom.priceyLabel, `Caro > ${brl.format(r.pricey)}`);
  setText(dom.hint, buildHint(verdict.key, calc.price, q.layer, r));

  metricsList(q).forEach((m, i) => {
    const tile = dom.metrics[i];
    if (!tile) return;
    setText(tile.label, m.label);
    setText(tile.value, m.value);
  });
}

function renderRange(s: AppState, dom: Dom): void {
  setAttr(dom.rangeToggle, 'aria-expanded', String(s.refOpen));
  setText(dom.rangeChevron, s.refOpen ? '−' : '+');
  setHidden(dom.rangePanel, !s.refOpen);

  for (const key of ['cheap', 'pricey'] as const) {
    dom.rangeInputs[key].classList.toggle('is-error', s.rangeInvalid.includes(key));
  }
  setMessage(dom.rangeError, s.rangeInvalid.length > 0 ? RANGE_ERROR_TEXT : null);
}
