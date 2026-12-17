import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  deleteSparePartById,
  filterSpareParts,
  getDirectionForLanguage,
  normalizeLocalizedDigits,
  resolveAppRoute,
  updatePartPricingAndStock,
  upsertSparePart,
  validateAdminOrderStatus,
  validateAdminPartInput,
  validateAdminSupplierStatus,
  validateAdminWebpImagePath,
  validateCheckoutInput,
  validateForgotPasswordInput,
  validateLoginInput,
  validateProfileUpdateInput,
  validateRegistrationInput,
  validateResetPasswordInput,
  validateSupplierApplicationInput,
} from './storeLogic';
import { getCombinedFontCssVars, matchDriveFontFiles } from './fontPairing';
import { PART_CATEGORIES, RENAULT_MODELS, RENAULT_SPARE_PARTS } from '../data/renaultParts';
import {
  API_CONFIG,
  apiService,
  getAdminAuthToken,
  getAuthToken,
  normalizeBackendOrder,
  normalizeBackendPart,
  normalizeBackendSupplier,
  normalizeBackendUser,
  setAdminAuthToken,
  setAuthToken,
} from '../services/apiService';

test('getDirectionForLanguage returns rtl for Persian and ltr for Turkish and English', () => {
  assert.equal(getDirectionForLanguage('fa'), 'rtl');
  assert.equal(getDirectionForLanguage('tr'), 'ltr');
  assert.equal(getDirectionForLanguage('en'), 'ltr');
});

