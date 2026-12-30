// Size switcher, quote builder, scheduling and the deposit checkout preview.
// Every price comes from src/data/prices.js, the same file the page is built from.
import { sizes, defaultSize, packages, otherServices, addons, depositRate, money } from '../data/prices.js';
import { shop } from '../data/shop.js';
import { buildQuote, labelFor, amountFor, shopMessage, bookingDays, dayKey, dayText, closed, slotsFor, normalizePhone } from '../lib/booking.js';
import { findSize, onlyMake } from '../data/vehicles.js';

const SIZES = sizes.map((s) => s.name);
const newQuote = () => ({ size: defaultSize, service: 'platinum', addons: {}, day: '', slot: '' });
const state = newQuote();
const pct = depositRate * 100 + '%';
const initialDays = bookingDays();
let stage = 0;
let pending = null;
const $ = (id) => document.getElementById(id);

// Package cards are built into the page; switching size only changes their prices.
// The numbers roll to the new price like a counter, and a reflection sweeps each card.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function roll(el, to) {
  const from = +el.textContent || to;
  cancelAnimationFrame(el._roll);
  if (calm || from === to) { el.textContent = to; return; }
  const box = el.parentNode, t0 = performance.now(), ms = 650;
  box.classList.add('rolling');
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (k < 1) el._roll = requestAnimationFrame(step); else box.classList.remove('rolling');
  };
  el._roll = requestAnimationFrame(step);
}
function updatePackageCards() {
  document.querySelectorAll('[data-pkg]').forEach((card, n) => {
    const prices = card.dataset.prices.split(',');
    roll(card.querySelector('[data-price]'), +prices[state.size]);
    card.querySelector('[data-per]').textContent = SIZES[state.size] + ' vehicle';
    if (calm) return;
    card.classList.remove('swept');
    clearTimeout(card._sweep);
    card._sweep = setTimeout(() => {
      void card.offsetWidth; card.classList.add('swept');
      card._sweep = setTimeout(() => card.classList.remove('swept'), 1000);
    }, n * 70);
  });
}

// Both vehicle searches and the booking details describe one car. A manually
// chosen size is allowed, but the suggestion must never misstate its price.
const finders = [...document.querySelectorAll('[data-finder]')];
function setSize(i) {
  state.size = i;
  document.querySelectorAll('.size').forEach((button) => {
    button.setAttribute('aria-pressed', String(+button.dataset.size === i));
  });
  document.querySelector('input[name=qsize][value="' + i + '"]').checked = true;
  updatePackageCards();
  renderServices();
  updateSuggestion();
  update();
}
function updateSuggestion() {
  const text = $('fCar').value.trim();
  const hit = findSize(text);
  let message = '';
  if (hit) message = (hit.size === state.size ? 'Suggested size · ' : 'Suggested ' + SIZES[hit.size] + ' · Using ') + SIZES[state.size];
  else if (text.length >= 3) message = onlyMake(text) ? 'Add the model, like Camry or Tahoe.' : 'Choose the closest size. Chad will confirm it with you.';
  for (const input of finders) {
    const output = input.parentElement.querySelector('.finder-out');
    output.classList.toggle('hit', !!hit);
    output.textContent = message;
  }
  const warning = $('sizeCheck');
  warning.hidden = !hit || hit.size === state.size || !buildQuote(state).bySize;
  warning.replaceChildren();
  if (!warning.hidden) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'linkish';
    button.textContent = 'Use ' + SIZES[hit.size];
    button.addEventListener('click', () => {
      setSize(hit.size);
      $('fCar').focus({ preventScroll: true });
    });
    warning.append('Your vehicle usually takes ' + SIZES[hit.size] + '. This quote uses ' + SIZES[state.size] + '. ', button);
  }
}
function updateCar(input) {
  for (const field of [...finders, $('fCar')]) if (field !== input) field.value = input.value;
  const hit = findSize(input.value);
  if (input !== $('fCar') && hit && hit.size !== state.size) setSize(hit.size);
  else updateSuggestion();
  sampleVisibility();
}
for (const input of [...finders, $('fCar')]) {
  input.maxLength = 90;
  input.addEventListener('input', () => updateCar(input));
}
document.querySelectorAll('.size').forEach((b) => b.addEventListener('click', () => setSize(+b.dataset.size)));
$('qSizes').addEventListener('change', (e) => setSize(+e.target.value));

