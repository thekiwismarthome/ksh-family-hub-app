// Shows whole cents as money in the family's currency (set from the shopping region), e.g. 450 → "$4.50" or "4,50 €".
let currency = '';
const cache = new Map<string, Intl.NumberFormat>();

export function setMoneyCurrency(code: string): void { currency = code; }

export function money(cents: number): string {
  if (currency) {
    try {
      let f = cache.get(currency);
      if (!f) { f = new Intl.NumberFormat(undefined, { style: 'currency', currency }); cache.set(currency, f); }
      return f.format(cents / 100);
    } catch { /* an unknown currency code: fall through */ }
  }
  return `$${(cents / 100).toFixed(2)}`;
}
