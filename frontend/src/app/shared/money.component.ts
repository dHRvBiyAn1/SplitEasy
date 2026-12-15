import { Component, computed, input } from '@angular/core';

import { activeLocale, intlLocale } from '../core/i18n/i18n.service';
import { Currency, CURRENCY_EXPONENT, minorToDisplay } from './currency';
import { translate } from '../core/i18n/i18n.service';

/** Format integer units exactly, including zero/three-decimal currencies and large totals. */
export function formatMoney(minor: number, net = false, currency: Currency = 'USD'): string {
  if (!Number.isSafeInteger(minor)) return translate('invitation.unavailable');
  const sign = minor < 0 ? '−' : net && minor > 0 ? '+' : '';
  const [whole, fraction] = minorToDisplay(Math.abs(minor), currency).split('.');
  const exponent = CURRENCY_EXPONENT[currency];
  const locale = intlLocale(activeLocale());
  const text = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    // Symbols read naturally side by side: $12 + ₹1,500 (KWD has no symbol and stays a code).
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  })
    .formatToParts(0)
    .map((part) =>
      part.type === 'integer'
        ? Number(whole).toLocaleString(locale)
        : part.type === 'fraction'
          ? fraction
          : part.value,
    )
    .join('');
  return sign + text;
}
@Component({
  selector: 'app-money',
  template: '{{ text() }}',
  host: {
    class: 'dc-amount',
    '[class.dc-amount--owed]': 'net() && minor()>0',
    '[class.dc-amount--owes]': 'net() && minor()<0',
    '[class.dc-amount--settled]': 'net() && minor()===0',
    '[style.font-size]': "long()?'var(--money-long-size,1rem)':null",
    '[class.money--long]': 'long()',
    '[attr.tabindex]': 'long()?0:null',
    '[attr.aria-label]': 'long()?text():null',
    '[attr.title]': 'text()',
  },
  styles:
    ':host{display:inline-block;max-width:100%;vertical-align:bottom;white-space:nowrap;font-variant-numeric:tabular-nums}:host(.money--long){overflow-x:auto;scrollbar-width:thin}',
})
export class MoneyComponent {
  readonly minor = input.required<number>();
  readonly net = input(false);
  readonly currency = input<Currency>('USD');
  /**
   * A balance reads in words, never with + or −: "You're owed €12.00", "You owe $4.00", "All square".
   * Plain totals (net off) stay a bare amount.
   */
  readonly text = computed(() => {
    const minor = this.minor();
    if (!this.net()) return formatMoney(minor, false, this.currency());
    if (minor === 0) return translate('dashboard.allSquare');
    const amount = formatMoney(Math.abs(minor), false, this.currency());
    return `${translate(minor > 0 ? 'dashboard.youReOwed' : 'dashboard.youOwe')} ${amount}`;
  });
  readonly long = computed(() => formatMoney(this.minor(), false, this.currency()).length > 13);
}

/** Several currencies on one line, each formatted exactly: `+$12.00 + ₹1,500.00`. Currencies are never converted. */
@Component({
  selector: 'app-money-list',
  imports: [MoneyComponent],
  template: `@for (t of shown(); track t.currency; let first = $first) {
    @if (!first) {
      <span class="sep" aria-hidden="true">{{ net() ? ' · ' : ' + ' }}</span>
    }
    <app-money [minor]="t.minor" [currency]="t.currency" [net]="net()" />
  }`,
  styles:
    ':host{display:inline-flex;flex-wrap:wrap;align-items:baseline;column-gap:2px}.sep{opacity:.6}',
})
export class MoneyListComponent {
  readonly items = input.required<readonly { currency?: Currency; minor: number }[]>();
  readonly net = input(false);
  /** Zero currencies are hidden unless everything is zero, so a settled group still reads 0. */
  protected readonly shown = computed(() => {
    const all = this.items()
      .map((t) => ({ currency: t.currency ?? ('USD' as Currency), minor: t.minor }))
      .sort((a, b) => a.currency.localeCompare(b.currency));
    const open = all.filter((t) => t.minor !== 0);
    return open.length ? open : all.slice(0, 1);
  });
}
