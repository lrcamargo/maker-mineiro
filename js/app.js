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
const SWATCH_HEX = {
  preto: '#1A1613', branco: '#F6F1E4', 'branco gelo': '#F1EEE5', cinza: '#8A8378',
  'cinza claro': '#BAB5AD', 'cinza escuro': '#55524C', prata: '#B9BCC0',
  vermelho: '#B3241B', vinho: '#6E1B2A', bordo: '#641D2C', laranja: '#D9631F',
  amarelo: '#E0B325', dourado: '#C79A2E', gold: '#C79A2E', verde: '#2A6B4A',
  'verde claro': '#63A97F', 'verde escuro': '#1F4D36', 'verde agua': '#6FC3B5',
  azul: '#245A8D', 'azul claro': '#7FAFD4', 'azul escuro': '#173F63',
  turquesa: '#2AA6A0', ciano: '#22A8C4', roxo: '#5B3E7A', lilas: '#B49BD1',
  violeta: '#6C4FA1', rosa: '#C86A8A', 'rosa claro': '#E7B3C4', 'rosa choque': '#E4368F',
  marrom: '#6B4A2F', bege: '#D8C6A5', creme: '#EFE6D2', transparente: '#DCE3E1',
  natural: '#E8DFC9', madeira: '#C09A6B', terracota: '#B45B3E',
};
const SWATCH_ENTRIES = Object.entries(SWATCH_HEX).sort((a, b) => b[0].length - a[0].length);
// só deixa passar valores de cor seguros para ir dentro de um style
function safeCssColor(value) {
  const v = String(value || '').replace(/[^#0-9a-zA-Z(),.% -]/g, '').trim();
  return (v.startsWith('#') || v.startsWith('linear-gradient(')) ? v : '';
}
// cor guardada no rolo tem prioridade; senão, deduz pelo nome (aceita "preto e dourado")
function filamentSwatch(color, hex) {
  const saved = safeCssColor(hex);
  if (saved) return saved;
  const name = String(color || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (!name) return '#C9BFA9';
  if (SWATCH_HEX[name]) return SWATCH_HEX[name];
  const found = [];
  let rest = name;
  for (const [key, value] of SWATCH_ENTRIES) {
    if (rest.includes(key)) {
      found.push(value);
      rest = rest.replace(key, ' ');
      if (found.length === 2) break;
    }
  }
  if (found.length === 1) return found[0];
  if (found.length >= 2) return `linear-gradient(135deg, ${found[0]} 0 50%, ${found[1]} 50% 100%)`;
  return '#C9BFA9';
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
  const giftPick = $('#modalPackagingPick');
  giftPick.style.display = conf.giftEnabled ? 'block' : 'none';
  const paintGift = (isGift) => {
    giftPick.querySelectorAll('[data-packaging]').forEach(btn => {
      const active = (btn.dataset.packaging === 'gift') === isGift;
      btn.classList.toggle('selected', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  };

  if (conf.enabled) {
    $('#modalAdvancedOptions').style.display = 'block';
    $('#modalFilamentChoice').style.display = 'none';
    $('#modalSizeChoice').style.display = 'none';
    const models = conf.models?.length ? conf.models : [{ id: 'main', name: 'Modelo principal', image: '' }];
    const sizes = conf.sizes?.length ? conf.sizes : ['Único'];
    const combos = conf.combos?.length ? conf.combos : [];
    const mode = conf.mode === 'choices' ? 'choices' : conf.mode === 'color' ? 'color' : 'fixed';
    let modelIndex = 0, sizeIndex = 0, comboIndex = 0, isGift = false;

    const modelWrap = $('#modalModelOptions');
    const modelPick = $('#modalModelPick');
    const sizeWrap = $('#modalAdvancedSizeOptions');
    const sizePick = $('#modalAdvancedSizePick');
    const comboWrap = $('#modalComboOptions');
    const comboPick = $('#modalComboPick');
    const fixedWrap = $('#modalFixedCombo');

    modelPick.style.display = models.length > 1 ? 'block' : 'none';
    sizePick.style.display = sizes.length > 1 || sizes[0] !== 'Único' ? 'block' : 'none';
    if (mode === 'fixed') {
      comboPick.style.display = 'none';
      fixedWrap.style.display = combos[0] ? 'block' : 'none';
    } else {
      comboPick.style.display = combos.length ? 'block' : 'none';
      fixedWrap.style.display = 'none';
      const comboTitle = comboPick.querySelector('b');
      if (comboTitle) {
        comboTitle.textContent = mode === 'color'
          ? 'Escolha a cor'
          : (combos.length > 1 ? 'Escolha a combinação de cores' : 'Cores desta peça');
      }
    }

    const basePrice = (mi, si, ci) => {
      const key = `${models[mi].id}::${sizes[si]}::${combos[ci]?.id || ''}`;
      const v = conf.prices?.[key];
      return v === undefined || v === null || !Number.isFinite(Number(v)) ? null : Number(v);
    };
    const comboDots = (combo) => `<span class="option-dots">${(combo?.filaments || []).map(f => `<span class="color-dot" style="--swatch:${filamentSwatch(f.color, f.colorHex)}"></span>`).join('')}</span>`;
    const comboColors = (combo) => (combo?.filaments || []).map(f => `${safeText(f.color)} ${safeText(f.material)}`).join(' + ');

    function renderAdvanced() {
      const src = models[modelIndex]?.image || p.image;
      $('#modalImg').innerHTML = src
        ? `<img src="${src}" alt="${safeText(models[modelIndex]?.name || p.name)}">`
        : `<div class="placeholder">sem foto · sob encomenda</div>`;

      modelWrap.innerHTML = models.map((m, i) => `<button type="button" class="variant-chip ${i === modelIndex ? 'selected' : ''}" data-model-index="${i}" aria-pressed="${i === modelIndex}">${safeText(m.name)}</button>`).join('');
      modelWrap.querySelectorAll('[data-model-index]').forEach(btn => btn.onclick = () => {
        modelIndex = Number(btn.dataset.modelIndex);
        renderAdvanced();
      });

      sizeWrap.innerHTML = sizes.map((label, i) => {
        const price = basePrice(modelIndex, i, comboIndex);
        return `<button type="button" class="option-card ${i === sizeIndex ? 'selected' : ''}" data-size-index="${i}" aria-pressed="${i === sizeIndex}">
          <span class="option-card-main"><b>${safeText(label)}</b></span>
          <span class="option-card-price">${price === null ? '—' : fmt(price)}</span>
        </button>`;
      }).join('');
      sizeWrap.querySelectorAll('[data-size-index]').forEach(btn => btn.onclick = () => {
        sizeIndex = Number(btn.dataset.sizeIndex);
        renderAdvanced();
      });

      if (mode !== 'fixed') {
        comboWrap.innerHTML = combos.map((c, i) => {
          const price = basePrice(modelIndex, sizeIndex, i);
          return `<button type="button" class="option-card combo-card ${i === comboIndex ? 'selected' : ''}" data-combo-index="${i}" aria-pressed="${i === comboIndex}">
            ${comboDots(c)}
            <span class="option-card-main"><b>${safeText(c.label || 'Opção')}</b><small>${comboColors(c)}</small></span>
            <span class="option-card-price">${price === null ? '—' : fmt(price)}</span>
          </button>`;
        }).join('');
        comboWrap.querySelectorAll('[data-combo-index]').forEach(btn => btn.onclick = () => {
          comboIndex = Number(btn.dataset.comboIndex);
          renderAdvanced();
        });
      } else {
        const fixed = combos[0];
        fixedWrap.innerHTML = fixed
          ? `<b>Filamentos desta peça</b><div class="fixed-combo-label">${(fixed.filaments || []).map(f => `<span><i class="color-dot" style="--swatch:${filamentSwatch(f.color, f.colorHex)}"></i>${safeText(f.color)} · ${safeText(f.material)}</span>`).join('')}</div>`
          : '';
      }

      paintGift(isGift);

      const base = basePrice(modelIndex, sizeIndex, comboIndex);
      if (base === null) {
        $('#modalPrice').textContent = 'Preço sob consulta';
        $('#modalPriceHint').textContent = 'Esta configuração ainda não tem uma receita completa no painel.';
        $('#modalCart').disabled = true;
      } else {
        const total = base + (isGift ? Number(conf.giftExtra || 0) : 0);
        $('#modalPrice').textContent = fmt(total);
        $('#modalPriceHint').textContent = conf.giftEnabled && isGift
          ? `Inclui ${fmt(Number(conf.giftExtra || 0))} pela embalagem de presente.`
          : 'Valor calculado com os filamentos e as regras atuais de precificação.';
        $('#modalCart').disabled = false;
      }
    }

    function chosenOptions() {
      const model = models[modelIndex], size = sizes[sizeIndex], combo = combos[comboIndex] || null;
      const base = basePrice(modelIndex, sizeIndex, comboIndex);
      const price = base === null ? null : base + (isGift ? Number(conf.giftExtra || 0) : 0);
      const parts = [];
      if (models.length > 1 || model.name !== 'Modelo principal') parts.push(`Modelo: ${model.name}`);
      if (size !== 'Único') parts.push(`Tamanho: ${size}`);
      if (combo?.label) parts.push(mode === 'color' ? `Cor: ${combo.label}` : `Filamentos: ${combo.label}`);
      if (isGift) parts.push('Embalagem para presente');
      return { model, size, combo, isGift, price, variant: parts.join(' · ') };
    }

    giftPick.querySelectorAll('[data-packaging]').forEach(btn => {
      btn.onclick = () => {
        isGift = btn.dataset.packaging === 'gift';
        renderAdvanced();
      };
    });
    $('#modalWhats').onclick = () => whatsProduct(p, chosenOptions());
    $('#modalCart').onclick = () => {
      const pick = chosenOptions();
      if (pick.price === null) return;
      addToCart(p.id, { price: pick.price, variant: pick.variant, model: pick.model });
      closeModal();
    };
    renderAdvanced();
  } else {
    $('#modalAdvancedOptions').style.display = 'none';
    $('#modalCart').disabled = false;
    const opts = (p.filamentOptions || []).map(resolveFilamentOption).filter(Boolean);
    const sizes = p.sizeOptions || [];
    let selectedFilamentIndex = opts.length ? 0 : -1;
    let sizeIndex = 0;
    let isGift = false;

    $('#modalFilamentChoice').style.display = opts.length ? 'block' : 'none';
    const filamentChoices = $('#modalFilamentOptions');
    filamentChoices.innerHTML = opts.map((o, i) => `<button type="button" class="color-choice ${i === 0 ? 'selected' : ''}" data-filament-index="${i}" aria-pressed="${i === 0}"><span class="color-dot" style="--swatch:${filamentSwatch(o.color, o.colorHex)}"></span><span class="color-choice-text"><b>${safeText(o.color)}</b><small>${safeText(o.material)}</small></span></button>`).join('');
    filamentChoices.querySelectorAll('.color-choice').forEach(btn => btn.addEventListener('click', () => {
      selectedFilamentIndex = Number(btn.dataset.filamentIndex);
      filamentChoices.querySelectorAll('.color-choice').forEach(item => {
        const active = item === btn;
        item.classList.toggle('selected', active);
        item.setAttribute('aria-pressed', String(active));
      });
    }));
    const selectedFilament = () => selectedFilamentIndex >= 0 ? opts[selectedFilamentIndex] : null;

    $('#modalSizeChoice').style.display = sizes.length ? 'block' : 'none';
    const sizeHost = $('#modalSizeOptions');
    sizeHost.innerHTML = sizes.map((o, i) => `<button type="button" class="option-card ${i === 0 ? 'selected' : ''}" data-size-index="${i}" aria-pressed="${i === 0}">
        <span class="option-card-main"><b>${safeText(o.size)}</b></span>
        <span class="option-card-price">${fmt(o.price)}</span>
      </button>`).join('');
    sizeHost.querySelectorAll('[data-size-index]').forEach(btn => btn.addEventListener('click', () => {
      sizeIndex = Number(btn.dataset.sizeIndex);
      sizeHost.querySelectorAll('.option-card').forEach(item => {
        const active = item === btn;
        item.classList.toggle('selected', active);
        item.setAttribute('aria-pressed', String(active));
      });
      updateLegacyPrice();
    }));

    const selectedSize = () => sizes.length ? sizes[sizeIndex] : null;
    const legacyChoice = () => {
      const filament = selectedFilament(), size = selectedSize();
      const parts = [];
      if (size) parts.push(`Tamanho: ${size.size}`);
      if (filament) parts.push(`Filamento: ${filament.color} · ${filament.material}`);
      if (isGift) parts.push('Embalagem para presente');
      const base = size ? Number(size.price) : Number(p.price);
      return { filament, size, isGift, price: base + (isGift ? Number(conf.giftExtra || 0) : 0), variant: parts.join(' · ') };
    };
    function updateLegacyPrice() {
      const pick = legacyChoice();
      $('#modalPrice').textContent = (p.priceLabel ? p.priceLabel + ' ' : '') + fmt(pick.price);
    }
    giftPick.querySelectorAll('[data-packaging]').forEach(btn => {
      btn.onclick = () => {
        isGift = btn.dataset.packaging === 'gift';
        paintGift(isGift);
        updateLegacyPrice();
      };
    });
    paintGift(false);
    updateLegacyPrice();
    $('#modalWhats').onclick = () => whatsProduct(p, legacyChoice());
    $('#modalCart').onclick = () => { addToCart(p.id, legacyChoice()); closeModal(); };
  }
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}
/* Produtos antigos podem guardar as cores como IDs de rolo (no banco) ou como
   objetos já resolvidos (catálogo público). Aqui os dois formatos funcionam. */
function resolveFilamentOption(option) {
  if (option && typeof option === 'object') {
    return { color: option.color || '', material: option.material || '', colorHex: option.colorHex || '' };
  }
  const id = Number(option);
  if (!id) return null;
  try {
    const saved = JSON.parse(store.get('mm_filaments', '[]'));
    const roll = Array.isArray(saved) ? saved.find(f => Number(f.dbId ?? f.id) === id) : null;
    if (roll) return { color: roll.color || '', material: roll.material || '', colorHex: roll.colorHex || '' };
  } catch (e) { /* sem dados locais */ }
  return null;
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
    if (!data.ok) return false;
    renderTestimonials(data.testimonialsEnabled ? data.testimonials : []);
    if (!Array.isArray(data.products) || !data.products.length) return true;

    PRODUCTS.length = 0;
    data.products.forEach(p => PRODUCTS.push(p));
    if (Array.isArray(data.categories) && data.categories.length) {
      applyCategories(data.categories);
    }
    if (data.config) Object.assign(STORE_CONFIG, data.config);
    renderTestimonials(data.testimonialsEnabled ? data.testimonials : []);
    return true;
  } catch (e) {
    return false;
  }
}

function renderTestimonials(reviews) {
  const section = document.getElementById('depoimentos');
  const target = document.getElementById('publicTestimonials');
  if (!section || !target) return;
  target.replaceChildren();
  if (!Array.isArray(reviews) || reviews.length === 0) {
    section.hidden = true;
    document.querySelectorAll('a[href="#depoimentos"]').forEach(link => { const li = link.closest('li'); if (li) li.remove(); else link.remove(); });
    return;
  }
  reviews.forEach(review => {
    const card = document.createElement('article');
    card.className = 'testimonial';
    const stars = document.createElement('div');
    stars.className = 'stars';
    stars.textContent = '★'.repeat(Math.max(1, Math.min(5, Number(review.rating) || 5)));
    const quote = document.createElement('span'); quote.className = 'quote-mark'; quote.textContent = '“';
    const text = document.createElement('p'); text.textContent = review.text;
    const who = document.createElement('div'); who.className = 'who';
    const avatar = document.createElement('div'); avatar.className = 'avatar'; avatar.textContent = String(review.name || '?').trim().split(/\\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase();
    const info = document.createElement('div');
    const name = document.createElement('div'); name.className = 'name'; name.textContent = review.name;
    const role = document.createElement('div'); role.className = 'role'; role.textContent = review.role || '';
    info.append(name, role); who.append(avatar, info); card.append(stars, quote, text, who); target.append(card);
  });
  section.hidden = false;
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
