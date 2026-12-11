/* ==========================================================================
   ZELLA BLENDS — shared site behaviour (cart, modal, nav)
   Visual rebuild: logic preserved from the original single-page build,
   cart now persists across pages via localStorage.
   ========================================================================== */

/* The shop's products are not written here. They come from the Square
   catalog (see lib/catalog.js): the server puts them in window.ZELLA_CATALOG
   on the shop and product pages, and other pages fetch /api/catalog. Only
   the two things that are not Square items live in this file. */
const PRODUCTS = {
  circle: {
    name: "The Circle", series: "Subscription", img: "",
    blend: "Monthly Gathering",
    desc: "A bundle of blends and sprays at your door each month, chosen for the season by the apothecary. Shipping included. Cancel anytime.",
    recurring: true,
    sizes: [{ label: "Monthly", price: 49.99 }]
  },
  bespoke: {
    name: "Custom Blend made specifically for you", series: "Create", img: "images/signature-blend.webp",
    blend: "One of One",
    desc: "A one-of-one blend hand-composed for your intention. Stones and oils chosen from the answers you gave.",
    sizes: [{ label: "10ml Roller", price: 89 }]
  }
};
const BESPOKE_PRICE = 89;
/* Subscribe-and-save on individual blends. One number, one place —
   change this to change every "every month" price on the site. */
const SUBSCRIBE_DISCOUNT = 0.10;
function subscribePrice(price) {
  return Math.round(price * (1 - SUBSCRIBE_DISCOUNT) * 100) / 100;
}
/* Monthly purchases (The Circle, subscribe-and-save) need Square subscription
   plans and their own checkout. Until those exist this stays false: the
   "Every month" option is hidden and nothing recurring can reach the bag. */
const SUBSCRIPTIONS_ENABLED = false;
const CART_KEY = 'zella_cart_v1';

let cart = [];
try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { cart = []; }
if (!SUBSCRIPTIONS_ENABLED) cart = cart.filter(i => !i.recurring && i.id !== 'circle');
function persistCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {} }

let currentProduct = null, selectedSize = 0, qty = 1;

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

/* ---- Product modal ----------------------------------------------------- */
function openProduct(id) {
  const p = PRODUCTS[id];
  if (!p) return;
  currentProduct = id; selectedSize = 0; qty = 1;
  document.getElementById('modal-img').src = p.img;
  document.getElementById('modal-img').alt = p.name;
  document.getElementById('modal-series').textContent = p.series;
  document.getElementById('modal-name').textContent = p.name;
  document.getElementById('modal-desc').textContent = p.desc;
  document.getElementById('modal-qty').textContent = '1';
  renderSizes(p);
  updateModalPrice();
  document.getElementById('product-modal').classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeModal() {
  const m = document.getElementById('product-modal');
  if (m) m.classList.remove('active');
  document.body.style.overflow = '';
}
function renderSizes(p) {
  const c = document.getElementById('size-options');
  c.innerHTML = '';
  p.sizes.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'size-option' + (i === 0 ? ' selected' : '');
    b.textContent = s.label;
    b.onclick = () => {
      selectedSize = i;
      c.querySelectorAll('.size-option').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected');
      updateModalPrice();
    };
    c.appendChild(b);
  });
  document.getElementById('modal-sizes').style.display = p.sizes.length > 1 ? 'block' : 'none';
}
function updateModalPrice() {
  const p = PRODUCTS[currentProduct];
  document.getElementById('modal-price').textContent = '$' + p.sizes[selectedSize].price.toFixed(2);
}
function changeQty(d) {
  qty = Math.max(1, qty + d);
  document.getElementById('modal-qty').textContent = qty;
}