function choice(id, name, sub) {
  return '<label class="choice"><input type="radio" name="qservice" value="' + id + '"' + (state.service === id ? ' checked' : '') + '><span><b>' + name + '</b><small>' + sub + '</small></span></label>';
}

function renderServices() {
  let html = '<div class="choices packages-list">' +
    packages.map((p) => choice(p.id, p.name.replace('The ', ''), money(p.prices[state.size]))).join('') + '</div>';
  const groups = {};
  for (const o of otherServices) (groups[o.group] ||= []).push(o);
  const expanded = $('qOthers')?.open || !packages.some((p) => p.id === state.service);
  html += '<details id="qOthers"' + (expanded ? ' open' : '') + '><summary>Coatings, interiors & other services</summary>';
  for (const group of Object.keys(groups)) {
    html += '<div class="group-name">' + group + '</div><div class="choices">' +
      groups[group].map((o) => choice(o.id, o.name, o.call ? 'By text' : 'From ' + money(o.from))).join('') + '</div>';
  }
  $('qServices').innerHTML = html + '</details>';
}
$('qServices').addEventListener('change', (e) => {
  state.service = e.target.value;
  if (buildQuote(state).bySize) $('qOthers').querySelector('summary').textContent = 'Coatings, interiors & other services';
  renderAddons();
  updateSuggestion();
  update();
});
$('qServices').addEventListener('toggle', (e) => {
  if (e.target.id !== 'qOthers') return;
  const q = buildQuote(state);
  e.target.querySelector('summary').textContent = e.target.open || q.bySize ?
    'Coatings, interiors & other services' : q.svcName + ' · Change';
}, true);

function renderAddons() {
  $('qAddons').innerHTML = addons.map((a) => {
    const incl = a.included && a.included.includes(state.service);
    if (incl) delete state.addons[a.id];
    const on = !!state.addons[a.id];
    const pr = incl ? 'Included' : a.call ? 'Priced by ' + shop.owner : (a.from ? 'from ' : '') + money(a.price) + (a.unit ? ' ' + a.unit : '');
    let qty = '';
    if (a.qty && !incl) {
      qty = '<select data-qty="' + a.id + '" aria-label="Quantity for ' + a.name + '">' + a.qty.map((q) =>
        '<option value="' + q + '"' + ((state.addons[a.id] || 1) === q ? ' selected' : '') + '>' + q + (a.qtyLabel ? ' ' + a.qtyLabel : '') + '</option>'
      ).join('') + '</select>';
    }
    return '<label class="addon' + (on ? ' on' : '') + (incl ? ' incl' : '') + '"><input type="checkbox" data-addon="' + a.id + '"' + (on ? ' checked' : '') + (incl ? ' disabled' : '') + '>' +
      '<span class="nm">' + a.name + '<small>' + pr + '</small></span>' + qty + '</label>';
  }).join('');
}
$('qAddons').addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.addon) {
    if (t.checked) {
      const sel = document.querySelector('[data-qty="' + t.dataset.addon + '"]');
      state.addons[t.dataset.addon] = sel ? +sel.value : 1;
    } else delete state.addons[t.dataset.addon];
    t.closest('.addon').classList.toggle('on', t.checked);
  } else if (t.dataset.qty) {
    state.addons[t.dataset.qty] = +t.value;
    document.querySelector('[data-addon="' + t.dataset.qty + '"]').checked = true;
    t.closest('.addon').classList.add('on');
  }
  update();
});

