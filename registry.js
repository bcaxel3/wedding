/* =====================================================================
   REGISTRY SETTINGS: edit these four lines
   ===================================================================== */
const CONFIG = {
  // Paste your Apps Script web-app URL here (ends in /exec). Leave '' to preview with sample items.
  scriptUrl: 'https://script.google.com/macros/s/AKfycbxuXuMdell39Sdifg0O6TYJJYQZdquBy1HyOf73FOXuLDVS3gyJZKybAepdAaoYD_Aq/exec',

  venmo:  'Cheyanne-Helms',      // venmo.com/u/<this>   (no @)
  paypal: 'paypal.me/bcaxel',         // paypal.me/<this>
  zelle:  'bcaxel3@gmail.com',          // email or phone guests send Zelle to

  showFundTotals: true,              // true = show "$320 of $500" under fund bars
  quickAmounts: [25, 50, 100],        // suggestion buttons for funds
};

/* ===================================================================== */

const SAMPLE_ITEMS = [
  { name: 'Dinner for two in Paris', type: 'Gift', amount: 150, place: 'Paris, France',
    description: 'A candlelit dinner somewhere near the Seine.', image: '', quantity: 1, remaining: 1 },
  { name: 'A massage in Copenhagen', type: 'Gift', amount: 120, place: 'Copenhagen, Denmark',
    description: 'Two very relaxed newlyweds.', image: '', quantity: 2, remaining: 1 },
  { name: 'Chocolate tasting in Switzerland', type: 'Gift', amount: 60, place: 'Lucerne, Switzerland',
    description: 'More chocolate than is reasonable.', image: '', quantity: 3, remaining: 0 },
  { name: 'Flights to Paris', type: 'Fund', amount: 500, place: 'Paris, France',
    description: 'Help get us there. Any amount is wonderful.', image: '', raised: 320 },
];

const $ = (sel, el = document) => el.querySelector(sel);
const money = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
let items = [];
let current = null;   // item open in the dialog
let pending = null;   // { amount, method } after the form is sent

/* ---------- load ---------- */
async function load() {
  const grid = $('#gifts');
  if (!CONFIG.scriptUrl) {
    items = SAMPLE_ITEMS;
    $('#preview-note').hidden = false;
    render();
    return;
  }
  try {
    const res = await fetch(CONFIG.scriptUrl, { cache: 'no-store' });
    const data = await res.json();
    if (!data.ok) throw new Error();
    items = data.items;
    render();
  } catch (e) {
    grid.innerHTML = '';
    grid.append(el('p', 'status', 'Sorry, the registry could not load. Please refresh in a moment.'));
  }
}

/* ---------- render tiles ---------- */
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function imageFor(item) {
  if (!item.image) return null;
  return /^https?:\/\//i.test(item.image) ? item.image : 'images/' + item.image;
}

function render() {
  const grid = $('#gifts');
  grid.innerHTML = '';
  if (!items.length) { grid.append(el('p', 'status', 'Our registry is coming soon.')); return; }

  items.forEach((item, i) => {
    const tile = el('article', 'tile');

    const pic = el('div', 'tile-img');
    const src = imageFor(item);
    if (src) {
      const img = el('img'); img.src = src; img.alt = ''; img.loading = 'lazy';
      img.onerror = () => img.remove();
      pic.append(img);
    }
    if (item.place) pic.append(el('span', 'tile-place', item.place));
    tile.append(pic);

    const body = el('div', 'tile-body');
    body.append(el('h3', null, item.name));
    if (item.description) body.append(el('p', 'tile-desc', item.description));

    const btn = el('button', 'btn');
    btn.type = 'button';

    if (item.type === 'Fund') {
      const pct = item.amount > 0 ? Math.min(100, (item.raised / item.amount) * 100) : 0;
      const bar = el('div', 'bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuenow', Math.round(pct));
      bar.setAttribute('aria-valuemin', 0);
      bar.setAttribute('aria-valuemax', 100);
      bar.setAttribute('aria-label', item.name + ' progress');
      const fill = el('span'); fill.style.width = pct + '%';
      bar.append(fill);
      body.append(bar);
      if (CONFIG.showFundTotals) body.append(el('p', 'tile-meta', `${money(item.raised)} of ${money(item.amount)}`));

      if (pct >= 100) { btn.textContent = 'Fully funded, thank you!'; btn.disabled = true; }
      else btn.textContent = 'Contribute';
    } else {
      body.append(el('p', 'tile-price', money(item.amount)));
      if (item.remaining <= 0) { btn.textContent = 'Gifted, thank you!'; btn.disabled = true; }
      else {
        btn.textContent = 'Gift this';
        if (item.quantity > 1) body.append(el('p', 'tile-meta', `${item.remaining} of ${item.quantity} left`));
      }
    }
    btn.addEventListener('click', () => openDialog(i));
    body.append(btn);
    tile.append(body);
    grid.append(tile);
  });
}

