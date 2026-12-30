import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuote, amountFor, labelFor, shopMessage, bookingDays, closed, dayKey, dayText, slotsFor, normalizePhone } from '../src/lib/booking.js';
import { packages, otherServices, money, splitPrice } from '../src/data/prices.js';
import { findSize } from '../src/data/vehicles.js';
const quote = (service, size = 2, addons = {}) => buildQuote({ service, size, addons });

test('all 20 published package and size combinations split evenly without losing cents', () => {
  const rates = [
    [85, 95, 105, 115], [145, 165, 185, 199], [215, 235, 255, 285],
    [349, 375, 395, 420], [525, 570, 610, 645],
  ];
  assert.equal(packages.length, rates.length);
  packages.forEach((pkg, i) => rates[i].forEach((expected, size) => {
    const q = quote(pkg.id, size);
    assert.equal(q.total, expected);
    assert.equal(q.deposit, expected / 2);
    assert.equal(q.balance, expected / 2);
    assert.equal(q.call, false);
    assert.equal(q.from, false);
    assert.equal(amountFor(q), money(expected));
    assert.equal(labelFor(q), 'Total');
  }));
  assert.deepEqual(splitPrice(395), { deposit: 197.5, balance: 197.5 });
  assert.equal(money(quote('platinum', 1).deposit), '$187.50');
  assert.equal(money(quote('platinum', 2).deposit), '$197.50');
  assert.equal(money(1600), '$1,600');
  assert.deepEqual(splitPrice(2.03), { deposit: 1.02, balance: 1.01 });
});

test('fixed quantities, already-included items, and starting amounts', () => {
  const q = quote('platinum', 2, { shampoo: 3, headlight: 2, bed: 1 });
  assert.equal(q.total, 525);
  assert.equal(q.deposit, 262.5);
  assert.equal(q.lines.length, 3);
  assert.doesNotMatch(shopMessage(q), /shampoo/i);
  assert.equal(quote('platinum-plus', 2, { engine: 1, shampoo: 2, odor: 1 }).total, 610);
  assert.equal(quote('int-deluxe', 2, { extract: 1, shampoo: 1, odor: 1 }).total, 275);
  assert.equal(quote('special', 0, { pet: 1 }).from, true);
  for (const service of otherServices.filter((s) => !s.call)) {
    const item = quote(service.id);
    assert.equal(item.total, service.from);
    assert.equal(item.deposit, service.from / 2);
    assert.equal(item.from, true);
    assert.equal(labelFor(item), 'Starting at');
    assert.match(shopMessage(item), /Starting at/);
  }
});

test('a specialty or unpriced extra requires a quote, never a deposit or confirmation', () => {
  const base = quote('specialty');
  assert.equal(amountFor(base), 'By text');
  assert.equal(base.total, 0);
  const mixed = quote('platinum', 2, { decal: 1 });
  assert.equal(labelFor(mixed), 'Priced items');
  assert.match(shopMessage(mixed), /Platinum Detail \(Large\) · \$395\nDecal removal · needs a price/);
  assert.doesNotMatch(shopMessage(mixed), /add ons|deposit paid|booked/i);
  for (const q of [base, mixed, quote('specialty', 2, { pet: 1, headlight: 2 })]) {
    assert.equal(q.call, true);
    assert.equal(q.deposit, 0);
    assert.equal(q.balance, 0);
    assert.match(shopMessage(q), /No deposit or appointment yet/);
  }
});

test('crossover, truck and extended vehicle sizes', () => {
  for (const [model, size] of [['Corvette', 0], ['2025 Toyota RAV4', 1], ['2019 Chevy Tahoe', 2],
    ['Ford F-150', 2], ['2024 GMC Sierra 2500HD', 3], ['Yukon XL', 3], ['Suburban', 3]]) {
    assert.equal(findSize(model)?.size, size, model);
  }
  assert.ok(!findSize('Chevrolet'));
});

test('all visitors see the Maryland day across midnight, year end and daylight saving changes', () => {
  for (const [time, expected] of [
    ['2026-12-30T03:00:00Z', '2026-12-30'], ['2027-01-01T05:01:00Z', '2027-01-02'],
    ['2027-03-14T04:59:00Z', '2027-03-14'], ['2027-03-14T05:01:00Z', '2027-03-15'],
    ['2027-07-12T04:01:00Z', '2027-07-13'], ['2027-11-07T05:59:00Z', '2027-11-08'],
  ]) {
    const days = bookingDays(new Date(time));
    assert.equal(dayKey(days[0]), expected);
    assert.equal(days.length, 14);
    assert.equal(new Set(days.map(dayKey)).size, 14);
    assert.equal(days.filter(closed).length, 2);
    days.forEach((day) => {
      const key = dayKey(day);
      const off = dayText(key, { weekday: 'long' }) === 'Sunday';
      assert.equal(closed(key), off);
      assert.equal(slotsFor(key, 'platinum').length, off ? 0 : 3);
      for (const service of ['coat-3', 'coat-6', 'coat-life', 'platinum-plus']) {
        const slots = slotsFor(key, service);
        assert.equal(slots.length, off ? 0 : 1);
        if (!off) assert.equal(slots[0].t, '8:00 AM');
      }
    });
  }
});

test('phone validation accepts a US prefix and rejects extra digits or text', () => {
  for (const number of ['(301) 555-0100', '+1 301 555 0100', '3015550100']) assert.equal(normalizePhone(number), '(301) 555-0100');
  for (const bad of ['', '555', '301555010000', 'abc3015550100', '23015550100']) assert.equal(normalizePhone(bad), '');
});