// Times are always local to the shop. All preview slots are generated here.
const fullDate = (day) => dayText(day, { weekday: 'long', month: 'long', day: 'numeric' });
function renderDays() {
  $('qDays').innerHTML = initialDays.map((d) => {
    const v = dayKey(d);
    const off = closed(d);
    const weekday = dayText(d, { weekday: 'short' });
    const month = dayText(d, { month: 'short' });
    return '<button type="button" role="radio" class="day" data-day="' + v + '" aria-label="' + fullDate(d) +
      (off ? ', closed' : '') + '" aria-checked="' + (state.day === v) + '"' + (off ? ' disabled' : '') +
      '><small>' + weekday + '</small><b>' + d.getUTCDate() + '</b><small>' + month + '</small></button>';
  }).join('');
  updateTabStops($('qDays'));
}
function renderSlots() {
  const list = slotsFor(state.day, state.service);
  if (!list.some(({ t, booked }) => !booked && t === state.slot)) state.slot = '';
  $('qSlots').innerHTML = list.map(({ t, booked }) =>
    '<button type="button" role="radio" class="slot" data-slot="' + t + '" aria-checked="' + (state.slot === t) + '"' +
    (booked ? ' disabled' : '') + '>' + t + (booked ? '<small>Taken</small>' : '') + '</button>').join('');
  updateTabStops($('qSlots'));
  $('slotNote').textContent = !state.day ? 'Choose a day to see drop-off times. Sundays are closed.' :
    list.every((s) => s.booked) ? 'This day is full. Please pick another.' :
    shop.schedule.fullDay.includes(state.service) ? 'This service takes a full day. Drop off first thing in the morning.' :
    buildQuote(state).call ? 'Pick a preferred time. Chad would confirm it after pricing the job.' :
    'Choose a drop-off time. Pickup time depends on your service.';
  updateTime();
}
function updateTime() {
  const el = $('sumTime');
  el.hidden = !state.day;
  el.textContent = state.day ? fullDate(state.day) + (state.slot ? ' · ' + state.slot + ' ET' : '') : '';
}
function updateTabStops(group) {
  const current = group.querySelector('[aria-checked=true]:enabled') || group.querySelector('button:enabled');
  group.querySelectorAll('button').forEach((b) => b.tabIndex = b === current ? 0 : -1);
}
for (const [id, field] of [['qDays', 'day'], ['qSlots', 'slot']]) {
  const group = $(id);
  group.addEventListener('click', (e) => {
    const selected = e.target.closest('button:enabled');
    if (!selected) return;
    clearStepError();
    state[field] = selected.dataset[field];
    group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === selected)));
    updateTabStops(group);
    if (field === 'day') { state.slot = ''; renderSlots(); }
    else updateTime();
    sampleVisibility();
  });
  group.addEventListener('keydown', (e) => {
    const inc = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!inc) return;
    e.preventDefault();
    const available = [...group.querySelectorAll('button:enabled')];
    const n = available.length;
    const next = available[(available.indexOf(e.target) + inc + n) % n];
    next.focus();
    next.click();
  });
}

// Photo previews are in-memory object URLs only.
const MAX_SHOTS = 4;
const shots = [];
const addPhoto = $('shots').querySelector('.shot-add');
addPhoto.addEventListener('click', () => $('fPhotos').click());
function renderShots() {
  $('shots').querySelectorAll('.shot').forEach((el) => el.remove());
  shots.forEach((url, i) => {
    const el = document.createElement('div');
    el.className = 'shot';
    el.innerHTML = '<img alt="Vehicle photo ' + (i + 1) + '"><button type="button" aria-label="Remove photo ' + (i + 1) + '">&times;</button>';
    el.querySelector('img').src = url;
    el.querySelector('button').addEventListener('click', () => {
      URL.revokeObjectURL(url);
      shots.splice(i, 1);
      renderShots();
      addPhoto.focus();
    });
    $('shots').insertBefore(el, addPhoto);
  });
  addPhoto.hidden = shots.length >= MAX_SHOTS;
  $('photoNote').textContent = (shots.length ? shots.length + ' of 4 selected. ' : '') + 'Photos stay on this device.';
  sampleVisibility();
}
$('fPhotos').addEventListener('change', (e) => {
  const files = Array.from(e.target.files);
  const accepted = files.filter((file) => file.type.startsWith('image/')).slice(0, MAX_SHOTS - shots.length);
  for (const file of accepted) shots.push(URL.createObjectURL(file));
  e.target.value = '';
  renderShots();
  if (files.length > accepted.length) $('photoNote').textContent += ' Select up to four image files.';
});

