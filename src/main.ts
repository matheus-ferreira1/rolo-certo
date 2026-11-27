import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import './styles.css';

import type { Ply } from './calc';
import { queryDom, render } from './render';
import {
  initialState,
  invalidFields,
  resetRange,
  setField,
  setPly,
  setRangeInput,
  setRolls,
  submit,
  toggleRef,
  type AppState,
  type RangeField,
  type TextField,
} from './state';
import { clearRange, loadRange, saveRange } from './storage';

const dom = queryDom();
let state: AppState = initialState(loadRange());

function update(next: AppState): void {
  state = next;
  render(state, dom);
}

function syncRangeInputs(): void {
  // Allowed programmatic writes (SPEC §3): on load and on "Restaurar padrão".
  dom.rangeInputs.cheap.value = state.rangeInputs.cheap;
  dom.rangeInputs.pricey.value = state.rangeInputs.pricey;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

function isFullyInViewport(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight;
  return r.top >= 0 && r.bottom <= vh;
}

function revealResult(): void {
  const el = dom.result;
  if (!isFullyInViewport(el) && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
  el.focus({ preventScroll: true });
}

// --- form ---

const textInputs: [HTMLInputElement, TextField][] = [
  [dom.brand, 'brand'],
  [dom.price, 'price'],
  [dom.rollsCustom, 'rollsCustom'],
  [dom.width, 'width'],
  [dom.length, 'length'],
];
for (const [el, key] of textInputs) {
  el.addEventListener('input', () => update(setField(state, key, el.value)));
}

dom.form.addEventListener('click', (e) => {
  const target = e.target as Element | null;
  const plyBtn = target?.closest<HTMLButtonElement>('.seg-btn[data-ply]');
  if (plyBtn) {
    update(setPly(state, Number(plyBtn.dataset.ply) as Ply));
    return;
  }
  const rollBtn = target?.closest<HTMLButtonElement>('.roll-btn[data-rolls]');
  if (rollBtn) {
    const raw = rollBtn.dataset.rolls;
    const custom = raw === 'custom';
    update(setRolls(state, custom ? 'custom' : Number(raw)));
    if (custom) dom.rollsCustom.focus();
  }
});

dom.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const next = submit(state);
  update(next);
  if (next.showErrors) {
    const first = invalidFields(next)[0];
    const target = { price: dom.price, rolls: dom.rollsCustom, width: dom.width, length: dom.length }[first as string];
    target?.focus();
    return;
  }
  if (!next.calculated) return;
  revealResult();
});

// --- reference range ---

dom.rangeToggle.addEventListener('click', () => update(toggleRef(state)));

for (const key of ['cheap', 'pricey'] as RangeField[]) {
  const el = dom.rangeInputs[key];
  el.addEventListener('input', () => {
    update(setRangeInput(state, key, el.value));
    if (state.rangeInvalid.length === 0) saveRange(state.activeRange);
  });
}

dom.rangeReset.addEventListener('click', () => {
  update(resetRange(state));
  syncRangeInputs();
  clearRange();
});

// --- boot ---

syncRangeInputs();
render(state, dom);
