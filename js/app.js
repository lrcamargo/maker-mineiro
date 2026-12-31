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
  ouro: '#C99A2E', natural: '#E8DFC9', madeira: '#C09A6B', terracota: '#B45B3E',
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
/** As escolhas do produto num formato só, venha ele do cadastro com receita ou do cadastro simples. */
function productChoices(p) {
  const conf = p.productConfiguration || {};
  if (conf.enabled) {
    const models = conf.models?.length ? conf.models : [{ id: 'main', name: 'Modelo principal', image: '' }];
    const sizes = conf.sizes?.length ? conf.sizes : ['Único'];
    const colors = (conf.combos || []).map(c => ({ id: c.id, label: c.label, filaments: c.filaments || [] }));
    const fixed = !['choices', 'color'].includes(conf.mode);
    const key = (m, t, c) => `${models[m].id}::${sizes[t]}::${colors[c]?.id || ''}`;
    return {
      models, sizes, colors, fixed, colorWord: conf.mode === 'color' ? 'Cor' : 'Cores',
      price: (m, t, c) => { const v = conf.prices?.[key(m, t, c)]; return v == null || !Number.isFinite(Number(v)) ? null : Number(v); },
      keys: (m, t, c) => [key(m, t, c)],
      options: (m, t, c) => ({ modelo: models[m].id, tamanho: sizes[t], combo: colors[c]?.id || '' }),
    };
  }
  const list = p.sizeOptions || [], opts = (p.filamentOptions || []).map(resolveFilamentOption).filter(Boolean);
  const sizes = list.length ? list.map(o => o.size) : ['Único'];
  const colors = opts.map(o => ({ label: `${o.color} · ${o.material}`, filaments: [o], ids: o.ids }));
  return {
    models: [{ id: '', name: 'Modelo principal', image: '' }], sizes, colors, fixed: false, colorWord: 'Cor', label: p.priceLabel && !list.length ? p.priceLabel : '',
    price: (m, t) => { const v = Number(list.length ? list[t].price : p.price); return v > 0 ? v : null; },
    keys: (m, t, c) => opts.length ? opts[c].ids.map(id => `::${sizes[t]}::f${id}`) : [`::${sizes[t]}::`],
    options: (m, t, c) => ({ tamanho: list.length ? sizes[t] : '', cor: opts[c]?.color || '', material: opts[c]?.material || '' }),
  };
}

