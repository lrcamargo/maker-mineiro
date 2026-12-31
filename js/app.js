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
/* Um carrinho só para o site inteiro: o mesmo da loja de personalizados (/loja/). */
const CART_KEY = 'mm_loja_carrinho';
function loadCart() {
  try { const c = JSON.parse(store.get(CART_KEY, '[]')); return Array.isArray(c) ? c : []; }
  catch (e) { return []; }
}
let LOJA = null; // resposta de api/loja.php; sem ela, o site mostra os produtos e atende pelo WhatsApp

const state = {
  filter: 'all',
  search: '',
  loaded: false, // vira true quando o catálogo responde ou desiste de esperar
};

// ---------- Helpers ----------
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const fmt = (n) => STORE_CONFIG.currency + ' ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
const safeText = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// sem acento e em minúsculas: "reposicao" encontra "reposição"
const plain = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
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
  const q = plain(state.search.trim());
  if (q) list = list.filter(p => plain([p.name, p.description, categoryLabel(p.category)].join(' ')).includes(q));
  if (!list.length) {
    grid.innerHTML = '';
    empty.style.display = 'block';
    const wa = `<a href="https://wa.me/${safeText(STORE_CONFIG.whatsapp)}" target="_blank" rel="noopener">Fale com a gente pelo WhatsApp</a>`;
    empty.innerHTML = !state.loaded ? 'Carregando o catálogo…'
      : PRODUCTS.length ? 'Nenhuma peça encontrada com esse filtro.'
      : `O catálogo não abriu agora. ${wa} ou <button type="button" class="link-btn" id="catalogRetry">tente de novo</button>.`;
    return;
  }
  empty.style.display = 'none';
  grid.innerHTML = list.map(cardHTML).join('');
  keepPartner();
}

const canBuy = (p) => !!LOJA && !p.link && p.soOrcamento === false;

function cardImage(p) {
  if (p.images) return `<div class="kit-fotos">${p.images.map(src => `<img src="${safeText(src)}" alt="" loading="lazy">`).join('')}</div>`;
  return p.image ? `<img src="${safeText(p.image)}" alt="${safeText(p.name)}" loading="lazy">` : `<div class="placeholder">sem foto<br>sob encomenda</div>`;
}

function cardHTML(p) {
  const id = safeText(p.id);
  // personalizados e kits: a compra acontece no gerador
  if (p.link) {
    return `
    <article class="product-card card-loja">
      <a class="product-img" href="${safeText(p.link)}" tabindex="-1" aria-hidden="true">${cardImage(p)}</a>
      <div class="product-body">
        <div class="product-cat">${p.kit ? 'Kit com desconto' : p.quote ? 'Sob orçamento' : 'Personalize em 3D'}</div>
        <h3 class="product-title">${safeText(p.name)}</h3>
        <p class="product-desc">${safeText(p.description)}</p>
        <div class="product-meta"><div class="product-price">${p.quote ? 'Valor conforme a peça' : `<span class="from">A partir de</span>${fmt(p.price)}${p.oldPrice ? ` <s>${fmt(p.oldPrice)}</s>` : ''}`}</div></div>
        <div class="product-actions"><a class="btn btn-primary btn-sm" href="${safeText(p.link)}" aria-label="${p.kit ? 'Montar' : p.quote ? 'Contar sua ideia' : 'Personalizar e comprar'}: ${safeText(p.name)}">${p.kit ? 'Montar este kit' : p.quote ? 'Contar sua ideia' : 'Personalizar e comprar'}</a></div>
      </div>
    </article>`;
  }
  const sizeOptions = p.sizeOptions || [];
  const config = p.productConfiguration || {};
  const computedPrices = Object.values(config.prices || {}).map(Number).filter(v => Number.isFinite(v) && v > 0);
  const hasChoices = !!config.enabled || !!Object.keys(p.embalagens || {}).length || sizeOptions.length || (p.filamentOptions || []).length;
  // o menor preço entre as opções; "A partir de" só quando elas têm preços diferentes
  const optionPrices = config.enabled ? computedPrices : sizeOptions.map(o => Number(o.price)).filter(v => v > 0);
  const cardPrice = optionPrices.length ? Math.min(...optionPrices) : Number(p.price);
  const fromLabel = new Set(optionPrices).size > 1 ? 'A partir de' : optionPrices.length ? '' : p.priceLabel;
  const main = canBuy(p)
    ? `<button class="btn btn-primary btn-sm" data-${hasChoices ? 'open' : 'buy'}="${id}">${hasChoices ? 'Escolher e comprar' : 'Comprar'}</button>`
    : `<button class="btn btn-primary btn-sm" data-quote="${id}">Pedir orçamento</button>`;
  return `
    <article class="product-card" data-id="${id}">
      <div class="product-img">
        ${cardImage(p)}
        ${productBadge(p.type, p)}
      </div>
      <div class="product-body">
        <div class="product-cat">${safeText(categoryLabel(p.category))}</div>
        <h3 class="product-title">${safeText(p.name)}</h3>
        <p class="product-desc">${safeText(p.description)}</p>
        <div class="product-meta">
          <div class="product-price">
            ${fromLabel ? `<span class="from">${safeText(fromLabel)}</span>` : ''}
            ${!(cardPrice > 0) || (config.enabled && !computedPrices.length) ? 'Preço sob consulta' : fmt(cardPrice)}
          </div>
        </div>
        <div class="product-actions">
          <button class="btn btn-ghost btn-sm" data-open="${id}">Detalhes</button>
          ${main}
        </div>
      </div>
    </article>
  `;
}

