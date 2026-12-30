// Pure quote and availability rules. Preview availability is synthetic and
// never writes to a calendar. The same quote feeds every view of an order.
import { sizes, packages, otherServices, addons, money, splitPrice } from '../data/prices.js';
import { shop } from '../data/shop.js';

export function buildQuote({ service, size, addons: selected }) {
  const lines = [];
  const pkg = packages.find((p) => p.id === service);
  const item = pkg || otherServices.find((o) => o.id === service);
  let cents = 0;
  let from = false;
  let call = false;
  function add(label, amount, starting = false) {
    if (amount == null) {
      lines.push([label, 'By text']);
      call = true;
      return;
    }
    cents += Math.round(amount * 100);
    from ||= starting;
    lines.push([label, (starting ? 'From ' : '') + money(amount)]);
  }
  if (pkg) add(pkg.name + ' (' + sizes[size].name + ')', pkg.prices[size]);
  else if (item.call) add(item.name, null);
  else add(item.name, item.from, true);

  for (const extra of addons) {
    const count = selected[extra.id];
    if (!count || extra.included?.includes(service)) continue;
    const units = extra.qty?.includes(count) ? count : 1;
    const label = extra.name + (extra.qty ? ' × ' + units : '');
    add(label, extra.call ? null : extra.price * units, !!extra.from);
  }
  const total = cents / 100;
  // A request has no payable balance, even when part of the job is priced.
  const split = call ? { deposit: 0, balance: 0 } : splitPrice(total);
  return { lines, total, from, call, ...split, svcName: item.name, bySize: !!pkg };
}

export function labelFor(q) {
  if (!q.call) return q.from ? 'Starting at' : 'Total';
  return q.total ? 'Priced items' : 'Quote';
}
export function amountFor(q) {
  return q.call && !q.total ? 'By text' : money(q.total);
}

export function shopMessage(q) {
  if (q.call) {
    return q.lines.map(([name, price]) => name + ' · ' + (price === 'By text' ? 'needs a price' : price)).join('\n')
      + '\nNo deposit or appointment yet.';
  }
  const prefix = q.from ? 'Starting at ' : 'Total ';
  return q.lines.map(([name]) => name).join('\n+ ') + '\n' + prefix + money(q.total)
    + ' · ' + money(q.deposit) + ' deposit · ' + (q.from ? 'about ' : '') + money(q.balance) + ' at pickup';
}

export function normalizePhone(value) {
  let digits = value.trim().replace(/[\s().+-]/g, '');
  if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1);
  if (!/^\d{10}$/.test(digits)) return '';
  return '(' + digits.slice(0, 3) + ') ' + digits.slice(3, 6) + '-' + digits.slice(6);
}

// Use civil dates in Walkersville, independent of the visitor's time zone.
// Store each as noon UTC to avoid shifting days at DST boundaries.
export const dayKey = (date) => date.toISOString().slice(0, 10);
export const dayText = (date, options) => new Date(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
export function bookingDays(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: shop.schedule.timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  return Array.from({ length: shop.schedule.daysAhead }, (_, i) =>
    new Date(Date.UTC(year, month - 1, day + 1 + i, 12)));
}
export const closed = (date) => shop.closedDays.includes(new Date(date).getUTCDay());

function previewTaken(day, slot) {
  let seed = 7;
  for (const char of day + slot) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  return seed % 4 === 0;
}
export function slotsFor(day, service) {
  if (!day || closed(day)) return [];
  const { slots, fullDay } = shop.schedule;
  const options = fullDay.includes(service) ? slots.slice(0, 1) : slots;
  return options.map((t) => ({ t, booked: previewTaken(day, t) }));
}
