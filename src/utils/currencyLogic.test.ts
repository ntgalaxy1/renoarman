import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTriCurrencyTotals,
  convertIrtAmount,
  convertUsdAmount,
  DEFAULT_CURRENCY_RATES,
  DEFAULT_USD_TO_IRT_RATE,
  DEFAULT_USD_TO_TRY_RATE,
  formatCurrencyAmount,
  formatLiveRateSummary,
  formatPartPrimaryPrice,
  formatPartSecondaryReference,
  getDefaultCurrencyForLanguage,
  pickAmountByCurrency,
  resolvePartPrices,
  sanitizeCurrencyRates,
} from './currencyLogic';

test('default live exchange rates use 1 USD = 298,000 IRT and 1 USD = 38.00 TRY with IRT base mode', () => {
  assert.equal(DEFAULT_USD_TO_IRT_RATE, 298000);
  assert.equal(DEFAULT_USD_TO_TRY_RATE, 38);
  assert.equal(DEFAULT_CURRENCY_RATES.baseCurrency, 'IRT');
  assert.equal(DEFAULT_CURRENCY_RATES.usdToIrt, 298000);
  assert.equal(DEFAULT_CURRENCY_RATES.usdToIrr, 2980000);
  assert.equal(DEFAULT_CURRENCY_RATES.usdToTry, 38);
  assert.equal(DEFAULT_CURRENCY_RATES.tryToIrt, Number((298000 / 38).toFixed(2)));
});

test('resolvePartPrices recalculates BOTH USD and TRY dynamically in real time when 1 USD = 298,000 IRT updates', () => {
  // Base part priced at 1,170,000 IRT (e.g. Renault brake / timing part)
  const part = { priceUsd: 3.93, priceToman: 1170000, priceTry: 149.19 };

  const at298k = resolvePartPrices(part, DEFAULT_CURRENCY_RATES);
  assert.equal(at298k.irt, 1170000);
  assert.equal(at298k.irr, 11700000);
  assert.equal(at298k.usd, Number((1170000 / 298000).toFixed(2))); // 3.93
  assert.equal(at298k.tryAmount, Number(((1170000 / 298000) * 38).toFixed(2))); // 149.19
  assert.equal(at298k.isLiveConverted, true);

  // Immediately when live rate changes to 1 USD = 310,000 IRT & 1 USD = 40.00 TRY:
  const liveUpdatedRates = sanitizeCurrencyRates({
    baseCurrency: 'IRT',
    usdToIrt: 310000,
    usdToTry: 40,
  });
  const at310k = resolvePartPrices(part, liveUpdatedRates);
  assert.equal(at310k.irt, 1170000);
  assert.equal(at310k.usd, Number((1170000 / 310000).toFixed(2))); // 3.77
  assert.equal(at310k.tryAmount, Number(((1170000 / 310000) * 40).toFixed(2))); // 150.97
  assert.notEqual(at310k.usd, at298k.usd);
  assert.notEqual(at310k.tryAmount, at298k.tryAmount);
});

test('resolvePartPrices supports USD base mode and FX margin percentage accurately', () => {
  const usdBaseRates = sanitizeCurrencyRates({
    baseCurrency: 'USD',
    usdToIrt: 298000,
    usdToTry: 38.5,
    marginPercent: 0,
  });
  const usdPart = resolvePartPrices({ priceUsd: 100 }, usdBaseRates);
  assert.equal(usdPart.usd, 100);
  assert.equal(usdPart.irt, 29800000);
  assert.equal(usdPart.irr, 298000000);
  assert.equal(usdPart.tryAmount, 3850);

  // With +5% FX spread margin in IRT base mode
  const marginRates = sanitizeCurrencyRates({
    baseCurrency: 'IRT',
    usdToIrt: 300000,
    usdToTry: 38,
    marginPercent: 5,
  });
  const withMargin = resolvePartPrices({ priceUsd: 10, priceToman: 3000000 }, marginRates); // 10 USD base * 1.05 = 10.50 USD
  assert.equal(withMargin.usd, 10.5);
  assert.equal(withMargin.tryAmount, 399);

  // Direct IRT converter without margin
  assert.equal(convertIrtAmount(2980000, 'USD', DEFAULT_CURRENCY_RATES), 10);
  assert.equal(convertIrtAmount(2980000, 'TRY', DEFAULT_CURRENCY_RATES), 380);
  assert.equal(convertIrtAmount(2980000, 'IRR', DEFAULT_CURRENCY_RATES), 29800000);
});

test('convertUsdAmount, getDefaultCurrencyForLanguage, and pickAmountByCurrency work across all 4 units', () => {
  assert.equal(getDefaultCurrencyForLanguage('fa'), 'IRT');
  assert.equal(getDefaultCurrencyForLanguage('tr'), 'TRY');
  assert.equal(getDefaultCurrencyForLanguage('en'), 'USD');

  assert.equal(convertUsdAmount(10, 'USD', DEFAULT_CURRENCY_RATES), 10);
  assert.equal(convertUsdAmount(10, 'IRT', DEFAULT_CURRENCY_RATES), 2980000);
  assert.equal(convertUsdAmount(10, 'IRR', DEFAULT_CURRENCY_RATES), 29800000);
  assert.equal(convertUsdAmount(10, 'TRY', DEFAULT_CURRENCY_RATES), 380);

  const bundle = { usd: 20, irt: 5960000, irr: 59600000, tryAmount: 760 };
  assert.equal(pickAmountByCurrency(bundle, 'USD'), 20);
  assert.equal(pickAmountByCurrency(bundle, 'IRT'), 5960000);
  assert.equal(pickAmountByCurrency(bundle, 'IRR'), 59600000);
  assert.equal(pickAmountByCurrency(bundle, 'TRY'), 760);
});