/* ---- Cart -------------------------------------------------------------- */
function addToCart() {
  const p = PRODUCTS[currentProduct];
  const size = p.sizes[selectedSize];
  if (size.soldOut) { showToast(p.name + ' — ' + size.label + ' is sold out'); return; }
  const existing = cart.find(i => i.vid === size.vid && !i.recurring);
  if (existing) existing.qty += qty;
  else cart.push({ id: currentProduct, vid: size.vid, name: p.name, series: p.series, img: p.thumb || p.img, size: size.label, price: size.price, sizeIdx: selectedSize, qty });
  persistCart();
  closeModal();
  updateCartBadge();
  renderCart();
  openAdded(p.name, size.label + ' · Qty ' + qty);
}
function addProductToCart(id) {
  const p = PRODUCTS[id];
  if (!p) return;
  const sizeIdx = Math.max(0, p.sizes.findIndex(s => !s.soldOut));
  const size = p.sizes[sizeIdx];
  if (size.soldOut) { showToast(p.name + ' is sold out'); return; }
  const existing = cart.find(i => i.vid === size.vid && !i.recurring);
  if (existing) existing.qty += 1;
  else cart.push({ id, vid: size.vid, name: p.name, series: p.series, img: p.thumb || p.img, size: size.label, price: size.price, sizeIdx, qty: 1 });
  persistCart();
  updateCartBadge();
  renderCart();
  openAdded(p.name, size.label + ' · Qty 1');
}
function removeFromCart(i) { cart.splice(i, 1); persistCart(); updateCartBadge(); renderCart(); }
function changeCartQty(i, d) {
  const item = cart[i];
  if (!item) return;
  item.qty += d;
  if (item.qty < 1) cart.splice(i, 1);
  persistCart(); updateCartBadge(); renderCart();
}
function updateCartBadge() {
  const total = cart.reduce((s, i) => s + i.qty, 0);
  document.querySelectorAll('[data-cart-count]').forEach(el => { el.textContent = '(' + total + ')'; });
}
function getCartTotal() { return cart.reduce((s, i) => s + i.price * i.qty, 0); }
function renderCart() {
  const c = document.getElementById('cart-items');
  if (!c) return;
  if (cart.length === 0) {
    c.innerHTML = '<div class="cart-empty">Your ritual awaits<br><br>Add a blend to begin</div>';
  } else {
    c.innerHTML = cart.map((item, i) => {
      const recipe = item.recipe ? `<div class="cart-recipe">For ${escapeHtml(item.recipe.recipientName || 'you')} · "${escapeHtml(item.recipe.blendName || '')}"<br>Stones: ${item.recipe.stones.map(s => escapeHtml(s.name)).join(', ')}<br>Oils: ${item.recipe.oils.map(o => escapeHtml(o.name)).join(', ')}</div>` : '';
      return `<div class="cart-item">
        ${item.img
          ? `<img class="cart-item-img" src="${escapeHtml(item.img)}" alt="${escapeHtml(item.name)}">`
          : `<div class="cart-item-img plate" style="margin:0;aspect-ratio:1/1;"><span class="sub">Zella</span></div>`}
        <div class="cart-item-info">
          <div class="cart-item-name">${escapeHtml(item.name)}</div>
          <div class="cart-item-meta">${item.metaLine
            ? escapeHtml(item.metaLine)
            : escapeHtml(item.size)}</div>
          <div class="cart-item-price">$${(item.price * item.qty).toFixed(2)}${item.recurring ? ' / mo' : ''}</div>
          ${item.recipe || item.recurring ? '' : `<div class="cart-qty">
            <button onclick="changeCartQty(${i}, -1)" aria-label="One fewer">&minus;</button>
            <span>${item.qty}</span>
            <button onclick="changeCartQty(${i}, 1)" aria-label="One more">+</button>
          </div>`}
          ${recipe}
        </div>
        <button class="cart-item-remove" onclick="removeFromCart(${i})">Remove</button>
      </div>`;
    }).join('');
  }
  const t = document.getElementById('cart-total');
  if (t) t.textContent = '$' + getCartTotal().toFixed(2);

  // A bag holding both one-off bottles and monthly lines needs to say so —
  // otherwise the subtotal reads as a single charge.
  const note = document.querySelector('.cart-note');
  if (note) {
    const monthly = cart
      .filter(i => i.recurring)
      .reduce((sum, i) => sum + i.price * i.qty, 0);
    note.textContent = monthly > 0
      ? 'Includes $' + monthly.toFixed(2) + ' billed monthly · cancel anytime'
      : 'Secure checkout by Square';
  }
}
function openCart() {
  renderCart();
  document.getElementById('cart-overlay').classList.add('active');
  document.getElementById('cart-drawer').classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeCart() {
  document.getElementById('cart-overlay').classList.remove('active');
  document.getElementById('cart-drawer').classList.remove('active');
  document.body.style.overflow = '';
}
async function checkout() {
  if (cart.length === 0) { showToast('Your bag is empty'); return; }
  const btns = Array.from(document.querySelectorAll('.checkout-btn'));
  const labels = btns.map(b => b.textContent);
  btns.forEach(b => { b.disabled = true; b.textContent = 'Opening secure checkout'; });
  try {
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: cart.map(i => ({
          id: i.id, variationId: i.vid, qty: i.qty,
          recurring: !!i.recurring, recipe: i.recipe
        }))
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      const err = new Error(data.error || 'Checkout failed');
      err.forShopper = data.code === 'unavailable';
      throw err;
    }
    window.location.href = data.url;
  } catch (e) {
    btns.forEach((b, i) => { b.disabled = false; b.textContent = labels[i]; });
    // Something in the bag sold out or was withdrawn: say which, and pull
    // the fresh catalog so the bag corrects itself.
    if (e.forShopper) { showToast(e.message); loadCatalog(true); }
    else showToast('Checkout is unavailable right now');
  }
}

