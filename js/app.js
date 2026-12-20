/* ============================================
   Lógica principal do site
   ============================================ */

// Acesso a storage à prova de falhas (alguns navegadores/iframes bloqueiam)
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(key, value); } catch (e) {} },
  remove(key) { try { localStorage.removeItem(key); } catch (e) {} },
};
function loadCart() {
  try { const c = JSON.parse(store.get('pf_cart', '[]')); return Array.isArray(c) ? c : []; }
  catch (e) { return []; }
}

const state = {
  filter: 'all',
  search: '',
  cart: loadCart(),
};

// ---------- Helpers ----------
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const fmt = (n) => STORE_CONFIG.currency + ' ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), 2600);
}

function saveCart() { store.set('pf_cart', JSON.stringify(state.cart)); }

// ---------- Render products ----------
function productBadge(type, product) {
  const map = {
    custom: ['badge-custom', 'Personalizado'],
    stock: ['badge-stock', 'Em estoque'],
    order: ['badge-order', 'Sob encomenda'],
  };
  let [cls, label] = map[type] || ['badge-order', type];

  // produto com estoque controlado: o selo conta a verdade
  if (product && product.trackStock) {
    const qty = Number(product.stockQty || 0);
    if (qty <= 0) {
      [cls, label] = ['badge-order', 'Sob encomenda'];
    } else if (qty <= Number(product.stockMin || 0)) {
      [cls, label] = ['badge-custom', 'Últimas unidades'];
    }
  }
  return `<span class="product-badge ${cls}">${label}</span>`;
}

function renderProducts() {
  const grid = $('#productsGrid');
  const empty = $('#productsEmpty');
  let list = PRODUCTS.filter(p => state.filter === 'all' || p.category === state.filter);
  if (state.search.trim()) {
    const q = state.search.toLowerCase();
    list = list.filter(p =>
      p.name.toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q)
    );
  }
  if (!list.length) {
    grid.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';
  grid.innerHTML = list.map(p => `
    <article class="product-card" data-id="${p.id}">
      <div class="product-img">
        ${p.image ? `<img src="${p.image}" alt="${p.name}" loading="lazy">` : `<div class="placeholder">sem foto<br>sob encomenda</div>`}
        ${productBadge(p.type, p)}
      </div>
      <div class="product-body">
        <div class="product-cat">${categoryLabel(p.category)}</div>
        <h3 class="product-title">${p.name}</h3>
        <p class="product-desc">${p.description}</p>
        <div class="product-meta">
          <div class="product-price">
            ${p.priceLabel ? `<span class="from">${p.priceLabel}</span>` : ''}
            ${fmt(p.price)}
          </div>
        </div>
        <div class="product-actions">
          <button class="btn btn-ghost btn-sm" onclick="openProduct('${p.id}')">Detalhes</button>
          <button class="btn btn-primary btn-sm" onclick="${(p.filamentOptions || []).length ? `openProduct('${p.id}')` : `addToCart('${p.id}')`}">${(p.filamentOptions || []).length ? 'Escolher cor' : 'Encomendar'}</button>
        </div>
      </div>
    </article>
  `).join('');
}

function categoryLabel(id) {
  const c = CATEGORIES.find(x => x.id === id);
  if (c) return c.label;
  // categoria criada no painel e ainda não sincronizada: mostra o nome arrumado
  return String(id || '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, l => l.toUpperCase());
}

// ---------- Filters ----------
function initFilters() {
  const wrap = $('#filters');
  wrap.innerHTML = CATEGORIES.map(c =>
    `<button class="filter-btn ${c.id === 'all' ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`
  ).join('');
  wrap.addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    state.filter = btn.dataset.cat;
    $$('.filter-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderProducts();
  });
  const search = $('#searchInput');
  search.addEventListener('input', e => { state.search = e.target.value; renderProducts(); });
}

