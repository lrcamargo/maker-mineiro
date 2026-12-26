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
const safeText = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function filamentSwatch(color) {
  const name = String(color || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const swatches = [
    ['branco','#f7f3ea'],['preto','#292a27'],['cinza','#858783'],['prata','#b8b9b5'],
    ['vermelho','#b94b3c'],['laranja','#dc7742'],['amarelo','#e3bd58'],['verde','#698264'],
    ['azul','#587b9a'],['roxo','#85719b'],['rosa','#d58c9c'],['marrom','#795744'],
    ['natural','#d6c4a2'],['transparente','#e7eee8'],['dourado','#c09a51'],['gold','#c09a51'],
  ];
  return swatches.find(([key]) => name.includes(key))?.[1] || '#a65a40';
}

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
  grid.innerHTML = list.map(p => {
    const sizeOptions = p.sizeOptions || [];
    const config = p.productConfiguration || {};
    const computedPrices = Object.values(config.prices || {}).map(Number).filter(v => Number.isFinite(v) && v > 0);
    const hasChoices = !!config.enabled || !!config.giftEnabled || sizeOptions.length || (p.filamentOptions || []).length;
    const cardPrice = config.enabled ? (computedPrices.length ? Math.min(...computedPrices) : Number(p.price)) : (sizeOptions.length ? Math.min(...sizeOptions.map(o => Number(o.price))) : Number(p.price));
    return `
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
            ${p.priceLabel || ((config.enabled ? computedPrices.length > 0 : sizeOptions.length > 0) ? 'A partir de' : '') ? `<span class="from">${p.priceLabel || 'A partir de'}</span>` : ''}
            ${config.enabled && !computedPrices.length ? 'Preço sob consulta' : fmt(cardPrice)}
          </div>
        </div>
        <div class="product-actions">
          <button class="btn btn-ghost btn-sm" onclick="openProduct('${p.id}')">Detalhes</button>
          <button class="btn btn-primary btn-sm" onclick="${hasChoices ? `openProduct('${p.id}')` : `addToCart('${p.id}')`}">${hasChoices ? 'Escolher opções' : 'Encomendar'}</button>
        </div>
      </div>
    </article>
  `;
  }).join('');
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
  $('#modalImg').innerHTML = p.image ? `<img src="${p.image}" alt="${safeText(p.name)}">` : `<div class="placeholder">sem foto · sob encomenda</div>`;
  $('#modalTitle').textContent = p.name;
  $('#modalCat').textContent = categoryLabel(p.category) + ' · ' + (p.type === 'custom' ? 'Personalizado' : p.type === 'stock' ? 'Em estoque' : 'Sob encomenda');
  $('#modalDesc').textContent = p.description;
  $('#modalPrice').textContent = (p.priceLabel ? p.priceLabel + ' ' : '') + fmt(p.price);
  const specs = $('#modalSpecs');
  specs.innerHTML = Object.entries(p.specs || {}).map(([k, v]) =>
    `<div class="modal-spec"><div class="k">${safeText(k)}</div><div class="v">${safeText(v)}</div></div>`
  ).join('');

  const conf = p.productConfiguration || {};
  if (conf.enabled) {
    $('#modalAdvancedOptions').style.display = 'block';
    $('#modalFilamentChoice').style.display = 'none';
    $('#modalSizeChoice').style.display = 'none';
    const models = conf.models?.length ? conf.models : [{ id: 'main', name: 'Modelo principal', image: '' }];
    const sizes = conf.sizes?.length ? conf.sizes : ['Único'];
    const combos = conf.combos?.length ? conf.combos : [];
    let modelIndex = 0, sizeIndex = 0, comboIndex = 0, isGift = false;
    const modalImage = () => {
      const src = models[modelIndex]?.image || p.image;
      $('#modalImg').innerHTML = src ? `<img src="${src}" alt="${safeText(models[modelIndex]?.name || p.name)}">` : `<div class="placeholder">sem foto · sob encomenda</div>`;
    };
    const modelWrap = $('#modalModelOptions');
    const modelPick = $('#modalModelPick');
    modelPick.style.display = models.length > 1 ? 'block' : 'none';
    modelWrap.innerHTML = models.map((m,i) => `<button type="button" class="variant-chip ${i===0?'selected':''}" data-model-index="${i}" aria-pressed="${i===0}">${safeText(m.name)}</button>`).join('');
    const sizeWrap = $('#modalAdvancedSizeOptions');
    const sizePick = $('#modalAdvancedSizePick');
    sizePick.style.display = sizes.length > 1 || sizes[0] !== 'Único' ? 'block' : 'none';
    sizeWrap.innerHTML = sizes.map((label,i) => `<button type="button" class="variant-chip ${i===0?'selected':''}" data-size-index="${i}" aria-pressed="${i===0}">${safeText(label)}</button>`).join('');
    const comboWrap = $('#modalComboOptions');
    const comboPick = $('#modalComboPick');
    const fixedWrap = $('#modalFixedCombo');
    if (conf.mode === 'choices') {
      comboPick.style.display = 'block'; fixedWrap.style.display = 'none';
      comboWrap.innerHTML = combos.map((c,i) => `<button type="button" class="combo-choice ${i===0?'selected':''}" data-combo-index="${i}" aria-pressed="${i===0}"><span class="combo-dots">${(c.filaments||[]).map(f=>`<span class="color-dot" style="--swatch:${filamentSwatch(f.color)}"></span>`).join('')}</span><span class="combo-choice-label"><b>${safeText(c.label)}</b><small>${(c.filaments||[]).map(f=>safeText(`${f.color} ${f.material}`)).join(' + ')}</small></span></button>`).join('');
    } else {
      comboPick.style.display = 'none';
      const fixed = combos[0];
      fixedWrap.style.display = fixed ? 'block' : 'none';
      fixedWrap.innerHTML = fixed ? `<b>Filamentos desta peça</b><div class="fixed-combo-label">${(fixed.filaments||[]).map(f=>`<span><i class="color-dot" style="--swatch:${filamentSwatch(f.color)}"></i>${safeText(f.color)} · ${safeText(f.material)}</span>`).join('')}</div>` : '';
    }
    const giftPick = $('#modalPackagingPick');
    giftPick.style.display = conf.giftEnabled ? 'block' : 'none';
    giftPick.querySelectorAll('[data-packaging]').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.packaging === 'normal');
      btn.setAttribute('aria-pressed', String(btn.dataset.packaging === 'normal'));
      btn.onclick = () => {
        isGift = btn.dataset.packaging === 'gift';
        giftPick.querySelectorAll('[data-packaging]').forEach(b => {
          const active = b === btn; b.classList.toggle('selected',active); b.setAttribute('aria-pressed',String(active));
        });
        updateAdvancedPrice();
      };
    });
    function optionKey() { return `${models[modelIndex].id}::${sizes[sizeIndex]}::${combos[comboIndex]?.id || ''}`; }
    function getAdvancedChoice() {
      const model = models[modelIndex], size = sizes[sizeIndex], combo = combos[comboIndex];
      const base = conf.prices?.[optionKey()];
      const price = base === undefined ? null : Number(base) + (isGift ? Number(conf.giftExtra || 0) : 0);
      const parts = [];
      if (models.length > 1 || model.name !== 'Modelo principal') parts.push(`Modelo: ${model.name}`);
      if (size !== 'Único') parts.push(`Tamanho: ${size}`);
      if (combo?.label) parts.push(`Filamentos: ${combo.label}`);
      if (isGift) parts.push('Embalagem para presente');
      return { model, size, combo, isGift, price, variant: parts.join(' · ') };
    }
    function updateAdvancedPrice() {
      modalImage();
      const pick = getAdvancedChoice();
      if (pick.price === null || !Number.isFinite(pick.price)) {
        $('#modalPrice').textContent = 'Preço sob consulta';
        $('#modalPriceHint').textContent = 'Esta configuração ainda não tem uma receita completa no painel.';
        $('#modalCart').disabled = true;
      } else {
        $('#modalPrice').textContent = fmt(pick.price);
        $('#modalPriceHint').textContent = conf.giftEnabled && isGift ? `Inclui R$ ${Number(conf.giftExtra||0).toFixed(2)} pela embalagem de presente.` : 'Valor calculado com os filamentos e as regras atuais de precificação.';
        $('#modalCart').disabled = false;
      }
    }
    modelWrap.querySelectorAll('[data-model-index]').forEach(btn => btn.onclick = () => {
      modelIndex = Number(btn.dataset.modelIndex); modelWrap.querySelectorAll('.variant-chip').forEach(b=>{const a=b===btn;b.classList.toggle('selected',a);b.setAttribute('aria-pressed',String(a));}); updateAdvancedPrice();
    });
    sizeWrap.querySelectorAll('[data-size-index]').forEach(btn => btn.onclick = () => {
      sizeIndex = Number(btn.dataset.sizeIndex); sizeWrap.querySelectorAll('.variant-chip').forEach(b=>{const a=b===btn;b.classList.toggle('selected',a);b.setAttribute('aria-pressed',String(a));}); updateAdvancedPrice();
    });
    comboWrap.querySelectorAll('[data-combo-index]').forEach(btn => btn.onclick = () => {
      comboIndex = Number(btn.dataset.comboIndex); comboWrap.querySelectorAll('.combo-choice').forEach(b=>{const a=b===btn;b.classList.toggle('selected',a);b.setAttribute('aria-pressed',String(a));}); updateAdvancedPrice();
    });
    $('#modalWhats').onclick = () => {
      const pick = getAdvancedChoice();
      whatsProduct(p, pick);
    };
    $('#modalCart').onclick = () => {
      const pick = getAdvancedChoice();
      if (pick.price === null) return;
      addToCart(p.id, { price: pick.price, variant: pick.variant }); closeModal();
    };
    updateAdvancedPrice();
  } else {
    $('#modalAdvancedOptions').style.display = 'none';
    $('#modalCart').disabled = false;
    const opts = p.filamentOptions || [];
    const sizes = p.sizeOptions || [];
    $('#modalFilamentChoice').style.display = opts.length ? 'block' : 'none';
    let selectedFilamentIndex = opts.length ? 0 : -1;
    const filamentChoices = $('#modalFilamentOptions');
    filamentChoices.innerHTML = opts.map((o, i) => `<button type="button" class="color-choice ${i === 0 ? 'selected' : ''}" data-filament-index="${i}" aria-pressed="${i === 0}"><span class="color-dot" style="--swatch:${filamentSwatch(o.color)}"></span><span class="color-choice-text"><b>${safeText(o.color)}</b><small>${safeText(o.material)}</small></span></button>`).join('');
    filamentChoices.querySelectorAll('.color-choice').forEach(btn => btn.addEventListener('click', () => {
      selectedFilamentIndex = Number(btn.dataset.filamentIndex);
      filamentChoices.querySelectorAll('.color-choice').forEach(item => {const active=item===btn;item.classList.toggle('selected',active);item.setAttribute('aria-pressed',String(active));});
    }));
    const selectedFilament = () => selectedFilamentIndex >= 0 ? opts[selectedFilamentIndex] : null;
    $('#modalSizeChoice').style.display = sizes.length ? 'block' : 'none';
    $('#modalSizeSelect').innerHTML = sizes.map((o, i) => `<option value="${i}">${safeText(o.size)} · ${fmt(o.price)}</option>`).join('');
    const giftPick = $('#modalPackagingPick');
    giftPick.style.display = conf.giftEnabled ? 'block' : 'none';
    let isGift = false;
    giftPick.querySelectorAll('[data-packaging]').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.packaging === 'normal');
      btn.setAttribute('aria-pressed', String(btn.dataset.packaging === 'normal'));
      btn.onclick = () => { isGift = btn.dataset.packaging === 'gift'; giftPick.querySelectorAll('[data-packaging]').forEach(b=>{const a=b===btn;b.classList.toggle('selected',a);b.setAttribute('aria-pressed',String(a));}); updateLegacyPrice(); };
    });
    const selectedSize = () => sizes.length ? sizes[Number($('#modalSizeSelect').value)] : null;
    const legacyChoice = () => {
      const filament = selectedFilament(), size = selectedSize();
      const parts = [];
      if (size) parts.push(`Tamanho: ${size.size}`);
      if (filament) parts.push(`Filamento: ${filament.color} · ${filament.material}`);
      if (isGift) parts.push('Embalagem para presente');
      const base = size ? Number(size.price) : Number(p.price);
      return { filament, size, isGift, price: base + (isGift ? Number(conf.giftExtra || 0) : 0), variant: parts.join(' · ') };
    };
    function updateLegacyPrice() { const pick = legacyChoice(); $('#modalPrice').textContent = fmt(pick.price); }
    $('#modalSizeSelect').onchange = updateLegacyPrice;
    updateLegacyPrice();
    $('#modalWhats').onclick = () => whatsProduct(p, legacyChoice());
    $('#modalCart').onclick = () => { addToCart(p.id, legacyChoice()); closeModal(); };
  }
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
  const hasChoices = !!p.productConfiguration?.enabled || !!p.productConfiguration?.giftEnabled || (p.filamentOptions || []).length || (p.sizeOptions || []).length;
  if (hasChoices && !filament) return openProduct(id);
  const picked = filament || {};
  const variantParts = picked.variant ? [picked.variant] : [];
  if (!picked.variant && picked.size) variantParts.push(picked.size.size);
  if (!picked.variant && picked.filament) variantParts.push(`${picked.filament.color} · ${picked.filament.material}`);
  const variant = variantParts.join(' / ');
  const price = Number(picked.price ?? p.price);
  const existing = state.cart.find(i => i.id === id && (i.variant || '') === variant);
  if (existing) existing.qty += 1;
  else state.cart.push({ id, name: p.name, price, image: picked.model?.image || p.image, qty: 1, variant });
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
        ${i.variant ? `<div class="meta">Opções: ${i.variant}</div>` : ''}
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

function whatsProduct(p, choices = {}) {
  const filament = choices.filament;
  const size = choices.size;
  const details = choices.variant || [size ? `tamanho ${size.size}` : '', filament ? `cor ${filament.color} (${filament.material})` : ''].filter(Boolean).join(', ');
  const price = Object.prototype.hasOwnProperty.call(choices, 'price') ? choices.price : (size ? Number(size.price) : Number(p.price));
  const priceText = price === null || !Number.isFinite(Number(price)) ? 'a confirmar' : fmt(price);
  const msg = encodeURIComponent(`Olá! Tenho interesse no produto: ${p.name} (${priceText}).${details ? ` Opções: ${details}.` : ''} Poderia me dar mais informações?`);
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