/* ---- Added-to-bag prompt ----------------------------------------------- */
function openAdded(name, meta) {
  let o = document.getElementById('added-overlay');
  if (!o) {
    o = document.createElement('div');
    o.id = 'added-overlay';
    o.className = 'added-overlay';
    o.innerHTML = `<div class="added-box" role="dialog" aria-modal="true" aria-labelledby="added-name">
      <span class="eyebrow">Added to your ritual</span>
      <h3 id="added-name"></h3>
      <p class="added-meta" id="added-meta"></p>
      <button class="checkout-btn" onclick="checkout()">Checkout Now</button>
      <button class="added-keep" onclick="closeAdded()">Keep Shopping</button>
      <button class="added-view" onclick="closeAdded();openCart()">View bag</button>
    </div>`;
    o.addEventListener('click', e => { if (e.target === o) closeAdded(); });
    document.body.appendChild(o);
    void o.offsetWidth;
  }
  document.getElementById('added-name').textContent = name;
  document.getElementById('added-meta').textContent =
    meta + ' · Bag subtotal $' + getCartTotal().toFixed(2);
  o.classList.add('active');
}
function closeAdded() {
  const o = document.getElementById('added-overlay');
  if (o) o.classList.remove('active');
}

/* ---- Live catalog from Square ------------------------------------------ */
/* Fills PRODUCTS from the catalog and brings the bag in line with it:
   current prices, and nothing that has sold out or left the shop. Checkout
   re-checks all of this on the server; this only keeps the page honest. */
function applyCatalog(data) {
  if (!data || !Array.isArray(data.products)) return;
  const byVid = {};
  data.products.forEach(p => {
    PRODUCTS[p.id] = p;
    p.sizes.forEach((s, i) => { byVid[s.vid] = { p, s, i }; });
  });

  const dropped = [];
  cart = cart.filter(item => {
    if (item.recurring || item.recipe || item.id === 'circle' || String(item.id).startsWith('bespoke')) return true;
    // Bags saved before the catalog went live have no variation id: match
    // them by product and size wording, never by position.
    if (!item.vid) {
      const p = PRODUCTS[item.id];
      const s = p && p.sizes.find(x => x.label === item.size);
      if (s) item.vid = s.vid;
    }
    const hit = byVid[item.vid];
    if (!hit || hit.s.soldOut) { dropped.push(item.name); return false; }
    item.id = hit.p.id; item.sizeIdx = hit.i;
    item.name = hit.p.name; item.series = hit.p.series;
    item.img = hit.p.thumb || hit.p.img;
    item.size = hit.s.label; item.price = hit.s.price;
    return true;
  });
  persistCart();
  updateCartBadge();
  renderCart();
  if (dropped.length) {
    const say = () => showToast(dropped.join(', ') + (dropped.length > 1 ? ' are' : ' is') + ' no longer available and left your bag');
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', say);
    else say();
  }
  document.dispatchEvent(new CustomEvent('zella:prices'));
}
function loadCatalog(force) {
  if (window.ZELLA_CATALOG && !force) { applyCatalog(window.ZELLA_CATALOG); return; }
  fetch('/api/catalog').then(r => (r.ok ? r.json() : null)).then(applyCatalog).catch(() => {});
}
loadCatalog();

/* ---- Toast ------------------------------------------------------------- */
let toastTimer = null;
function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---- Nav / reveal ------------------------------------------------------ */
function toggleMobileNav(open) {
  const m = document.querySelector('.mobile-nav');
  if (m) m.classList.toggle('open', open);
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); closeCart(); closeAdded(); toggleMobileNav(false); }
});

document.addEventListener('DOMContentLoaded', () => {
  // Returning from Square checkout: the order is placed, so empty the bag.
  if (new URLSearchParams(window.location.search).get('order') === 'complete') {
    cart = []; persistCart();
    history.replaceState(null, '', window.location.pathname);
    showToast('Thank you — your order is confirmed');
  }
  updateCartBadge();
  renderCart();
  const reveals = document.querySelectorAll('.reveal');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || typeof IntersectionObserver !== 'function') {
    reveals.forEach(el => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0, rootMargin: '0px 0px -10% 0px' });
    reveals.forEach(el => io.observe(el));
    // Failsafe: never let content stay hidden if the observer misbehaves.
    setTimeout(() => reveals.forEach(el => el.classList.add('in')), 2500);
  }
});

/* ---- The Circle (subscription) ----------------------------------------- */
function joinCircle() {
  if (!SUBSCRIPTIONS_ENABLED) {
    showToast('The Circle opens soon — write to us to save your place');
    window.location.href = 'mailto:info@ZellaBlends.com?subject=' +
      encodeURIComponent('Save my place in The Circle');
    return;
  }
  const p = PRODUCTS.circle;
  if (cart.some(i => i.id === 'circle')) {
    showToast('The Circle is already in your bag');
    openCart();
    return;
  }
  cart.push({
    id: 'circle', name: p.name, series: p.series, img: p.img,
    size: p.sizes[0].label, price: p.sizes[0].price,
    sizeIdx: 0, qty: 1, recurring: true,
    metaLine: 'Every month · cancel anytime'
  });
  persistCart();
  updateCartBadge();
  renderCart();
  openCart();
  showToast('The Circle added — $49.99 a month');
}