test('formatCurrencyAmount uses exact 2 decimal places for USD and TRY and clean Toman/Rial labels', () => {
  assert.equal(formatCurrencyAmount(2980000, 'IRT', 'en'), '2,980,000 IRT');
  assert.equal(formatCurrencyAmount(29800000, 'IRR', 'en'), '29,800,000 IRR');
  assert.equal(formatCurrencyAmount(100, 'USD', 'en'), '$100.00');
  assert.equal(formatCurrencyAmount(3.93, 'USD', 'en'), '$3.93');
  assert.equal(formatCurrencyAmount(149.19, 'TRY', 'en'), '₺149.19');
  assert.equal(formatCurrencyAmount(3800, 'TRY', 'en'), '₺3,800.00');
  assert.ok(formatCurrencyAmount(2980000, 'IRT', 'fa').includes('تومان'));
  assert.ok(formatCurrencyAmount(29800000, 'IRR', 'fa').includes('ریال'));

  const callPart = { priceUsd: 0, callForPrice: true };
  assert.equal(formatPartPrimaryPrice(callPart, 'USD', 'en'), 'Call for Price');
  assert.equal(formatPartPrimaryPrice(callPart, 'IRT', 'fa'), 'استعلام قیمت لحظه‌ای');
  assert.equal(formatPartSecondaryReference(callPart, 'IRT', 'fa'), '');

  const pricedPart = { priceUsd: 10, priceToman: 2980000, callForPrice: false };
  assert.equal(formatPartPrimaryPrice(pricedPart, 'USD', 'en'), '$10.00');
  assert.ok(formatPartSecondaryReference(pricedPart, 'USD', 'en').includes('2,980,000 IRT'));
  assert.ok(formatPartSecondaryReference(pricedPart, 'USD', 'en').includes('₺380.00'));

  const rateSummary = formatLiveRateSummary(DEFAULT_CURRENCY_RATES, 'en');
  assert.ok(rateSummary.includes('1 USD = 298,000 IRT'));
  assert.ok(rateSummary.includes('1 USD = 38.00 TRY'));
});

test('calculateTriCurrencyTotals applies standard shipping, express shipping, and free threshold accurately across live rates', () => {
  const rates = sanitizeCurrencyRates({
    baseCurrency: 'IRT',
    usdToIrt: 298000,
    usdToTry: 38,
  });

  // 1 part at 2,980,000 IRT ($10.00) * 2 = $20.00 (< $150 threshold -> $12 standard shipping)
  const belowThreshold = calculateTriCurrencyTotals(
    [{ part: { priceUsd: 10, priceToman: 2980000 }, quantity: 2 }],
    'standard',
    rates
  );
  assert.equal(belowThreshold.itemCount, 2);
  assert.equal(belowThreshold.subtotalUsd, 20);
  assert.equal(belowThreshold.shippingUsd, 12);
  assert.equal(belowThreshold.totalUsd, 32);
  assert.equal(belowThreshold.subtotalIrt, 5960000);
  assert.equal(belowThreshold.shippingIrt, 3576000);
  assert.equal(belowThreshold.totalIrt, 9536000);
  assert.equal(belowThreshold.totalIrr, 95360000);
  assert.equal(belowThreshold.subtotalTry, 760);
  assert.equal(belowThreshold.shippingTry, 456);
  assert.equal(belowThreshold.totalTry, 1216);
  assert.equal(belowThreshold.remainingForFreeShippingUsd, 130);

  // Free shipping when subtotal >= $150 (e.g., 59,600,000 IRT = $200)
  const freeShipping = calculateTriCurrencyTotals(
    [{ part: { priceUsd: 200, priceToman: 59600000 }, quantity: 1 }],
    'standard',
    rates
  );
  assert.equal(freeShipping.shippingUsd, 0);
  assert.equal(freeShipping.shippingIrt, 0);
  assert.equal(freeShipping.shippingIrr, 0);
  assert.equal(freeShipping.shippingTry, 0);
  assert.equal(freeShipping.totalIrt, 59600000);
  assert.equal(freeShipping.totalIrr, 596000000);
  assert.equal(freeShipping.remainingForFreeShippingUsd, 0);

  const expressOrder = calculateTriCurrencyTotals(
    [{ part: { priceUsd: 200, priceToman: 59600000 }, quantity: 1 }],
    'express',
    rates
  );
  assert.equal(expressOrder.shippingUsd, 18);
  assert.equal(expressOrder.shippingIrt, 5364000);
  assert.equal(expressOrder.shippingTry, 684);
  assert.equal(expressOrder.totalUsd, 218);
});