function openProduct(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  if (p.link) { location.href = p.link; return; }
  const o = productChoices(p), medidas = p.productConfiguration?.medidas || {};
  let model = 0, size = 0, color = 0, pack = '', qty = 1;
  // abre na primeira opção que tem preço
  if (o.price(0, 0, 0) === null) o.sizes.some((_, t) => (o.colors.length ? o.colors : [0]).some((_, c) => o.price(0, t, c) !== null && ([size, color] = [t, c])));

  $('#modalTitle').textContent = p.name;
  $('#modalCat').textContent = categoryLabel(p.category);
  $('#modalDesc').textContent = p.description || '';
  const specs = Object.entries(p.specs || {});
  if (medidas['Único']) specs.unshift(['Tamanho', medidas['Único']]);
  $('#modalSpecs').innerHTML = specs.map(([k, v]) => `<div><dt>${safeText(k)}</dt><dd>${safeText(v)}</dd></div>`).join('');
  $('#modalAbout').hidden = !p.description && !specs.length;
  const buyable = canBuy(p);
  $('#modalQtyBox').hidden = $('#modalCart').hidden = !buyable;
  $('#modalWhats').textContent = buyable ? 'Tirar dúvida' : 'Pedir orçamento';

  const dots = (c) => `background:${c.filaments.length > 1 ? `conic-gradient(${c.filaments.map((f, i, l) => `${stripe(f)} ${i * 360 / l.length}deg ${(i + 1) * 360 / l.length}deg`).join(',')})` : filamentSwatch(c.filaments[0]?.color, c.filaments[0]?.colorHex)}`;
  // dentro do gradiente só cabe cor lisa; filamento de duas cores entra pelo primeiro tom
  const stripe = (f) => (filamentSwatch(f.color, f.colorHex).match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/i) || ['#C9BFA9'])[0];
  const colorNames = (c) => c.filaments.map(f => f.color).join(' + ');
  // peças prontas: null quando não dá para afirmar nada sobre a opção
  const ready = () => {
    if (!p.trackStock) return null;
    const have = p.stockVariants || {}, versions = o.models.length * o.sizes.length * (o.fixed ? 1 : Math.max(1, o.colors.length));
    if (!Object.keys(have).length) return Number(p.stockQty) > 0 && versions > 1 ? null : Number(p.stockQty);
    return o.keys(model, size, color).reduce((s, k) => s + Number(have[k] || 0), 0);
  };
  const packs = () => (p.embalagens || {})[o.sizes[size]] || [];
  const packOf = () => packs().find(e => e.id === pack) || null;

  /** Um grupo de escolhas; o foco volta ao mesmo botão depois de redesenhar. */
  const group = (sel, title, current, buttons, pick) => {
    const box = $(sel), host = box.querySelector('div'), had = host.contains(document.activeElement) ? document.activeElement.dataset.i : null;
    box.hidden = !buttons.length;
    box.querySelector('legend').firstChild.textContent = title;
    box.querySelector('legend span').textContent = current ? `: ${current}` : '';
    host.innerHTML = buttons.join('');
    host.querySelectorAll('button').forEach(b => { b.onclick = () => { pick(b.dataset.i); draw(); }; });
    if (had !== null) host.querySelector(`[data-i="${CSS.escape(had)}"]`)?.focus();
  };
  const chip = (i, on, text, note = '', off = false) => `<button type="button" class="pm-chip" data-i="${safeText(i)}" aria-pressed="${on}" ${off ? 'disabled' : ''}><b>${safeText(text)}</b>${note ? `<small>${safeText(note)}</small>` : ''}</button>`;

  const chosen = () => {
    const base = o.price(model, size, color), extra = packOf(), m = o.models[model], c = o.fixed ? null : o.colors[color], parts = [];
    if (o.models.length > 1 || m.name !== 'Modelo principal') parts.push(`Modelo: ${m.name}`);
    if (o.sizes[size] !== 'Único') parts.push(`Tamanho: ${o.sizes[size]}`);
    if (c) parts.push(`${o.colorWord}: ${c.label || colorNames(c)}`);
    return { pack: extra, image: m.image, price: base === null ? null : base + (extra ? extra.valor : 0), variant: parts.join(' · '), opcoes: o.options(model, size, color) };
  };

  let photo;
  function draw() {
    const src = o.models[model].image || p.image;
    if (src !== photo) { photo = src; $('#modalImg').innerHTML = src ? `<img src="${safeText(src)}" alt="${safeText(p.name)}">` : '<div class="placeholder">sem foto</div>'; }
    if (!packOf()) pack = '';
    const prices = o.sizes.map((_, t) => o.price(model, t, color)), varies = new Set(prices).size > 1;
    group('#modalModelPick', 'Modelo', o.models[model].name, o.models.length > 1 ? o.models.map((m, i) => chip(i, i === model, m.name)) : [], i => { model = +i; });
    group('#modalSizePick', 'Tamanho', '', o.sizes.length > 1 || o.sizes[0] !== 'Único' ? o.sizes.map((t, i) => chip(i, i === size, t, [medidas[t], varies && prices[i] !== null && fmt(prices[i])].filter(Boolean).join(' · '), prices[i] === null && i !== size)) : [], i => { size = +i; });
    const c = o.colors[color], colorPrices = o.colors.map((_, i) => o.price(model, size, i)), colorVaries = new Set(colorPrices).size > 1;
    group('#modalColorPick', o.colorWord, c && (c.label || colorNames(c)) + (c.filaments.length > 1 && c.label ? ` (${colorNames(c)})` : ''), o.fixed ? [] : o.colors.map((x, i) =>
      `<button type="button" class="pm-cor" data-i="${i}" aria-pressed="${i === color}" aria-label="${safeText(x.label || colorNames(x))}${colorVaries && colorPrices[i] !== null ? ', ' + safeText(fmt(colorPrices[i])) : ''}" title="${safeText(x.label || colorNames(x))}"><i style="${dots(x)}"></i>${colorVaries ? `<small>${colorPrices[i] === null ? '—' : fmt(colorPrices[i])}</small>` : ''}</button>`), i => { color = +i; });
    $('#modalFixedColors').innerHTML = o.fixed && c ? `<span>Cores da peça:</span> ${c.filaments.map(f => `<span><i style="background:${filamentSwatch(f.color, f.colorHex)}"></i>${safeText(f.color)}</span>`).join('')}` : '';
    group('#modalPackPick', 'Embalagem', '', packs().length ? [chip('', !pack, 'Comum', 'incluída'), ...packs().map(e => chip(e.id, e.id === pack, e.nome, '+ ' + fmt(e.valor)))] : [], i => { pack = i; });
    const n = buyable ? ready() : null, pick = chosen();
    $('#modalStockHint').textContent = n === null ? '' : n > 0 ? 'Pronta entrega nesta opção.' : 'Nesta opção, imprimimos sob encomenda.';
    $('#modalPrice').textContent = pick.price === null ? 'Preço sob consulta' : (o.label ? o.label + ' ' : '') + fmt(pick.price);
    $('#modalPriceHint').textContent = pick.price === null ? 'Consulte o valor pelo WhatsApp.' : pick.pack ? `com a embalagem ${pick.pack.nome}` : '';
    $('#modalQty').textContent = qty;
    $('#modalLess').disabled = qty < 2;
    $('#modalMore').disabled = qty > 98;
    $('#modalCart').disabled = pick.price === null;
    $('#modalCart').textContent = pick.price === null ? 'Pôr no carrinho' : `Pôr no carrinho · ${fmt(pick.price * qty)}`;
  }
  $('#modalLess').onclick = () => { qty = Math.max(1, qty - 1); draw(); };
  $('#modalMore').onclick = () => { qty = Math.min(99, qty + 1); draw(); };
  $('#modalWhats').onclick = () => whatsProduct(p, chosen());
  $('#modalCart').onclick = () => {
    const pick = chosen();
    if (pick.price === null) return;
    addToCart(p.id, { ...pick, embalagem: pick.pack?.id, qtd: qty });
    closeModal();
  };
  draw();
  const modal = $('#productModal');
  modal.classList.add('open');
  modal.querySelector('.modal').scrollTop = 0;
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
  const n = pick?.qtd || 1;
  if (same) same.qtd = Math.min(99, same.qtd + n);
  else cart.push({ uid: Math.random().toString(36).slice(2, 10), catalogo: id, opcoes, embalagem: pick?.embalagem, nome: p.name, variante: pick?.variant || '', img: pick?.image || p.image || '', qtd: n });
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
  const pack = choices.pack ? `embalagem ${choices.pack.nome}` : '';
  const details = [choices.variant, pack].filter(Boolean).join(' · ');
  const price = Object.prototype.hasOwnProperty.call(choices, 'price') ? choices.price : Number(p.price);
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
