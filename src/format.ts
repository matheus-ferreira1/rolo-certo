const brlOpts = { style: 'currency', currency: 'BRL' } as const;

export const brl = new Intl.NumberFormat('pt-BR', brlOpts);
export const brlFine = new Intl.NumberFormat('pt-BR', {
  ...brlOpts,
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
export const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

const rangeFmt = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatRangeInput(n: number): string {
  return rangeFmt.format(n);
}
