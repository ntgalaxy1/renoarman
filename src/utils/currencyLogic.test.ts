import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTriCurrencyTotals,
  convertUsdAmount,
  DEFAULT_CURRENCY_RATES,
  formatCurrencyAmount,
  formatPartPrimaryPrice,
  formatPartSecondaryReference,
  getDefaultCurrencyForLanguage,
  pickAmountByCurrency,
  resolvePartPrices,
  sanitizeCurrencyRates,
} from './currencyLogic';

test('resolvePartPrices computes exact USD, IRT, IRR (IRT * 10), and TRY with override detection', () => {
  const autoPart = resolvePartPrices(
    { priceUsd: 100, priceToman: 6500000, priceTry: 3450 },
    DEFAULT_CURRENCY_RATES
  );
  assert.equal(autoPart.usd, 100);
  assert.equal(autoPart.irt, 6500000);
  assert.equal(autoPart.irr, 65000000);
  assert.equal(autoPart.tryAmount, 3450);
  assert.equal(autoPart.isTomanOverride, false);
  assert.equal(autoPart.isTryOverride, false);

  const overridePart = resolvePartPrices(
    { priceUsd: 100, priceToman: 6950000, priceTry: 3800 },
    DEFAULT_CURRENCY_RATES
  );
  assert.equal(overridePart.irt, 6950000);
  assert.equal(overridePart.irr, 69500000);
  assert.equal(overridePart.tryAmount, 3800);
  assert.equal(overridePart.isTomanOverride, true);
  assert.equal(overridePart.isTryOverride, true);

  // When overrides are omitted or 0, derive deterministically from active rates
  const customRates = sanitizeCurrencyRates({ usdToIrt: 70000, usdToTry: 36 });
  const derived = resolvePartPrices({ priceUsd: 50 }, customRates);
  assert.equal(derived.irt, 3500000);
  assert.equal(derived.irr, 35000000);
  assert.equal(derived.tryAmount, 1800);
  assert.equal(derived.isTomanOverride, false);
  assert.equal(derived.isTryOverride, false);
});

test('convertUsdAmount, getDefaultCurrencyForLanguage, and pickAmountByCurrency work across all 4 units', () => {
  assert.equal(getDefaultCurrencyForLanguage('fa'), 'IRT');
  assert.equal(getDefaultCurrencyForLanguage('tr'), 'TRY');
  assert.equal(getDefaultCurrencyForLanguage('en'), 'USD');

  assert.equal(convertUsdAmount(10, 'USD', DEFAULT_CURRENCY_RATES), 10);
  assert.equal(convertUsdAmount(10, 'IRT', DEFAULT_CURRENCY_RATES), 650000);
  assert.equal(convertUsdAmount(10, 'IRR', DEFAULT_CURRENCY_RATES), 6500000);
  assert.equal(convertUsdAmount(10, 'TRY', DEFAULT_CURRENCY_RATES), 345);

  const bundle = { usd: 20, irt: 1300000, irr: 13000000, tryAmount: 690 };
  assert.equal(pickAmountByCurrency(bundle, 'USD'), 20);
  assert.equal(pickAmountByCurrency(bundle, 'IRT'), 1300000);
  assert.equal(pickAmountByCurrency(bundle, 'IRR'), 13000000);
  assert.equal(pickAmountByCurrency(bundle, 'TRY'), 690);
});

test('formatCurrencyAmount, formatPartPrimaryPrice, and formatPartSecondaryReference render clean transparent labels', () => {
  assert.equal(formatCurrencyAmount(6500000, 'IRT', 'en'), '6,500,000 IRT');
  assert.equal(formatCurrencyAmount(65000000, 'IRR', 'en'), '65,000,000 IRR');
  assert.equal(formatCurrencyAmount(100, 'USD', 'en'), '$100');
  assert.equal(formatCurrencyAmount(3450, 'TRY', 'en'), '₺3,450');
  assert.ok(formatCurrencyAmount(6500000, 'IRT', 'fa').includes('تومان'));
  assert.ok(formatCurrencyAmount(65000000, 'IRR', 'fa').includes('ریال'));

  const callPart = { priceUsd: 0, callForPrice: true };
  assert.equal(formatPartPrimaryPrice(callPart, 'USD', 'en'), 'Call for Price');
  assert.equal(formatPartPrimaryPrice(callPart, 'IRT', 'fa'), 'استعلام قیمت لحظه‌ای');
  assert.equal(formatPartSecondaryReference(callPart, 'IRT', 'fa'), '');

  const pricedPart = { priceUsd: 68, priceToman: 4420000, priceTry: 2346, callForPrice: false };
  assert.equal(formatPartPrimaryPrice(pricedPart, 'USD', 'en'), '$68');
  assert.ok(formatPartSecondaryReference(pricedPart, 'USD', 'en').includes('4,420,000 IRT'));
  assert.ok(formatPartSecondaryReference(pricedPart, 'USD', 'en').includes('₺2,346'));
});

test('calculateTriCurrencyTotals applies standard shipping, express shipping, and free threshold accurately across IRT/IRR/USD/TRY', () => {
  const belowThreshold = calculateTriCurrencyTotals(
    [{ part: { priceUsd: 68, priceToman: 4420000, priceTry: 2346 }, quantity: 2 }], // $136 < $150 -> $12 standard shipping
    'standard',
    DEFAULT_CURRENCY_RATES
  );
  assert.equal(belowThreshold.itemCount, 2);
  assert.equal(belowThreshold.subtotalUsd, 136);
  assert.equal(belowThreshold.shippingUsd, 12);
  assert.equal(belowThreshold.totalUsd, 148);
  assert.equal(belowThreshold.subtotalIrt, 8840000);
  assert.equal(belowThreshold.shippingIrt, 780000);
  assert.equal(belowThreshold.totalIrt, 9620000);
  assert.equal(belowThreshold.totalIrr, 96200000);
  assert.equal(belowThreshold.subtotalTry, 4692);
  assert.equal(belowThreshold.shippingTry, 414);
  assert.equal(belowThreshold.totalTry, 5106);
  assert.equal(belowThreshold.remainingForFreeShippingUsd, 14);

  const freeShipping = calculateTriCurrencyTotals(
    [{ part: { priceUsd: 495, priceToman: 32175000, priceTry: 17077.5 }, quantity: 1 }],
    'standard',
    DEFAULT_CURRENCY_RATES
  );
  assert.equal(freeShipping.shippingUsd, 0);
  assert.equal(freeShipping.shippingIrt, 0);
  assert.equal(freeShipping.shippingIrr, 0);
  assert.equal(freeShipping.shippingTry, 0);
  assert.equal(freeShipping.totalIrt, 32175000);
  assert.equal(freeShipping.totalIrr, 321750000);
  assert.equal(freeShipping.remainingForFreeShippingUsd, 0);

  const expressOrder = calculateTriCurrencyTotals(
    [{ part: { priceUsd: 495, priceToman: 32175000, priceTry: 17077.5 }, quantity: 1 }],
    'express',
    DEFAULT_CURRENCY_RATES
  );
  assert.equal(expressOrder.shippingUsd, 18);
  assert.equal(expressOrder.shippingIrt, 1170000);
  assert.equal(expressOrder.shippingTry, 621);
  assert.equal(expressOrder.totalUsd, 513);
});