const linesHTML = (q) => q.lines.map(([name, price]) =>
  '<div class="row"><span>' + name + '</span><span>' + price + '</span></div>').join('');
function totals(prefix, q) {
  $(prefix + 'Lines').innerHTML = linesHTML(q);
  $(prefix + 'Label').textContent = labelFor(q);
  $(prefix + 'Total').textContent = amountFor(q);
}
function update() {
  const q = buildQuote(state);
  totals('sum', q);
  const split = $('sumDeposit');
  split.classList.add('show');
  if (q.call) {
    split.textContent = shop.owner + ' would text a price first. No deposit until you approve the full quote.';
  } else {
    split.innerHTML = '<div><span>' + pct + ' deposit</span><b>' + money(q.deposit) + '</b></div>' +
      '<div><span>' + (q.from ? 'Est. at pickup' : 'At pickup') + '</span><b>' + money(q.balance) + '</b></div>';
  }
  $('sumFine').textContent = q.call ? 'Any amounts shown cover only the items with a listed price.' :
    q.from ? 'The deposit uses the starting price. Chad would confirm the final amount after inspection.' :
    'Chad confirms the price after seeing the vehicle. Heavy soiling may cost extra.';
  $('sendBtn').textContent = ['Choose extras', 'Pick a time', q.call ? 'Review request' : 'Review booking'][stage];
  $('dockValue').textContent = q.call ? 'By text' : (q.from ? 'From ' : '') + amountFor(q);
  $('dockNext').textContent = ['Extras', 'Pick a time', 'Review'][stage] + ' →';
  $('dockHint').textContent = q.call ? 'Price request' : 'Quote';
  renderSlots();
  sampleVisibility();
}
function sampleVisibility() {
  // The example must never replace a visitor's edits or local photos.
  $('tryDemo').hidden = $('builder').hidden || stage !== 0 || state.day !== '' || shots.length > 0 ||
    state.service !== 'platinum' || state.size !== defaultSize || Object.keys(state.addons).length > 0 ||
    ['fName', 'fPhone', 'fCar', 'fNotes'].some((id) => $(id).value.length !== 0);
}
function goTo(element) {
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'start', behavior: calm ? 'instant' : 'smooth' });
}

function changeView(id) {
  for (const view of ['builder', 'checkout', 'result']) $(view).hidden = id !== view;
  $('result').classList.toggle('show', id === 'result');
  sampleVisibility();
}
function showStage(i, scroll = true) {
  stage = i;
  clearStepError();
  changeView('builder');
  document.querySelectorAll('[data-panel]').forEach((el) => el.hidden = +el.dataset.panel !== i);
  document.querySelectorAll('[data-stage]').forEach((el) => {
    if (+el.dataset.stage === i) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  $('stepBack').hidden = i === 0;
  update();
  if (scroll) goTo($('steps'));
}
document.querySelectorAll('[data-stage]').forEach((el) => el.addEventListener('click', () => showStage(+el.dataset.stage)));
$('stepBack').addEventListener('click', () => showStage(stage - 1));
$('dockNext').addEventListener('click', () => $('builder').requestSubmit());
$('dockTotal').addEventListener('click', () => goTo($('quoteSummary')));

// Keep a live total and the next action in the phone toolbar while editing.
const dock = document.querySelector('.mbar');
const dockObserver = new IntersectionObserver(([entry]) => {
  dock.classList.toggle('quoting', entry.isIntersecting);
}, { rootMargin: '-96px 0px -120px 0px' });
dockObserver.observe($('steps'));

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href="#quote"]');
  if (!link) return;
  if (link.dataset.pick) {
    state.service = link.dataset.pick;
    renderServices();
    renderAddons();
    updateSuggestion();
  }
  showStage(0, false);
});