// ---------- Product modal ----------
function openProduct(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  const modal = $('#productModal');
  $('#modalImg').innerHTML = p.image ? `<img src="${p.image}" alt="${p.name}">` : `<div class="placeholder">sem foto · peça sob encomenda</div>`;
  $('#modalTitle').textContent = p.name;
  $('#modalCat').textContent = categoryLabel(p.category) + ' · ' + (p.type === 'custom' ? 'Personalizado' : p.type === 'stock' ? 'Em estoque' : 'Sob encomenda');
  $('#modalDesc').textContent = p.description;
  $('#modalPrice').textContent = (p.priceLabel ? p.priceLabel + ' ' : '') + fmt(p.price);
  const specs = $('#modalSpecs');
  specs.innerHTML = Object.entries(p.specs || {}).map(([k, v]) =>
    `<div class="modal-spec"><div class="k">${k}</div><div class="v">${v}</div></div>`
  ).join('');
  const opts = p.filamentOptions || [];
  const choice = $('#modalFilamentChoice');
  choice.style.display = opts.length ? 'block' : 'none';
  $('#modalFilamentSelect').innerHTML = opts.map((o, i) => `<option value="${i}">${o.color} · ${o.material}</option>`).join('');
  $('#modalWhats').onclick = () => {
    const opt = opts.length ? opts[Number($('#modalFilamentSelect').value)] : null;
    whatsProduct(p, opt);
  };
  $('#modalCart').onclick = () => {
    const opt = opts.length ? opts[Number($('#modalFilamentSelect').value)] : null;
    if (opts.length && !opt) return toast('Escolha uma cor para continuar.');
    addToCart(p.id, opt); closeModal();
  };
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeModal() {
  $('#productModal').classList.remove('open');
  document.body.style.overflow = '';
}
window.openProduct = openProduct;
window.closeModal = closeModal;

// ---------- Cart ----------
function addToCart(id, filament = null) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  if ((p.filamentOptions || []).length && !filament) return openProduct(id);
  const variant = filament ? `${filament.color} · ${filament.material}` : '';
  const existing = state.cart.find(i => i.id === id && (i.variant || '') === variant);
  if (existing) existing.qty += 1;
  else state.cart.push({ id, name: p.name, price: p.price, image: p.image, qty: 1, variant });
  saveCart();
  updateCartUI();
  toast('Adicionado ao orçamento: ' + p.name);
}
window.addToCart = addToCart;

function removeFromCart(index) {
  state.cart.splice(Number(index), 1);
  saveCart(); updateCartUI();
}
function changeQty(index, delta) {
  const item = state.cart[Number(index)];
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) removeFromCart(index);
  else { saveCart(); updateCartUI(); }
}
window.removeFromCart = removeFromCart;
window.changeQty = changeQty;

function cartTotal() { return state.cart.reduce((s, i) => s + i.price * i.qty, 0); }

function updateCartUI() {
  const badge = $('#cartBadge');
  const count = state.cart.reduce((s, i) => s + i.qty, 0);
  badge.textContent = count;
  badge.style.display = count ? 'grid' : 'none';
  const items = $('#cartItems');
  const foot = $('#cartFoot');
  if (!state.cart.length) {
    items.innerHTML = `<div class="cart-empty">Seu orçamento está vazio.<br>Adicione produtos para solicitar um orçamento.</div>`;
    foot.style.display = 'none';
    return;
  }
  foot.style.display = 'block';
  items.innerHTML = state.cart.map((i, index) => `
    <div class="cart-item">
      ${i.image ? `<img src="${i.image}" alt="">` : `<div class="ph">—</div>`}
      <div class="info">
        <div class="name">${i.name}</div>
        ${i.variant ? `<div class="meta">Cor: ${i.variant}</div>` : ''}
        <div class="meta">${fmt(i.price)} × ${i.qty} = ${fmt(i.price * i.qty)}</div>
        <div class="qty">
          <button onclick="changeQty(${index},-1)">−</button>
          <span>${i.qty}</span>
          <button onclick="changeQty(${index},1)">+</button>
        </div>
        <div class="remove" onclick="removeFromCart(${index})">Remover</div>
      </div>
    </div>
  `).join('');
  $('#cartTotal').textContent = fmt(cartTotal());
}

function openCart() {
  $('#cartOverlay').classList.add('open');
  $('#cartDrawer').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeCart() {
  $('#cartOverlay').classList.remove('open');
  $('#cartDrawer').classList.remove('open');
  document.body.style.overflow = '';
}
window.openCart = openCart;
window.closeCart = closeCart;

function buildWhatsMessage() {
  if (!state.cart.length) return 'Olá! Gostaria de um orçamento.';
  let msg = 'Olá! Gostaria de solicitar um orçamento:\n\n';
  state.cart.forEach(i => {
    msg += `• ${i.name}${i.variant ? ` (${i.variant})` : ''} — ${i.qty}x — ${fmt(i.price * i.qty)}\n`;
  });
  msg += `\nTotal estimado: ${fmt(cartTotal())}\n\n`;
  msg += 'Aguardo retorno. Obrigado!';
  return msg;
}

function sendCartWhats() {
  const msg = encodeURIComponent(buildWhatsMessage());
  window.open(`https://wa.me/${STORE_CONFIG.whatsapp}?text=${msg}`, '_blank');
}
function sendCartEmail() {
  const subject = encodeURIComponent('Solicitação de orçamento - ' + STORE_CONFIG.name);
  const body = encodeURIComponent(buildWhatsMessage());
  window.location.href = `mailto:${STORE_CONFIG.email}?subject=${subject}&body=${body}`;
}
window.sendCartWhats = sendCartWhats;
window.sendCartEmail = sendCartEmail;

function whatsProduct(p, filament = null) {
  const escolha = filament ? ` Quero na cor ${filament.color} (${filament.material}).` : '';
  const msg = encodeURIComponent(`Olá! Tenho interesse no produto: ${p.name} (${fmt(p.price)}).${escolha} Poderia me dar mais informações?`);
  window.open(`https://wa.me/${STORE_CONFIG.whatsapp}?text=${msg}`, '_blank');
}
window.whatsProduct = whatsProduct;

// ---------- FAQ ----------
function initFAQ() {
  $$('.faq-item').forEach(item => {
    item.querySelector('.faq-q').addEventListener('click', () => {
      item.classList.toggle('open');
    });
  });
}

// ---------- Contact form ----------
function initContactForm() {
  const form = $('#contactForm');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    // Monta mensagem para WhatsApp + mailto fallback
    let msg = `Olá! Meu nome é ${data.name}.\n`;
    if (data.email) msg += `Email: ${data.email}\n`;
    if (data.phone) msg += `Telefone: ${data.phone}\n`;
    if (data.subject) msg += `Assunto: ${data.subject}\n`;
    msg += `\nMensagem:\n${data.message}`;
    const encoded = encodeURIComponent(msg);
    // Abre WhatsApp (canal principal) e também tenta email
    window.open(`https://wa.me/${STORE_CONFIG.whatsapp}?text=${encoded}`, '_blank');
    toast('Mensagem enviada! Abrimos o WhatsApp para você.');
    form.reset();
  });
}