// um só ouvinte para todos os cartões, no catálogo e nas campanhas
document.addEventListener('click', e => {
  const b = e.target.closest('[data-open],[data-buy],[data-quote]');
  if (!b) return;
  if (b.dataset.open) openProduct(b.dataset.open);
  else if (b.dataset.buy) addToCart(b.dataset.buy);
  else { const p = PRODUCTS.find(x => x.id === b.dataset.quote); if (p) whatsProduct(p); }
});

// ---------- Personalizados, kits e campanhas ----------
// desiste depois de 12 segundos, para a página não esperar para sempre
async function fetchJSON(url) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12000);
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: stop.signal });
    return await r.json();
  } finally { clearTimeout(timer); }
}
async function loadLoja() {
  if (location.protocol === 'file:') return;
  try {
    const d = await fetchJSON('api/loja.php?action=catalogo');
    if (d.ok) LOJA = d;
  } catch (e) { /* sem a loja, o site segue com o catálogo e o WhatsApp */ }
}
function addLojaProducts() {
  if (!LOJA) return;
  const foto = (id) => `volta-as-aulas/fotos/${id}.webp`;
  const vendaveis = new Set(LOJA.personalizaveis.map(p => p.id));
  const kits = LOJA.kits.filter(k => k.pecas.every(id => vendaveis.has(id)));
  kits.forEach(k => PRODUCTS.push({ id: 'kit:' + k.id, kit: true, name: k.nome, category: 'kits', price: k.aPartir, oldPrice: k.avulso, description: k.frase, images: k.pecas.map(foto), link: 'loja/#kit-' + encodeURIComponent(k.id) }));
  LOJA.personalizaveis.forEach(p => PRODUCTS.push({ id: 'loja:' + p.id, name: p.nome, category: 'personalizado', price: p.aPartir, description: p.resumo, image: foto(p.id), link: 'loja/#p-' + p.id }));
  if (!(LOJA.desligados || []).includes('sob-medida')) PRODUCTS.push({ id: 'loja:sob-medida', quote: true, name: 'Peça sob medida', category: 'sob-medida', price: 0, description: 'Você manda o arquivo 3D ou conta o que precisa, e a gente faz a modelagem e imprime.', image: 'images/padrao-camadas.png', link: 'loja/#sob-medida' });
  if (PRODUCTS.some(p => p.quote) && !CATEGORIES.some(c => c.id === 'sob-medida')) CATEGORIES.push({ id: 'sob-medida', label: 'Sob medida' });
  if (kits.length) CATEGORIES.splice(1, 0, { id: 'kits', label: 'Kits' });
  if (!CATEGORIES.some(c => c.id === 'personalizado')) CATEGORIES.splice(1, 0, { id: 'personalizado', label: 'Personalizados' });
}
function renderCampaigns() {
  const host = $('#campanhas'), nav = $('#navCampanhas');
  if (!host || !LOJA) return;
  const url = (c) => c.id === 'volta-as-aulas' ? 'volta-as-aulas/' : 'loja/#campanha-' + encodeURIComponent(c.id);
  const find = (i) => PRODUCTS.find(p => p.id === (i.startsWith('kit:') ? i : i.startsWith('cat:') ? i.slice(4) : 'loja:' + i));
  const list = LOJA.campanhas.map(c => ({ ...c, produtos: c.itens.map(find).filter(Boolean) })).filter(c => c.produtos.length);
  host.innerHTML = list.map(c => `
    <section class="section campanha" id="campanha-${safeText(c.id)}">
      <div class="container">
        <div class="campanha-topo">
          <div><h2>${safeText(c.titulo)}</h2><p>${safeText(c.texto)}</p></div>
          <a class="btn btn-primary" href="${url(c)}">Ver tudo de ${safeText(c.nome)}</a>
        </div>
        <div class="products-grid campanha-grade">${c.produtos.slice(0, 4).map(cardHTML).join('')}</div>
      </div>
    </section>`).join('');
  if (nav) nav.innerHTML = list.slice(0, 2).map(c => `<a href="${url(c)}">${safeText(c.nome)}</a>`).join('');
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
function renderFilters() {
  // só categorias que têm produto
  const list = CATEGORIES.filter(c => c.id === 'all' || PRODUCTS.some(p => p.category === c.id));
  $('#filters').innerHTML = list.length < 2 ? '' : list.map(c =>
    `<button type="button" class="filter-btn ${c.id === state.filter ? 'active' : ''}" aria-pressed="${c.id === state.filter}" data-cat="${safeText(c.id)}">${safeText(c.label)}</button>`
  ).join('');
}
function initFilters() {
  const wrap = $('#filters');
  wrap.addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    state.filter = btn.dataset.cat;
    $$('.filter-btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
    renderProducts();
  });
  const search = $('#searchInput');
  search.addEventListener('input', e => { state.search = e.target.value; renderProducts(); });
}