function clearStepError() {
  $('builder').querySelectorAll('.step-err').forEach((n) => n.remove());
  $('builder').querySelectorAll('[aria-invalid]').forEach((n) => {
    n.removeAttribute('aria-invalid');
    n.removeAttribute('aria-describedby');
  });
}
function showError(msg, field) {
  clearStepError();
  const note = document.createElement('p');
  note.className = 'step-err';
  note.id = 'missingDetail';
  note.setAttribute('role', 'alert');
  note.textContent = msg;
  (field.closest('label') || field).after(note);
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', note.id);
  const target = field.querySelector('button:enabled') || (field.id === 'qSlots' ? $('qDays').querySelector('button[aria-checked=true]') : field);
  if (target) target.focus({ preventScroll: true });
  field.scrollIntoView({ block: 'center', behavior: calm ? 'instant' : 'smooth' });
}
$('builder').addEventListener('input', () => {
  clearStepError();
  sampleVisibility();
});
$('builder').addEventListener('submit', (e) => {
  e.preventDefault();
  if (stage < 2) { showStage(stage + 1); return; }
  const phone = normalizePhone($('fPhone').value);
  const name = $('fName').value.trim();
  const car = $('fCar').value.trim();
  if (!state.day) return showError('Choose a drop-off day.', $('qDays'));
  if (!state.slot) return showError('Choose an open time or try a different day.', $('qSlots'));
  if (!car) return showError('Add the year, make and model.', $('fCar'));
  if (!name) return showError('Add your name.', $('fName'));
  if (!phone) return showError('Use a 10-digit mobile number, with an optional +1.', $('fPhone'));
  review({ name, phone, car, notes: $('fNotes').value.trim() });
});

function review(details) {
  const q = buildQuote(state);
  const when = fullDate(state.day) + ' · ' + state.slot + ' ET';
  pending = { q, details, when };
  totals('co', q);
  $('coTitle').textContent = q.call ? 'Price request' : 'Review your drop-off';
  $('coHead').textContent = details.car;
  $('coWhen').textContent = (q.call ? 'Preferred · ' : '') + when;
  $('coSplit').hidden = q.call;
  $('coNow').textContent = q.call ? '' : money(q.deposit);
  $('coLater').textContent = q.call ? '' : money(q.balance);
  $('coLaterLabel').textContent = q.from ? 'Est. at pickup' : 'At pickup';
  $('coNote').textContent = q.call ?
    'Chad would text you a full quote. You could then approve the price and hold a time with a deposit.' :
    'In a live booking, you’d pay ' + money(q.deposit) + ' through Square to hold this time. ' +
    (q.from ? 'This deposit is based on the starting price. Chad would confirm the total after inspection.' :
      'The remaining ' + money(q.balance) + ' would be due at pickup.');
  $('payBtn').textContent = q.call ? 'Preview request' : 'Preview booking';
  changeView('checkout');
  goTo($('checkout'));
}

$('tryDemo').addEventListener('click', () => {
  if ($('tryDemo').hidden) return;
  // The example follows the same prices, available times, validation and
  // review path as a manually entered vehicle. Fictional test details only.
  $('carFind2').value = '2019 Chevy Tahoe';
  updateCar($('carFind2'));
  $('fName').value = 'Alex Driver';
  $('fPhone').value = '(301) 555-0100';
  for (const date of initialDays) {
    const day = dayKey(date);
    const open = slotsFor(day, state.service).find((s) => !s.booked);
    if (open) { state.day = day; state.slot = open.t; break; }
  }
  renderDays();
  showStage(2, false);
  $('builder').requestSubmit();
});
$('coBack').addEventListener('click', () => showStage(2));

