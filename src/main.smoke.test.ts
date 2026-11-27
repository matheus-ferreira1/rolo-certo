// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';

import html from '../index.html?raw';

const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? '';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const text = (sel: string) => ($(sel).textContent ?? '').replace(/[  ]/g, ' ');

function type(sel: string, value: string): void {
  const el = $<HTMLInputElement>(sel);
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

const scrollIntoView = vi.fn();

beforeAll(async () => {
  localStorage.clear();
  document.body.innerHTML = body.replace(/<script[\s\S]*?<\/script>/gi, '');
  Element.prototype.scrollIntoView = scrollIntoView;
  await import('./main');
});

describe('app smoke test', () => {
  it('starts with the hint card and default selections', () => {
    expect($('#hint-card').hidden).toBe(false);
    expect($('#result').hidden).toBe(true);
    expect($('.seg-btn[data-ply="2"]').getAttribute('aria-pressed')).toBe('true');
    expect($('.roll-btn[data-rolls="12"]').getAttribute('aria-pressed')).toBe('true');
    expect($<HTMLInputElement>('#cheap').value).toBe('2,60');
    expect($<HTMLInputElement>('#pricey').value).toBe('3,60');
    expect($('#range-panel').hidden).toBe(true);
  });

  it('keeps live regions scoped: result is focusable, only the head is polite', () => {
    expect($('#result').getAttribute('tabindex')).toBe('-1');
    expect($('#result').hasAttribute('aria-live')).toBe(false);
    expect($('.result__head').getAttribute('aria-live')).toBe('polite');
    expect(text('#form-error')).toBe('');
    expect(text('#range-error')).toBe('');
    expect(text('#stale-notice')).toBe('');
  });

  it('shows the validation alert for an empty price', () => {
    $<HTMLFormElement>('#pack-form').requestSubmit();
    expect($('#form-error').hidden).toBe(false);
    expect(text('#form-error')).toBe('Confira: preço.');
    expect($('#price-box').classList.contains('is-error')).toBe(true);
    expect($('#result').hidden).toBe(true);
    expect(document.activeElement).toBe($('#price'));
  });

  it('calculates the reference case', () => {
    type('#price', '45,90');
    expect($('#form-error').hidden).toBe(true);
    expect($('#price-box').classList.contains('is-error')).toBe(false);
    $('.seg-btn[data-ply="3"]').click();
    $('.roll-btn[data-rolls="32"]').click();
    expect($('.seg-btn[data-ply="3"]').getAttribute('aria-pressed')).toBe('true');
    expect($('.seg-btn[data-ply="2"]').getAttribute('aria-pressed')).toBe('false');
    $<HTMLFormElement>('#pack-form').requestSubmit();

    expect($('#hint-card').hidden).toBe(true);
    expect($('#result').hidden).toBe(false);
    expect(text('#result-title')).toBe('R$ 2,39');
    expect(text('#verdict')).toBe('Barato');
    expect($('#verdict').classList.contains('verdict--cheap')).toBe(true);
    expect(text('#hint')).toContain('R$ 4,02 abaixo');
    expect(text('#product-line')).toBe('folha tripla · 32 rolos × 20 m');
    expect(text('#metrics')).toContain('R$ 1,43');
    expect(document.activeElement).toBe($('#result'));
    expect($('#result').classList.contains('is-stale')).toBe(false);
  });

  it('editing the brand makes the result stale; Calcular clears it', () => {
    type('#brand', 'Personal');
    expect($('#result').classList.contains('is-stale')).toBe(true);
    expect($('#stale-notice').hidden).toBe(false);
    expect(text('#stale-notice')).toBe('Você alterou os dados. Toque em Calcular para atualizar.');
    expect(text('#product-line')).toBe('folha tripla · 32 rolos × 20 m');
    $<HTMLFormElement>('#pack-form').requestSubmit();
    expect($('#result').classList.contains('is-stale')).toBe(false);
    expect($('#stale-notice').hidden).toBe(true);
    expect(text('#stale-notice')).toBe('');
    expect(text('#product-line')).toBe('Personal · folha tripla · 32 rolos × 20 m');
  });

  it('range edits reclassify live, persist, and reset', () => {
    $('#range-toggle').click();
    expect($('#range-panel').hidden).toBe(false);
    expect($('#range-toggle').getAttribute('aria-expanded')).toBe('true');
    expect(text('#range-chevron')).toBe('−');

    type('#cheap', '2');
    expect(text('#verdict')).toBe('Preço justo');
    expect($('#result').classList.contains('is-stale')).toBe(false);
    expect(JSON.parse(localStorage.getItem('rolo-certo:range')!)).toEqual({ cheap: 2, pricey: 3.6 });

    type('#pricey', '1');
    expect($('#range-error').hidden).toBe(false);
    expect(text('#range-error')).toContain('Use valores maiores que zero');
    expect($('#pricey').classList.contains('is-error')).toBe(true);
    expect(text('#verdict')).toBe('Preço justo');
    expect(JSON.parse(localStorage.getItem('rolo-certo:range')!)).toEqual({ cheap: 2, pricey: 3.6 });

    $('#range-reset').click();
    expect($<HTMLInputElement>('#cheap').value).toBe('2,60');
    expect($<HTMLInputElement>('#pricey').value).toBe('3,60');
    expect($('#range-error').hidden).toBe(true);
    expect(text('#range-error')).toBe('');
    expect(text('#verdict')).toBe('Barato');
    expect(localStorage.getItem('rolo-certo:range')).toBeNull();
  });

  it('custom rolls toggles the extra field', () => {
    $('.roll-btn[data-rolls="custom"]').click();
    expect($('#rolls-custom-wrap').hidden).toBe(false);
    $<HTMLFormElement>('#pack-form').requestSubmit();
    expect(text('#form-error')).toBe('Confira: rolos.');
    expect($('#rolls-custom-wrap').classList.contains('is-error')).toBe(true);
    expect(document.activeElement).toBe($('#rolls-custom'));
    $('.roll-btn[data-rolls="8"]').click();
    expect($('#rolls-custom-wrap').hidden).toBe(true);
  });
});
