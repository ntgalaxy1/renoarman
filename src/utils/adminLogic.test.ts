import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkPricingRule,
  buildCsvContent,
  computeAdminKpis,
  DEFAULT_VEHICLES,
  escapeCsvCell,
  normalizeAdminUsername,
  sanitizeCategorySlug,
  sanitizeVehicleSlug,
  validateAdminPasswordChange,
  validateAdminProfileUpdate,
  validateAdminUsername,
  validateTrackingCode,
} from './adminLogic';
import {
  detectStudioArchetype,
  resolveStudioFallbackPreset,
  resolveStudioVisualMeta,
  sanitizeStudioSlug,
  validateImageFileHeader,
} from './studioVisualGenerator';
import { CustomerOrder, PaymentRecord, SparePart } from '../types/store';

const sampleParts: SparePart[] = [
  {
    id: 'p1',
    oemCode: '8200568671',
    crossRefCodes: [],
    category: 'engine',
    compatibleModels: ['l90', 'sandero'],
    engineCodes: ['K4M'],
    name: { fa: 'تسمه تایم ال۹۰', tr: 'L90 Triger', en: 'L90 Timing Belt' },
    shortDesc: { fa: 'اصلی', tr: 'Orijinal', en: 'Genuine' },
    specs: [],
    priceUsd: 100,
    priceToman: 6500000,
    stockCount: 3,
    origin: { fa: 'فرانسه', tr: 'Fransa', en: 'France' },
    svgDiagramType: 'timing',
    isActive: true,
  },
  {
    id: 'p2',
    oemCode: '402063149R',
    crossRefCodes: [],
    category: 'brakes',
    compatibleModels: ['megane', 'duster'],
    engineCodes: ['K4M'],
    name: { fa: 'دیسک ترمز مگان', tr: 'Megane Fren Diski', en: 'Megane Brake Disc' },
    shortDesc: { fa: 'اصلی', tr: 'Orijinal', en: 'Genuine' },
    specs: [],
    priceUsd: 50,
    priceToman: 3250000,
    stockCount: 0,
    origin: { fa: 'فرانسه', tr: 'Fransa', en: 'France' },
    svgDiagramType: 'brakes',
    isActive: true,
  },
];