// ---------- Mobile menu ----------
function initMenu() {
  const toggle = $('#menuToggle');
  const nav = $('#mainNav');
  const overlay = $('#navOverlay');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    nav.classList.toggle('open', open);
    overlay?.classList.toggle('open', open);
    document.body.classList.toggle('menu-open', open);
    toggle.textContent = open ? '✕' : '☰';
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  };

  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  overlay?.addEventListener('click', () => setOpen(false));
  $$('#mainNav a').forEach(a => a.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false);
  });
}

// ---------- Catálogo vindo do servidor (PHP + MySQL) ----------
// Se a API responder, o site mostra o que está no banco.
// Se não (site aberto como arquivo, servidor fora do ar), segue com o
// catálogo de reserva que está em js/products.js.
async function loadRemoteCatalog() {
  if (location.protocol === 'file:') return false;
  try {
    const r = await fetch('api/public.php', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!r.ok) return false;
    const data = await r.json();
    if (!data.ok || !Array.isArray(data.products) || !data.products.length) return false;

    PRODUCTS.length = 0;
    data.products.forEach(p => PRODUCTS.push(p));
    if (Array.isArray(data.categories) && data.categories.length) {
      applyCategories(data.categories);
    }
    if (data.config) Object.assign(STORE_CONFIG, data.config);
    return true;
  } catch (e) {
    return false;
  }
}

// Troca a lista fixa de categorias pela do banco (painel → site).
function applyCategories(list) {
  const seen = new Set(['all']);
  const out = [{ id: 'all', label: 'Todos' }];
  list.forEach(c => {
    const id = String(c.id || '');
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push({ id, label: c.label || id });
  });
  // categorias usadas por algum produto mas ausentes da lista oficial (segurança)
  PRODUCTS.forEach(p => {
    const id = String(p.category || '');
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push({ id, label: categoryLabel(id) });
    }
  });
  CATEGORIES.length = 0;
  out.forEach(c => CATEGORIES.push(c));
}

// ---------- Render store info ----------
function renderStoreInfo() {
  // Logo / name
  $$('.store-name').forEach(el => el.textContent = STORE_CONFIG.name);
  $$('.store-tagline').forEach(el => el.textContent = STORE_CONFIG.tagline);
  // WhatsApp links
  const wa = STORE_CONFIG.whatsapp;
  $$('.wa-link').forEach(el => el.href = `https://wa.me/${wa}`);
  // Email
  $$('.email-link').forEach(el => { el.href = `mailto:${STORE_CONFIG.email}`; });
  $$('.email-text').forEach(el => el.textContent = STORE_CONFIG.email);
  // Instagram
  $$('.ig-link').forEach(el => { el.href = `https://instagram.com/${STORE_CONFIG.instagram.replace('@','')}`; });
  $$('.ig-text').forEach(el => el.textContent = STORE_CONFIG.instagram);
  // Address
  $$('.address').forEach(el => el.textContent = STORE_CONFIG.address);
}

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', async () => {
  await loadRemoteCatalog();
  renderStoreInfo();
  initFilters();
  renderProducts();
  initFAQ();
  initContactForm();
  initMenu();
  updateCartUI();

  // Modal close
  $('#modalClose')?.addEventListener('click', closeModal);
  $('#productModal')?.addEventListener('click', e => { if (e.target.id === 'productModal') closeModal(); });
  // Cart
  $('#cartBtn')?.addEventListener('click', openCart);
  $('#cartOverlay')?.addEventListener('click', closeCart);
  $('#cartClose')?.addEventListener('click', closeCart);
  // Smooth scroll for anchors
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    if (id.length > 1) { e.preventDefault(); document.querySelector(id)?.scrollIntoView?.({ behavior: 'smooth' }); }
  }));
});