// ---------- Product modal ----------
function openProduct(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  if (p.link) { location.href = p.link; return; }
  const modal = $('#productModal');
  $('#modalCart').style.display = canBuy(p) ? '' : 'none';
  $('#modalImg').innerHTML = p.image ? `<img src="${safeText(p.image)}" alt="${safeText(p.name)}">` : `<div class="placeholder">sem foto</div>`;
  $('#modalTitle').textContent = p.name;
  $('#modalCat').textContent = categoryLabel(p.category) + ' · ' + (p.type === 'custom' ? 'Personalizado' : p.type === 'stock' ? 'Em estoque' : 'Sob encomenda');
  $('#modalDesc').textContent = p.description;
  $('#modalPrice').textContent = (p.priceLabel ? p.priceLabel + ' ' : '') + fmt(p.price);
  const specs = $('#modalSpecs');
  specs.innerHTML = Object.entries(p.specs || {}).map(([k, v]) =>
    `<div class="modal-spec"><div class="k">${safeText(k)}</div><div class="v">${safeText(v)}</div></div>`
  ).join('');

  const conf = p.productConfiguration || {}, medidas = conf.medidas || {};
  if (medidas['Único']) specs.insertAdjacentHTML('afterbegin', `<div class="modal-spec"><div class="k">Tamanho</div><div class="v">${safeText(medidas['Único'])}</div></div>`);
  const sizeNote = (t) => medidas[t] ? `<small>${safeText(medidas[t])}</small>` : '';
  // peças prontas: null quando não dá para afirmar nada sobre a opção
  const ready = (keys) => {
    if (!p.trackStock) return null;
    const have = p.stockVariants || {};
    if (!Object.keys(have).length) return Number(p.stockQty) > 0 && keys.many ? null : Number(p.stockQty);
    return keys.reduce((s, k) => s + Number(have[k] || 0), 0);
  };
  const paintReady = (n) => {
    $('#modalStockHint').textContent = n === null ? '' : n > 0 ? 'Pronta entrega nesta opção.' : 'Nesta opção, imprimimos sob encomenda.';
  };
  const many = (keys, on) => Object.assign(keys, { many: on });
  const giftPick = $('#modalPackagingPick');
  // embalagens de presente do tamanho escolhido; a comum já está no preço
  let packId = '';
  const packsFor = (size) => (p.embalagens || {})[size || 'Único'] || [];
  const packOf = (size) => packsFor(size).find(e => e.id === packId) || null;
  const paintPacks = (size, onChange) => {
    const list = packsFor(size);
    if (!packOf(size)) packId = '';
    giftPick.style.display = list.length ? 'block' : 'none';
    $('#modalPackagingOptions').innerHTML = [{ id: '', nome: 'Comum · incluída' }, ...list].map(e =>
      `<button type="button" class="variant-chip ${e.id === packId ? 'selected' : ''}" data-packaging="${safeText(e.id)}" aria-pressed="${e.id === packId}">${safeText(e.nome)}${e.id ? ` · + ${fmt(e.valor)}` : ''}</button>`).join('');
    giftPick.querySelectorAll('[data-packaging]').forEach(btn => { btn.onclick = () => { packId = btn.dataset.packaging; onChange(); }; });
  };

  if (conf.enabled) {
    $('#modalAdvancedOptions').style.display = 'block';
    $('#modalFilamentChoice').style.display = 'none';
    $('#modalSizeChoice').style.display = 'none';
    const models = conf.models?.length ? conf.models : [{ id: 'main', name: 'Modelo principal', image: '' }];
    const sizes = conf.sizes?.length ? conf.sizes : ['Único'];
    const combos = conf.combos?.length ? conf.combos : [];
    const mode = conf.mode === 'choices' ? 'choices' : conf.mode === 'color' ? 'color' : 'fixed';
    let modelIndex = 0, sizeIndex = 0, comboIndex = 0;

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
        ? `<img src="${safeText(src)}" alt="${safeText(models[modelIndex]?.name || p.name)}">`
        : `<div class="placeholder">sem foto</div>`;

      modelWrap.innerHTML = models.map((m, i) => `<button type="button" class="variant-chip ${i === modelIndex ? 'selected' : ''}" data-model-index="${i}" aria-pressed="${i === modelIndex}">${safeText(m.name)}</button>`).join('');
      modelWrap.querySelectorAll('[data-model-index]').forEach(btn => btn.onclick = () => {
        modelIndex = Number(btn.dataset.modelIndex);
        renderAdvanced();
      });

      sizeWrap.innerHTML = sizes.map((label, i) => {
        const price = basePrice(modelIndex, i, comboIndex);
        return `<button type="button" class="option-card ${i === sizeIndex ? 'selected' : ''}" data-size-index="${i}" aria-pressed="${i === sizeIndex}">
          <span class="option-card-main"><b>${safeText(label)}</b>${sizeNote(label)}</span>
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

      paintPacks(sizes[sizeIndex], renderAdvanced);
      const pack = packOf(sizes[sizeIndex]);

      paintReady(ready(many([`${models[modelIndex].id}::${sizes[sizeIndex]}::${combos[comboIndex]?.id || ''}`], models.length * sizes.length * (mode === 'fixed' ? 1 : combos.length) > 1)));
      const base = basePrice(modelIndex, sizeIndex, comboIndex);
      if (base === null) {
        $('#modalPrice').textContent = 'Preço sob consulta';
        $('#modalPriceHint').textContent = 'Consulte o valor pelo WhatsApp.';
        $('#modalCart').disabled = true;
      } else {
        $('#modalPrice').textContent = fmt(base + (pack ? pack.valor : 0));
        $('#modalPriceHint').textContent = pack ? `Inclui ${fmt(pack.valor)} da embalagem ${pack.nome}.` : 'Embalagem comum incluída.';
        $('#modalCart').disabled = false;
      }
    }

    function chosenOptions() {
      const model = models[modelIndex], size = sizes[sizeIndex], combo = combos[comboIndex] || null;
      const base = basePrice(modelIndex, sizeIndex, comboIndex);
      const pack = packOf(size);
      const price = base === null ? null : base + (pack ? pack.valor : 0);
      const parts = [];
      if (models.length > 1 || model.name !== 'Modelo principal') parts.push(`Modelo: ${model.name}`);
      if (size !== 'Único') parts.push(`Tamanho: ${size}`);
      if (combo?.label) parts.push(mode === 'color' ? `Cor: ${combo.label}` : `Filamentos: ${combo.label}`);
      return { model, size, combo, pack, price, variant: parts.join(' · ') };
    }

    $('#modalWhats').onclick = () => whatsProduct(p, chosenOptions());
    $('#modalCart').onclick = () => {
      const pick = chosenOptions();
      if (pick.price === null) return;
      addToCart(p.id, { variant: pick.variant, image: pick.model.image, embalagem: pick.pack?.id, opcoes: { modelo: pick.model.id, tamanho: pick.size, combo: pick.combo?.id || '' } });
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
    $('#modalPriceHint').textContent = '';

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
      updateLegacyPrice();
    }));
    const selectedFilament = () => selectedFilamentIndex >= 0 ? opts[selectedFilamentIndex] : null;

    $('#modalSizeChoice').style.display = sizes.length ? 'block' : 'none';
    const sizeHost = $('#modalSizeOptions');
    sizeHost.innerHTML = sizes.map((o, i) => `<button type="button" class="option-card ${i === 0 ? 'selected' : ''}" data-size-index="${i}" aria-pressed="${i === 0}">
        <span class="option-card-main"><b>${safeText(o.size)}</b>${sizeNote(o.size)}</span>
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
      const base = size ? Number(size.price) : Number(p.price), pack = packOf(size?.size);
      return { filament, size, pack, price: base + (pack ? pack.valor : 0), variant: parts.join(' · ') };
    };
    function updateLegacyPrice() {
      paintPacks(selectedSize()?.size, updateLegacyPrice);
      const pick = legacyChoice();
      $('#modalPrice').textContent = (p.priceLabel && !sizes.length ? p.priceLabel + ' ' : '') + fmt(pick.price);
      const t = pick.size?.size || 'Único', ids = pick.filament?.ids || [];
      paintReady(ready(many(opts.length ? ids.map(id => `::${t}::f${id}`) : [`::${t}::`], Math.max(1, sizes.length) * Math.max(1, opts.length) > 1)));
    }
    updateLegacyPrice();
    $('#modalWhats').onclick = () => whatsProduct(p, legacyChoice());
    $('#modalCart').onclick = () => {
      const pick = legacyChoice();
      addToCart(p.id, { variant: pick.variant, embalagem: pick.pack?.id, opcoes: { tamanho: pick.size?.size || '', cor: pick.filament?.color || '', material: pick.filament?.material || '' } });
      closeModal();
    };
  }
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}
/* Produtos antigos podem guardar as cores como IDs de rolo (no banco) ou como
   objetos já resolvidos (catálogo público). Aqui os dois formatos funcionam. */
function resolveFilamentOption(option) {
  if (option && typeof option === 'object') {
    return { color: option.color || '', material: option.material || '', colorHex: option.colorHex || '', ids: option.ids || [] };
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

// Teclado na janela do produto: o foco entra ao abrir, volta ao fechar, e Esc fecha.
function initModalKeyboard() {
  const overlay = $('#productModal');
  let opener = null, wasOpen = false;
  new MutationObserver(() => {
    const open = overlay.classList.contains('open');
    if (open === wasOpen) return;
    wasOpen = open;
    if (open) { opener = document.activeElement; $('#modalClose').focus(); }
    else if (opener?.isConnected) opener.focus({ preventScroll: true });
  }).observe(overlay, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('keydown', e => {
    if (!overlay.classList.contains('open')) return;
    if (e.key === 'Escape') return closeModal();
    if (e.key !== 'Tab') return;
    const items = $$('button, a[href], input, select, textarea', overlay).filter(el => !el.disabled && el.offsetParent);
    const first = items[0], last = items[items.length - 1];
    if (!overlay.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}

// ---------- Cart ----------
// O preço não vai no carrinho: quem calcula é o servidor, com as opções escolhidas.
function addToCart(id, pick = null) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p || !canBuy(p)) return;
  const hasChoices = !!p.productConfiguration?.enabled || !!Object.keys(p.embalagens || {}).length || (p.filamentOptions || []).length || (p.sizeOptions || []).length;
  if (hasChoices && !pick) return openProduct(id);
  const opcoes = pick?.opcoes || {}, cart = loadCart();
  const same = cart.find(i => i.catalogo === id && JSON.stringify(i.opcoes) === JSON.stringify(opcoes) && (i.embalagem || '') === (pick?.embalagem || ''));
  if (same) same.qtd = Math.min(99, same.qtd + 1);
  else cart.push({ uid: Math.random().toString(36).slice(2, 10), catalogo: id, opcoes, embalagem: pick?.embalagem, nome: p.name, variante: pick?.variant || '', img: pick?.image || p.image || '', qtd: 1 });
  store.set(CART_KEY, JSON.stringify(cart));
  updateCartUI();
  toast(loadCart().length ? 'No carrinho: ' + p.name : 'Este navegador não guardou o carrinho. Fale com a gente pelo WhatsApp.');
}

function updateCartUI() {
  const badge = $('#cartBadge');
  const count = loadCart().reduce((s, i) => s + (Number(i.qtd) || 0), 0);
  badge.textContent = count;
  badge.style.display = count ? 'grid' : 'none';
}

function whatsProduct(p, choices = {}) {
  const filament = choices.filament;
  const size = choices.size;
  const pack = choices.pack ? `embalagem ${choices.pack.nome}` : '';
  const details = [choices.variant, pack].filter(Boolean).join(' · ') || [size ? `tamanho ${size.size}` : '', filament ? `cor ${filament.color} (${filament.material})` : ''].filter(Boolean).join(', ');
  const price = Object.prototype.hasOwnProperty.call(choices, 'price') ? choices.price : (size ? Number(size.price) : Number(p.price));
  const priceText = price === null || !Number.isFinite(Number(price)) ? 'a confirmar' : fmt(price);
  const msg = encodeURIComponent(`Olá! Tenho interesse no produto: ${p.name} (${priceText}).${details ? ` Opções: ${details}.` : ''} Poderia me dar mais informações?`);
  const url = `https://wa.me/${STORE_CONFIG.whatsapp}?text=${msg}`;
  if (!window.open(url, '_blank')) location.href = url; // janela bloqueada: abre nesta mesma
}
window.whatsProduct = whatsProduct;

// ---------- FAQ ----------
function initFAQ() {
  $$('.faq-item').forEach((item, i) => {
    const q = item.querySelector('.faq-q'), a = item.querySelector('.faq-a');
    a.id = 'faq-' + (i + 1);
    q.setAttribute('aria-controls', a.id);
    q.setAttribute('aria-expanded', 'false');
    q.addEventListener('click', () => q.setAttribute('aria-expanded', String(item.classList.toggle('open'))));
  });
}

// ---------- Contact form ----------
function initContactForm() {
  const form = $('#contactForm');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    let msg = `Olá! Meu nome é ${data.name}.\n`;
    if (data.email) msg += `Email: ${data.email}\n`;
    if (data.phone) msg += `Telefone: ${data.phone}\n`;
    if (data.subject) msg += `Assunto: ${data.subject}\n`;
    msg += `\nMensagem:\n${data.message}`;
    // o site não envia nada sozinho: a mensagem só sai quando a pessoa toca em enviar no WhatsApp
    const url = `https://wa.me/${STORE_CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`;
    const opened = window.open(url, '_blank');
    const note = $('#contactNote');
    note.textContent = opened ? 'Abrimos o WhatsApp com a sua mensagem pronta. Falta tocar em enviar por lá. ' : 'O navegador não deixou abrir o WhatsApp sozinho. ';
    const link = document.createElement('a');
    link.href = url; link.target = '_blank'; link.rel = 'noopener';
    link.textContent = opened ? 'Não abriu? Toque aqui.' : 'Toque aqui para abrir com a sua mensagem.';
    note.append(link);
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
    toggle.setAttribute('aria-expanded', String(open));
  };

  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  overlay?.addEventListener('click', () => setOpen(false));
  $$('#mainNav a').forEach(a => a.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false);
  });
}

// ---------- Catálogo vindo do servidor (PHP + MySQL) ----------
// Sem resposta (site aberto como arquivo, servidor fora do ar), a área do
// catálogo mostra um aviso com o WhatsApp.
async function loadRemoteCatalog() {
  if (location.protocol === 'file:') return false;
  try {
    const data = await fetchJSON('api/public.php');
    if (!data.ok) return false;
    if (data.config) Object.assign(STORE_CONFIG, data.config);
    PRODUCTS.length = 0;
    (Array.isArray(data.products) ? data.products : []).forEach(p => {
      // com estoque controlado, "em estoque" ou "sob encomenda" segue a quantidade
      if (p.trackStock && p.type !== 'custom') p.type = Number(p.stockQty) > 0 ? 'stock' : 'order';
      PRODUCTS.push(p);
    });
    if (Array.isArray(data.categories) && data.categories.length) {
      applyCategories(data.categories);
    }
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
    const avatar = document.createElement('div'); avatar.className = 'avatar'; avatar.textContent = String(review.name || '?').trim().split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase();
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
  mostrarEmpresa(STORE_CONFIG);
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
async function loadCatalog() {
  state.loaded = false;
  renderProducts();
  await Promise.all([loadRemoteCatalog(), loadLoja()]);
  state.loaded = true;
  addLojaProducts();
  renderCampaigns();
  renderStoreInfo();
  renderFilters();
  renderProducts();
  keepPartner();
}
// guarda a papelaria também quando o cliente entra pela página principal
function keepPartner() {
  const parceiro = new URLSearchParams(location.search).get('parceiro');
  if (!parceiro) return;
  $$('a[href^="loja/"], a[href^="volta-as-aulas/"]').forEach(a => {
    const [path, hash] = a.getAttribute('href').split('#');
    if (!path.includes('?')) a.setAttribute('href', `${path}?parceiro=${encodeURIComponent(parceiro)}${hash ? '#' + hash : ''}`);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  // menu, contatos e formulário funcionam já, sem esperar o servidor
  renderStoreInfo();
  initFilters();
  initModalKeyboard();
  initFAQ();
  initContactForm();
  initMenu();
  updateCartUI();
  window.addEventListener('pageshow', updateCartUI);
  keepPartner();
  $('#productsEmpty').addEventListener('click', e => { if (e.target.id === 'catalogRetry') loadCatalog(); });

  // Modal close
  $('#modalClose')?.addEventListener('click', closeModal);
  $('#productModal')?.addEventListener('click', e => { if (e.target.id === 'productModal') closeModal(); });
  // Smooth scroll for anchors
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    if (id.length > 1) { e.preventDefault(); document.querySelector(id)?.scrollIntoView?.({ behavior: 'smooth' }); }
  }));

  // quem já rolou a página enquanto o catálogo carregava não é puxado de volta
  let moved = false;
  ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(t => window.addEventListener(t, () => { moved = true; }, { once: true, passive: true }));
  await loadCatalog();
  const pedido = new URLSearchParams(location.search).get('produto');
  if (pedido) openProduct(pedido);
  else if (!moved && location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