test('resolveAppRoute separates /admin from public storefront routes', () => {
  assert.equal(resolveAppRoute('/'), 'storefront');
  assert.equal(resolveAppRoute('/catalog'), 'storefront');
  assert.equal(resolveAppRoute('/admin'), 'admin');
  assert.equal(resolveAppRoute('/admin/'), 'admin');
  assert.equal(resolveAppRoute('/admin/orders'), 'admin');
  assert.equal(resolveAppRoute('/', '#/admin'), 'admin');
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

test('Admin catalog CRUD helpers upsert, update pricing/stock, and delete spare parts', () => {
  const customPart = {
    ...RENAULT_SPARE_PARTS[0],
    id: 'ren-custom-test',
    oemCode: '999990001R',
  };
  const added = upsertSparePart(RENAULT_SPARE_PARTS, customPart);
  assert.equal(added.length, RENAULT_SPARE_PARTS.length + 1);
  assert.equal(added[0].id, 'ren-custom-test');

  const updated = updatePartPricingAndStock(added, 'ren-custom-test', {
    priceUsd: 88,
    priceToman: 4200000,
    stockCount: 15,
  });
  const target = updated.find((p) => p.id === 'ren-custom-test')!;
  assert.equal(target.priceUsd, 88);
  assert.equal(target.priceToman, 4200000);
  assert.equal(target.stockCount, 15);

  const deleted = deleteSparePartById(updated, 'ren-custom-test');
  assert.equal(deleted.length, RENAULT_SPARE_PARTS.length);
  assert.equal(deleted.some((p) => p.id === 'ren-custom-test'), false);
});

test('calculateCartTotals computes itemCount, subtotal, free shipping threshold, and total', () => {
  const smallCart = calculateCartTotals(
    [{ partId: 'ren-152089599r', quantity: 2 }], // 2 * $14 = $28 (< $150 -> $12 shipping)
    RENAULT_SPARE_PARTS
  );
  assert.equal(smallCart.itemCount, 2);
  assert.equal(smallCart.subtotalUsd, 28);
  assert.equal(smallCart.shippingUsd, 12);
  assert.equal(smallCart.totalUsd, 40);

  const freeShippingCart = calculateCartTotals(
    [{ partId: 'ren-302057505r', quantity: 1 }], // $495 (>= $150 -> $0 shipping)
    RENAULT_SPARE_PARTS
  );
  assert.equal(freeShippingCart.subtotalUsd, 495);
  assert.equal(freeShippingCart.shippingUsd, 0);
  assert.equal(freeShippingCart.totalUsd, 495);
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
    {
      deliveryAddress: regRes.user!.fullAddress,
      contactMobile: regRes.user!.mobileNumber,
      deliveryMethod: 'standard',
      paymentMethod: 'online',
      currencyCode: 'TRY',
    },
    [{ partId: 'ren-402060010R'.toLowerCase(), quantity: 1 }],
    'tr'
  );
  assert.equal(orderRes.ok, true);
  assert.ok(orderRes.order?.orderId.startsWith('RNP-'));
  assert.equal(orderRes.order?.currencyCode, 'TRY');
  assert.ok((orderRes.order?.totalIrt ?? 0) > 0);
  assert.equal(orderRes.order?.totalIrr, (orderRes.order?.totalIrt ?? 0) * 10);
  assert.ok((orderRes.order?.totalTry ?? 0) > 0);

  setAuthToken(null);
  assert.equal(getAuthToken(), null);
});

test('validateSupplierApplicationInput and apiService.applySupplier validate and submit supplier onboarding requests', async () => {
  const invalidSupplier = validateSupplierApplicationInput(
    {
      companyName: 'A',
      contactPerson: 'B',
      mobileNumber: '123',
      email: 'bad-email',
      city: '',
      partCategories: [],
    },
    'fa'
  );
  assert.equal(invalidSupplier.valid, false);
  assert.ok(invalidSupplier.errors.companyName);
  assert.ok(invalidSupplier.errors.contactPerson);
  assert.ok(invalidSupplier.errors.mobileNumber);
  assert.ok(invalidSupplier.errors.email);
  assert.ok(invalidSupplier.errors.city);
  assert.ok(invalidSupplier.errors.partCategories);

  const applyRes = await apiService.applySupplier(
    {
      companyName: 'بازرگانی قطعات اصلی رنو تهران',
      contactPerson: 'محمد رضایی',
      mobileNumber: '09123456789',
      email: 'supplier@renoarman.com',
      city: 'تهران',
      partCategories: ['engine', 'brakes'],
      notes: 'واردکننده مستقیم قطعات اصلی رنو از فرانسه و ترکیه',
    },
    'fa'
  );
  assert.equal(applyRes.ok, true);
  assert.ok(applyRes.referenceCode?.startsWith('SUP-'));
});

test('matchDriveFontFiles and getCombinedFontCssVars locate vazir/IRANSans and configure Yekan Bakh + Vazirmatn + Inter', () => {
  const matched = matchDriveFontFiles([
    { id: '1', name: 'notes.pdf', mimeType: 'application/pdf' },
    { id: '2', name: 'Vazir-Thin.ttf' },
    { id: '3', name: 'vazir.ttf' },
    { id: '4', name: 'IRANSans-Light.woff2' },
    { id: '5', name: 'IRANSans.ttf' },
  ]);

  assert.equal(matched.fontCandidates.length, 4);
  assert.equal(matched.vazirFile?.id, '3');
  assert.equal(matched.iranSansFile?.id, '5');

  const renoarmanDefault = getCombinedFontCssVars('vazirmatn-montserrat', 'montserrat', 'fa');
  assert.ok(renoarmanDefault.headingFont.includes('Vazirmatn'));
  assert.ok(renoarmanDefault.bodyFont.includes('Montserrat'));

  const renoarmanLatin = getCombinedFontCssVars('vazirmatn-montserrat', 'montserrat', 'en');
  assert.ok(renoarmanLatin.headingFont.startsWith("'Montserrat'"));

  const persianStandard = getCombinedFontCssVars('yekanbakh-vazirmatn', 'inter', 'fa');
  assert.ok(persianStandard.headingFont.includes('Yekan Bakh'));
  assert.ok(persianStandard.bodyFont.includes('Vazirmatn'));

  const turkishLatin = getCombinedFontCssVars('yekanbakh-vazirmatn', 'inter', 'tr');
  assert.ok(turkishLatin.headingFont.startsWith("'Inter'"));
  assert.ok(turkishLatin.bodyFont.startsWith("'Inter'"));

  const defaultPairing = getCombinedFontCssVars('iransans-headings-vazir-body');
  assert.ok(defaultPairing.headingFont.includes('DriveIRANSans'));
  assert.ok(defaultPairing.bodyFont.includes('DriveVazir'));

  const invertedPairing = getCombinedFontCssVars('vazir-headings-iransans-body');
  assert.ok(invertedPairing.headingFont.startsWith("'DriveVazir'"));
  assert.ok(invertedPairing.bodyFont.startsWith("'DriveIRANSans'"));
});

test('normalizeLocalizedDigits and new auth, reset, and checkout validators enforce strict client-side rules', () => {
  assert.equal(normalizeLocalizedDigits('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789');

  assert.equal(validateLoginInput('bad-email', 'Pass1234', 'fa').valid, false);
  assert.equal(validateLoginInput('user@example.com', '', 'tr').valid, false);
  assert.equal(validateLoginInput('user@example.com', 'Renault2026', 'en').valid, true);

  assert.equal(validateForgotPasswordInput('invalid', 'en').valid, false);
  assert.equal(validateForgotPasswordInput('user@example.com', 'fa').valid, true);

  assert.equal(validateResetPasswordInput('user@example.com', '123', 'NewPass2026', 'en').valid, false);
  assert.equal(validateResetPasswordInput('user@example.com', 'abcdef123456', 'weak', 'fa').valid, false);
  assert.equal(
    validateResetPasswordInput('user@example.com', 'abcdef123456', 'NewPass2026', 'tr').valid,
    true
  );

  const badCheckout = validateCheckoutInput(
    {
      deliveryAddress: 'Short',
      contactMobile: '123',
      deliveryMethod: 'express',
      paymentMethod: 'online',
    },
    0,
    'fa'
  );
  assert.equal(badCheckout.valid, false);
  assert.ok(badCheckout.errors.cart);
  assert.ok(badCheckout.errors.deliveryAddress);
  assert.ok(badCheckout.errors.contactMobile);

  const goodCheckout = validateCheckoutInput(
    {
      deliveryAddress: 'تهران، سعادت‌آباد، بلوار دریا، پلاک ۲۴ واحد ۵',
      contactMobile: '۰۹۱۲۳۴۵۶۷۸۹',
      deliveryMethod: 'express',
      paymentMethod: 'bank_transfer',
    },
    2,
    'fa'
  );
  assert.equal(goodCheckout.valid, true);

  const expressCart = calculateCartTotals(
    [{ partId: 'ren-402060010r', quantity: 2 }],
    RENAULT_SPARE_PARTS,
    'express'
  );
  assert.equal(expressCart.subtotalUsd, 176);
  assert.equal(expressCart.shippingUsd, 18);
  assert.equal(expressCart.totalUsd, 194);
});

test('normalizeBackendUser and normalizeBackendOrder map snake_case PHP payloads cleanly without exposing secrets', () => {
  const user = normalizeBackendUser({
    id: 42,
    full_name: 'سارا محمدی',
    mobile: '09124445566',
    full_address: 'تهران، ونک، خیابان ملاصدرا، پلاک ۱۲، واحد ۳',
    email: 'Sara.Mohammadi@Example.com',
    created_at: '2026-12-13T10:00:00Z',
  });
  assert.equal(user.id, '42');
  assert.equal(user.fullName, 'سارا محمدی');
  assert.equal(user.mobileNumber, '09124445566');
  assert.equal(user.email, 'sara.mohammadi@example.com');
  assert.equal(user.password, undefined);

  const order = normalizeBackendOrder({
    order_id: 109,
    order_number: 'RNP-551234',
    status: 'confirmed',
    customer_email: 'sara.mohammadi@example.com',
    customer_name: 'سارا محمدی',
    customer_mobile: '09124445566',
    delivery_address: 'تهران، ونک، خیابان ملاصدرا، پلاک ۱۲، واحد ۳',
    delivery_method: 'express',
    payment_method: 'online',
    subtotal: 164,
    shipping: 18,
    total_amount: 182,
    items: [
      {
        part_id: 'ren-402060010r',
        oem_code: '402060010R',
        title: { fa: 'دیسک ترمز ال ۹۰', tr: 'Fren Diski', en: 'Front Brake Rotor' },
        unit_price: 164,
        quantity: 1,
      },
    ],
    created_at: '2026-12-13T10:05:00Z',
  });

  assert.equal(order.orderDbId, 109);
  assert.equal(order.orderId, 'RNP-551234');
  assert.equal(order.deliveryMethod, 'express');
  assert.equal(order.paymentMethod, 'online');
  assert.equal(order.totalUsd, 182);
  assert.equal(order.items[0].oemCode, '402060010R');
});

test('validateAdminPartInput, status allowlists, and WebP path validator enforce strict rules', () => {
  const invalidPart = validateAdminPartInput(
    {
      nameFa: 'ا',
      nameTr: '',
      nameEn: 'x',
      oemCode: '!',
      category: 'bad cat!',
      compatibleModels: ['bad model!', 'all'],
      priceUsd: -10,
      stockCount: -2.5,
      imageUrl: 'javascript:alert(1)',
    },
    'en'
  );
  assert.equal(invalidPart.valid, false);
  assert.ok(invalidPart.errors.nameFa);
  assert.ok(invalidPart.errors.nameTr);
  assert.ok(invalidPart.errors.nameEn);
  assert.ok(invalidPart.errors.oemCode);
  assert.ok(invalidPart.errors.category);
  assert.ok(invalidPart.errors.compatibleModels);
  assert.ok(invalidPart.errors.priceUsd);
  assert.ok(invalidPart.errors.stockCount);
  assert.ok(invalidPart.errors.imageUrl);

  assert.equal(validateAdminWebpImagePath('/assets/renault/prod_l90_disc.webp'), true);
  assert.equal(validateAdminWebpImagePath('/assets/../etc/passwd.webp'), false);
  assert.equal(validateAdminWebpImagePath('https://cdn.renoarman.com/parts/clutch.webp'), true);
  assert.equal(validateAdminWebpImagePath('http://insecure.example/part.webp'), false);

  const validPart = validateAdminPartInput(
    {
      nameFa: 'لنت ترمز جلو رنو تالیسمان',
      nameTr: 'Renault Talisman Ön Fren Balatası',
      nameEn: 'Renault Talisman Front Brake Pad Set',
      oemCode: '41060-8481R',
      category: 'brakes',
      compatibleModels: ['talisman', 'koleos', 'clio-5'],
      priceUsd: 78.5,
      priceToman: 3100000,
      stockCount: 14,
      imageUrl: '/assets/renault/prod_l90_disc.webp',
    },
    'fa'
  );
  assert.equal(validPart.valid, true);
  assert.deepEqual(validPart.errors, {});

  assert.equal(validateAdminOrderStatus('processing'), true);
  assert.equal(validateAdminOrderStatus('delivered'), true);
  assert.equal(validateAdminOrderStatus('cancelled'), true);
  assert.equal(validateAdminOrderStatus('hacked_status'), false);

  assert.equal(validateAdminSupplierStatus('rejected'), true);
  assert.equal(validateAdminSupplierStatus('invalid'), false);
});

test('Admin backend normalizers and apiService admin CRUD/orders/suppliers flows work end-to-end', async () => {
  const normalizedPart = normalizeBackendPart(
    {
      id: 17,
      slug: 'ren-410608481r',
      oem_code: '410608481R',
      category: 'brakes',
      renault_model: 'talisman,koleos',
      name_fa: 'لنت ترمز تالیسمان',
      name_tr: 'Talisman Fren Balatası',
      name_en: 'Talisman Front Brake Pads',
      desc_fa: 'لنت اصلی فرانسه',
      desc_tr: 'Orijinal Fransa',
      desc_en: 'Genuine French OEM',
      price: 82.5,
      stock_qty: 11,
      image_webp: '/assets/renault/prod_l90_disc.webp',
      is_active: 1,
    },
    'fa'
  );
  assert.equal(normalizedPart.dbId, 17);
  assert.equal(normalizedPart.id, 'ren-410608481r');
  assert.equal(normalizedPart.stockCount, 11);
  assert.equal(normalizedPart.priceUsd, 82.5);
  assert.deepEqual(normalizedPart.compatibleModels, ['talisman', 'koleos']);

  const normalizedSupplier = normalizeBackendSupplier({
    id: 9,
    reference_code: 'SUP-998877',
    company_name: 'تامین قطعات رنو آرس',
    contact_person: 'رضا نوری',
    mobile: '09120001122',
    email: 'sales@ares-renault.com',
    city: 'تهران',
    part_categories: ['engine', 'filters'],
    notes: 'تامین عمده قطعات اصلی',
    status: 'reviewed',
    created_at: '2026-12-14T01:00:00Z',
  });
  assert.equal(normalizedSupplier.dbId, 9);
  assert.equal(normalizedSupplier.referenceCode, 'SUP-998877');
  assert.equal(normalizedSupplier.status, 'reviewed');

  const deliveredOrder = normalizeBackendOrder({
    order_id: 205,
    order_number: 'RNP-778899',
    status: 'delivered',
    customer_email: 'buyer@example.com',
    customer_name: 'علی رضایی',
    customer_mobile: '09121234567',
    delivery_address: 'تهران، خیابان ولیعصر، پلاک ۴۵',
    subtotal: 120,
    shipping: 12,
    total_amount: 132,
    items: [],
  });
  assert.equal(deliveredOrder.status, 'delivered');

  const adminLoginRes = await apiService.adminLogin({ email: 'admin@renoarman.com' }, 'en');
  assert.equal(adminLoginRes.ok, true);
  assert.ok(getAdminAuthToken());

  const createRes = await apiService.adminCreatePart(
    {
      ...RENAULT_SPARE_PARTS[0],
      id: 'ren-test-999111r',
      oemCode: 'TEST999111R',
      name: {
        fa: 'واشر سرسیلندر رنو داستر',
        tr: 'Renault Duster Silindir Kapak Contası',
        en: 'Renault Duster Cylinder Head Gasket',
      },
      compatibleModels: ['duster', 'captur'],
      priceUsd: 64.5,
      stockCount: 8,
    },
    'en'
  );
  assert.equal(createRes.ok, true);
  assert.equal(createRes.part?.oemCode, 'TEST999111R');

  const patchRes = await apiService.adminPatchPartPricingAndStock(
    createRes.part!,
    { priceUsd: 69.0, stockCount: 12 },
    'en'
  );
  assert.equal(patchRes.ok, true);
  assert.equal(patchRes.part?.priceUsd, 69.0);
  assert.equal(patchRes.part?.stockCount, 12);

  const deleteRes = await apiService.adminDeletePart(createRes.part!, 'en');
  assert.equal(deleteRes.ok, true);

  const ordersRes = await apiService.adminListOrders({ page: 1, limit: 10, status: 'all' }, 'fa');
  assert.equal(ordersRes.ok, true);
  assert.ok(ordersRes.orders.length >= 1);

  const statusUpdateRes = await apiService.adminUpdateOrderStatus(
    ordersRes.orders[0],
    'delivered',
    'en'
  );
  assert.equal(statusUpdateRes.ok, true);
  assert.equal(statusUpdateRes.status, 'delivered');

  const suppliersRes = await apiService.adminListSuppliers({ page: 1, limit: 10 }, 'fa');
  assert.equal(suppliersRes.ok, true);
  assert.ok(suppliersRes.suppliers.length >= 1);

  setAdminAuthToken(null);
  assert.equal(getAdminAuthToken(), null);
});

test('Catalog data has zero duplicate models, categories, parts, OEM codes, or WebP assets', () => {
  const twelveModels = RENAULT_MODELS.filter((m) => m.id !== 'all');
  assert.equal(twelveModels.length, 12);
  assert.equal(new Set(twelveModels.map((m) => m.id)).size, 12);
  assert.equal(new Set(twelveModels.map((m) => m.imageUrl)).size, 12);
  assert.ok(twelveModels.every((m) => m.imageUrl.endsWith('.webp')));

  assert.equal(PART_CATEGORIES.length, 8);
  assert.equal(new Set(PART_CATEGORIES.map((c) => c.id)).size, 8);
  const categoryIcons = PART_CATEGORIES.filter((c) => c.id !== 'all').map((c) => c.iconUrl);
  assert.equal(categoryIcons.length, 7);
  assert.equal(new Set(categoryIcons).size, 7);
  assert.ok(categoryIcons.every((url) => typeof url === 'string' && url.endsWith('.webp')));

  assert.equal(new Set(RENAULT_SPARE_PARTS.map((p) => p.id)).size, RENAULT_SPARE_PARTS.length);
  assert.equal(new Set(RENAULT_SPARE_PARTS.map((p) => p.oemCode)).size, RENAULT_SPARE_PARTS.length);
  assert.equal(
    new Set(RENAULT_SPARE_PARTS.map((p) => p.imageUrl)).size,
    RENAULT_SPARE_PARTS.length
  );
  assert.ok(RENAULT_SPARE_PARTS.every((p) => typeof p.imageUrl === 'string' && p.imageUrl.endsWith('.webp')));
});


