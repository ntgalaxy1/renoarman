import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  filterSpareParts,
  getDirectionForLanguage,
  validateProfileUpdateInput,
  validateRegistrationInput,
} from './storeLogic';
import { RENAULT_SPARE_PARTS } from '../data/renaultParts';
import { API_CONFIG, apiService, getAuthToken, setAuthToken } from '../services/apiService';

test('getDirectionForLanguage returns rtl for Persian and ltr for Turkish and English', () => {
  assert.equal(getDirectionForLanguage('fa'), 'rtl');
  assert.equal(getDirectionForLanguage('tr'), 'ltr');
  assert.equal(getDirectionForLanguage('en'), 'ltr');
});

test('validateRegistrationInput enforces all 5 mandatory customer fields', () => {
  const invalidResult = validateRegistrationInput(
    {
      fullName: 'Ali',
      mobileNumber: '12345',
      fullAddress: 'Short addr',
      email: 'not-an-email',
      password: 'weak',
    },
    'en'
  );
  assert.equal(invalidResult.valid, false);
  assert.ok(invalidResult.errors.fullName);
  assert.ok(invalidResult.errors.mobileNumber);
  assert.ok(invalidResult.errors.fullAddress);
  assert.ok(invalidResult.errors.email);
  assert.ok(invalidResult.errors.password);

  const validResult = validateRegistrationInput(
    {
      fullName: 'Darius Rostami',
      mobileNumber: '+98 912 345 6789',
      fullAddress: 'Unit 4, No. 18 Azadi Avenue, District 2, Tehran 1456789123',
      email: 'darius.rostami@example.com',
      password: 'RenaultParts2026',
    },
    'fa'
  );
  assert.equal(validResult.valid, true);
  assert.deepEqual(validResult.errors, {});
});

test('validateProfileUpdateInput validates fullName, mobileNumber, and fullAddress', () => {
  const res = validateProfileUpdateInput(
    {
      fullName: 'Kerem Demir',
      mobileNumber: '+90 532 987 6543',
      fullAddress: 'Atatürk Oto Sanayi Sitesi 2. Kısım No: 42 Maslak, Sarıyer / İstanbul',
    },
    'tr'
  );
  assert.equal(res.valid, true);
});

test('filterSpareParts filters by Renault model, category, and OEM or multilingual query', () => {
  const byOem = filterSpareParts(RENAULT_SPARE_PARTS, {
    query: '130C17529R',
    model: 'all',
    category: 'all',
  });
  assert.equal(byOem.length, 1);
  assert.equal(byOem[0].id, 'ren-130c17529r');

  const byPersianKeyword = filterSpareParts(RENAULT_SPARE_PARTS, {
    query: 'تسمه تایم',
    model: 'megane',
    category: 'engine',
  });
  assert.equal(byPersianKeyword.length, 1);

  const byTurkishKeyword = filterSpareParts(RENAULT_SPARE_PARTS, {
    query: 'Amortisör',
    model: 'duster',
    category: 'suspension',
  });
  assert.equal(byTurkishKeyword.length, 1);
  assert.equal(byTurkishKeyword[0].oemCode, '543020058R');

  const byStepway = filterSpareParts(RENAULT_SPARE_PARTS, {
    query: '',
    model: 'stepway',
    category: 'all',
  });
  assert.ok(byStepway.length >= 4);

  const byKoleos = filterSpareParts(RENAULT_SPARE_PARTS, {
    query: '',
    model: 'koleos',
    category: 'all',
  });
  assert.ok(byKoleos.length >= 4);
});

test('calculateCartTotals computes itemCount, subtotal, free shipping threshold, and total', () => {
  const smallCart = calculateCartTotals(
    [{ partId: 'ren-152089599r', quantity: 2 }], // 2 * $46 = $92 (< $150 -> $12 shipping)
    RENAULT_SPARE_PARTS
  );
  assert.equal(smallCart.itemCount, 2);
  assert.equal(smallCart.subtotalUsd, 92);
  assert.equal(smallCart.shippingUsd, 12);
  assert.equal(smallCart.totalUsd, 104);

  const freeShippingCart = calculateCartTotals(
    [{ partId: 'ren-402060010r', quantity: 1 }], // $164 (>= $150 -> $0 shipping)
    RENAULT_SPARE_PARTS
  );
  assert.equal(freeShippingCart.subtotalUsd, 164);
  assert.equal(freeShippingCart.shippingUsd, 0);
  assert.equal(freeShippingCart.totalUsd, 164);
});

test('apiService contract supports registration, token memory storage, parts listing, and order creation', async () => {
  assert.equal(API_CONFIG.SEARCH_DEBOUNCE_MS, 300);

  const parts = await apiService.listParts(
    { query: '402060010R', model: 'all', category: 'brakes' },
    'en'
  );
  assert.equal(parts.length, 1);
  assert.equal(parts[0].oemCode, '402060010R');

  const regRes = await apiService.register(
    {
      fullName: 'Ahmet Yilmaz',
      mobileNumber: '+90 532 111 2233',
      fullAddress: 'Maslak Mah. Atatürk Oto Sanayi Sitesi 2. Kısım No: 42 Sarıyer / İstanbul',
      email: 'ahmet.yilmaz@example.com',
      password: 'RenaultMais2026',
    },
    'tr'
  );
  assert.equal(regRes.ok, true);
  assert.ok(getAuthToken());

  const orderRes = await apiService.createOrder(
    regRes.user!,
    regRes.user!.fullAddress,
    [{ partId: 'ren-402060010R'.toLowerCase(), quantity: 1 }],
    'tr'
  );
  assert.equal(orderRes.ok, true);
  assert.ok(orderRes.order?.orderId.startsWith('RNP-'));

  setAuthToken(null);
  assert.equal(getAuthToken(), null);
});