function renderTexts({ q, details, when }) {
  const first = details.name.split(/\s/)[0];
  const next = q.call ? [
    ['After the request', 'Thanks, ' + first + '. Chad will text a price for your ' + details.car + '. No time is reserved yet.'],
    ['After pricing', 'Your quote is ready. Review the amount and pick a time before paying the deposit.'],
  ] : [
    ['After a deposit', first + ', your ' + details.car + ' is booked for ' + when + '. Deposit received · ' + money(q.deposit) + '.'],
    ['The day before', 'See you tomorrow at ' + state.slot + '. Drop off at ' + shop.street + ', Walkersville.'],
    ['At pickup', 'Your vehicle is ready. ' + (q.from ? 'Check your final balance with Chad.' : 'Balance due · ' + money(q.balance) + '.')],
    ['8 weeks later · opt-in', 'Ready for another detail, ' + first + '? Choose a day that works for you.'],
  ];
  $('rTexts').replaceChildren();
  for (const [when, message] of next) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="when"></span><div class="bubble"></div>';
    li.firstChild.textContent = when;
    li.lastChild.textContent = message;
    $('rTexts').append(li);
  }
}
$('payBtn').addEventListener('click', () => {
  if (!pending || $('checkout').hidden) return;
  const { q, details: { name, phone, car, notes }, when } = pending;
  const first = name.split(/\s/)[0];
  totals('r', q);
  $('rTitle').textContent = q.call ? 'Request preview' : 'Booking preview';
  $('rHead').textContent = (q.call ? 'Preferred time · ' : '') + when;
  $('rNext').textContent = q.call ? 'No payment due. Chad would confirm the price and time with you.' :
    'Sample deposit · ' + money(q.deposit) + '. ' + (q.from ? 'Estimated balance' : 'Balance') + ' at pickup · ' + money(q.balance) + '.';
  $('rStatus').textContent = q.call ? 'SAMPLE · PRICE REQUEST' : 'SAMPLE · NEW BOOKING';
  $('rText').textContent = name + ' · ' + phone + '\n' + car + '\n' + shopMessage(q) +
    '\n' + (q.call ? 'Requested · ' : '') + when + (notes ? '\n' + notes : '');
  if (shots.length) {
    const pics = document.createElement('div');
    pics.className = 'pics';
    shots.forEach((url, i) => {
      const im = document.createElement('img');
      im.src = url;
      im.alt = 'Vehicle photo ' + (i + 1);
      pics.append(im);
    });
    $('rText').append(pics);
  }
  $('rReply').textContent = q.call ? 'Hey ' + first + ', I’ll send a price shortly.' : 'Thanks ' + first + '! See you ' + dayText(state.day, { weekday: 'long' }) + '.';
  $('rHelp').textContent = q.call ? 'A price request gives Chad the job details before the customer pays.' :
    'A paid booking would include the drop-off time, vehicle, service and deposit.';
  renderTexts(pending);
  changeView('result');
  goTo($('result'));
});

function clearPreview() {
  pending = null;
  for (const id of ['coHead', 'coWhen', 'rHead', 'rText', 'rReply', 'rTexts']) $(id).replaceChildren();
}

$('editBtn').addEventListener('click', () => {
  clearPreview();
  showStage(0);
});
$('againBtn').addEventListener('click', () => {
  clearPreview();
  for (const url of shots.splice(0)) URL.revokeObjectURL(url);
  $('builder').reset();
  $('qOthers').open = false;
  finders.forEach((f) => f.value = '');
  Object.assign(state, newQuote());
  renderShots();
  renderDays();
  renderAddons();
  setSize(defaultSize);
  showStage(0, false);
  goTo($('quote-title'));
});

renderDays();
renderServices();
renderAddons();
showStage(0, false);