/* ---------- dialog ---------- */
function openDialog(i) {
  current = items[i];
  const d = $('#gift-dialog');
  const form = $('#gift-form');
  form.reset();
  $('#step-form').hidden = false;
  $('#step-pay').hidden = true;
  $('#form-error').textContent = '';

  $('#dlg-title').textContent = current.name;
  const isFund = current.type === 'Fund';
  $('#fixed-amount').hidden = isFund;
  $('#fund-amount').hidden = !isFund;
  $('#amount').required = isFund;
  if (isFund) {
    const left = Math.max(1, Math.ceil(current.amount - current.raised));
    const chips = $('#chips');
    chips.innerHTML = '';
    const amounts = CONFIG.quickAmounts.filter(a => a < left);
    amounts.push(left); // last chip finishes the fund
    amounts.forEach(a => {
        const c = el('button', 'chip', a === left ? `${money(a)} (the rest!)` : money(a));
        c.type = 'button';
        c.onclick = () => { $('#amount').value = a; };
        chips.append(c);
      });
  } else {
    $('#fixed-amount').textContent = money(current.amount);
  }
  d.showModal();
}

async function submitGift(ev) {
  ev.preventDefault();
  const form = ev.target;
  const fd = new FormData(form);
  const isFund = current.type === 'Fund';
  const amount = isFund ? Math.round(Number(fd.get('amount')) * 100) / 100 : current.amount;
  if (isFund && !(amount >= 1)) { $('#form-error').textContent = 'Please enter an amount.'; return; }
  if (!String(fd.get('name') || '').trim()) { $('#form-error').textContent = 'Please add your name.'; return; }

  const payload = {
    item: current.name,
    amount,
    name: fd.get('name'),
    message: fd.get('message'),
    method: fd.get('method'),
    website: fd.get('website'),   // honeypot
  };

  const btn = $('#submit-btn');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    if (CONFIG.scriptUrl) {
      // text/plain + no-cors is the standard way to post to Apps Script from another site.
      await fetch(CONFIG.scriptUrl, {
        method: 'POST', mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
    }
    // Update the tile right away (the sheet is the real record).
    if (isFund) current.raised = (current.raised || 0) + amount;
    else current.remaining = Math.max(0, current.remaining - 1);
    render();
    showPayStep(amount, payload.method);
  } catch (e) {
    $('#form-error').textContent = 'Something went wrong. Please check your connection and try again.';
  } finally {
    btn.disabled = false; btn.textContent = 'Continue to payment';
  }
}

function showPayStep(amount, method) {
  $('#step-form').hidden = true;
  $('#step-pay').hidden = false;
  $('#pay-amount').textContent = money(amount);
  const note = `Honeymoon gift: ${current.name}`;
  const box = $('#pay-action');
  box.innerHTML = '';

  if (method === 'Venmo') {
    const a = el('a', 'btn', `Open Venmo to send ${money(amount)}`);
    a.href = `https://venmo.com/u/${encodeURIComponent(CONFIG.venmo)}?txn=pay&amount=${amount}&note=${encodeURIComponent(note)}`;
    a.target = '_blank'; a.rel = 'noopener';
    box.append(a, el('p', 'small', `Sending to @${CONFIG.venmo}. If asked, choose "Friends".`));
  } else if (method === 'PayPal') {
    const a = el('a', 'btn', `Open PayPal to send ${money(amount)}`);
    a.href = `https://paypal.me/${encodeURIComponent(CONFIG.paypal)}/${amount}USD`;
    a.target = '_blank'; a.rel = 'noopener';
    box.append(a, el('p', 'small', 'Please choose "Friends and Family" so no fee is taken.'));
  } else {
    box.append(el('p', null, 'Send with Zelle from your bank’s app to:'));
    const row = el('div', 'copy-row');
    row.append(el('code', null, CONFIG.zelle));
    const copy = el('button', 'chip', 'Copy');
    copy.type = 'button';
    copy.onclick = () => navigator.clipboard?.writeText(CONFIG.zelle).then(() => { copy.textContent = 'Copied'; });
    row.append(copy);
    box.append(row, el('p', 'small', `Memo: "${note}"`));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  $('#gift-form').addEventListener('submit', submitGift);
  $('#close-btn').addEventListener('click', () => $('#gift-dialog').close());
  $('#done-btn').addEventListener('click', () => $('#gift-dialog').close());
  $('#gift-dialog').addEventListener('click', e => { if (e.target.id === 'gift-dialog') e.target.close(); });
  load();
});
