import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkPricingRule,
  buildCsvContent,
  computeAdminKpis,
  escapeCsvCell,
  sanitizeCategorySlug,
  validateAdminPasswordChange,
  validateTrackingCode,
} from './adminLogic';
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