describe('adminLogic pure utilities', () => {
  it('sanitizes valid category slugs and rejects invalid or reserved ones', () => {
    assert.equal(sanitizeCategorySlug('  Sensors & Lighting  '), 'sensors-lighting');
    assert.equal(sanitizeCategorySlug('electrical_v2'), 'electrical_v2');
    assert.equal(sanitizeCategorySlug('all'), '');
    assert.equal(sanitizeCategorySlug('!!!'), '');
    assert.equal(sanitizeCategorySlug('a'), '');
  });

  it('sanitizes dynamic Renault vehicle slugs and exposes 12 default vehicles with unique WebP assets', () => {
    assert.equal(sanitizeVehicleSlug('  Renault Clio ۵  '), 'renault-clio-5');
    assert.equal(sanitizeVehicleSlug('arkana_e_tech'), 'arkana_e_tech');
    assert.equal(sanitizeVehicleSlug('all'), '');
    assert.equal(sanitizeVehicleSlug('$$$'), '');
    assert.equal(DEFAULT_VEHICLES.length, 12);
    assert.equal(new Set(DEFAULT_VEHICLES.map((v) => v.slug)).size, 12);
    assert.ok(DEFAULT_VEHICLES.every((v) => Boolean(v.imagePath && v.imagePath.endsWith('.webp'))));
  });

  it('resolves deterministic dark-studio visual slugs, archetypes, metadata, and fallback WebP presets', () => {
    assert.equal(sanitizeStudioSlug('  Renault Arkana ۵  '), 'renault-arkana-5');
    assert.equal(sanitizeStudioSlug('!!!', 'fallback-id'), 'fallback-id');

    assert.equal(detectStudioArchetype('vehicle', 'arkana-suv'), 'suv');
    assert.equal(detectStudioArchetype('vehicle', 'clio-5'), 'hatchback');
    assert.equal(detectStudioArchetype('vehicle', 'talisman'), 'sedan');
    assert.equal(detectStudioArchetype('category', 'brakes'), 'brakes');
    assert.equal(detectStudioArchetype('category', 'جلوبندی و تعلیق'), 'suspension');
    assert.equal(detectStudioArchetype('part', 'hvac radiator'), 'cooling');
    assert.equal(detectStudioArchetype('part', 'برق و سنسور'), 'electrical');

    const vehicleMeta = resolveStudioVisualMeta('vehicle', 'clio-5', 'Renault Clio 5', '2020–2026');
    assert.equal(vehicleMeta.width, 768);
    assert.equal(vehicleMeta.height, 512);
    assert.equal(vehicleMeta.archetype, 'hatchback');
    assert.equal(vehicleMeta.storageFolder, '/uploads/webp/vehicles');
    assert.equal(vehicleMeta.publicPath, '/uploads/webp/vehicles/vehicle_clio-5.webp');
    assert.equal(vehicleMeta.badgeText, 'RENOARMAN · RENAULT STUDIO');

    const categoryMeta = resolveStudioVisualMeta('category', 'exhaust', 'Exhaust System', 'OEM');
    assert.equal(categoryMeta.storageFolder, '/uploads/webp/categories');
    assert.equal(categoryMeta.publicPath, '/uploads/webp/categories/category_exhaust.webp');

    const brakePartMeta = resolveStudioVisualMeta(
      'part',
      '40206-3149R',
      'Front Brake Disc Rotor',
      'OEM 40206-3149R'
    );
    assert.equal(brakePartMeta.width, 640);
    assert.equal(brakePartMeta.height, 640);
    assert.equal(brakePartMeta.archetype, 'brakes');
    assert.equal(brakePartMeta.storageFolder, '/uploads/webp/parts');
    assert.equal(brakePartMeta.publicPath, '/uploads/webp/parts/part_40206-3149r.webp');
    assert.equal(brakePartMeta.badgeText, 'RENOARMAN · GENUINE PART');

    const fallbackPreset = resolveStudioFallbackPreset('category', 'electrical');
    assert.equal(fallbackPreset, '/assets/renault/cat_electrical.webp');
    assert.ok(resolveStudioFallbackPreset('vehicle', 'clio-5').endsWith('.webp'));
  });

  it('validates strict WebP, JPEG, and PNG magic bytes while rejecting non-image payloads', () => {
    const webpHeader = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
    const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const phpHeader = new Uint8Array(Array.from('<?php echo 1; ?>').map((c) => c.charCodeAt(0)));

    assert.equal(validateImageFileHeader(webpHeader), 'webp');
    assert.equal(validateImageFileHeader(jpegHeader), 'jpeg');
    assert.equal(validateImageFileHeader(pngHeader), 'png');
    assert.equal(validateImageFileHeader(phpHeader), null);
    assert.equal(validateImageFileHeader(new Uint8Array([0x00, 0x01])), null);
  });

  it('validates admin password change rules strictly', () => {
    assert.equal(
      validateAdminPasswordChange({ currentPassword: '', newPassword: 'NewPass123', confirmPassword: 'NewPass123' }, 'en').valid,
      false
    );
    assert.equal(
      validateAdminPasswordChange({ currentPassword: 'OldPass123', newPassword: 'short1', confirmPassword: 'short1' }, 'fa').valid,
      false
    );
    assert.equal(
      validateAdminPasswordChange({ currentPassword: 'OldPass123', newPassword: 'NewPass123', confirmPassword: 'Mismatch123' }, 'tr').valid,
      false
    );
    assert.equal(
      validateAdminPasswordChange({ currentPassword: 'SamePass123', newPassword: 'SamePass123', confirmPassword: 'SamePass123' }, 'en').valid,
      false
    );
    assert.equal(
      validateAdminPasswordChange({ currentPassword: 'OldPass123', newPassword: 'StrongPass456', confirmPassword: 'StrongPass456' }, 'fa').valid,
      true
    );
  });

  it('normalizes and validates admin usernames and profile updates strictly', () => {
    assert.equal(normalizeAdminUsername('  Naser_۱۲  '), 'naser_12');
    assert.equal(validateAdminUsername('admin', 'en').valid, true);
    assert.equal(validateAdminUsername('naser.tavakkoli_1', 'fa').valid, true);
    assert.equal(validateAdminUsername('ab', 'en').valid, false);
    assert.equal(validateAdminUsername('-invalid', 'tr').valid, false);
    assert.equal(validateAdminUsername('bad space', 'fa').valid, false);

    assert.equal(
      validateAdminProfileUpdate({ username: 'reno_admin', fullName: 'Naser Admin' }, 'en').valid,
      true
    );
    assert.equal(
      validateAdminProfileUpdate({ username: 'reno_admin', fullName: 'A' }, 'fa').valid,
      false
    );
    assert.equal(
      validateAdminProfileUpdate({ username: 'x', fullName: 'Naser Admin' }, 'tr').valid,
      false
    );
  });

  it('applies percentage, fixed Toman, and call-for-price bulk rules scoped by category/model', () => {
    const pctResult = applyBulkPricingRule(sampleParts, {
      category: 'engine',
      model: 'all',
      adjustmentType: 'percent',
      value: 10,
    });
    assert.equal(pctResult.affectedCount, 1);
    assert.equal(pctResult.updated[0].priceUsd, 110);
    assert.equal(pctResult.updated[0].priceToman, 7150000);
    assert.equal(pctResult.updated[1].priceUsd, 50); // untouched

    const fixedToman = applyBulkPricingRule(sampleParts, {
      category: 'all',
      model: 'duster',
      adjustmentType: 'fixed_toman',
      value: -500000,
    });
    assert.equal(fixedToman.affectedCount, 1);
    assert.equal(fixedToman.updated[1].priceToman, 2750000);
    assert.equal(fixedToman.updated[0].priceToman, 6500000);

    const fixedTry = applyBulkPricingRule(sampleParts, {
      category: 'engine',
      model: 'all',
      adjustmentType: 'fixed_try',
      value: 345,
      tryRate: 34.5,
      tomanRate: 65000,
    });
    assert.equal(fixedTry.affectedCount, 1);
    assert.equal(fixedTry.updated[0].priceTry, 3795);
    assert.equal(fixedTry.updated[0].priceUsd, 110);
    assert.equal(fixedTry.updated[0].priceToman, 7150000);

    const cfp = applyBulkPricingRule(sampleParts, {
      category: 'all',
      model: 'all',
      adjustmentType: 'call_for_price',
      value: 0,
      callForPrice: true,
    });
    assert.equal(cfp.affectedCount, 2);
    assert.equal(cfp.updated[0].callForPrice, true);
    assert.equal(cfp.updated[1].callForPrice, true);
  });

  it('computes accurate Admin KPI metrics', () => {
    const orders: CustomerOrder[] = [
      {
        orderId: 'RNP-1001',
        customerEmail: 'a@test.com',
        customerName: 'Ali Reza',
        customerMobile: '09120000000',
        deliveryAddress: 'Tehran, Valiasr St, No 10',
        items: [],
        subtotalUsd: 100,
        shippingUsd: 0,
        totalUsd: 100,
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      },
      {
        orderId: 'RNP-1002',
        customerEmail: 'b@test.com',
        customerName: 'Sara K',
        customerMobile: '09120000001',
        deliveryAddress: 'Tehran, Jordan St, No 22',
        items: [],
        subtotalUsd: 50,
        shippingUsd: 12,
        totalUsd: 62,
        createdAt: '2026-01-02T00:00:00Z',
        status: 'shipped',
      },
    ];
    const payments: PaymentRecord[] = [
      {
        id: 1,
        orderId: 1,
        orderNumber: 'RNP-1001',
        orderStatus: 'pending',
        referenceCode: 'PAY-1',
        trackingCode: 'TRK-1',
        amountToman: 6500000,
        amountUsd: 100,
        paymentMethod: 'card_to_card',
        payerName: 'Ali Reza',
        payerMobile: '09120000000',
        payerEmail: 'a@test.com',
        status: 'pending',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 2,
        orderId: 2,
        orderNumber: 'RNP-1002',
        orderStatus: 'shipped',
        referenceCode: 'PAY-2',
        trackingCode: 'TRK-2',
        amountToman: 4030000,
        amountUsd: 62,
        paymentMethod: 'online_gateway',
        payerName: 'Sara K',
        payerMobile: '09120000001',
        payerEmail: 'b@test.com',
        status: 'approved',
        createdAt: '2026-01-02T00:00:00Z',
      },
    ];

    const kpis = computeAdminKpis({
      usersCount: 14,
      parts: sampleParts,
      orders,
      payments,
    });
    assert.equal(kpis.totalUsers, 14);
    assert.equal(kpis.activeParts, 2);
    assert.equal(kpis.lowStockParts, 1);
    assert.equal(kpis.outOfStockParts, 1);
    assert.equal(kpis.pendingOrders, 1);
    assert.equal(kpis.verifiedRevenueToman, 4030000);
    assert.equal(kpis.verifiedRevenueUsd, 62);
    assert.equal(kpis.pendingPayments, 1);
  });

  it('escapes CSV cells safely including formula injection prevention and UTF-8 BOM', () => {
    assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
    assert.equal(escapeCsvCell('hello, "world"'), '"hello, ""world"""');
    const csv = buildCsvContent(['ID', 'Name'], [[1, 'رنوآرمان'], [2, '+SUM(A1)']]);
    assert.ok(csv.startsWith('\uFEFFID,Name\r\n'));
    assert.ok(csv.includes("2,'+SUM(A1)"));
  });

  it('normalizes localized digits in shipping tracking codes', () => {
    assert.equal(validateTrackingCode('  TPX-۱۲۳۴۵۶  '), 'TPX-123456');
  });
});
