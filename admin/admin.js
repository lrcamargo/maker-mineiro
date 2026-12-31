/* ============================================================================
   PAINEL — MAKER MINEIRO
   Produtos · Pedidos · Gastos · Calculadora · Balanço

   Funciona de dois jeitos:
     • SERVIDOR (recomendado) — PHP + MySQL em /api/. Os dados ficam no banco,
       acessíveis de qualquer aparelho.
     • LOCAL — se o PHP não estiver disponível (arquivo aberto direto, prévia),
       usa o localStorage do navegador e avisa.
   ============================================================================ */

const API_URL = '../api/api.php';

const KEYS = {
  products: 'pf_products',
  config: 'pf_config',
  orders: 'mm_orders',
  expenses: 'mm_expenses',
  filaments: 'mm_filaments',
  settings: 'mm_costs',
  testimonials: 'mm_testimonials',
  testimonialsEnabled: 'mm_testimonials_enabled',
};

/* ------------------------------- Conexão ---------------------------------- */
const Server = {
  online: false,
  csrf: null,
  user: null,
  lastError: '',
  url() { return API_URL; },

  async call(action, payload = null) {
    const url = API_URL + '?action=' + encodeURIComponent(action);
    const opts = { credentials: 'same-origin', cache: 'no-store', headers: {} };
    if (payload !== null) {
      opts.method = 'POST';
      opts.headers['Content-Type'] = 'application/json';
      if (this.csrf) opts.headers['X-CSRF'] = this.csrf;
      opts.body = JSON.stringify(payload);
    }
    const r = await fetch(url, opts);
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); }
    catch (e) { throw new Error('O servidor respondeu algo que não é JSON. O PHP está ativo?'); }
    if (!data.ok) {
      const err = new Error(data.error || 'Erro no servidor');
      err.status = r.status;
      err.dica = data.dica;
      throw err;
    }
    return data;
  },

  async upload(action, formData) {
    const headers = {};
    if (this.csrf) headers['X-CSRF'] = this.csrf;
    const r = await fetch(API_URL + '?action=' + encodeURIComponent(action), {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', headers, body: formData,
    });
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); }
    catch (e) { throw new Error('O servidor respondeu algo que não é JSON.'); }
    if (!data.ok) throw new Error(data.error || 'Não foi possível enviar a foto.');
    return data;
  },
};

/* -------------------------------- Storage --------------------------------- */
const memory = { local: {}, session: {} };
let storageBlocked = false;

function makeStore(kind) {
  const real = () => (kind === 'local' ? localStorage : sessionStorage);
  const mem = memory[kind];
  return {
    get(key, fallback) {
      try {
        const v = real().getItem(key);
        return v === null ? (key in mem ? mem[key] : fallback) : v;
      } catch (e) { storageBlocked = true; return key in mem ? mem[key] : fallback; }
    },
    set(key, value) {
      try { real().setItem(key, value); } catch (e) { storageBlocked = true; mem[key] = value; }
    },
    remove(key) {
      try { real().removeItem(key); } catch (e) { delete mem[key]; }
    },
  };
}
const store = makeStore('local');
const sess = makeStore('session');

/* -------------------------------- Estado ---------------------------------- */
let products = [];
let orders = [];
let expenses = [];
let filaments = [];
let settings = {};
let testimonials = [];
let testimonialsEnabled = false;
let stats = null;
let lojaCfg = { argola: 1, comArgola: [], embalagens: [] }; // argola e embalagens, comuns ao site todo
let voltarAosPedidos = false;
let editingId = null;
let editingOrderId = null;
let editingExpenseId = null;
let booted = false;
let categories = [];

// Categorias que já vêm de fábrica; o usuário pode criar outras pelo painel
const DEFAULT_CATEGORIES = [
  { id: 'personalizado', label: 'Personalizados' },
  { id: 'generico',      label: 'Genéricos' },
  { id: 'prototipo',     label: 'Protótipos' },
  { id: 'maquete',       label: 'Maquetes / Plantas' },
  { id: 'maker',         label: 'Maker / Utilidades' },
];

const DEFAULT_SETTINGS = {
  pla: 120, petg: 140, other: 150,
  tariff: 0.95, watts: 120, dep: 0.40,
  labor: 40, pack: 2.50, fail: 10, mult: 3,
  ml: { adType: '12', commission: 12, fixedMode: 'auto', fixedFee: 0, tax: 0, margin: 20, rounding: 'none' },
};

const EXPENSE_CATEGORIES = [
  'Filamento', 'Equipamento', 'Peças e manutenção', 'Embalagem',
  'Energia', 'Marketing', 'Taxas e frete', 'Outros',
];

const STATUS_LABEL = {
  novo: 'Novo', producao: 'Em produção', pronto: 'Pronto',
  entregue: 'Entregue', cancelado: 'Cancelado',
};

/* --------------------------------- Helpers -------------------------------- */
const $ = (sel) => document.querySelector(sel);
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const money = (n) => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtDate = (iso) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

/* ---------------------------------- Login --------------------------------- */
function showLogin(msg) {
  $('#loginView').style.display = 'grid';
  $('#adminView').style.display = 'none';
  const box = $('#loginError');
  if (box) {
    box.textContent = msg || '';
    box.style.display = msg ? 'block' : 'none';
  }
}

async function doLogin() {
  const user = ($('#loginUser')?.value || 'admin').trim();
  const pass = $('#loginPass').value;

  if (Server.online) {
    try {
      const r = await Server.call('login', { user, password: pass });
      Server.csrf = r.csrf;
      Server.user = r.user;
      showLogin('');
      await startPanel();
    } catch (e) {
      showLogin(e.message || 'Não foi possível entrar.');
    }
    return;
  }

  // modo local
  if (pass === 'admin123') {
    sess.set('pf_admin', '1');
    showLogin('');
    await startPanel();
  } else {
    showLogin('Senha incorreta. Tente novamente.');
  }
}
window.doLogin = doLogin;

async function doLogout() {
  if (Server.online) {
    try { await Server.call('logout', {}); } catch (e) { /* segue o baile */ }
    Server.csrf = null;
    Server.user = null;
  }
  sess.remove('pf_admin');
  showLogin('');
  $('#loginPass').value = '';
}
window.doLogout = doLogout;

/* ------------------------------- Inicialização ---------------------------- */
async function detectMode() {
  // arquivo aberto direto (file://) nunca fala com PHP
  if (location.protocol === 'file:') return false;
  try {
    const info = await Server.call('session');
    Server.online = true;
    Server.csrf = info.csrf;
    Server.user = info.user;
    if (!info.installed) {
      showLogin('Banco de dados ainda não instalado. Veja o passo a passo em docs/HOSPEDAGEM.md, no GitHub.');
      return true;
    }
    return info.authenticated;
  } catch (e) {
    Server.online = false;
    Server.lastError = e.message || '';
    return false;
  }
}

async function startPanel() {
  $('#loginView').style.display = 'none';
  $('#adminView').style.display = 'flex';
  fillSelects();
  updateModeBadge();
  try {
    await loadAll();
    hideBootError();
  } catch (err) {
    // nunca deixar a tela em branco sem explicação
    showBootError(err);
  }
  renderAll();
  const alvo = location.hash.match(/^#pedido-(novo|\d+)$/);
  if (location.hash === '#peca-teste') {
    history.replaceState(null, '', location.pathname);
    openTestUseModal();
  }
  if (alvo && Server.online) {
    history.replaceState(null, '', location.pathname);
    voltarAosPedidos = true;
    openOrderForm(alvo[1] === 'novo' ? null : alvo[1]);
  }
}

function showBootError(err) {
  const host = $('#adminView');
  if (!host) return;
  let box = $('#bootError');
  if (!box) {
    box = document.createElement('div');
    box.id = 'bootError';
    box.className = 'boot-error';
    host.insertBefore(box, host.firstChild);
  }
  const msg = (err && err.message) ? err.message : 'Erro desconhecido';
  box.innerHTML = `
    <div>
      <strong>Não foi possível carregar os dados do banco.</strong>
      <span>${escapeHtml(msg)}</span>
    </div>
    <div class="boot-error-hint">
      Na maioria dos casos falta uma tabela ou coluna no MySQL.
      O sistema tenta criar o que falta sozinho: recarregue esta página. Se o aviso
      continuar, veja o registro de erros do PHP na hospedagem.
    </div>
    <button type="button" onclick="location.reload()">Recarregar</button>`;
}

function hideBootError() {
  const box = $('#bootError');
  if (box) box.remove();
}
window.showBootError = showBootError;

async function loadAll() {
  if (Server.online) {
    const d = await Server.call('bootstrap');
    products = d.products || [];
    orders = d.orders || [];
    expenses = d.expenses || [];
    filaments = d.filaments || [];
    testimonials = Array.isArray(d.testimonials) ? d.testimonials : [];
    testimonialsEnabled = !!d.testimonialsEnabled;
    settings = { ...DEFAULT_SETTINGS, ...(d.settings?.costs || {}) };
    categories = (Array.isArray(d.categories) && d.categories.length)
      ? d.categories
      : deriveCategories(products);
    stats = normalizeServerStats(d.stats);
    lojaCfg = { ...lojaCfg, ...(d.loja || {}) };
    window.__serverConfig = d.settings?.config || {}; // sem isto, o formulário abria com os valores de js/products.js
  } else {
    loadLocal();
    categories = loadLocalCategories();
    stats = computeLocalStats();
  }
  booted = true;
}

function loadLocal() {
  try {
    const saved = store.get(KEYS.products, '');
    products = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(PRODUCTS));
  } catch (e) { products = JSON.parse(JSON.stringify(PRODUCTS)); }
  try {
    const raw = store.get(KEYS.orders, '[]');
    const parsed = JSON.parse(raw);
    orders = Array.isArray(parsed) ? parsed : [];
  } catch (e) { orders = []; }
  try {
    const raw = store.get(KEYS.expenses, '[]');
    const parsed = JSON.parse(raw);
    expenses = Array.isArray(parsed) ? parsed : [];
  } catch (e) { expenses = []; }
  try {
    const raw = store.get(KEYS.filaments, '[]');
    const parsed = JSON.parse(raw);
    filaments = Array.isArray(parsed) ? parsed : [];
  } catch (e) { filaments = []; }
  try {
    const raw = store.get(KEYS.settings, '');
    settings = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch (e) { settings = { ...DEFAULT_SETTINGS }; }
  try { testimonials = JSON.parse(store.get(KEYS.testimonials, '[]')) || []; } catch (e) { testimonials = []; }
  testimonialsEnabled = store.get(KEYS.testimonialsEnabled, 'false') === 'true';
}

function saveLocalOrders() { store.set(KEYS.orders, JSON.stringify(orders)); }
function saveLocalExpenses() { store.set(KEYS.expenses, JSON.stringify(expenses)); }
function saveLocalSettings() { store.set(KEYS.settings, JSON.stringify(settings)); }
function saveLocalFilaments() { store.set(KEYS.filaments, JSON.stringify(filaments)); }
function saveLocalTestimonials() {
  store.set(KEYS.testimonials, JSON.stringify(testimonials));
  store.set(KEYS.testimonialsEnabled, String(testimonialsEnabled));
}

function updateModeBadge() {
  const el = $('#modeBadge');
  if (!el) return;
  if (Server.online) {
    el.className = 'mode-badge online';
    el.textContent = 'MySQL conectado';
    el.title = 'Os dados estão salvos no banco de dados do servidor.';
  } else {
    el.className = 'mode-badge offline';
    el.textContent = 'Modo local';
    el.title = 'Sem conexão com a API PHP. Os dados ficam neste navegador.';
  }
}

/* ------------------------------ Normalização ------------------------------ */
function normalizeServerStats(s) {
  return {
    revenue: s.revenue || 0,
    receivable: s.receivable || 0,
    openCount: s.openCount || 0,
    paidCount: s.paidCount || 0,
    investment: s.investment || 0,
    opExpenses: s.opExpenses || 0,
    result: s.result || 0,
    netProfit: s.netProfit || 0,
    paybackPct: s.payback || 0,
    missing: s.missing || 0,
    margin: s.margin || 0,
    monthRevenue: s.monthRevenue || 0,
    monthExpenses: s.monthExpenses || 0,
    monthProfit: s.monthProfit || 0,
    series: s.series || [],
    recentOrders: s.recentOrders || [],
    recentExpenses: s.recentExpenses || [],
  };
}

/* -------------------------- Cálculos (modo local) -------------------------- */
function orderTotal(o) {
  const items = (o.items || []).reduce((s, i) => s + num(i.qty) * num(i.price), 0);
  return items + num(o.shipping) - num(o.discount);
}
const isCancelled = (o) => o.status === 'cancelado';

function computeLocalStats() {
  const valid = orders.filter(o => !isCancelled(o) && !o.test && o.channel !== 'Peça teste');
  const paidOrders = valid.filter(o => o.paid);
  const openOrders = valid.filter(o => !o.paid);

  const revenue = paidOrders.reduce((s, o) => s + orderTotal(o), 0);
  const receivable = openOrders.reduce((s, o) => s + orderTotal(o), 0);
  const investment = expenses.filter(e => e.investment).reduce((s, e) => s + num(e.amount), 0);
  const opExpenses = expenses.filter(e => !e.investment).reduce((s, e) => s + num(e.amount), 0);
  const result = revenue - opExpenses;
  const netProfit = result - investment;
  const paybackPct = investment > 0 ? Math.max(0, Math.min(100, (result / investment) * 100)) : 0;
  const mk = todayISO().slice(0, 7);

  const monthRevenue = paidOrders.filter(o => (o.date || '').slice(0, 7) === mk).reduce((s, o) => s + orderTotal(o), 0);
  const monthExpenses = expenses.filter(e => (e.date || '').slice(0, 7) === mk && !e.investment).reduce((s, e) => s + num(e.amount), 0);

  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, revenue: 0, expenses: 0 });
  }
  paidOrders.forEach(o => {
    const m = months.find(x => x.key === (o.date || '').slice(0, 7));
    if (m) m.revenue += orderTotal(o);
  });
  expenses.filter(e => !e.investment).forEach(e => {
    const m = months.find(x => x.key === (e.date || '').slice(0, 7));
    if (m) m.expenses += num(e.amount);
  });

  return {
    revenue, receivable, openCount: openOrders.length, paidCount: paidOrders.length,
    investment, opExpenses, result, netProfit, paybackPct,
    missing: Math.max(0, investment - result),
    margin: revenue > 0 ? (result / revenue) * 100 : 0,
    monthRevenue, monthExpenses, monthProfit: monthRevenue - monthExpenses,
    series: months,
    recentOrders: [...orders].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5).map(o => ({
      id: o.id, date: o.date, customer: o.customer, status: o.status, paid: o.paid, total: orderTotal(o),
    })),
    recentExpenses: [...expenses].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5).map(e => ({
      date: e.date, description: e.description, category: e.category, amount: e.amount, investment: e.investment,
    })),
  };
}

/* ------------------------------- Navegação -------------------------------- */
const VIEW_META = {
  painel: ['Painel', 'visão geral do negócio'],
  pedidos: ['Pedidos', 'registre o que chega pelo WhatsApp'],
  gastos: ['Gastos', 'filamento, equipamento, energia, embalagem'],
  estoque: ['Estoque de filamento', 'o que você tem na prateleira'],
  'estoque-produtos': ['Estoque de produtos', 'peças prontas para sair na hora'],
  calculadora: ['Calculadora de preço', 'custo real da peça + preço de venda'],
  produtos: ['Produtos', 'catálogo que aparece no site'],
  depoimentos: ['Opiniões de clientes', 'adicione avaliações reais quando tiver autorização'],
  ajustes: ['Ajustes', 'dados da loja, custos padrão e backup'],
};

function showView(name) {
  // com o servidor ligado, os pedidos ficam em uma tela só, junto dos personalizados
  if (name === 'pedidos' && Server.online) { location.href = 'loja.html#pedidos'; return; }
  document.querySelectorAll('.side-nav button').forEach(b => b.classList.toggle('on', b.dataset.view === name));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + name));
  const [title, sub] = VIEW_META[name] || ['Painel', ''];
  $('#viewTitle').textContent = title;
  $('#viewSub').textContent = sub;
  window.scrollTo?.({ top: 0, behavior: 'smooth' });
  if (name === 'painel') renderDashboard();
  if (name === 'pedidos') renderOrders();
  if (name === 'gastos') renderExpenses();
  if (name === 'estoque') renderFilaments();
  if (name === 'estoque-produtos') renderStockProducts();
  if (name === 'calculadora') recalc();
  if (name === 'produtos') renderTable();
}
window.showView = showView;

/* -------------------------------- Dashboard ------------------------------- */
function refreshStats() {
  stats = Server.online ? stats : computeLocalStats();
}

/** Abre o "a receber" pedido por pedido, com os mesmos filtros da soma do servidor. */
function renderReceivable() {
  const el = $('#kpiReceivableConta');
  const abertos = orders.filter(o => !o.paid && !isCancelled(o) && !o.test);
  el.hidden = !abertos.length;
  el.querySelector('div').innerHTML = abertos.map(o => {
    const total = o.total ?? orderTotal(o), dif = Math.round((total - orderTotal(o)) * 100) / 100;
    const linhas = (o.items || []).map(i => [`${num(i.qty)} × ${i.name} a ${money(i.price)}`, num(i.qty) * num(i.price)]);
    if (num(o.shipping)) linhas.push(['Frete', num(o.shipping)]);
    if (num(o.discount)) linhas.push(['Desconto', -num(o.discount)]);
    if (dif) linhas.push(['Diferença sem explicação', dif]);
    return `<p><b>${escapeHtml(o.id)}${o.customer ? ` · ${escapeHtml(o.customer)}` : ''}</b></p><ul>${linhas.map(([t, v]) => `<li><span>${escapeHtml(t)}</span><span>${money(v)}</span></li>`).join('')}<li><b>Total</b><b>${money(total)}</b></li></ul>`;
  }).join('');
}

function renderDashboard() {
  if (!stats) return;
  const s = stats;

  $('#kpiRevenue').textContent = money(s.revenue);
  $('#kpiReceivable').textContent = s.receivable > 0
    ? `A receber: ${money(s.receivable)} (${s.openCount} pedido${s.openCount > 1 ? 's' : ''})`
    : 'Nenhum valor a receber';
  renderReceivable();

  $('#kpiExpenses').textContent = money(s.opExpenses);
  $('#kpiInvest').textContent = `Investimento: ${money(s.investment)}`;

  $('#kpiResult').textContent = money(s.result);
  $('#kpiResultCard').classList.toggle('neg', s.result < 0);
  $('#kpiMargin').textContent = s.revenue > 0
    ? `Margem de ${Number(s.margin).toFixed(0)}% sobre a receita`
    : 'Sem receita registrada ainda';

  $('#kpiMonth').textContent = money(s.monthProfit);
  $('#kpiMonthCard').classList.toggle('neg', s.monthProfit < 0);
  $('#kpiMonthSub').textContent = `Receita ${money(s.monthRevenue)} − despesas ${money(s.monthExpenses)}`;

  renderPayback(s);
  renderChart(s);
  renderRecents(s);
  renderStockAlert();
}

/** aviso no topo do painel quando alguma peça pronta está acabando */
function renderStockAlert() {
  const box = $('#stockAlert');
  if (!box) return;
  const controlados = products.filter(p => p.trackStock);
  const zerados = controlados.filter(p => Number(p.stockQty || 0) <= 0);
  const baixos = controlados.filter(p => {
    const q = Number(p.stockQty || 0);
    return q > 0 && q <= Number(p.stockMin || 0);
  });
  if (!zerados.length && !baixos.length) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  const nomes = (arr, lim) => arr.slice(0, lim).map(p => escapeHtml(p.name)).join(', ')
    + (arr.length > lim ? ` e mais ${arr.length - lim}` : '');
  box.style.display = 'block';
  box.innerHTML = `
    <div class="stock-alert-title">Estoque de peças prontas</div>
    <div class="stock-alert-body">
      ${zerados.length ? `<span class="sa-line zero">${zerados.length} esgotado(s): ${nomes(zerados, 4)}</span>` : ''}
      ${baixos.length ? `<span class="sa-line low">${baixos.length} no limite: ${nomes(baixos, 4)}</span>` : ''}
    </div>
    <button type="button" class="btn btn-ghost btn-sm" onclick="showView('estoque-produtos')">Ver estoque</button>`;
}

function renderPayback(s) {
  const box = $('#paybackBox');
  if (!s.investment) {
    box.innerHTML = `<p class="payback-msg">Você ainda não registrou nenhum <b>investimento</b>. Cadastre a compra da impressora e das ferramentas na aba <b>Gastos</b> marcando a caixa “É investimento” — aí o painel passa a mostrar quanto falta para você recuperar o dinheiro.</p>`;
    return;
  }
  const pct = Number(s.paybackPct) || 0;
  const paidOff = s.result >= s.investment;
  box.innerHTML = `
    <div class="payback-top">
      <span class="big">${money(s.result)}</span>
      <span class="pct">${pct.toFixed(0)}% do investimento</span>
    </div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <p class="payback-msg ${paidOff ? 'ok' : ''}">
      ${paidOff
        ? `Investimento de <b>${money(s.investment)}</b> recuperado. A partir daqui é lucro: <b>${money(s.netProfit)}</b> no acumulado.`
        : `Faltam <b>${money(s.missing)}</b> de lucro para pagar o investimento de ${money(s.investment)}.`}
      ${s.result < 0 ? '<br>O resultado está negativo — as despesas de custeio passaram da receita recebida.' : ''}
    </p>
    <p class="payback-msg">Lucro final (já descontando o investimento): <b>${money(s.netProfit)}</b></p>
  `;
}

function renderChart(s) {
  const el = $('#chart');
  const months = (s.series || []).map(m => ({
    label: new Date(m.key + '-02T12:00:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
    rev: m.revenue || 0,
    exp: m.expenses || 0,
  }));
  const max = Math.max(1, ...months.map(m => Math.max(m.rev, m.exp)));
  el.innerHTML = months.map(m => `
    <div class="col" title="${m.label}: receita ${money(m.rev)} · despesas ${money(m.exp)}">
      <div class="bars">
        <i class="rev" style="height:${(m.rev / max) * 100}%"></i>
        <i class="exp" style="height:${(m.exp / max) * 100}%"></i>
      </div>
      <span class="m">${m.label}</span>
    </div>
  `).join('');
}

function renderRecents(s) {
  const rOrders = $('#recentOrders');
  rOrders.innerHTML = (s.recentOrders || []).length ? s.recentOrders.map(o => `
    <div class="mini-row">
      <div class="l">
        <div class="n">${escapeHtml(o.customer || 'Sem nome')}</div>
        <div class="d">${fmtDate(o.date)} · ${STATUS_LABEL[o.status] || o.status}${o.paid ? ' · pago' : ' · a receber'}</div>
      </div>
      <div class="v">${money(o.total)}</div>
    </div>
  `).join('') : '<p class="empty">Nenhum pedido registrado ainda.</p>';

  const rExp = $('#recentExpenses');
  rExp.innerHTML = (s.recentExpenses || []).length ? s.recentExpenses.map(e => `
    <div class="mini-row">
      <div class="l">
        <div class="n">${escapeHtml(e.description || e.category)}</div>
        <div class="d">${fmtDate(e.date)} · ${escapeHtml(e.category)}${e.investment ? ' · investimento' : ''}</div>
      </div>
      <div class="v">${money(e.amount)}</div>
    </div>
  `).join('') : '<p class="empty">Nenhum gasto registrado ainda.</p>';
}

/* --------------------------------- PEDIDOS -------------------------------- */
function renderOrders() {
  const tbody = $('#ordersTable');
  const filter = $('#orderFilter').value;
  const payFilter = $('#orderPayFilter').value;

  let list = [...orders].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (filter !== 'todos') list = list.filter(o => o.status === filter);
  if (payFilter === 'pago') list = list.filter(o => o.paid);
  if (payFilter === 'aberto') list = list.filter(o => !o.paid);

  const validList = list.filter(o => !isCancelled(o) && !o.test);
  const total = validList.reduce((s, o) => s + (o.total != null ? o.total : orderTotal(o)), 0);
  const open = validList.filter(o => !o.paid).reduce((s, o) => s + (o.total != null ? o.total : orderTotal(o)), 0);
  $('#ordersTotals').innerHTML = `<span>${list.length} pedido(s) · ${money(total)}</span><span>a receber ${money(open)}</span>`;

  const openCount = orders.filter(o => !o.paid && !isCancelled(o) && !o.test && o.channel !== 'Peça teste').length;
  const pill = $('#navOrders');
  pill.textContent = openCount;
  pill.classList.toggle('zero', openCount === 0);

  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:26px;">Nenhum pedido com esse filtro.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(o => {
    const items = (o.items || []).map(i => `${i.qty}× ${escapeHtml(i.name)}`).join(', ');
    const totalVal = o.total != null ? o.total : orderTotal(o);
    return `
    <tr>
      <td>
        <div class="num strong">${escapeHtml(o.id || '—')}</div>
        <div class="muted">${fmtDate(o.date)}</div>
      </td>
      <td>
        <div class="strong">${escapeHtml(o.customer || '—')}</div>
        <div class="muted">${escapeHtml(o.channel || '')}${o.phone ? ' · ' + escapeHtml(o.phone) : ''}</div>
      </td>
      <td class="muted" style="max-width:240px;">${items || '—'}</td>
      <td>
        <select onchange="setOrderStatus(${JSON.stringify(o.dbId ?? o.id)}, this.value)" style="border:1px solid var(--line);background:#FFFDF7;padding:4px 6px;font-size:.78rem;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.08em;">
          ${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </td>
      <td>
        <button class="st ${o.paid ? 'pago' : 'aberto'}" style="border-width:1px;cursor:pointer;" onclick="toggleOrderPaid(${JSON.stringify(o.dbId ?? o.id)})" title="Clique para alternar">
          ${o.paid ? 'Pago' : 'A receber'}
        </button>
        <div class="muted" style="margin-top:4px;">${escapeHtml(o.payment || '')}</div>
      </td>
      <td class="right num strong">${money(totalVal)}</td>
      <td>
        <div class="row-actions">
          <button onclick="openOrderForm(${JSON.stringify(o.dbId ?? o.id)})">Editar</button>
          <button class="del" onclick="deleteOrder(${JSON.stringify(o.dbId ?? o.id)})">Excluir</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

function openOrderForm(id = null, preset = null) {
  editingOrderId = id || null;
  const form = $('#orderForm');
  form.reset();
  $('#itemsEditor').innerHTML = '';
  $('#orderModalTitle').textContent = id ? 'Editar pedido' : 'Novo pedido';
  $('#o_date').value = todayISO();

  if (id !== null && id !== undefined) {
    const o = orders.find(x => String(x.dbId ?? x.id) === String(id));
    if (!o) return;
    $('#o_id').value = o.id;
    $('#o_date').value = o.date || todayISO();
    $('#o_customer').value = o.customer || '';
    $('#o_phone').value = o.phone || '';
    $('#o_channel').value = o.channel || 'WhatsApp';
    $('#o_status').value = o.status || 'novo';
    $('#o_payment').value = o.payment || 'Pix';
    $('#o_shipping').value = o.shipping || 0;
    $('#o_discount').value = o.discount || 0;
    $('#o_paid').checked = !!o.paid;
    $('#o_test').checked = !!o.test;
    $('#o_notes').value = o.notes || '';
    (o.items || []).forEach(i => addItemRow(i));
    if (!(o.items || []).length) addItemRow();
  } else {
    $('#o_id').value = '';
    if (preset) {
      $('#o_customer').value = preset.customer || '';
      if (preset.channel && [...($('#o_channel')?.options || [])].some(o => o.text === preset.channel)) {
        $('#o_channel').value = preset.channel;
      }
      addItemRow(preset.item || { name: '', qty: 1, price: 0 });
      if (preset.notes) $('#o_notes').value = preset.notes;
    } else {
      addItemRow();
    }
  }
  fillCatalogPick();
  updateOrderPreview();
  $('#orderModal').classList.add('open');
  setTimeout(() => $('#o_customer')?.focus(), 120);
}
window.openOrderForm = openOrderForm;

function closeOrderModal() {
  $('#orderModal').classList.remove('open');
  editingOrderId = null;
  if (voltarAosPedidos) location.href = 'loja.html#pedidos';
}
window.closeOrderModal = closeOrderModal;

function fillCatalogPick() {
  const sel = $('#catalogPick');
  if (!sel) return;
  sel.innerHTML = '<option value="">Adicionar do catálogo…</option>' +
    products.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} — ${productAdminPriceLabel(p)}</option>`).join('');
}

function pickCatalogItem() {
  const sel = $('#catalogPick');
  const p = products.find(x => x.id === sel.value);
  if (!p) { showStatus('Escolha um produto na lista para incluir no pedido.', 'warn'); return; }
  useFirstEmptyRow({ name: p.name, qty: 1, price: productMinPrice(p) });
  sel.value = '';
  updateOrderPreview();
}
window.pickCatalogItem = pickCatalogItem;

function useFirstEmptyRow(item) {
  const rows = [...document.querySelectorAll('#itemsEditor .item-row')];
  const empty = rows.find(r => !r.querySelector('.i-name').value.trim());
  if (empty) {
    empty.querySelector('.i-name').value = item.name || '';
    empty.querySelector('.i-qty').value = num(item.qty) || 1;
    empty.querySelector('.i-price').value = num(item.price) || 0;
    return;
  }
  addItemRow(item);
}

function addItemRow(item = {}) {
  const row = document.createElement('div');
  row.className = 'item-row';
  row.innerHTML = `
    <input type="text" class="i-name" placeholder="Produto ou serviço" value="${escapeHtml(item.name || '')}">
    <input type="number" class="i-qty" min="1" step="1" value="${num(item.qty) || 1}" title="Quantidade">
    <input type="number" class="i-price" min="0" step="0.01" value="${num(item.price) || 0}" title="Preço unitário">
    <button type="button" class="rm" onclick="this.parentElement.remove(); updateOrderPreview();" aria-label="Remover item">✕</button>
  `;
  $('#itemsEditor').appendChild(row);
  row.querySelectorAll('input').forEach(inp => inp.addEventListener('input', updateOrderPreview));
  updateOrderPreview();
}
window.addItemRow = addItemRow;

function readOrderItems() {
  return [...document.querySelectorAll('#itemsEditor .item-row')].map(row => ({
    name: row.querySelector('.i-name').value.trim(),
    qty: Math.max(1, Math.round(num(row.querySelector('.i-qty').value) || 1)),
    price: num(row.querySelector('.i-price').value),
  })).filter(i => i.name);
}

function updateOrderPreview() {
  const items = readOrderItems().reduce((s, i) => s + i.qty * i.price, 0);
  const total = items + num($('#o_shipping')?.value) - num($('#o_discount')?.value);
  const el = $('#orderTotalPreview');
  if (el) el.textContent = money(total);
}
window.updateOrderPreview = updateOrderPreview;

async function saveOrder(e) {
  e.preventDefault();
  const items = readOrderItems();
  if (!items.length) { alert('Adicione pelo menos um item com nome.'); return; }

  const current = editingOrderId !== null
    ? orders.find(x => String(x.dbId ?? x.id) === String(editingOrderId))
    : null;

  const data = {
    dbId: current?.dbId,
    id: current?.id,
    date: $('#o_date').value || todayISO(),
    customer: $('#o_customer').value.trim(),
    phone: $('#o_phone').value.trim(),
    channel: $('#o_channel').value,
    status: $('#o_status').value,
    payment: $('#o_payment').value,
    paid: $('#o_paid').checked,
    test: $('#o_test').checked,
    shipping: num($('#o_shipping').value),
    discount: num($('#o_discount').value),
    notes: $('#o_notes').value.trim(),
    items,
  };

  try {
    if (Server.online) {
      const r = await Server.call('order_save', { order: data });
      orders = r.orders;
      stats = normalizeServerStats(r.stats);
    } else {
      data.id = current?.id || nextLocalOrderId();
      if (current) {
        const idx = orders.findIndex(x => x.id === current.id);
        orders[idx] = { ...orders[idx], ...data };
      } else {
        orders.unshift(data);
      }
      saveLocalOrders();
      stats = computeLocalStats();
    }
    closeOrderModal();
    renderOrders();
    renderDashboard();
    showStatus('Pedido salvo.', 'ok');
  } catch (err) {
    alert('Não foi possível salvar: ' + err.message);
  }
}
window.saveOrder = saveOrder;

function nextLocalOrderId() {
  const nums = orders.map(o => parseInt(String(o.id || '').replace(/\D/g, ''), 10)).filter(Number.isFinite);
  return 'PED-' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0');
}

async function deleteOrder(key) {
  if (!confirm('Excluir este pedido?')) return;
  try {
    if (Server.online) {
      const r = await Server.call('order_delete', { dbId: Number(key) });
      orders = r.orders;
      stats = normalizeServerStats(r.stats);
    } else {
      orders = orders.filter(o => String(o.id) !== String(key) && String(o.dbId ?? '') !== String(key));
      saveLocalOrders();
      stats = computeLocalStats();
    }
    renderOrders();
    renderDashboard();
  } catch (err) { alert(err.message); }
}
window.deleteOrder = deleteOrder;

async function toggleOrderPaid(key) {
  try {
    if (Server.online) {
      const cur = orders.find(o => String(o.dbId) === String(key));
      const r = await Server.call('order_paid', { dbId: Number(key), paid: !(cur && cur.paid) });
      orders = r.orders;
      stats = normalizeServerStats(r.stats);
    } else {
      const o = orders.find(x => String(x.id) === String(key));
      if (!o) return;
      o.paid = !o.paid;
      if (o.paid && o.payment === 'Pendente') o.payment = 'Pix';
      saveLocalOrders();
      stats = computeLocalStats();
    }
    renderOrders();
    renderDashboard();
  } catch (err) { alert(err.message); }
}
window.toggleOrderPaid = toggleOrderPaid;

async function setOrderStatus(key, status) {
  try {
    if (Server.online) {
      const r = await Server.call('order_status', { dbId: Number(key), status });
      orders = r.orders;
      stats = normalizeServerStats(r.stats);
    } else {
      const o = orders.find(x => String(x.id) === String(key));
      if (!o) return;
      o.status = status;
      saveLocalOrders();
      stats = computeLocalStats();
    }
    renderDashboard();
    if (status === 'entregue') {
      const o = orders.find(x => String(x.dbId ?? x.id) === String(key));
      if (o && !o.paid) showStatus('Pedido marcado como entregue — confirme o pagamento.', 'warn');
    }
  } catch (err) { alert(err.message); }
}
window.setOrderStatus = setOrderStatus;

/* --------------------------------- GASTOS --------------------------------- */
function renderExpenses() {
  const tbody = $('#expensesTable');
  const cat = $('#expenseFilter').value;
  const kind = $('#expenseKind').value;

  let list = [...expenses].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (cat !== 'todos') list = list.filter(e => e.category === cat);
  if (kind === 'operacional') list = list.filter(e => !e.investment);
  if (kind === 'investimento') list = list.filter(e => e.investment);

  const total = list.reduce((s, e) => s + num(e.amount), 0);
  const invest = list.filter(e => e.investment).reduce((s, e) => s + num(e.amount), 0);
  $('#expensesTotals').innerHTML = `<span>${list.length} lançamento(s) · ${money(total)}</span><span>investimento ${money(invest)}</span>`;

  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:26px;">Nenhum gasto registrado.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(e => `
    <tr>
      <td class="num">${fmtDate(e.date)}</td>
      <td>${escapeHtml(e.category)}</td>
      <td>
        <div class="strong">${escapeHtml(e.description || '—')}</div>
        ${e.supplier ? `<div class="muted">${escapeHtml(e.supplier)}</div>` : ''}
      </td>
      <td><span class="st ${e.investment ? 'invest' : 'aberto'}">${e.investment ? 'Investimento' : 'Custeio'}</span></td>
      <td class="right num strong">${money(e.amount)}</td>
      <td>
        <div class="row-actions">
          <button onclick="openExpenseForm(${JSON.stringify(e.dbId ?? e.id)})">Editar</button>
          <button class="del" onclick="deleteExpense(${JSON.stringify(e.dbId ?? e.id)})">Excluir</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function openExpenseForm(id = null) {
  editingExpenseId = id || null;
  $('#expenseForm').reset();
  $('#expenseModalTitle').textContent = id ? 'Editar gasto' : 'Novo gasto';
  $('#e_date').value = todayISO();
  if (id !== null && id !== undefined) {
    const e = expenses.find(x => String(x.dbId ?? x.id) === String(id));
    if (!e) return;
    $('#e_id').value = e.id;
    $('#e_date').value = e.date || todayISO();
    $('#e_amount').value = e.amount;
    $('#e_category').value = e.category;
    $('#e_supplier').value = e.supplier || '';
    $('#e_description').value = e.description || '';
    $('#e_investment').checked = !!e.investment;
    $('#e_notes').value = e.notes || '';

    // dados do rolo ligado a este gasto
    const fil = filaments.find(x => String(x.expenseId) === String(e.dbId));
    if (fil) {
      $('#e_mat').value = fil.material || 'PLA';
      $('#e_color').value = fil.color || '';
      $('#e_weight').value = num(fil.weightTotalG) || '';
    } else {
      $('#e_mat').value = 'PLA';
      $('#e_color').value = '';
      $('#e_weight').value = '';
    }
  } else {
    $('#e_id').value = '';
    $('#e_category').selectedIndex = EXPENSE_CATEGORIES.indexOf('Outros');   // neutro por padrão
    $('#e_mat').value = 'PLA';
    $('#e_color').value = '';
    $('#e_weight').value = '';
  }
  syncFilamentFields();
  updateFilamentFieldsCalc();
  $('#expenseModal').classList.add('open');
  // garante o estado correto mesmo se a categoria não for Filamento
  const catNow = $('#e_category').value;
  if ($('#filamentFields')) {
    $('#filamentFields').style.display = catNow === 'Filamento' ? 'block' : 'none';
  }
  setTimeout(() => $('#e_amount')?.focus(), 120);
}
window.openExpenseForm = openExpenseForm;

function closeExpenseModal() {
  $('#expenseModal').classList.remove('open');
  editingExpenseId = null;
}
window.closeExpenseModal = closeExpenseModal;

async function saveExpense(e) {
  e.preventDefault();
  const amount = num($('#e_amount').value);
  if (!amount || amount <= 0) { alert('Informe um valor maior que zero.'); return; }

  const current = editingExpenseId !== null
    ? expenses.find(x => String(x.dbId ?? x.id) === String(editingExpenseId))
    : null;

  const data = {
    dbId: current?.dbId,
    date: $('#e_date').value || todayISO(),
    amount,
    category: $('#e_category').value,
    supplier: $('#e_supplier').value.trim(),
    description: $('#e_description').value.trim(),
    investment: $('#e_investment').checked,
    notes: $('#e_notes').value.trim(),
    filament: $('#e_category').value === 'Filamento' ? {
      material: $('#e_mat').value,
      color: $('#e_color').value.trim(),
      weightTotalG: num($('#e_weight').value),
      weightUsedG: 0,
      priceTotal: amount,
    } : null,
  };

  try {
    if (Server.online) {
      const r = await Server.call('expense_save', { expense: data });
      expenses = r.expenses;
      filaments = r.filaments || filaments;
      stats = normalizeServerStats(r.stats);
    } else {
      data.id = current?.id || nextLocalExpenseId();
      if (current) {
        const idx = expenses.findIndex(x => x.id === current.id);
        expenses[idx] = { ...expenses[idx], ...data };
      } else {
        expenses.unshift(data);
      }
      saveLocalExpenses();
      syncLocalFilament(data, current);
      stats = computeLocalStats();
    }
    closeExpenseModal();
    renderExpenses();
    renderFilaments();
    fillFilamentPick();
    renderDashboard();
    showStatus('Gasto salvo.', 'ok');
  } catch (err) {
    alert('Não foi possível salvar: ' + err.message);
  }
}
window.saveExpense = saveExpense;

/* No modo local, mantém o rolo ligado ao gasto (espelha o que o PHP faz) */
function syncLocalFilament(expense, previous) {
  if (!expense || expense.category !== 'Filamento') {
    if (expense && expense.filament === null) return;
    return;
  }
  const f = expense.filament;
  if (!f || (!f.color && !num(f.weightTotalG))) return;

  const expenseId = expense.dbId ?? expense.id;
  const existing = filaments.find(x => String(x.expenseId) === String(expenseId));
  const maxId = filaments.reduce((m, x) => Math.max(m, Number(x.dbId ?? x.id) || 0), 0);

  if (existing) {
    existing.material = f.material;
    existing.color = f.color;
    existing.weightTotalG = num(f.weightTotalG);
    existing.priceTotal = num(f.priceTotal);
    existing.weightUsedG = Math.min(num(existing.weightUsedG), num(f.weightTotalG));
  } else if (num(f.weightTotalG) > 0) {
    filaments.push({
      dbId: maxId + 1,
      material: f.material || 'PLA',
      color: f.color || '',
      brand: '',
      weightTotalG: num(f.weightTotalG),
      weightUsedG: 0,
      priceTotal: num(f.priceTotal),
      expenseId: expenseId,
      notes: '',
    });
  }
  saveLocalFilaments();
}

function nextLocalExpenseId() {
  const nums = expenses.map(e => parseInt(String(e.id || '').replace(/\D/g, ''), 10)).filter(Number.isFinite);
  return 'G-' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0');
}

async function deleteExpense(key) {
  if (!confirm('Excluir este gasto?')) return;
  try {
    if (Server.online) {
      const r = await Server.call('expense_delete', { dbId: Number(key) });
      expenses = r.expenses;
      stats = normalizeServerStats(r.stats);
    } else {
      const victim = expenses.find(e => String(e.id) === String(key) || String(e.dbId ?? '') === String(key));
      expenses = expenses.filter(e => String(e.id) !== String(key) && String(e.dbId ?? '') !== String(key));
      saveLocalExpenses();
      if (victim) {
        filaments = filaments.filter(f => String(f.expenseId) !== String(victim.dbId ?? victim.id));
        saveLocalFilaments();
      }
      stats = computeLocalStats();
    }
    renderExpenses();
    renderFilaments();
    fillFilamentPick();
    renderDashboard();
  } catch (err) { alert(err.message); }
}
window.deleteExpense = deleteExpense;


/* ============================ ESTOQUE DE FILAMENTO ======================== */

const COLOR_HEX = {
  preto: '#1A1613', branco: '#F6F1E4', 'branco gelo': '#F1EEE5', cinza: '#8A8378',
  'cinza claro': '#BAB5AD', 'cinza escuro': '#55524C', prata: '#B9BCC0',
  vermelho: '#B3241B', vinho: '#6E1B2A', bordo: '#641D2C', laranja: '#D9631F',
  amarelo: '#E0B325', dourado: '#C79A2E', gold: '#C79A2E', verde: '#2A6B4A',
  'verde claro': '#63A97F', 'verde escuro': '#1F4D36', 'verde agua': '#6FC3B5',
  azul: '#245A8D', 'azul claro': '#7FAFD4', 'azul escuro': '#173F63',
  turquesa: '#2AA6A0', ciano: '#22A8C4', roxo: '#5B3E7A', lilas: '#B49BD1',
  violeta: '#6C4FA1', rosa: '#C86A8A', 'rosa claro': '#E7B3C4', 'rosa choque': '#E4368F',
  marrom: '#6B4A2F', bege: '#D8C6A5', creme: '#EFE6D2', transparente: '#DCE3E1',
  natural: '#E8DFC9', 'madeira': '#C09A6B', terracota: '#B45B3E',
};
const COLOR_FALLBACK = '#C9BFA9';
const COLOR_ENTRIES = Object.entries(COLOR_HEX).sort((a, b) => b[0].length - a[0].length);
const normalizeColorName = (name) => String(name || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Cor CSS a partir do nome: aceita combinações como "preto e dourado" (vira degradê). */
function colorHex(name) {
  const key = normalizeColorName(name);
  if (!key) return COLOR_FALLBACK;
  if (COLOR_HEX[key]) return COLOR_HEX[key];
  const found = [];
  let rest = key;
  for (const [k, v] of COLOR_ENTRIES) {
    if (rest.includes(k)) {
      found.push(v);
      rest = rest.replace(k, ' ');
      if (found.length === 2) break;
    }
  }
  if (found.length === 1) return found[0];
  if (found.length >= 2) return `linear-gradient(135deg, ${found[0]} 0 50%, ${found[1]} 50% 100%)`;
  return COLOR_FALLBACK;
}

/** Só aceita valores de cor seguros para ir dentro de um style. */
function safeColorCss(value) {
  const v = String(value || '').replace(/[^#0-9a-zA-Z(),.% -]/g, '').trim();
  return (v.startsWith('#') || v.startsWith('linear-gradient(')) ? v : '';
}

/** Cor sólida (para o seletor de cor do formulário) */
function colorHexPlain(name) {
  const css = colorHex(name);
  return /^#[0-9a-fA-F]{3,8}$/.test(css) ? css : '#C9BFA9';
}

const pricePerKg = (f) => {
  const kg = num(f.weightTotalG) / 1000;
  return kg > 0 ? num(f.priceTotal) / kg : 0;
};
const weightLeft = (f) => Math.max(0, num(f.weightTotalG) - num(f.weightUsedG));
// 750 g -> "0,75 kg"
const kg = (grams) => (num(grams) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kg';

function availableFilaments() {
  return filaments
    .filter(f => weightLeft(f) > 0)
    .sort((a, b) => (a.material + a.color).localeCompare(b.material + b.color));
}

function renderFilaments() {
  const grid = $('#filamentGrid');
  if (!grid) return;

  const mat = $('#filamentFilter').value;
  const stock = $('#filamentStock').value;

  let list = [...filaments].sort((a, b) => (a.material + a.color).localeCompare(b.material + b.color));
  if (mat !== 'todos') list = list.filter(f => f.material === mat);
  if (stock === 'disponivel') list = list.filter(f => weightLeft(f) > 0);
  if (stock === 'vazio') list = list.filter(f => weightLeft(f) <= 0);

  const totalLeft = filaments.reduce((s, f) => s + weightLeft(f), 0);
  const totalKg = filaments.reduce((s, f) => s + num(f.weightTotalG), 0);
  const inventoryValue = filaments.reduce((s, f) => s + (weightLeft(f) / 1000) * pricePerKg(f), 0);
  if ($('#filamentTotals')) {
    $('#filamentTotals').innerHTML =
      `<span>${list.length} rolo(s) · ${kg(totalLeft)} de ${kg(totalKg)}</span>`
      + `<span class="sep"> · </span>`
      + `<span>em estoque ${money(inventoryValue)}</span>`;
  }

  if (!list.length) {
    const semRolo = (expenses || []).filter(x =>
      String(x.category || '').toLowerCase() === 'filamento' && !x.filamentId).length;
    const extra = semRolo
      ? `<p class="empty-hint" style="margin:10px 0 0;">Encontrei <b>${semRolo}</b> compra(s) de filamento lançada(s) em <b>Gastos</b> sem rolo correspondente (provavelmente de antes do estoque existir). Abra a compra e salve de novo — o rolo é criado na hora.</p>`
      : '';
    grid.innerHTML = `<div class="panel" style="grid-column:1/-1;"><p class="empty" style="margin:0;">Nenhum rolo aqui ainda. Registre uma compra na aba <b>Gastos</b> com a categoria <b>Filamento</b> — o rolo aparece automaticamente — ou clique em “+ Rolo de filamento”.</p>${extra}</div>`;
    return;
  }

  grid.innerHTML = list.map(f => {
    const left = weightLeft(f);
    const pct = num(f.weightTotalG) > 0 ? (left / num(f.weightTotalG)) * 100 : 0;
    const cls = left <= 0 ? 'empty' : pct < 20 ? 'low' : '';
    const bg = safeColorCss(f.colorHex) || colorHex(f.color);
    return `
      <div class="roll-card" data-id="${f.dbId ?? ''}">
        <div class="roll-top">
          <div class="roll-swatch" style="background:${bg};"></div>
          <div class="roll-name">
            <b>${escapeHtml(f.color || 'Sem cor')}</b>
            <small>${escapeHtml(f.material)}${f.brand ? ' · ' + escapeHtml(f.brand) : ''}</small>
          </div>
        </div>
        <div class="roll-bar"><i class="${cls}" style="width:${pct}%"></i></div>
        <div class="roll-data">
          <span>saldo <b>${left.toFixed(0)} g</b></span>
          <span>de <b>${num(f.weightTotalG).toFixed(0)} g</b></span>
        </div>
        <div class="roll-price">${money(pricePerKg(f))}<small> /kg</small></div>
        <div class="roll-actions">
          <button onclick="openFilamentUse(${JSON.stringify(f.dbId ?? f.id)})">Dar baixa</button>
          <button onclick="openFilamentForm(${JSON.stringify(f.dbId ?? f.id)})">Editar</button>
          <button class="del" onclick="deleteFilament(${JSON.stringify(f.dbId ?? f.id)})">Excluir</button>
        </div>
      </div>`;
  }).join('');
}
window.renderFilaments = renderFilaments;

function openFilamentForm(id = null) {
  const form = $('#filamentForm');
  form.reset();
  $('#filamentModalTitle').textContent = id ? 'Editar rolo' : 'Novo rolo';
  $('#f_fil_id').value = '';
  $('#f_fil_used').value = 0;

  if (id !== null && id !== undefined) {
    const f = filaments.find(x => String(x.dbId ?? x.id) === String(id));
    if (!f) return;
    $('#f_fil_id').value = f.dbId ?? f.id;
    $('#f_fil_mat').value = f.material || 'PLA';
    $('#f_fil_color').value = f.color || '';
    $('#f_fil_weight').value = num(f.weightTotalG);
    $('#f_fil_price').value = num(f.priceTotal);
    $('#f_fil_brand').value = f.brand || '';
    $('#f_fil_used').value = num(f.weightUsedG);
    $('#f_fil_notes').value = f.notes || '';
    const savedHex = safeColorCss(f.colorHex);
    const auto = !savedHex || savedHex === colorHex(f.color || '');
    if ($('#f_fil_autohex')) $('#f_fil_autohex').checked = auto;
    if ($('#f_fil_hex')) $('#f_fil_hex').value = (!auto && /^#[0-9a-fA-F]{6}$/.test(savedHex)) ? savedHex : colorHexPlain(f.color);
  } else {
    if ($('#f_fil_autohex')) $('#f_fil_autohex').checked = true;
    if ($('#f_fil_hex')) $('#f_fil_hex').value = colorHexPlain('');
  }
  syncFilamentHex();
  updateFilamentModalCalc();
  $('#filamentModal').classList.add('open');
  setTimeout(() => $('#f_fil_color')?.focus(), 120);
}
window.openFilamentForm = openFilamentForm;

/** Cor exibida no site: automática pelo nome ou escolhida no seletor */
function syncFilamentHex() {
  const input = $('#f_fil_hex');
  if (!input) return;
  const auto = !!$('#f_fil_autohex')?.checked;
  input.disabled = auto;
  const name = $('#f_fil_color')?.value || '';
  if (auto) input.value = colorHexPlain(name);
  const preview = $('#f_fil_hexPreview');
  if (preview) preview.style.background = auto ? colorHex(name) : input.value;
  const hint = $('#f_fil_hexHint');
  if (hint) hint.textContent = auto
    ? 'Calculada pelo nome da cor. Desmarque para escolher outra.'
    : 'Cor fixa escolhida por você — é a que aparece nos ícones do site.';
}
window.syncFilamentHex = syncFilamentHex;

function closeFilamentModal() {
  $('#filamentModal').classList.remove('open');
}
window.closeFilamentModal = closeFilamentModal;

function updateFilamentModalCalc() {
  const el = $('#filamentModalCalc');
  if (!el) return;
  const w = num($('#f_fil_weight').value);
  const p = num($('#f_fil_price').value);
  if (w <= 0 || p <= 0) {
    el.textContent = 'Informe peso e valor para ver o preço por quilo.';
    return;
  }
  el.innerHTML = `Preço por quilo: <b>${money((p / w) * 1000)}/kg</b> · saldo inicial: ${w.toFixed(0)} g`;
}

async function saveFilament(e) {
  e.preventDefault();
  const id = $('#f_fil_id').value;
  const autoHex = $('#f_fil_autohex') ? $('#f_fil_autohex').checked : true;
  const colorName = $('#f_fil_color').value.trim();
  const payload = {
    dbId: id ? Number(id) : undefined,
    material: $('#f_fil_mat').value,
    color: colorName,
    colorHex: autoHex ? colorHex(colorName) : (safeColorCss($('#f_fil_hex')?.value) || colorHex(colorName)),
    brand: $('#f_fil_brand').value.trim(),
    weightTotalG: num($('#f_fil_weight').value),
    weightUsedG: num($('#f_fil_used').value),
    priceTotal: num($('#f_fil_price').value),
    notes: $('#f_fil_notes').value.trim(),
  };
  if (!payload.color) { alert('Informe a cor do filamento.'); return; }
  if (payload.weightTotalG <= 0) { alert('Informe o peso do rolo em gramas.'); return; }

  try {
    if (Server.online) {
      const r = await Server.call('filament_save', { filament: payload });
      filaments = r.filaments;
    } else {
      if (id) {
        const idx = filaments.findIndex(f => String(f.dbId ?? f.id) === String(id));
        if (idx >= 0) filaments[idx] = { ...filaments[idx], ...payload, dbId: filaments[idx].dbId ?? filaments[idx].id };
      } else {
        const maxId = filaments.reduce((m, f) => Math.max(m, Number(f.dbId ?? f.id) || 0), 0);
        filaments.push({ ...payload, dbId: maxId + 1 });
      }
      saveLocalFilaments();
    }
    closeFilamentModal();
    renderFilaments();
    fillFilamentPick();
    showStatus('Rolo salvo.', 'ok');
  } catch (err) {
    alert('Não foi possível salvar: ' + err.message);
  }
}
window.saveFilament = saveFilament;

let testUseRecipe = null;
let testUseProduct = null;
let testUseRecipeKey = '';
let testUseFile = '';
function openTestUseModal() {
  const form = $('#productTestUseForm');
  form.reset();
  testUseRecipe = null; testUseProduct = null; testUseRecipeKey = ''; testUseFile = '';
  $('#ptuDate').value = todayISO();
  $('#ptuNameWrap').style.display = 'none';
  $('#ptuProduct').innerHTML = '<option value="">Escolha…</option><option value="__avulsa">Peça fora do catálogo</option>' + products.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('');
  $('#ptuVariantFields').style.display = 'none';
  $('#ptuManualSection').style.display = 'none';
  $('#ptuManualRows').innerHTML = '';
  $('#ptuRecipeSummary').textContent = 'Escolha um produto para ver a receita e a baixa prevista.';
  $('#productTestUseModal').classList.add('open');
}
window.openTestUseModal = openTestUseModal;
function closeTestUseModal() { $('#productTestUseModal').classList.remove('open'); }
window.closeTestUseModal = closeTestUseModal;

function prepareTestUseProduct() {
  const previousId = testUseProduct?.id;
  const loose = $('#ptuProduct').value === '__avulsa';
  $('#ptuNameWrap').style.display = loose ? '' : 'none';
  $('#ptuName').required = loose;
  testUseProduct = loose ? { id: '__avulsa' } : products.find(p => String(p.id) === String($('#ptuProduct').value)) || null;
  if (String(previousId ?? '') !== String(testUseProduct?.id ?? '')) $('#ptuManualRows').innerHTML = '';
  testUseRecipe = null; testUseRecipeKey = ''; testUseFile = '';
  const conf = testUseProduct?.productConfiguration;
  if (!testUseProduct || !conf?.enabled) {
    $('#ptuVariantFields').style.display = 'none';
    renderTestUseOptions();
    return;
  }
  const models = conf.models || [];
  const sizes = conf.sizes?.length ? conf.sizes : ['Único'];
  const combos = conf.combos || [];
  $('#ptuVariantFields').style.display = 'grid';
  $('#ptuModel').innerHTML = models.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
  $('#ptuSize').innerHTML = sizes.map(size => `<option value="${escapeHtml(size)}">${escapeHtml(size)}</option>`).join('');
  $('#ptuCombo').innerHTML = combos.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label || (conf.mode === 'color' ? 'Cor' : 'Combinação fixa'))}</option>`).join('');
  $('#ptuModelWrap').style.display = models.length > 1 ? '' : 'none';
  $('#ptuSizeWrap').style.display = sizes.length > 1 || sizes[0] !== 'Único' ? '' : 'none';
  const chooseable = conf.mode === 'choices' || conf.mode === 'color';
  $('#ptuComboWrap').style.display = chooseable && combos.length > 1 ? '' : 'none';
  if ($('#ptuComboLabel')) $('#ptuComboLabel').textContent = conf.mode === 'color' ? 'Cor' : 'Combinação';
  renderTestUseOptions();
}
window.prepareTestUseProduct = prepareTestUseProduct;

function renderTestUseOptions() {
  if (!testUseProduct) {
    $('#ptuManualSection').style.display = 'none';
    $('#ptuRecipeSummary').textContent = 'Escolha um produto para ver a receita e a baixa prevista.';
    return;
  }
  const conf = testUseProduct.productConfiguration || {};
  if (conf.enabled) {
    const modelId = $('#ptuModel').value || conf.models?.[0]?.id || '';
    const size = $('#ptuSize').value || conf.sizes?.[0] || 'Único';
    const comboId = $('#ptuCombo').value || conf.combos?.[0]?.id || '';
    testUseRecipeKey = `${modelId}::${size}::${comboId}`;
    testUseRecipe = conf.recipes?.[testUseRecipeKey] || null;
    testUseFile = String(conf.files?.[`${modelId}::${size}`] || conf.arquivo || '');
  } else {
    testUseRecipe = null; testUseRecipeKey = ''; testUseFile = String(conf.arquivo || '');
  }
  if (testUseRecipe?.grams && Object.keys(testUseRecipe.grams).length) {
    $('#ptuManualSection').style.display = 'none';
    renderTestUsePreview();
  } else {
    renderTestUseManualRows();
    $('#ptuManualSection').style.display = 'block';
    renderTestUsePreview();
  }
}
window.renderTestUseOptions = renderTestUseOptions;

function renderTestUseManualRows() {
  const host = $('#ptuManualRows');
  const previous = new Map([...host.querySelectorAll('.ptu-manual-row')].map(row => [row.dataset.filamentId, {
    checked: row.querySelector('input[type=checkbox]').checked,
    grams: row.querySelector('[data-ptu-grams]').value,
  }]));
  host.innerHTML = filaments.map(f => {
    const id = Number(f.dbId ?? f.id), left = weightLeft(f);
    const old = previous.get(String(id)) || {};
    return `<label class="ptu-manual-row" data-filament-id="${id}"><input type="checkbox" ${old.checked?'checked':''} ${left<=0?'disabled':''}><span>${escapeHtml(f.color)} · ${escapeHtml(f.material)}</span><input type="number" data-ptu-grams min="0" step="any" value="${escapeHtml(old.grams || '')}" placeholder="g" ${left<=0?'disabled':''}><small>${left.toFixed(0)} g disponíveis</small></label>`;
  }).join('') || '<p class="hint">Cadastre primeiro os rolos de filamento.</p>';
  host.querySelectorAll('input').forEach(input => input.addEventListener('input', renderTestUsePreview));
}

function renderTestUsePreview() {
  const count = Math.max(1, Math.round(num($('#ptuPrints').value) || 1));
  const usage = {};
  if (testUseRecipe?.grams) {
    Object.entries(testUseRecipe.grams).forEach(([id, grams]) => usage[id] = num(grams) * count);
  } else {
    document.querySelectorAll('#ptuManualRows .ptu-manual-row').forEach(row => {
      if (!row.querySelector('input[type=checkbox]').checked) return;
      const id = row.dataset.filamentId;
      usage[id] = num(row.querySelector('[data-ptu-grams]').value) * count;
    });
  }
  const lines = Object.entries(usage).filter(([,g]) => g > 0).map(([id,g]) => {
    const f = filaments.find(x => String(x.dbId ?? x.id) === String(id));
    return `${f ? `${f.color} ${f.material}` : `Rolo #${id}`}: ${g.toFixed(1)} g`;
  });
  const fileLine = testUseFile ? `<div class="test-use-file">📄 Arquivo para reimprimir: <b>${escapeHtml(testUseFile)}</b></div>` : '';
  $('#ptuRecipeSummary').innerHTML = lines.length
    ? `<b>Baixa prevista para ${count} impressão(ões)</b><br>${lines.map(escapeHtml).join('<br>')}${fileLine}`
    : `Informe o filamento gasto para calcular a baixa.${fileLine}`;
}

async function submitTestUse(e) {
  e.preventDefault();
  if (!testUseProduct) { alert('Escolha o que você imprimiu.'); return; }
  const prints = Math.max(1, Math.round(num($('#ptuPrints').value) || 1));
  const loose = testUseProduct.id === '__avulsa', name = loose ? $('#ptuName').value.trim() : testUseProduct.name;
  if (!name) { alert('Escreva o nome da peça.'); return; }
  const payload = { productId: loose ? '' : String(testUseProduct.id), name, prints, purpose: $('#ptuPurpose').value, date: $('#ptuDate').value, note: $('#ptuNote').value.trim() };
  let usage = {};
  if (testUseRecipe?.grams && Object.keys(testUseRecipe.grams).length) {
    payload.modelId = $('#ptuModel').value || testUseProduct.productConfiguration.models?.[0]?.id || '';
    payload.size = $('#ptuSize').value || testUseProduct.productConfiguration.sizes?.[0] || 'Único';
    payload.comboId = $('#ptuCombo').value || testUseProduct.productConfiguration.combos?.[0]?.id || '';
    usage = Object.fromEntries(Object.entries(testUseRecipe.grams).map(([id,g]) => [id, num(g)*prints]));
  } else {
    document.querySelectorAll('#ptuManualRows .ptu-manual-row').forEach(row => {
      if (row.querySelector('input[type=checkbox]').checked) {
        const grams = num(row.querySelector('[data-ptu-grams]').value);
        if (grams > 0) payload.manualGrams = { ...(payload.manualGrams || {}), [row.dataset.filamentId]: grams };
      }
    });
    if (!payload.manualGrams || !Object.keys(payload.manualGrams).length) { alert('Marque um rolo e informe os gramas usados em cada impressão.'); return; }
    usage = Object.fromEntries(Object.entries(payload.manualGrams).map(([id,g]) => [id, num(g)*prints]));
  }
  try {
    if (Server.online) {
      const result = await Server.call('product_test_filament_use', payload);
      filaments = result.filaments || filaments;
      orders = result.orders || orders;
      if (result.stats) stats = normalizeServerStats(result.stats);
    } else {
      for (const [id, grams] of Object.entries(usage)) {
        const f = filaments.find(x => String(x.dbId ?? x.id) === String(id));
        if (!f || grams > weightLeft(f)) throw new Error(`Saldo insuficiente no rolo ${f?.color || id}.`);
      }
      for (const [id, grams] of Object.entries(usage)) {
        const f = filaments.find(x => String(x.dbId ?? x.id) === String(id));
        f.weightUsedG = num(f.weightUsedG) + grams;
      }
      saveLocalFilaments();
      orders.unshift({ id: nextLocalOrderId(), date: payload.date || todayISO(), customer: 'Peça teste', phone: '', channel: 'Peça teste', status: 'entregue', payment: '', paid: false, shipping: 0, discount: 0, total: 0, items: [{ name, qty: prints * (testUseRecipe?.pieces || 1), price: 0 }], notes: `${payload.purpose}. ${payload.note}`.trim() });
      saveLocalOrders();
      stats = computeLocalStats();
    }
    const usedText = Object.entries(usage).map(([id,g]) => {
      const f = filaments.find(x => String(x.dbId ?? x.id) === String(id));
      return `${f?.color || 'Filamento'} ${g.toFixed(1)} g`;
    }).join(', ');
    closeTestUseModal(); renderFilaments(); fillFilamentPick(); recalc();
    renderDashboard(); renderOrders();
    showStatus(`Peça teste registrada em Pedidos. Filamento baixado: ${usedText}.`, 'ok');
  } catch (err) { alert('Não foi possível registrar a baixa: ' + err.message); }
}

async function openFilamentUse(key) {
  const f = filaments.find(x => String(x.dbId ?? x.id) === String(key));
  if (!f) return;
  const left = weightLeft(f);
  const answer = prompt(`Baixa de filamento — ${f.color} (${f.material})\nSaldo atual: ${left.toFixed(0)} g\n\nQuantos gramas foram usados?`, '20');
  if (answer === null) return;
  const grams = num(answer);
  if (grams <= 0) { alert('Informe um valor maior que zero.'); return; }

  try {
    if (Server.online) {
      const r = await Server.call('filament_use', { dbId: Number(f.dbId), grams });
      filaments = r.filaments;
    } else {
      f.weightUsedG = Math.min(num(f.weightTotalG), num(f.weightUsedG) + grams);
      saveLocalFilaments();
    }
    renderFilaments();
    fillFilamentPick();
    recalc();
    showStatus(`Baixa de ${grams} g registrada.`, 'ok');
  } catch (err) { alert(err.message); }
}
window.openFilamentUse = openFilamentUse;

async function deleteFilament(key) {
  const f = filaments.find(x => String(x.dbId ?? x.id) === String(key));
  if (!f) return;
  if (!confirm(`Excluir o rolo ${f.color} (${f.material})? O gasto que o originou continua lançado.`)) return;
  try {
    if (Server.online) {
      const r = await Server.call('filament_delete', { dbId: Number(key) });
      filaments = r.filaments;
    } else {
      filaments = filaments.filter(x => String(x.dbId ?? x.id) !== String(key));
      saveLocalFilaments();
    }
    renderFilaments();
    fillFilamentPick();
    recalc();
    showStatus('Rolo excluído.', 'ok');
  } catch (err) { alert(err.message); }
}
window.deleteFilament = deleteFilament;

/* ---- campos de filamento dentro do modal de gasto ---- */
function syncFilamentFields() {
  const box = $('#filamentFields');
  const cat = $('#e_category')?.value;
  const isFil = cat === 'Filamento';
  if (box) box.style.display = isFil ? 'block' : 'none';
  if (isFil) updateFilamentFieldsCalc();
}

function updateFilamentFieldsCalc() {
  const el = $('#filamentCalc');
  if (!el) return;
  const w = num($('#e_weight').value);
  const amount = num($('#e_amount').value);
  if (w <= 0) {
    el.textContent = 'Informe o peso para calcular o preço por quilo.';
    return;
  }
  if (amount <= 0) {
    el.textContent = `Rolo de ${w.toFixed(0)} g — informe o valor pago acima.`;
    return;
  }
  el.innerHTML = `Rolo de ${w.toFixed(0)} g · <b>${money((amount / w) * 1000)}/kg</b>`;
}
window.syncFilamentFields = syncFilamentFields;

/* ---- calculadora: puxar do estoque ---- */
const CALC_STD = { pla: 'PLA', petg: 'PETG', other: 'Outro' };
function calcFilamentOptions(current) {
  const used = filaments.find(f => String(f.dbId ?? f.id) === String(current));
  const list = availableFilaments();
  if (used && !list.includes(used)) list.push(used);
  return Object.entries(CALC_STD).map(([k, t]) => `<option value="${k}" ${k === current ? 'selected' : ''}>${t}, preço padrão</option>`).join('')
    + list.map(f => { const id = String(f.dbId ?? f.id); return `<option value="${id}" ${id === String(current) ? 'selected' : ''}>${escapeHtml(f.color)} · ${escapeHtml(f.material)} (${weightLeft(f).toFixed(0)} g)</option>`; }).join('');
}
const calcPrice = (v) => { const f = filaments.find(x => String(x.dbId ?? x.id) === String(v)); return f ? pricePerKg(f) : num(settings[v]); };
function addCalcFilament(host, id = 'pla', grams = '') {
  const row = document.createElement('div');
  row.className = 'calc-filament';
  row.innerHTML = `<select data-cf aria-label="Filamento">${calcFilamentOptions(id)}</select>
    <label><input type="number" data-cp min="0" step="any" value="${calcPrice(id).toFixed(2)}" aria-label="Preço por quilo"><span>R$/kg</span></label>
    <label><input type="number" data-cg min="0" step="any" value="${escapeHtml(grams)}" placeholder="0" aria-label="Gramas deste filamento"><span>g</span></label>
    <button type="button" class="rm" aria-label="Tirar este filamento">×</button>`;
  row.querySelector('[data-cf]').onchange = e => { row.querySelector('[data-cp]').value = calcPrice(e.target.value).toFixed(2); recalc(); };
  row.querySelector('.rm').onclick = () => { if (host.children.length > 1) row.remove(); else row.querySelector('[data-cg]').value = ''; recalc(); };
  host.appendChild(row);
}
function addCalcPart() {
  const part = document.createElement('div');
  part.className = 'calc-part';
  part.innerHTML = `<div class="calc-part-head"><b></b><button type="button" class="rm" aria-label="Tirar esta impressão">×</button></div>
    <div data-cfs></div>
    <button type="button" class="link-btn" data-more>+ outra cor nesta impressão</button>
    <div class="calc-part-time"><span>Tempo desta impressão</span><div class="time-inputs small">
      <label><input type="number" data-th min="0" step="1" inputmode="numeric" placeholder="0"><span>h</span></label>
      <label><input type="number" data-tm min="0" step="1" inputmode="numeric" placeholder="0"><span>min</span></label>
      <label><input type="number" data-ts min="0" step="1" inputmode="numeric" placeholder="0"><span>seg</span></label></div>
      <label>Dá para quantas peças prontas? <input type="number" data-n min="1" step="1" value="1"></label></div>`;
  part.querySelector('.calc-part-head .rm').onclick = () => { part.remove(); recalc(); };
  part.querySelector('[data-more]').onclick = () => { addCalcFilament(part.querySelector('[data-cfs]')); recalc(); };
  $('#calcParts').appendChild(part);
  addCalcFilament(part.querySelector('[data-cfs]'));
  recalc();
}
window.addCalcPart = addCalcPart;

/** Lê as impressões da calculadora; gramas, material e horas já saem por peça pronta. */
function calcParts() {
  return [...document.querySelectorAll('#calcParts .calc-part')].map(el => {
    const n = Math.max(1, Math.floor(num(el.querySelector('[data-n]').value) || 1));
    const rolls = [...el.querySelectorAll('.calc-filament')].map(r => ({
      id: r.querySelector('[data-cf]').value, label: r.querySelector('[data-cf]').selectedOptions[0]?.textContent.replace(/ \(.*|, preço padrão$/g, '') || '',
      grams: num(r.querySelector('[data-cg]').value) / n, perKg: num(r.querySelector('[data-cp]').value) }));
    return { rolls, hours: (num(el.querySelector('[data-th]').value) + num(el.querySelector('[data-tm]').value) / 60 + num(el.querySelector('[data-ts]').value) / 3600) / n };
  });
}

/** Atualiza a lista de rolos sem perder o que já foi digitado. */
function fillFilamentPick() {
  if (!$('#calcParts')) return;
  if (!$('#calcParts').children.length) addCalcPart();
  document.querySelectorAll('#calcParts [data-cf]').forEach(sel => { const v = sel.value; sel.innerHTML = calcFilamentOptions(v); });
}

/* ------------------------------- CALCULADORA ------------------------------ */
function fillCalcFromSettings() {
  const map = {
    calcWatts: settings.watts, calcTariff: settings.tariff, calcDep: settings.dep,
    calcLaborRate: settings.labor, calcPack: settings.pack, calcFail: settings.fail,
    calcMult: settings.mult,
  };
  Object.entries(map).forEach(([id, v]) => { if ($('#' + id)) $('#' + id).value = v; });
  fillFilamentPick();
  document.querySelectorAll('#calcParts .calc-filament').forEach(row => { const v = row.querySelector('[data-cf]').value; if (CALC_STD[v]) row.querySelector('[data-cp]').value = calcPrice(v).toFixed(2); });
}

/** 2.588 h -> "2 h 35 min 17 s" (para textos e anotações) */
function formatDuration(hours) {
  const totalSeconds = Math.max(0, Math.round(Number(hours || 0) * 3600));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const parts = [];
  if (h) parts.push(`${h} h`);
  if (m) parts.push(`${m} min`);
  if (s || !parts.length) parts.push(`${s} s`);
  return parts.join(' ');
}

function calcValues() {
  const qty = Math.max(1, Math.round(num($('#calcQty').value) || 1));
  const parts = calcParts(), rolls = parts.flatMap(p => p.rolls);
  const weight = rolls.reduce((t, r) => t + r.grams, 0);
  const time = parts.reduce((t, p) => t + p.hours, 0);
  const failPct = num($('#calcFail').value);
  const watts = num($('#calcWatts').value);
  const tariff = num($('#calcTariff').value);
  const dep = num($('#calcDep').value);
  const laborMin = num($('#calcLaborMin').value);
  const laborRate = num($('#calcLaborRate').value);
  const pack = num($('#calcPack').value);
  const model = num($('#calcModel').value);
  const other = num($('#calcOther').value);
  const mult = Math.max(1, num($('#calcMult').value) || 1);
  const round = num($('#calcRound').value);

  const materialUnit = rolls.reduce((t, r) => t + r.grams / 1000 * r.perKg, 0);
  const energyUnit = (watts / 1000) * tariff * time;
  const depUnit = dep * time;
  const failUnit = (materialUnit + energyUnit + depUnit) * (failPct / 100);
  const laborUnit = (laborMin / 60) * laborRate;
  const packUnit = pack;

  const unitSubtotal = materialUnit + energyUnit + depUnit + failUnit + laborUnit + packUnit;
  const cost = unitSubtotal * qty + model + other;
  const costUnit = cost / qty;

  let priceUnit = costUnit * mult;
  if (round > 0) priceUnit = Math.ceil(priceUnit / round) * round;
  const priceTotal = priceUnit * qty;
  const profit = priceTotal - cost;
  const margin = priceTotal > 0 ? (profit / priceTotal) * 100 : 0;

  return {
    qty, materialUnit, energyUnit, depUnit, failUnit, laborUnit, packUnit,
    model, other, unitSubtotal, cost, costUnit, priceUnit, priceTotal,
    profit, margin, mult, weight, time, rolls, parts: parts.length,
  };
}

function recalc() {
  if (!$('#calcPriceUnit')) return;
  const v = calcValues();

  $('#calcPriceUnit').textContent = money(v.priceUnit);
  $('#calcPriceTotal').textContent = money(v.priceTotal);
  $('#calcProfit').textContent = money(v.profit);

  const rows = [
    ['Filamento', v.materialUnit * v.qty],
    ['Energia', v.energyUnit * v.qty],
    ['Desgaste da máquina', v.depUnit * v.qty],
    ['Falhas / reimpressão', v.failUnit * v.qty],
    ['Acabamento', v.laborUnit * v.qty],
    ['Embalagem', v.packUnit * v.qty],
  ];
  if (v.model) rows.push(['Modelagem 3D', v.model]);
  if (v.other) rows.push(['Outros', v.other]);
  rows.push(['Custo total', v.cost]);
  rows.push(['Custo por peça', v.costUnit]);
  if (v.time > 0) rows.push(['Quanto o tempo pesa no preço', (v.energyUnit + v.depUnit) * (1 + num($('#calcFail').value) / 100) * v.mult * v.qty]);
  if (v.laborUnit + v.packUnit > 0) rows.push(['Quanto acabamento e embalagem pesam no preço', (v.laborUnit + v.packUnit) * v.mult * v.qty]);

  // sobra do rolo escolhido no estoque
  const stockBox = $('#calcStockLeft');
  if (stockBox) {
    const need = new Map();
    v.rolls.forEach(r => need.set(r.id, (need.get(r.id) || 0) + r.grams * v.qty));
    const lines = [...need].flatMap(([id, g]) => {
      const f = filaments.find(x => String(x.dbId ?? x.id) === String(id));
      return f && g > 0 ? [{ f, g, after: weightLeft(f) - g }] : [];
    });
    stockBox.style.display = lines.length ? 'block' : 'none';
    stockBox.classList.toggle('warn', lines.some(l => l.after < 0));
    stockBox.innerHTML = lines.map(({ f, g, after }) => after < 0
      ? `⚠ ${escapeHtml(f.color)}: precisa de ${g.toFixed(0)} g e o rolo tem ${weightLeft(f).toFixed(0)} g.`
      : `${escapeHtml(f.color)}: usa ${g.toFixed(0)} g e sobram <b>${after.toFixed(0)} g</b>.`).join('<br>');
  }

  $('#calcBreak').innerHTML = rows.map(([k, val]) => {
    const isTotal = k === 'Custo total' || k === 'Custo por peça';
    return `<div style="${isTotal ? 'border-top:1px solid rgba(242,233,216,.2);padding-top:7px;margin-top:3px;' : ''}">
      <span>${k}</span><span>${money(val)}</span></div>`;
  }).join('');

  const warn = $('#calcWarn');
  let msg = '';
  if (v.mult < 2) {
    msg = 'Multiplicador abaixo de 2×: a margem cobre só o custo e sobra pouco. Para venda ao público, 3× a 5× é o comum.';
  } else if (v.weight > 250) {
    msg = 'Peça pesada: confira o preço do filamento e considere dividir em partes para reduzir falhas de impressão.';
  }
  warn.textContent = msg;
  warn.classList.toggle('show', !!msg);

  return v;
}
window.recalc = recalc;

async function saveCalcDefaults() {
  settings = {
    ...settings,
    tariff: num($('#calcTariff').value),
    watts: num($('#calcWatts').value),
    dep: num($('#calcDep').value),
    labor: num($('#calcLaborRate').value),
    pack: num($('#calcPack').value),
    fail: num($('#calcFail').value),
    mult: num($('#calcMult').value),
    ml: mlSettingsFromForm(),
  };
  await persistSettings('Custos padrão salvos. A calculadora já abre com esses valores.');
  loadSettingsForm();
}
window.saveCalcDefaults = saveCalcDefaults;

async function persistSettings(msg) {
  try {
    if (Server.online) {
      await Server.call('settings_save', { costs: settings });
    } else {
      saveLocalSettings();
    }
    showStatus(msg, 'ok');
  } catch (err) {
    showStatus('Não foi possível salvar: ' + err.message, 'warn');
  }
}

function orderFromCalc() {
  const v = calcValues();
  const name = ($('#c_name_piece').value || '').trim() || 'Peça personalizada';
  const mat = v.rolls.filter(r => r.grams > 0).map(r => `${r.label} ${r.grams.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} g`).join(' + ') || 'sem material';
  const notes = `Calculado no painel: ${mat}, ${formatDuration(v.time)}${v.parts > 1 ? ` em ${v.parts} impressões` : ''}, por peça. Custo ${money(v.cost)} · preço ${money(v.priceTotal)} · margem ${v.margin.toFixed(0)}%.`;
  closeOrderModal();
  openOrderForm(null, { item: { name, qty: v.qty, price: v.priceUnit }, notes });
  showStatus('Pedido aberto com o preço calculado. Preencha o cliente e salve.', 'ok');
}
window.orderFromCalc = orderFromCalc;

function bindCalc() {
  const ids = ['calcParts', 'calcQty', 'calcFail',
    'calcWatts', 'calcTariff', 'calcDep', 'calcLaborMin', 'calcLaborRate', 'calcPack',
    'calcModel', 'calcOther', 'calcMult', 'calcRound'];
  ids.forEach(id => {
    const el = $('#' + id);
    if (!el) return;
    el.addEventListener('input', recalc);
    el.addEventListener('change', recalc);
  });
  ['#calcWatts', '#calcTariff', '#calcDep', '#calcLaborRate', '#calcPack', '#calcFail', '#calcMult']
    .forEach(sel => $(sel)?.addEventListener('input', syncSettingsFromCalc));
}

/* ------------------------ CALCULADORA MERCADO LIVRE ----------------------- */
/* Taxas de referência (2025): anúncio Clássico ~12%, Premium ~19%; abaixo de
   R$ 79 existe taxa fixa por faixa (e 50% do valor abaixo de R$ 12,50).
   Tudo é editável — o Mercado Livre muda as regras por categoria e campanha. */
const DEFAULT_ML_SETTINGS = {
  adType: '12', commission: 12, fixedMode: 'auto', fixedFee: 0,
  tax: 0, margin: 20, rounding: 'none',
};
let mlLastSuggested = null;

function mlConfig() {
  const ml = { ...DEFAULT_ML_SETTINGS, ...(settings.ml || {}) };
  return {
    cost: Math.max(0, num($('#mlCost')?.value)),
    shipping: Math.max(0, num($('#mlShipping')?.value)),
    commissionPct: Math.max(0, num($('#mlCommission')?.value)),
    taxPct: Math.max(0, num($('#mlTax')?.value)),
    marginPct: Math.max(0, num($('#mlMargin')?.value)),
    fixedMode: $('#mlFixedMode')?.value || ml.fixedMode || 'auto',
    manualFixed: Math.max(0, num($('#mlFixedFee')?.value)),
    rounding: $('#mlRound')?.value || 'none',
  };
}

/** Taxa fixa do ML conforme o preço de venda */
function mlFixedFeeFor(price, mode = 'auto', manual = 0) {
  if (mode === 'none') return 0;
  if (mode === 'manual') return Math.max(0, Number(manual) || 0);
  const p = Math.max(0, Number(price) || 0);
  if (p < 12.5) return p * 0.5;
  if (p < 29) return 6.25;
  if (p < 50) return 6.50;
  if (p < 79) return 6.75;
  return 0;
}

function mlFixedFeeText(price, cfg) {
  if (cfg.fixedMode === 'none') return 'sem taxa fixa';
  if (cfg.fixedMode === 'manual') return 'valor informado';
  if (price < 12.5) return '50% do valor (abaixo de R$ 12,50)';
  if (price < 79) return 'faixa até R$ 79';
  return 'isenta acima de R$ 79';
}

function mlRoundPrice(value, mode) {
  const p = Math.max(0, Number(value) || 0);
  if (mode === 'up1') return Math.ceil(p);
  if (mode === 'end90') {
    const base = Math.floor(p);
    const candidate = base + 0.9;
    return candidate >= p ? candidate : base + 1.9;
  }
  return p;
}

/** Preço que sobra a margem desejada depois de todas as taxas */
function mlSuggestedPrice(cfg) {
  const c = cfg.commissionPct / 100;
  const t = cfg.taxPct / 100;
  const m = cfg.marginPct / 100;
  const denom = 1 - c - t - m;
  const baseCost = cfg.cost + cfg.shipping;
  if (denom <= 0.01) return null;
  let fixed = mlFixedFeeFor(Math.max(baseCost * 1.5, 20), cfg.fixedMode, cfg.manualFixed);
  let price = 0;
  for (let i = 0; i < 15; i++) {
    price = (baseCost + fixed) / denom;
    const nextFixed = mlFixedFeeFor(price, cfg.fixedMode, cfg.manualFixed);
    if (Math.abs(nextFixed - fixed) < 0.005) { fixed = nextFixed; break; }
    fixed = nextFixed;
  }
  return mlRoundPrice(price, cfg.rounding);
}

function mlBreakdown(price, cfg) {
  const commission = price * cfg.commissionPct / 100;
  const fixed = mlFixedFeeFor(price, cfg.fixedMode, cfg.manualFixed);
  const tax = price * cfg.taxPct / 100;
  const profit = price - cfg.cost - cfg.shipping - commission - fixed - tax;
  return {
    price, commission, fixed, tax,
    profit, margin: price > 0 ? (profit / price) * 100 : 0,
  };
}

function mlRows(b, cfg) {
  return [
    ['Preço de venda', b.price, true],
    ['Custo da peça', -cfg.cost],
    ['Frete pago por você', -cfg.shipping],
    [`Comissão ML (${cfg.commissionPct.toLocaleString('pt-BR')}%)`, -b.commission],
    [`Taxa fixa ML (${mlFixedFeeText(b.price, cfg)})`, -b.fixed],
    [`Impostos / outros (${cfg.taxPct.toLocaleString('pt-BR')}%)`, -b.tax],
    ['Lucro líquido', b.profit, true],
  ];
}

function mlRowsHtml(rows) {
  return rows.map(([label, value, strong]) => `<div class="ml-row${strong ? ' strong' : ''}">
      <span>${label}</span>
      <span class="${value < 0 ? 'neg' : strong ? 'pos' : ''}">${money(value)}</span>
    </div>`).join('');
}

function recalcML() {
  const host = $('#mlResult');
  if (!host) return;
  const cfg = mlConfig();
  const suggested = mlSuggestedPrice(cfg);
  const checkPrice = Math.max(0, num($('#mlPrice')?.value));
  mlLastSuggested = suggested;

  if (suggested === null || !Number.isFinite(suggested)) {
    mlLastSuggested = null;
    host.innerHTML = `<div class="ml-alert">Comissão + impostos + margem passam de 100%. Diminua a margem desejada ou confira a comissão do anúncio.</div>`;
    return;
  }
  const b = mlBreakdown(suggested, cfg);
  let html = `
    <div class="calc-total big ml-total">
      <span class="lbl">Preço sugerido no ML</span>
      <span class="val" id="mlSuggestedPrice">${money(suggested)}</span>
    </div>
    <div class="ml-break">${mlRowsHtml(mlRows(b, cfg))}
      <div class="ml-row strong"><span>Margem líquida</span><span class="pos">${b.margin.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span></div>
    </div>`;

  if (checkPrice > 0) {
    const c = mlBreakdown(checkPrice, cfg);
    html += `
      <div class="ml-check">
        <h3>Conferindo ${money(checkPrice)}</h3>
        <div class="ml-break">${mlRowsHtml(mlRows(c, cfg))}
          <div class="ml-row strong"><span>Margem líquida</span><span class="${c.profit >= 0 ? 'pos' : 'neg'}">${c.margin.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span></div>
        </div>
      </div>`;
  }
  html += `<p class="calc-note" style="margin-top:14px;">Taxa fixa automática usa as faixas de referência para vendas abaixo de R$ 79: R$ 6,25 (até R$ 29), R$ 6,50 (até R$ 50) e R$ 6,75 (até R$ 79), além de 50% do valor abaixo de R$ 12,50. Confira as taxas da sua categoria no painel do Mercado Livre.</p>`;
  host.innerHTML = html;
}
window.recalcML = recalcML;

function syncMLFields() {
  const mode = $('#mlFixedMode')?.value || 'auto';
  const fee = $('#mlFixedFee');
  if (fee) fee.disabled = mode !== 'manual';
  recalcML();
}
window.syncMLFields = syncMLFields;

function applyMLAdType() {
  const type = $('#mlAdType')?.value;
  if (type === '12') $('#mlCommission').value = 12;
  if (type === '19') $('#mlCommission').value = 19;
  recalcML();
}
window.applyMLAdType = applyMLAdType;

function fillMLProducts() {
  const sel = $('#mlProduct');
  if (!sel) return;
  const current = sel.value;
  const list = products
    .map(p => ({ p, cost: productMinCost(p) }))
    .filter(x => x.cost !== null);
  sel.innerHTML = '<option value="">Usar o custo digitado abaixo</option>' + list.map(({ p, cost }) =>
    `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} — custo ${money(cost)}</option>`).join('');
  if (current && list.some(x => String(x.p.id) === current)) sel.value = current;
  else sel.value = '';
}

function applyMLProductCost() {
  const id = $('#mlProduct')?.value;
  if (!id) { recalcML(); return; }
  const p = products.find(x => String(x.id) === String(id));
  const cost = productMinCost(p);
  if (cost === null) { recalcML(); return; }
  $('#mlCost').value = cost.toFixed(2);
  if ($('#mlPrice')) $('#mlPrice').value = '';
  recalcML();
}
window.applyMLProductCost = applyMLProductCost;

function fillMLFromSettings() {
  const ml = { ...DEFAULT_ML_SETTINGS, ...(settings.ml || {}) };
  if ($('#mlAdType')) $('#mlAdType').value = ['12', '19', 'custom'].includes(String(ml.adType)) ? String(ml.adType) : '12';
  if ($('#mlCommission')) $('#mlCommission').value = ml.commission;
  if ($('#mlFixedMode')) $('#mlFixedMode').value = ['auto', 'none', 'manual'].includes(ml.fixedMode) ? ml.fixedMode : 'auto';
  if ($('#mlFixedFee')) $('#mlFixedFee').value = ml.fixedFee;
  if ($('#mlTax')) $('#mlTax').value = ml.tax;
  if ($('#mlMargin')) $('#mlMargin').value = ml.margin;
  if ($('#mlRound')) $('#mlRound').value = ['none', 'up1', 'end90'].includes(ml.rounding) ? ml.rounding : 'none';
  syncMLFields();
}

function mlSettingsFromForm() {
  return {
    adType: $('#mlAdType')?.value || '12',
    commission: num($('#mlCommission')?.value),
    fixedMode: $('#mlFixedMode')?.value || 'auto',
    fixedFee: num($('#mlFixedFee')?.value),
    tax: num($('#mlTax')?.value),
    margin: num($('#mlMargin')?.value),
    rounding: $('#mlRound')?.value || 'none',
  };
}

function orderFromML() {
  if (!mlLastSuggested) { showStatus('Calcule um preço no Mercado Livre primeiro.', 'warn'); return; }
  const picked = $('#mlProduct')?.value;
  const p = picked ? products.find(x => String(x.id) === String(picked)) : null;
  const name = p ? `${p.name} (anúncio Mercado Livre)` : 'Peça para Mercado Livre';
  const cfg = mlConfig();
  const notes = `Preço para Mercado Livre: ${money(mlLastSuggested)} · custo ${money(cfg.cost)} + frete ${money(cfg.shipping)} · comissão ${cfg.commissionPct}% · margem desejada ${cfg.marginPct}%.`;
  closeOrderModal();
  openOrderForm(null, { item: { name, qty: 1, price: mlLastSuggested }, notes, channel: 'Mercado Livre' });
  showStatus('Pedido aberto com o preço do Mercado Livre. Preencha o cliente e salve.', 'ok');
}
window.orderFromML = orderFromML;

function syncSettingsFromCalc() {
  const pairs = [
    ['#calcWatts', '#s_watts'], ['#calcTariff', '#s_tariff'], ['#calcDep', '#s_dep'],
    ['#calcLaborRate', '#s_labor'], ['#calcPack', '#s_pack'],
    ['#calcFail', '#s_fail'], ['#calcMult', '#s_mult'],
  ];
  pairs.forEach(([a, b]) => { if ($(a) && $(b)) $(b).value = $(a).value; });
}

/* -------------------------------- PRODUTOS -------------------------------- */
/* ------------------------------ Categorias -------------------------------- */
function deriveCategories(list) {
  const out = DEFAULT_CATEGORIES.map(c => ({ ...c }));
  const ids = new Set(out.map(c => c.id));
  (list || []).forEach(p => {
    const id = String(p.category || '');
    if (id && !ids.has(id)) {
      ids.add(id);
      out.push({ id, label: id.charAt(0).toUpperCase() + id.slice(1) });
    }
  });
  return out;
}

function loadLocalCategories() {
  try {
    const raw = store.get('pf_categories', '');
    const arr = raw ? JSON.parse(raw) : null;
    if (Array.isArray(arr) && arr.length) return arr;
  } catch (e) { /* ignora */ }
  return deriveCategories(products);
}

function categoryLabel(id) {
  const c = categories.find(x => x.id === id) || DEFAULT_CATEGORIES.find(x => x.id === id);
  if (c) return c.label;
  return id ? String(id) : '—';
}

function slugify(txt) {
  return String(txt)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function renderCategoryOptions(selected) {
  const sel = $('#f_category');
  if (!sel) return;
  const keep = selected !== undefined ? selected : sel.value;
  const list = categories.length ? categories : DEFAULT_CATEGORIES;
  sel.innerHTML = list.map(c =>
    `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`
  ).join('');
  if (keep && list.some(c => c.id === keep)) sel.value = keep;
}

function openCategories() {
  renderCategoryList();
  $('#catModal').classList.add('open');
  setTimeout(() => $('#catNew')?.focus(), 80);
}

function closeCategories() {
  $('#catModal').classList.remove('open');
}

function renderCategoryList() {
  const box = $('#catList');
  if (!box) return;
  if (!categories.length) {
    box.innerHTML = '<p class="hint">Nenhuma categoria. Adicione a primeira acima.</p>';
    return;
  }
  box.innerHTML = categories.map(c => {
    const n = products.filter(p => p.category === c.id).length;
    return `
      <div class="cat-row">
        <div class="cat-name">${escapeHtml(c.label)}<code>${escapeHtml(c.id)}</code></div>
        <div class="cat-count">${n} ${n === 1 ? 'produto' : 'produtos'}</div>
        <div class="cat-actions">
          <button type="button" onclick="renameCategory('${escapeHtml(c.id)}')">Renomear</button>
          <button type="button" class="del" onclick="deleteCategory('${escapeHtml(c.id)}')">Excluir</button>
        </div>
      </div>`;
  }).join('');
}

function afterCategoriesChange(msg) {
  renderCategoryList();
  renderCategoryOptions();
  renderTable();
  renderStockProducts();
  if (msg) showStatus(msg, 'ok');
}

async function addCategory() {
  const input = $('#catNew');
  if (!input) return;
  const label = (input.value || '').trim();
  if (!label) { input.focus(); return; }
  const ok = await persistCategory({ label });
  if (ok) input.value = '';
}

async function renameCategory(id) {
  const c = categories.find(x => x.id === id);
  const novo = prompt('Novo nome da categoria:', c ? c.label : '');
  if (novo === null) return;
  const label = novo.trim();
  if (!label) return;
  await persistCategory({ id, label });
}

async function deleteCategory(id) {
  const usando = products.filter(p => p.category === id).length;
  if (usando) {
    alert(`Esta categoria está em ${usando} produto(s). Mude a categoria deles antes de excluir.`);
    return;
  }
  if (categories.length <= 1) {
    alert('O catálogo precisa de pelo menos uma categoria.');
    return;
  }
  if (!confirm('Excluir esta categoria?')) return;

  if (Server.online) {
    try {
      const r = await Server.call('category_delete', { id });
      categories = r.categories;
    } catch (e) { alert(e.message); return; }
  } else {
    categories = categories.filter(c => c.id !== id);
    store.set('pf_categories', JSON.stringify(categories));
  }
  afterCategoriesChange('Categoria excluída.');
}

async function persistCategory(payload) {
  try {
    if (Server.online) {
      const r = await Server.call('category_save', payload);
      categories = r.categories;
    } else {
      if (payload.id) {
        const c = categories.find(x => x.id === payload.id);
        if (!c) return false;
        const repetido = categories.some(x => x.id !== payload.id && slugify(x.label) === slugify(payload.label));
        if (repetido) { alert('Já existe uma categoria com esse nome.'); return false; }
        c.label = payload.label;
      } else {
        const slug = slugify(payload.label) || 'cat';
        const repetido = categories.some(c => c.id === slug || slugify(c.label) === slugify(payload.label));
        if (repetido) { alert('Já existe uma categoria com esse nome.'); return false; }
        categories.push({ id: slug, label: payload.label });
      }
      store.set('pf_categories', JSON.stringify(categories));
    }
    afterCategoriesChange('Categoria salva.');
    return true;
  } catch (e) {
    alert(e.message);
    return false;
  }
}

window.openCategories = openCategories;
window.closeCategories = closeCategories;
window.addCategory = addCategory;
window.renameCategory = renameCategory;
window.deleteCategory = deleteCategory;
window.renderCategoryList = renderCategoryList;


/* ------------------------- Estoque de produtos prontos -------------------- */
function stockStatus(p) {
  const qty = Number(p.stockQty || 0);
  const min = Number(p.stockMin || 0);
  if (qty <= 0) return { cls: 'zero', label: 'Esgotado' };
  if (qty <= min) return { cls: 'low', label: 'No limite' };
  return { cls: 'ok', label: 'Disponível' };
}

function toggleStockFields() {
  const on = $('#f_trackStock')?.checked;
  const box = $('#stockFields');
  if (box) box.style.display = on ? '' : 'none';
  renderFormStock();
}

/** Caminho da foto visto de /admin/. */
const adminImg = (src) => /^(uploads|images)\//.test(src || '') ? '../' + src : (src || '');
const productPhoto = (p) => adminImg(p.image || (p.productConfiguration?.models || []).map(m => m.image).find(Boolean));

/** Opções que dá para ter prontas: modelo, tamanho e cor. Vazio quando a peça só tem uma versão. */
function productVariants(p) {
  const conf = p.productConfiguration || {};
  let models = [{ id: '', name: '' }], sizes = (p.sizeOptions || []).map(o => o.size), colors = [{ id: '', label: '' }];
  if (conf.enabled) {
    models = conf.models?.length ? conf.models : models;
    sizes = conf.sizes || [];
    const combos = conf.mode === 'fixed' ? (conf.combos || []).slice(0, 1) : (conf.combos || []);
    if (combos.length) colors = combos;
  } else if ((p.filamentOptions || []).length) {
    colors = p.filamentOptions.map(id => {
      const f = filaments.find(x => Number(x.dbId ?? x.id) === Number(id));
      return { id: 'f' + id, label: f ? rollLabel(f) : `Rolo ${id}` };
    });
  }
  if (!sizes.length) sizes = ['Único'];
  if (models.length * sizes.length * colors.length < 2) return [];
  return models.flatMap(m => sizes.flatMap(t => colors.map(c => ({
    key: `${m.id}::${t}::${c.id}`,
    label: [models.length > 1 && m.name, sizes.length > 1 && t, colors.length > 1 && (c.label || 'Cor')].filter(Boolean).join(' · '),
  }))));
}
/** As opções com a quantidade pronta, mais o que sobrou de opções antigas ou sem cor definida. */
function stockRows(p) {
  const saved = p.stockVariants || [], have = new Map(saved.map(v => [v.key, v]));
  const rows = productVariants(p).map(v => ({ ...v, qty: Number(have.get(v.key)?.qty || 0) }));
  saved.forEach(v => { if (Number(v.qty) > 0 && !rows.some(x => x.key === v.key)) rows.push({ key: v.key, label: v.label || 'Opção antiga', qty: Number(v.qty), old: true }); });
  const loose = Number(p.stockQty || 0) - rows.reduce((s, v) => s + v.qty, 0);
  if (rows.length && loose > 0) rows.push({ key: '', label: 'Sem cor definida', qty: loose });
  return rows;
}
/** Lista de marcar: ligar uma opção põe 1 peça, desligar põe 0. */
function stockVariantInputs(rows) {
  return rows.map(v => `<div class="sv-row" data-variant="${escapeHtml(v.key)}" data-label="${escapeHtml(v.label)}"><label class="check"><input type="checkbox" ${v.qty > 0 ? 'checked' : ''} onchange="toggleStockVariant(this)"> ${escapeHtml(v.label)}${v.old ? ' (saiu do cadastro)' : ''}</label><input type="number" min="0" step="1" value="${v.qty}" inputmode="numeric" aria-label="Quantidade pronta: ${escapeHtml(v.label)}" oninput="this.closest('.sv-row').querySelector('input').checked = Number(this.value) > 0"></div>`).join('');
}
window.toggleStockVariant = (box) => { const n = box.closest('.sv-row').querySelector('input[type=number]'); n.value = box.checked ? Math.max(1, num(n.value)) : 0; };
const readStockVariants = (host) => [...host.querySelectorAll('.sv-row')].map(x => ({ key: x.dataset.variant, label: x.dataset.label, qty: Math.max(0, Math.round(num(x.querySelector('input[type=number]').value))) }));

/** No cadastro: quantidade por opção enquanto o estoque ainda não foi ligado; depois, só pelo ajuste. */
function renderFormStock() {
  const host = $('#productStockVariants');
  if (!host || !$('#f_trackStock')) return;
  const saved = editingId ? products.find(x => String(x.id) === String(editingId)) : null;
  const draft = { productConfiguration: readProductConfiguration(), sizeOptions: getProductSizeOptions(), filamentOptions: saved?.filamentOptions || [], stockQty: 0 };
  const locked = $('#f_stockQty').disabled, on = $('#f_trackStock').checked;
  if (locked || !on) { // depois de ligado, a quantidade muda pelo ajuste, que guarda o histórico
    $('#stockQtyField').style.display = '';
    host.innerHTML = locked && on ? `<button type="button" class="btn btn-ghost btn-sm" onclick="openStockAdjust('${escapeHtml(editingId)}')">${productVariants(saved || draft).length ? 'Marcar as cores e quantidades prontas' : 'Ajustar a quantidade pronta'}</button>` : '';
    return;
  }
  const old = new Map([...(saved ? stockRows(saved) : []), ...readStockVariants(host)].map(v => [v.key, v.qty]));
  const rows = productVariants(draft).map(v => ({ ...v, qty: old.get(v.key) || 0 }));
  $('#stockQtyField').style.display = rows.length ? 'none' : '';
  host.innerHTML = rows.length ? '<b>Marque o que você tem pronto</b>' + stockVariantInputs(rows) : '';
}

function renderStockProducts() {
  const grid = $('#productStockGrid');
  if (!grid) return;

  const busca = ($('#stockSearch')?.value || '').trim().toLowerCase();
  const filtro = $('#stockFilter')?.value || 'todos';
  const todos = products.filter(p => p.trackStock);

  let list = todos.slice();
  if (busca) list = list.filter(p => (p.name || '').toLowerCase().includes(busca));
  if (filtro === 'disponivel') list = list.filter(p => Number(p.stockQty || 0) > 0);
  if (filtro === 'baixo') list = list.filter(p => { const q = Number(p.stockQty || 0); return q > 0 && q <= Number(p.stockMin || 0); });
  if (filtro === 'zerado') list = list.filter(p => Number(p.stockQty || 0) <= 0);

  const totalPecas = todos.reduce((s, p) => s + Number(p.stockQty || 0), 0);
  const valor = todos.reduce((s, p) => s + Number(p.stockQty || 0) * productMinPrice(p), 0);
  const zerados = todos.filter(p => Number(p.stockQty || 0) <= 0).length;
  if ($('#stockTotals')) {
    $('#stockTotals').innerHTML =
      `<span>${list.length} de ${todos.length} produto(s) · ${totalPecas} peça(s)</span>`
      + `<span class="sep"> · </span>`
      + `<span>${zerados} esgotado(s) · ${money(valor)} parado</span>`;
  }

  if (!todos.length) {
    grid.innerHTML = `<div class="panel" style="grid-column:1/-1;">
      <p class="empty" style="margin:0;">Nenhum produto com estoque controlado ainda.</p>
      <p class="empty-hint" style="margin:10px 0 0;">
        Abra <b>Produtos</b> → edite a peça → marque <b>Controlar estoque desta peça</b>.
        Serve para o que você imprime e deixa pronto: chaveiros, suportes, organizadores.
      </p></div>`;
    return;
  }
  if (!list.length) {
    grid.innerHTML = '<div class="panel" style="grid-column:1/-1;"><p class="empty" style="margin:0;">Nenhum produto com esse filtro.</p></div>';
    return;
  }

  grid.innerHTML = list.map(p => {
    const qty = Number(p.stockQty || 0);
    const min = Number(p.stockMin || 0);
    const st = stockStatus(p);
    const photo = productPhoto(p), rows = stockRows(p);
    const img = photo ? `<img src="${escapeHtml(photo)}" alt="" loading="lazy">` : `<span class="ph">sem foto</span>`;
    return `
      <div class="ps-card ${st.cls}">
        <div class="ps-thumb">${img}</div>
        <div class="ps-info">
          <div class="ps-cat">${escapeHtml(categoryLabel(p.category))}</div>
          <b>${escapeHtml(p.name)}</b>
          <div class="ps-qty"><strong>${qty}</strong> <span>peça(s)</span></div>
          <div class="ps-meta">
            <span class="ps-badge ${st.cls}">${st.label}</span>
            ${min > 0 ? `<span class="ps-min">mín. ${min}</span>` : ''}
          </div>
          ${rows.length ? `<ul class="ps-variants">${rows.map(v => `<li class="${v.qty ? '' : 'none'}"><span>${escapeHtml(v.label)}${v.old ? ' (saiu do cadastro)' : ''}</span><button data-stock-id="${escapeHtml(p.id)}" data-stock-key="${escapeHtml(v.key)}" data-delta="-1" ${v.qty ? '' : 'disabled'} aria-label="Tirar uma: ${escapeHtml(v.label)}">−</button><b>${v.qty}</b>${v.key ? `<button data-stock-id="${escapeHtml(p.id)}" data-stock-key="${escapeHtml(v.key)}" data-delta="1" aria-label="Pôr uma: ${escapeHtml(v.label)}">+</button>` : ''}</li>`).join('')}</ul>` : ''}
          <div class="ps-actions">
            ${rows.length ? '' : `<button onclick="adjustStock('${escapeHtml(p.id)}', 1)">+1</button>
            <button onclick="adjustStock('${escapeHtml(p.id)}', -1)">−1</button>`}
            <button onclick="openStockAdjust('${escapeHtml(p.id)}')">Ajustar</button>
            <button onclick="openStockHistory('${escapeHtml(p.id)}')">Histórico</button>
          </div>
        </div>
      </div>`;
  }).join('');
}
window.renderStockProducts = renderStockProducts;

$('#productStockGrid')?.addEventListener('click', e => {
  const b = e.target.closest('[data-stock-id]');
  if (b) adjustStock(b.dataset.stockId, Number(b.dataset.delta), b.dataset.stockKey);
});

/** Sem servidor: grava a lista de opções no próprio produto. */
function setLocalStock(p, rows) {
  p.stockVariants = rows.filter(v => v.key && v.qty > 0);
  p.stockQty = rows.reduce((s, v) => s + v.qty, 0);
  p.trackStock = true;
  store.set(KEYS.products, JSON.stringify(products, null, 2));
}

async function adjustStock(id, delta, key) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;
  const row = key === undefined ? null : stockRows(p).find(v => v.key === key);
  if (delta < 0 && Number(p.stockQty || 0) <= 0) {
    showStatus('Esse produto já está zerado.', 'warn');
    return;
  }
  try {
    if (Server.online) {
      const r = await Server.call('product_stock_adjust', {
        id, delta, ...(row ? { variant: row.key, label: row.label } : {}),
        reason: delta > 0 ? 'Produção' : 'Venda',
      });
      products = r.products;
    } else if (row) {
      setLocalStock(p, stockRows(p).map(v => ({ ...v, qty: Math.max(0, v.qty + (v.key === key ? delta : 0)) })));
    } else {
      p.stockQty = Math.max(0, Number(p.stockQty || 0) + delta);
      p.trackStock = true;
      store.set(KEYS.products, JSON.stringify(products, null, 2));
    }
    renderStockProducts();
    renderTable();
    showStatus(`${delta > 0 ? 'Entrada' : 'Saída'} de ${Math.abs(delta)} peça(s) registrada.`, 'ok');
  } catch (err) { alert(err.message); }
}
window.adjustStock = adjustStock;

function openStockAdjust(id) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;
  $('#s_id').value = p.id;
  $('#stockModalTitle').textContent = 'Estoque — ' + p.name;
  $('#stockNow').innerHTML = `Quantidade atual: <b>${Number(p.stockQty || 0)}</b> peça(s)`;
  const rows = stockRows(p);
  $('#s_variants').innerHTML = rows.length ? '<b>Marque o que você tem pronto, com a quantidade</b>' + stockVariantInputs(rows) : '';
  $('#s_simple').style.display = rows.length ? 'none' : '';
  $('#s_op').value = 'in';
  $('#s_qty').value = 1;
  $('#s_reason').value = 'Produção';
  $('#s_note').value = '';
  syncStockOpFields();
  $('#stockModal').classList.add('open');
  setTimeout(() => $('#s_qty')?.focus(), 120);
}
window.openStockAdjust = openStockAdjust;

function closeStockModal() {
  $('#stockModal').classList.remove('open');
}
window.closeStockModal = closeStockModal;

function syncStockOpFields() {
  const op = $('#s_op')?.value;
  const lbl = $('#s_qtyLabel');
  if (lbl) lbl.textContent = op === 'set' ? 'Nova quantidade' : (op === 'out' ? 'Quantas saíram' : 'Quantas entraram');
  // ajuste direto de saldo não é produção nem venda: vira correção
  if (op === 'set' && $('#s_reason')) $('#s_reason').value = 'Correção';
  if (op === 'in' && $('#s_reason')?.value === 'Correção') $('#s_reason').value = 'Produção';
  if (op === 'out' && $('#s_reason')?.value === 'Produção') $('#s_reason').value = 'Venda';
}

async function openStockHistory(id) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;
  $('#stockHistoryTitle').textContent = 'Histórico — ' + p.name;
  $('#stockHistoryList').innerHTML = '<p class="empty">Carregando...</p>';
  $('#stockHistoryModal').classList.add('open');

  let moves = [];
  if (Server.online) {
    try {
      const r = await Server.call('product_stock_history', { id });
      moves = r.moves || [];
    } catch (err) {
      $('#stockHistoryList').innerHTML = `<p class="empty">${escapeHtml(err.message)}</p>`;
      return;
    }
  } else {
    moves = [];
  }

  if (!moves.length) {
    $('#stockHistoryList').innerHTML = '<p class="empty">Nenhuma movimentação registrada ainda.</p>';
    return;
  }
  $('#stockHistoryList').innerHTML = moves.map(m => `
    <div class="sh-row">
      <span class="sh-when">${fmtDate((m.date || '').slice(0, 10))}</span>
      <span class="sh-reason">${escapeHtml(m.reason || 'Ajuste')}${m.note ? ' · ' + escapeHtml(m.note) : ''}</span>
      <span class="sh-delta ${m.delta >= 0 ? 'in' : 'out'}">${m.delta >= 0 ? '+' : ''}${m.delta}</span>
      <span class="sh-after">${m.qtyAfter} em estoque</span>
    </div>`).join('');
}
window.openStockHistory = openStockHistory;

function closeStockHistory() {
  $('#stockHistoryModal').classList.remove('open');
}
window.closeStockHistory = closeStockHistory;

/* ------------------- Compras de filamento sem rolo ------------------------ */
function pendingFilamentExpenses() {
  return (expenses || [])
    .filter(e => String(e.category || '').toLowerCase() === 'filamento' && !e.filamentId)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function openPendingFilaments() {
  const list = pendingFilamentExpenses();
  const box = $('#pendingList');
  if (!box) return;

  if (!list.length) {
    box.innerHTML = `<p class="empty" style="margin:0;">Tudo certo — todas as compras de filamento já têm rolo no estoque.</p>`;
  } else {
    box.innerHTML = list.map(e => {
      const id = e.dbId ?? e.id;
      const peso = palpitePeso(e.description || '');
      return `
        <div class="pending-row" data-id="${escapeHtml(String(id))}">
          <div class="pending-info">
            <b>${escapeHtml(e.description || 'Compra de filamento')}</b>
            <small>${fmtDate(e.date)} · ${escapeHtml(e.supplier || 'sem fornecedor')} · ${money(e.amount)}</small>
          </div>
          <div class="pending-fields">
            <input type="text" class="p-color" placeholder="Cor" maxlength="40">
            <select class="p-mat"><option>PLA</option><option>PETG</option><option>Outro</option></select>
            <input type="number" class="p-weight" min="1" step="10" placeholder="Peso (g)" value="${peso || ''}">
            <button type="button" class="btn btn-primary btn-sm" onclick="createFilamentFromExpense(${JSON.stringify(id)})">Criar rolo</button>
          </div>
        </div>`;
    }).join('');
  }
  $('#pendingModal').classList.add('open');
}
window.openPendingFilaments = openPendingFilaments;

function closePendingFilaments() {
  $('#pendingModal').classList.remove('open');
}
window.closePendingFilaments = closePendingFilaments;

/** tenta adivinhar o peso pelo texto: "1kg", "1000 g", "500g" */
function palpitePeso(txt) {
  const t = String(txt).toLowerCase().replace(',', '.');
  const kg = t.match(/(\d+(?:\.\d+)?)\s*kg/);
  if (kg) return Math.round(parseFloat(kg[1]) * 1000);
  const g = t.match(/(\d{3,4})\s*g(?:r|ramas)?\b/);
  if (g) return parseInt(g[1], 10);
  return '';
}

async function createFilamentFromExpense(dbId) {
  const row = document.querySelector(`.pending-row[data-id="${dbId}"]`);
  if (!row) return;
  const color = row.querySelector('.p-color').value.trim();
  const material = row.querySelector('.p-mat').value;
  const weight = num(row.querySelector('.p-weight').value);
  if (!color) { alert('Informe a cor do filamento.'); row.querySelector('.p-color').focus(); return; }
  if (weight <= 0) { alert('Informe o peso do rolo em gramas.'); row.querySelector('.p-weight').focus(); return; }

  try {
    if (Server.online) {
      const r = await Server.call('filament_from_expense', { dbId, color, material, weightTotalG: weight });
      filaments = r.filaments;
      if (Array.isArray(r.expenses)) expenses = r.expenses;
    } else {
      alert('Sem servidor: registre o rolo pelo estoque.');
      return;
    }
    renderFilaments();
    fillFilamentPick();
    renderExpenses();
    openPendingFilaments();      // atualiza a lista
    showStatus('Rolo criado a partir da compra.', 'ok');
  } catch (err) { alert(err.message); }
}
window.createFilamentFromExpense = createFilamentFromExpense;
window.toggleStockFields = toggleStockFields;
window.syncStockOpFields = syncStockOpFields;

/* ------------------------- fim do estoque de produtos -------------------- */

/* Preço automático. A mesma conta está em api/catalogo.php (mm_preco_receita), que é a que cobra. */
const PACK_SIZES = { P: 'Pequena', M: 'Média', G: 'Grande' };
const packSizeOf = (conf, size) => (PACK_SIZES[conf?.embTam?.[size]] ? conf.embTam[size] : ({ 'Médio': 'M', 'Grande': 'G' }[size] || 'P'));

function normalPackValue(tam) {
  const ordem = ['P', 'M', 'G'];
  for (const t of ordem.slice(ordem.indexOf(tam))) {
    const l = lojaCfg.embalagens.filter(e => e.ativa && !e.presente && e.tamanho === t).map(e => Number(e.valor));
    if (l.length) return Math.min(...l);
  }
  return Number(settings.pack ?? 2.5);
}

/** Rolo que vale para o preço: se o escolhido acabou, outro do mesmo material e cor. */
function rollForPrice(fid) {
  const f = filaments.find(x => Number(x.dbId ?? x.id) === Number(fid));
  if (!f || weightLeft(f) > 0) return f || null;
  const chave = x => `${x.material}|${x.color}`.trim().toLowerCase();
  return filaments.filter(x => weightLeft(x) > 0 && chave(x) === chave(f)).sort((a, b) => Number(b.dbId ?? b.id) - Number(a.dbId ?? a.id))[0] || null;
}

function ringValue(conf, name, id) {
  const modo = conf?.argola?.modo;
  if (modo === 'sem') return 0;
  if (modo === 'valor') return Math.max(0, Number(conf.argola.valor) || 0);
  return slugify(name || '').includes('chaveiro') || lojaCfg.comArgola.includes(String(id)) ? Number(lojaCfg.argola) || 0 : 0;
}

/** Conta aberta de uma receita; { falta } quando ainda não dá para calcular. */
function recipeBreakdown(recipe, size, conf, name, id) {
  const ids = Object.keys(recipe?.grams || {});
  if (!ids.length) return { falta: 'Marque os filamentos usados.' };
  const n = Math.max(1, Math.floor(Number(recipe.pieces) || 1)), hours = Number(recipe.hours || 0) / n;
  let material = 0;
  for (const fid of ids) {
    const g = Number(recipe.grams[fid]);
    if (!(g > 0)) return { falta: 'Informe os gramas de cada filamento.' };
    const f = rollForPrice(fid);
    if (!f) return { falta: 'Um dos rolos acabou. Escolha outro para o preço voltar ao site.' };
    material += g / n / 1000 * pricePerKg(f);
  }
  if (!(hours > 0) || recipe.parts?.some(p => !(p.hours > 0))) return { falta: recipe.parts ? 'Informe o tempo de cada parte.' : 'Informe o tempo de impressão.' };
  const machine = (Number(settings.watts ?? 120) / 1000 * Number(settings.tariff ?? .95) + Number(settings.dep ?? .4)) * hours;
  const fail = (material + machine) * Number(settings.fail ?? 10) / 100;
  const labor = Number(recipe.laborMinutes || 0) / 60 * Number(settings.labor ?? 40);
  const extra = Math.max(0, Number(recipe.extra || 0)), pack = normalPackValue(packSizeOf(conf, size));
  const cost = material + machine + fail + labor + extra + pack, mult = Math.max(1, Number(settings.mult ?? 3)), ring = ringValue(conf, name, id);
  return { material, machine, fail, labor, extra, pack, cost, mult, ring, price: Math.ceil(cost * mult * 2 - 1e-6) / 2 + ring };
}

function productBreakdowns(p) {
  const conf = p?.productConfiguration;
  if (!conf?.enabled) return [];
  return Object.entries(conf.recipes || {}).map(([k, r]) => recipeBreakdown(r, k.split('::')[1], conf, p.name, p.id)).filter(b => !b.falta);
}

/** Menor custo de receita do produto (null quando não há receita completa) */
function productMinCost(p) {
  const l = productBreakdowns(p).map(b => b.cost);
  return l.length ? Math.min(...l) : null;
}

function productMinPrice(p) {
  const auto = p.productConfiguration?.precoManual ? [] : productBreakdowns(p).map(b => b.price);
  if (auto.length) return Math.min(...auto);
  const ring = ringValue(p.productConfiguration, p.name, p.id), tam = (p.sizeOptions || []).map(o => num(o.price)).filter(v => v > 0);
  const base = tam.length ? Math.min(...tam) : num(p.price);
  return base > 0 ? base + ring : 0;
}

function productAdminPriceLabel(p) {
  const manual = !!p.productConfiguration?.precoManual, l = manual ? [] : productBreakdowns(p), v = productMinPrice(p);
  if (p.productConfiguration?.enabled && !manual && !l.length) return 'Faltam dados da impressão';
  return (l.length > 1 || (!l.length && (p.sizeOptions || []).length > 1) ? 'A partir de ' : '') + money(v);
}

/** Nomes dos arquivos de impressão salvos no produto (para reimprimir) */
function productFilesList(p) {
  const conf = p?.productConfiguration || {};
  return [...new Set([conf.arquivo, ...Object.values(conf.files || {})].map(f => String(f || '').trim()).filter(Boolean))];
}

/** Rótulo de um rolo: "Preto · PLA" */
function rollLabel(f) {
  return `${f?.color || 'Sem cor'} · ${f?.material || 'PLA'}`;
}

function renderTable() {
  const tbody = $('#productTable');
  fillMLProducts();
  const filterEl = $('#productFilter');
  const filter = filterEl ? filterEl.value : 'todos';

  const ativos = products.filter(p => p.active !== false).length;
  const total = products.length;
  $('#count').textContent = filter === 'todos'
    ? `${total} (${ativos} ativos)`
    : `${total} no total`;

  let list = products;
  if (filter === 'ativos') list = products.filter(p => p.active !== false);
  if (filter === 'inativos') list = products.filter(p => p.active === false);

  if (!products.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:26px;">Nenhum produto. Clique em “+ Novo produto”.</td></tr>';
    return;
  }
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:26px;">Nenhum produto com esse filtro.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(p => {
    const ativo = p.active !== false;
    const files = productFilesList(p);
    return `
    <tr class="${ativo ? '' : 'inactive'}">
      <td>
        <div class="strong">${escapeHtml(p.name)}</div>
        <div class="muted">${escapeHtml((p.description || '').slice(0, 64))}${(p.description || '').length > 64 ? '…' : ''}</div>
        ${files.length ? `<div class="product-file-tag" title="Arquivo para reimprimir">📄 ${escapeHtml(files.join(' · '))}</div>` : ''}
      </td>
      <td>${escapeHtml(categoryLabel(p.category))}</td>
      <td>${p.type === 'stock' ? 'Em estoque' : p.type === 'custom' ? 'Personalizado' : 'Sob encomenda'}</td>
      <td class="right num">${escapeHtml(productAdminPriceLabel(p))}</td>
      <td class="right num">${p.trackStock
        ? `<span class="stock-tag ${stockStatus(p).cls}" title="Estoque controlado">${Number(p.stockQty || 0)}</span>`
        : '—'}</td>
      <td>${p.featured ? '★' : '—'}</td>
      <td>
        <button class="switch ${ativo ? 'on' : ''}"
                onclick="toggleProductActive('${escapeHtml(p.id)}')"
                title="${ativo ? 'Desativar — sai do site, mas fica cadastrado' : 'Ativar — volta a aparecer no site'}">
          <span class="track"></span>${ativo ? 'Ativo' : 'Inativo'}
        </button>
      </td>
      <td>
        <div class="row-actions">
          <button onclick="editProduct('${escapeHtml(p.id)}')">Editar</button>
          <button class="del" onclick="deleteProduct('${escapeHtml(p.id)}')">Excluir</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

function showProductPhotoPreview(src = '') {
  const box = $('#photoPreview');
  if (!box) return;
  box.innerHTML = '';
  if (!src) { box.classList.remove('has-photo'); return; }
  const img = document.createElement('img');
  img.src = /^(https?:|data:|blob:|\/)/i.test(src) ? src : '../' + src;
  img.alt = 'Prévia da foto do produto';
  box.appendChild(img);
  box.classList.add('has-photo');
}
async function handleProductPhoto(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const status = $('#photoUploadStatus');
  const path = $('#f_image');
  if (!file.type.startsWith('image/')) { alert('Escolha uma imagem.'); event.target.value = ''; return; }
  if (file.size > 8 * 1024 * 1024) { alert('A foto deve ter no máximo 8 MB.'); event.target.value = ''; return; }
  if (!Server.online) {
    alert('Para guardar a foto, abra o painel publicado no site com o banco conectado.');
    event.target.value = '';
    return;
  }
  status.textContent = 'Enviando foto…';
  status.className = 'photo-upload-status uploading';
  try {
    const form = new FormData();
    form.append('image', file, file.name);
    const data = await Server.upload('product_image_upload', form);
    path.value = data.image;
    showProductPhotoPreview(data.image);
    status.textContent = 'Foto enviada e pronta para salvar o produto.';
    status.className = 'photo-upload-status success';
  } catch (err) {
    status.textContent = err.message;
    status.className = 'photo-upload-status error';
    event.target.value = '';
  }
}
window.handleProductPhoto = handleProductPhoto;
window.previewProductPhotoPath = () => showProductPhotoPreview($('#f_image')?.value.trim() || '');

function setProductSizeOptions(options = [], measures = {}) {
  const byName = new Map((options || []).map(o => [o.size, o]));
  document.querySelectorAll('.size-option-row.custom').forEach(row => row.remove());
  document.querySelectorAll('.size-option-row').forEach(row => {
    const checkbox = row.querySelector('[data-size]'), found = byName.get(checkbox.dataset.size);
    checkbox.checked = !!found;
    row.querySelector('[data-size-price]').value = found ? Number(found.price || 0) : '';
    row.querySelector('[data-size-measure]').value = measures[checkbox.dataset.size] || '';
  });
  byName.forEach((o, size) => { if (!FIXED_SIZES.includes(size)) addCustomSize(size, false, Number(o.price || 0) || '', measures[size] || ''); });
  $('#f_measure').value = measures['Único'] || '';
  $('#f_oneSize').checked = !byName.size; $('#f_manySizes').checked = byName.size > 0;
  syncSizePrices();
}
function getProductSizeOptions() {
  if ($('#f_oneSize')?.checked) return [];
  return [...document.querySelectorAll('.size-option-row')].flatMap(row => {
    const checkbox = row.querySelector('[data-size]');
    if (!checkbox || !checkbox.dataset.size || (checkbox.type === 'checkbox' && !checkbox.checked)) return [];
    return [{ size: checkbox.dataset.size, price: num(row.querySelector('[data-size-price]')?.value) }];
  });
}
/** Medida de cada tamanho; a chave "Único" vale para a peça sem opções. */
function readMeasures() {
  const out = {}, single = !getProductSizeOptions().length;
  if (single) return $('#f_measure')?.value.trim() ? { 'Único': $('#f_measure').value.trim() } : {};
  document.querySelectorAll('.size-option-row').forEach(row => {
    const el = row.querySelector('[data-size]'), m = row.querySelector('[data-size-measure]')?.value.trim();
    if (el?.dataset.size && m && (el.type !== 'checkbox' || el.checked)) out[el.dataset.size] = m;
  });
  return out;
}
const FIXED_SIZES = ['Pequeno', 'Médio', 'Grande'];
function addCustomSize(name = '', focus = false, price = '', measure = '') {
  const row = document.createElement('div');
  row.className = 'size-option-row custom';
  row.innerHTML = `<input type="text" data-size="${escapeHtml(name)}" value="${escapeHtml(name)}" maxlength="40" placeholder="Nome, ex.: 15 cm" aria-label="Nome do tamanho" onchange="renameCustomSize(this)">
    <input type="text" data-size-measure maxlength="60" value="${escapeHtml(measure)}" placeholder="Medida (opcional)" aria-label="Medida deste tamanho">
    <input type="number" data-size-price min="0" step="0.01" value="${escapeHtml(price)}" placeholder="Preço (R$)" aria-label="Preço deste tamanho">
    <button type="button" class="rm" aria-label="Remover este tamanho" onclick="this.closest('.size-option-row').remove(); refreshProductRecipes()">×</button>`;
  $('#sizeOptionEditor').appendChild(row);
  syncSizePrices();
  if (focus) row.querySelector('input').focus();
}
window.addCustomSize = addCustomSize;
/** Trocar o nome de um tamanho leva junto os dados de impressão já digitados. */
function renameCustomSize(input) {
  const old = input.dataset.size, name = input.value.replace(/::/g, ' ').trim();
  if (name === 'Único' || FIXED_SIZES.includes(name) || [...document.querySelectorAll('.size-option-row.custom [data-size]')].some(x => x !== input && x.dataset.size === name && name)) {
    alert(name === 'Único' ? 'Escolha outro nome para este tamanho.' : `O tamanho “${name}” já está na lista.`);
    input.value = old; return;
  }
  const conf = readProductConfiguration(), move = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => { const x = k.split('::'); if (old && x[1] === old) x[1] = name; return [x.join('::'), v]; }));
  input.value = name; input.dataset.size = name;
  recipeSeed = { recipes: move(conf.recipes), files: move(conf.files), embTam: Object.fromEntries(Object.entries(conf.embTam).map(([k, v]) => [old && k === old ? name : k, v])) };
  refreshProductRecipes();
  recipeSeed = null;
}
window.renameCustomSize = renameCustomSize;
/** Preço por tamanho só no modo manual; a medida única some quando há tamanhos. */
function syncSizePrices() {
  const auto = !!$('#f_useConfig')?.checked;
  document.querySelectorAll('.size-option-row [data-size-price]').forEach(input => { input.disabled = auto; input.style.display = auto ? 'none' : ''; });
  if ($('#singleMeasureField')) $('#singleMeasureField').style.display = $('#f_oneSize').checked ? '' : 'none';
  if ($('#manySizesFields')) $('#manySizesFields').style.display = $('#f_oneSize').checked ? 'none' : '';
}

function newOptionId(prefix) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2,6)}`;
}
/** Mostra os campos do modo de preço: automático, manual, ou manual com o material cadastrado. */
function showPriceFields() {
  const auto = !!$('#f_useConfig').checked, many = !!$('#f_manySizes').checked;
  $('#manualRecipeField').style.display = auto ? 'none' : '';
  $('#productConfigFields').style.display = auto || $('#f_manualRecipe').checked ? 'block' : 'none';
  $('#autoPriceHint').style.display = auto ? '' : 'none';
  $('#manualPriceField').style.display = auto || many ? 'none' : '';
  $('#manualPriceLabelField').style.display = auto || $('#f_manualRecipe').checked ? 'none' : '';
  syncSizePrices();
}
/** Tamanho único esconde a lista de tamanhos, sem apagar o que foi marcado. */
function toggleSizeMode() {
  if ($('#f_manySizes').checked && !$('.size-option-row [data-size]:checked') && !$('.size-option-row.custom')) $('.size-option-row [data-size="Médio"]').checked = true;
  showPriceFields();
  refreshProductRecipes();
}
window.toggleSizeMode = toggleSizeMode;
function toggleProductConfig() {
  const on = !!$('#f_useConfig')?.checked || !!$('#f_manualRecipe')?.checked;
  showPriceFields();
  if (on && !$('#productModelEditor')?.children.length) {
    addProductModel({ name: 'Modelo principal' });
    // produto antigo com cores já marcadas? já abre no modo "cliente escolhe a cor"
    const previous = editingId ? products.find(x => String(x.id) === String(editingId)) : null;
    const oldColors = (previous?.filamentOptions || []).map(Number).filter(Boolean);
    if (oldColors.length) {
      $('#f_comboMode').value = 'color';
      oldColors.forEach(fid => {
        const f = filaments.find(x => Number(x.dbId ?? x.id) === fid);
        addProductCombo({ label: f ? rollLabel(f) : '', filamentIds: [fid] });
      });
    } else {
      addProductCombo({ label: '', filamentIds: [] });
    }
  }
  if (on) handleComboModeChange();
}
window.toggleProductConfig = toggleProductConfig;
/** Passar para o manual não joga fora o material já digitado. */
function keepRecipeOnManual() {
  if (Object.values(readProductConfiguration().recipes).some(r => recipeGrams(r) > 0)) $('#f_manualRecipe').checked = true;
  toggleProductConfig();
}
window.keepRecipeOnManual = keepRecipeOnManual;

function addProductModel(model = {}) {
  const id = model.id || newOptionId('m');
  const row = document.createElement('div');
  row.className = 'config-model-row';
  row.dataset.modelId = id;
  row.innerHTML = `<input type="hidden" class="model-image-path" value="${escapeHtml(model.image || '')}">
    <label class="fld"><span>Nome do modelo</span><input class="model-name" value="${escapeHtml(model.name || '')}" placeholder="Ex.: Redondo, com alça" onchange="refreshProductRecipes()"></label>
    <label class="model-photo-pick"><input type="file" accept="image/*" capture="environment" onchange="uploadModelPhoto(event)"><span>📷 Foto do modelo</span></label>
    <div class="model-photo-preview">${model.image ? `<img src="${escapeHtml(model.image.startsWith('uploads/') ? '../'+model.image : model.image)}" alt="">` : ''}</div>
    <button type="button" class="rm" aria-label="Remover modelo" onclick="removeProductConfigRow(this)">×</button>`;
  $('#productModelEditor').appendChild(row);
  refreshProductRecipes();
}
window.addProductModel = addProductModel;

async function uploadModelPhoto(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!Server.online) { alert('Abra o painel publicado e conectado para enviar fotos.'); event.target.value = ''; return; }
  if (!file.type.startsWith('image/') || file.size > 8*1024*1024) { alert('Escolha JPG, PNG ou WebP de até 8 MB.'); event.target.value=''; return; }
  const row = event.target.closest('.config-model-row');
  const label = event.target.nextElementSibling;
  if (label) label.textContent = 'Enviando…';
  try {
    const form = new FormData(); form.append('image', file, file.name);
    const result = await Server.upload('product_image_upload', form);
    row.querySelector('.model-image-path').value = result.image;
    row.querySelector('.model-photo-preview').innerHTML = `<img src="../${result.image}" alt="Prévia do modelo">`;
    if (label) label.textContent = '📷 Foto enviada';
  } catch (e) { alert(e.message); if (label) label.textContent = '📷 Foto do modelo'; }
}
window.uploadModelPhoto = uploadModelPhoto;

function handleComboModeChange() {
  const mode = $('#f_comboMode')?.value || 'fixed';
  const fixed = mode === 'fixed';
  const rows = [...document.querySelectorAll('#productComboEditor .config-combo-row')];
  rows.forEach((row, i) => {
    row.style.display = fixed && i > 0 ? 'none' : '';
    const colorField = row.querySelector('.combo-color-field');
    const rolls = row.querySelector('.combo-rolls');
    const label = row.querySelector('.combo-name-label');
    if (colorField) colorField.style.display = mode === 'color' ? '' : 'none';
    if (rolls) rolls.style.display = mode === 'color' ? 'none' : '';
    if (label) label.textContent = mode === 'color' ? 'Nome da cor (aparece no site)' : 'Nome da combinação';
    const select = row.querySelector('.combo-color-select');
    if (mode === 'color') {
      const checked = row.querySelector('[data-filament-id]:checked');
      if (select && !select.value && checked) select.value = checked.dataset.filamentId;
      if (select && !select.value) {
        const first = [...select.options].find(o => o.value && !o.disabled);
        if (first) select.value = first.value;
      }
      paintComboDot(row);
      const name = row.querySelector('.combo-name');
      const f = filaments.find(x => Number(x.dbId ?? x.id) === Number(select?.value || 0));
      if (name && f && !name.value.trim()) {
        name.value = rollLabel(f);
        row.dataset.autoLabel = name.value;
      }
    } else if (select && select.value) {
      // ao voltar para combinações, mantém o rolo escolhido marcado
      row.querySelectorAll('[data-filament-id]').forEach(cb => {
        if (Number(cb.dataset.filamentId) === Number(select.value)) cb.checked = true;
      });
    }
  });
  const add = $('#addProductComboButton');
  if (add) { add.style.display = fixed ? 'none' : ''; add.textContent = mode === 'color' ? '+ Cor' : '+ Combinação'; }
  const title = $('#comboSectionTitle');
  if (title) title.textContent = mode === 'color' ? 'Cores disponíveis (uma por peça)' : 'Combinações de filamento';
  refreshProductRecipes();
}
window.handleComboModeChange = handleComboModeChange;

/** No modo "uma cor por peça", escolher o rolo já sugere o nome da cor no site */
function paintComboDot(row) {
  const dot = row?.querySelector('[data-color-dot]');
  if (!dot) return;
  const id = Number(row.querySelector('.combo-color-select')?.value || 0);
  const f = filaments.find(x => Number(x.dbId ?? x.id) === id);
  dot.style.background = f ? (safeColorCss(f.colorHex) || colorHex(f.color)) : 'transparent';
}

function onComboColorPick(select) {
  const row = select.closest('.config-combo-row');
  if (!row) return;
  const f = filaments.find(x => Number(x.dbId ?? x.id) === Number(select.value));
  paintComboDot(row);
  const name = row.querySelector('.combo-name');
  if (f && name) {
    const prevAuto = row.dataset.autoLabel || '';
    if (!name.value.trim() || name.value.trim() === prevAuto) {
      name.value = rollLabel(f);
      row.dataset.autoLabel = name.value;
    }
  }
  row.querySelectorAll('[data-filament-id]').forEach(cb => { cb.checked = Number(cb.dataset.filamentId) === Number(select.value); });
  refreshProductRecipes();
}
window.onComboColorPick = onComboColorPick;

function addProductCombo(combo = {}) {
  const id = combo.id || newOptionId('c');
  const chosen = new Set((combo.filamentIds || []).map(Number));
  const firstChosen = [...chosen][0] || 0;
  const mode = $('#f_comboMode')?.value || 'fixed';
  const row = document.createElement('div');
  row.className = 'config-combo-row';
  row.dataset.comboId = id;
  if (combo.label) row.dataset.autoLabel = combo.label;
  const rollOptions = filaments.map(f => {
    const fid = Number(f.dbId ?? f.id);
    const left = weightLeft(f);
    const text = `${f.color || 'Sem cor'} · ${f.material || 'Outro'}${f.brand ? ' · ' + f.brand : ''}`;
    return `<option value="${fid}" ${firstChosen === fid ? 'selected' : ''} ${left <= 0 && firstChosen !== fid ? 'disabled' : ''}>${escapeHtml(text)} — ${left > 0 ? `${left.toFixed(0)} g` : 'sem saldo'}</option>`;
  }).join('');
  row.innerHTML = `<div class="config-combo-head"><label class="fld"><span class="combo-name-label">${mode === 'color' ? 'Nome da cor (aparece no site)' : 'Nome da combinação'}</span><input class="combo-name" value="${escapeHtml(combo.label || '')}" placeholder="${mode === 'color' ? 'Ex.: Preto' : 'Ex.: Preto + dourado'}" onchange="refreshProductRecipes()"></label><button type="button" class="rm" aria-label="Remover opção" onclick="removeProductConfigRow(this)">×</button></div>
    <label class="fld combo-color-field" style="${mode === 'color' ? '' : 'display:none;'}"><span>Rolo / cor desta opção</span><span class="combo-color-pick"><i class="swatch-dot" data-color-dot></i><select class="combo-color-select" onchange="onComboColorPick(this)"><option value="">Escolha o rolo…</option>${rollOptions}</select></span></label>
    <div class="combo-rolls" style="${mode === 'color' ? 'display:none;' : ''}">${filaments.length ? filaments.map(f => {
      const fid = Number(f.dbId ?? f.id);
      const left = weightLeft(f);
      const text = `${f.color || 'Sem cor'} · ${f.material || 'Outro'}${f.brand ? ' · ' + f.brand : ''}`;
      return `<label class="combo-roll"><input type="checkbox" data-filament-id="${fid}" ${chosen.has(fid)?'checked':''} ${left<=0&&!chosen.has(fid)?'disabled':''} onchange="refreshProductRecipes()"><i class="swatch-dot" style="background:${safeColorCss(f.colorHex) || colorHex(f.color)}"></i><span>${escapeHtml(text)}</span><small>${left>0?`${left.toFixed(0)} g`:'sem saldo'}</small></label>`;
    }).join('') : '<small class="hint">Cadastre primeiro os rolos em Estoque de filamento.</small>'}</div>`;
  $('#productComboEditor').appendChild(row);
  if (mode === 'color') {
    const sel = row.querySelector('.combo-color-select');
    if (sel && !sel.value) {
      const first = [...sel.options].find(o => o.value && !o.disabled);
      if (first) sel.value = first.value;
    }
    paintComboDot(row);
    const name = row.querySelector('.combo-name');
    const f = filaments.find(x => Number(x.dbId ?? x.id) === Number(sel?.value || 0));
    if (name && f && !name.value.trim()) {
      name.value = rollLabel(f);
      row.dataset.autoLabel = name.value;
    }
  }
  refreshProductRecipes();
}
window.addProductCombo = addProductCombo;

function removeProductConfigRow(button) {
  button.closest('.config-model-row, .config-combo-row')?.remove();
  refreshProductRecipes();
}
window.removeProductConfigRow = removeProductConfigRow;

function readProductConfiguration() {
  const models = [...document.querySelectorAll('#productModelEditor .config-model-row')].map(row => ({
    id: row.dataset.modelId,
    name: row.querySelector('.model-name')?.value.trim() || '',
    image: row.querySelector('.model-image-path')?.value.trim() || '',
  })).filter(m => m.name);
  const sizes = getProductSizeOptions().map(o => o.size);
  if (!sizes.length) sizes.push('Único');
  const mode = $('#f_comboMode')?.value || 'fixed';
  let combos = [...document.querySelectorAll('#productComboEditor .config-combo-row')].map(row => {
    const name = row.querySelector('.combo-name')?.value.trim() || '';
    let filamentIds;
    if (mode === 'color') {
      const picked = Number(row.querySelector('.combo-color-select')?.value || 0);
      filamentIds = picked ? [picked] : [];
    } else {
      filamentIds = [...row.querySelectorAll('[data-filament-id]:checked')].map(x => Number(x.dataset.filamentId));
    }
    const label = name || (mode === 'color' && filamentIds.length
      ? rollLabel(filaments.find(f => Number(f.dbId ?? f.id) === filamentIds[0]))
      : '');
    return { id: row.dataset.comboId, label, filamentIds };
  });
  if (mode === 'fixed') combos = combos.slice(0, 1);
  const recipes = {};
  document.querySelectorAll('#productRecipeEditor .recipe-card').forEach(card => {
    if (card.dataset.recipeAll) { // uma cor por peça: os mesmos dados valem para todas
      const one = readRecipeCard(card, true);
      combos.forEach(c => { recipes[`${card.dataset.recipeAll}::${c.id}`] = { ...one, grams: Object.fromEntries(c.filamentIds.map(fid => [fid, one.total])), total: undefined }; });
      return;
    }
    recipes[card.dataset.recipeKey] = readRecipeCard(card, false);
  });
  const files = {};
  document.querySelectorAll('#productRecipeEditor .recipe-group').forEach(group => {
    files[group.dataset.groupKey] = group.querySelector('[data-recipe-file]')?.value.trim() || '';
  });
  return {
    enabled: !!$('#f_useConfig')?.checked || !!$('#f_manualRecipe')?.checked,
    precoManual: !$('#f_useConfig')?.checked,
    mode, models, sizes, combos, recipes, files,
    arquivo: $('#f_file')?.value.trim() || '',
    argola: { modo: $('#f_ringMode')?.value || 'padrao', valor: num($('#f_ringValue')?.value) },
    embTam: Object.fromEntries([...document.querySelectorAll('#productPackSizes select')].map(x => [x.dataset.packSize, x.value])),
    medidas: readMeasures(),
    semPresente: !$('#f_giftOffer')?.checked,
    ...legacyGift,
  };
}

/* Uma receita pode ter várias impressões (partes). O que fica gravado em grams, hours e
   pieces é sempre a soma por peça pronta, para o preço e a baixa usarem uma conta só. */
const recipeGrams = (r) => Object.values(r?.grams || {}).reduce((s, g) => s + num(g), 0);
const partGrams = (p) => p.total ?? recipeGrams(p);
const recipeParts = (r) => (r?.parts?.length ? r.parts : [{ grams: r?.grams || {}, total: r?.total, hours: r?.hours, pieces: r?.pieces }]);
const round4 = (n) => Math.round(n * 1e4) / 1e4;

function readRecipeCard(card, shared) {
  const parts = [...card.querySelectorAll('.recipe-part')].map(el => {
    const grams = {};
    el.querySelectorAll('[data-recipe-filament]').forEach(input => { grams[input.dataset.recipeFilament] = num(input.value); });
    return {
      name: el.querySelector('[data-part-name]')?.value.trim() || '',
      ...(shared ? { total: num(el.querySelector('[data-recipe-total]')?.value) } : { grams }),
      hours: readRecipeHours(el),
      pieces: Math.max(1, Math.floor(num(el.querySelector('[data-recipe-pieces]')?.value) || 1)),
    };
  });
  const common = { laborMinutes: num(card.querySelector('[data-recipe-labor]')?.value), extra: num(card.querySelector('[data-recipe-extra]')?.value) };
  if (parts.length < 2) { const { name, ...only } = parts[0] || { hours: 0, pieces: 1 }; return { ...only, ...common }; }
  const sum = (f) => round4(parts.reduce((t, p) => t + f(p) / p.pieces, 0));
  const ids = [...new Set(parts.flatMap(p => Object.keys(p.grams || {})))];
  return {
    ...(shared ? { total: sum(p => p.total) } : { grams: Object.fromEntries(ids.map(id => [id, sum(p => p.grams[id] || 0)])) }),
    hours: sum(p => p.hours), pieces: 1, parts, ...common,
  };
}

/** Acrescenta ou tira uma parte e remonta os cartões com o que já foi digitado. */
function changeRecipeParts(button, remove = false) {
  const card = button.closest('.recipe-card'), all = card.dataset.recipeAll, size = card.dataset.recipeKey;
  if (remove) button.closest('.recipe-part').remove();
  else card.querySelector('.recipe-parts').insertAdjacentHTML('beforeend', '<div class="recipe-part"></div>');
  refreshProductRecipes();
  if (!remove) [...document.querySelectorAll('.recipe-card')].find(c => (all ? c.dataset.recipeAll === all : c.dataset.recipeKey === size))?.querySelector('.recipe-part:last-child input')?.focus();
}
window.changeRecipeParts = changeRecipeParts;

/** Horas decimais a partir dos campos h / min / seg de uma impressão */
function readRecipeHours(card) {
  const h = num(card.querySelector('[data-recipe-hours-h]')?.value);
  const m = num(card.querySelector('[data-recipe-hours-m]')?.value);
  const s = num(card.querySelector('[data-recipe-hours-s]')?.value);
  return Math.round((h + m / 60 + s / 3600) * 10000) / 10000;
}

/* Durante loadProductConfiguration as receitas salvas ficam aqui para não se
   perderem enquanto os editores de modelo/combinação são remontados. */
let recipeSeed = null;
let legacyGift = {};         // presente no formato antigo, mantido em quem já tinha

function refreshProductRecipes() {
  const host = $('#productRecipeEditor');
  if (!host) return;
  const conf = readProductConfiguration();
  const recipes = recipeSeed ? (recipeSeed.recipes || {}) : conf.recipes;
  const files = recipeSeed ? (recipeSeed.files || {}) : conf.files;
  const combos = conf.mode === 'fixed' ? conf.combos.slice(0, 1) : conf.combos;
  // o único tamanho trocou de nome (Médio virou Tamanho único): os dados digitados vão junto
  const oldSizes = [...new Set(Object.keys(recipes).map(k => k.split('::')[1]))];
  if (!recipeSeed && oldSizes.length === 1 && !conf.sizes.includes(oldSizes[0])) {
    [recipes, files, conf.recipes].forEach(o => Object.keys(o).forEach(k => { const x = k.split('::'); x[1] = conf.sizes[0]; o[x.join('::')] ??= o[k]; }));
    host.querySelectorAll('[data-recipe-all]').forEach(c => { c.dataset.recipeAll = `${c.dataset.recipeAll.split('::')[0]}::${conf.sizes[0]}`; });
  }
  const groups = [];
  conf.models.forEach(model => conf.sizes.forEach(size => {
    const groupKey = `${model.id}::${size}`;
    const shared = conf.mode === 'color';
    let sharedOld = {};
    if (shared) {
      const live = recipeSeed ? null : [...host.querySelectorAll('[data-recipe-all]')].find(c => c.dataset.recipeAll === groupKey);
      if (live) sharedOld = readRecipeCard(live, true);
      else {
        const same = Object.entries(recipes).filter(([k]) => k.startsWith(groupKey + '::')).map(([, r]) => r);
        const best = same.find(r => recipeGrams(r) > 0 && r.hours > 0) || same.find(r => recipeGrams(r) > 0) || same[0] || {};
        sharedOld = { ...best, total: best.total ?? recipeGrams(best) };
      }
    }
    const cards = (shared ? combos.slice(0, 1) : combos).map(combo => {
      const key = `${model.id}::${size}::${combo.id}`;
      const old = shared ? sharedOld : recipes[key] || {};
      const parts = recipeParts(old);
      const partHTML = (part, i) => {
        const grams = part.grams || {};
        const spoolRows = shared ? `<label class="recipe-filament-row"><span>Filamento, em qualquer cor</span><span><input type="number" min="0" step="any" inputmode="decimal" data-recipe-total value="${partGrams(part) || ''}" placeholder="g"> g</span></label>` : combo.filamentIds.map(fid => {
          const f = filaments.find(x => Number(x.dbId ?? x.id) === Number(fid));
          if (!f) return '';
          return `<label class="recipe-filament-row"><span>${escapeHtml(f.color)} · ${escapeHtml(f.material)}</span><span><input type="number" min="0" step="any" inputmode="decimal" data-recipe-filament="${fid}" value="${grams[fid] || ''}" placeholder="g"> g</span></label>`;
        }).join('');
        const totalSeconds = Math.round(Number(part.hours || 0) * 3600), has = totalSeconds > 0;
        return `<div class="recipe-part">
          ${parts.length > 1 ? `<div class="recipe-part-head"><input type="text" data-part-name maxlength="60" value="${escapeHtml(part.name || '')}" placeholder="Parte ${i + 1}, ex.: base" aria-label="Nome da parte ${i + 1}"><button type="button" class="rm" aria-label="Tirar a parte ${i + 1}" onclick="changeRecipeParts(this, true)">×</button></div>` : ''}
          ${spoolRows || '<small class="hint">Selecione ao menos um rolo nesta opção.</small>'}
          <div class="recipe-timing">
            <div class="recipe-time-field"><span>${parts.length > 1 ? 'Tempo desta parte' : 'Tempo de impressão'}</span>
              <div class="time-inputs small">
                <label><input type="number" min="0" step="1" inputmode="numeric" data-recipe-hours-h value="${has ? Math.floor(totalSeconds / 3600) : ''}" placeholder="0"><span>h</span></label>
                <label><input type="number" min="0" step="1" inputmode="numeric" data-recipe-hours-m value="${has ? Math.floor((totalSeconds % 3600) / 60) : ''}" placeholder="0"><span>min</span></label>
                <label><input type="number" min="0" step="1" inputmode="numeric" data-recipe-hours-s value="${has ? totalSeconds % 60 : ''}" placeholder="0"><span>seg</span></label>
              </div>
            </div>
            <label class="recipe-labor-field">${parts.length > 1 ? 'Dá para quantas peças prontas?' : 'Peças nesta impressão'}<input type="number" min="1" step="1" inputmode="numeric" data-recipe-pieces value="${part.pieces || 1}"></label>
          </div>
        </div>`;
      };
      const comboTitle = shared ? 'Vale para todas as cores' : combo.label || (conf.mode === 'color' ? 'Cor' : 'Combinação');
      return `<div class="recipe-card" data-recipe-key="${escapeHtml(key)}" ${shared ? `data-recipe-all="${escapeHtml(groupKey)}"` : ''}>
        <h4>${escapeHtml(comboTitle)}</h4>
        <div class="recipe-parts">${parts.map(partHTML).join('')}</div>
        <button type="button" class="link-btn" onclick="changeRecipeParts(this)">+ Parte impressa em separado</button>
        <div class="recipe-timing">
          <label class="recipe-labor-field">Acabamento por peça (min)<input type="number" min="0" step="any" inputmode="decimal" data-recipe-labor value="${old.laborMinutes ?? 0}" placeholder="0"></label>
          <label class="recipe-labor-field">Outros materiais por peça (R$)<input type="number" min="0" step="any" inputmode="decimal" data-recipe-extra value="${old.extra || 0}"></label>
        </div>
        <div class="recipe-price" data-recipe-price aria-live="polite"></div>
      </div>`;
    }).join('');
    groups.push(`<div class="recipe-group" data-group-key="${escapeHtml(groupKey)}">
      <div class="recipe-group-head">
        <h4>${escapeHtml(model.name)} · ${escapeHtml(size)}</h4>
        <label class="fld recipe-file"><span>Arquivo para reimprimir</span><input type="text" data-recipe-file value="${escapeHtml(files[groupKey] || '')}" placeholder="ex.: suporte_v2.3mf" maxlength="120"></label>
      </div>
      <div class="recipe-cards">${cards || '<p class="hint">Configure ao menos uma cor/combinação de filamento.</p>'}</div>
    </div>`);
  }));
  host.innerHTML = groups.length
    ? groups.join('')
    : '<p class="hint">Dê um nome ao modelo e escolha os filamentos usados.</p>';
  renderPackSizes(conf);
  syncSizePrices();
  updateRecipePrices();
  renderFormStock();
}
window.refreshProductRecipes = refreshProductRecipes;

/** Um tamanho de embalagem para cada tamanho da peça */
function renderPackSizes(conf) {
  const host = $('#productPackSizes');
  if (!host) return;
  const saved = recipeSeed ? { embTam: recipeSeed.embTam || {} } : conf;
  host.innerHTML = conf.sizes.map(size => `<label class="fld"><span>Embalagem${size === 'Único' ? '' : ` do ${escapeHtml(size.toLowerCase())}`}</span><select data-pack-size="${escapeHtml(size)}" onchange="updateRecipePrices()">${Object.entries(PACK_SIZES).map(([k, t]) => `<option value="${k}" ${packSizeOf(saved, size) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('');
}

function updateRecipePrices() {
  if (!$('#productRecipeEditor')) return;
  const conf = readProductConfiguration(), name = $('#f_name')?.value || '';
  const typed = (size) => num([...document.querySelectorAll('.size-option-row')].find(row => size !== 'Único' && row.querySelector('[data-size]')?.dataset.size === size)?.querySelector('[data-size-price]')?.value || (size === 'Único' ? $('#f_price').value : 0));
  document.querySelectorAll('#productRecipeEditor .recipe-card').forEach(card => {
    const key = card.dataset.recipeKey, all = card.dataset.recipeAll, size = key.split('::')[1];
    const each = (all ? conf.combos : [{ id: key.split('::')[2] }]).map(c => ({ label: c.label, b: recipeBreakdown(conf.recipes[all ? `${all}::${c.id}` : key], size, conf, name, editingId) }));
    if (!each.length) return;
    const b = each.find(x => x.b.falta)?.b || each[0].b;
    if (conf.precoManual) { // o digitado vale; a conta fica como referência
      const v = typed(size), max = Math.max(...each.map(x => x.b.cost || 0));
      card.querySelector('[data-recipe-price]').innerHTML = `<b>Preço no site: ${v > 0 ? money(v + ringValue(conf, name, editingId)) + ', o que você digitou' : 'digite o preço manual'}</b>` + (b.falta ? `<small>Para ver também o custo: ${escapeHtml(b.falta.charAt(0).toLowerCase() + b.falta.slice(1))}</small>` : `<small>Custo calculado ${money(max)}. No automático seria ${money(Math.max(...each.map(x => x.b.price)))}.</small>`);
      return;
    }
    if (!b.falta && new Set(each.map(x => x.b.price)).size > 1) { // rolos com custos diferentes
      card.querySelector('[data-recipe-price]').innerHTML = `<b>Preço no site: a partir de ${money(Math.min(...each.map(x => x.b.price)))}</b><small>${each.map(x => `${escapeHtml(x.label)}: ${money(x.b.price)}`).join('<br>')}<br>Muda porque o quilo de cada rolo custou um valor diferente.</small>`;
      return;
    }
    card.querySelector('[data-recipe-price]').innerHTML = b.falta ? `<small class="hint">${escapeHtml(b.falta)}</small>`
      : `<b>Preço no site: ${money(b.price)}</b><small>Filamento ${money(b.material)} · energia e desgaste ${money(b.machine)} · falhas ${money(b.fail)} · acabamento ${money(b.labor)} · embalagem ${money(b.pack)}${b.extra ? ` · outros ${money(b.extra)}` : ''}<br>Custo ${money(b.cost)} × ${b.mult.toLocaleString('pt-BR')}${b.ring ? ` + argola ${money(b.ring)}` : ''}</small>`;
  });
  const ring = ringValue(conf, name, editingId), padrao = $('#f_ringMode')?.value === 'padrao';
  if ($('#ringHint')) $('#ringHint').textContent = padrao ? (ring ? `Este produto recebe ${money(ring)}, o valor de Ajustes.` : 'O padrão soma a argola só em produtos com “chaveiro” no nome ou marcados na Vitrine.') : '';
}
window.updateRecipePrices = updateRecipePrices;

function syncRingField() {
  $('#f_ringValue').disabled = $('#f_ringMode').value !== 'valor';
  if ($('#f_ringMode').value === 'valor' && !$('#f_ringValue').value) $('#f_ringValue').value = lojaCfg.argola;
  updateRecipePrices();
}
window.syncRingField = syncRingField;
$('#productForm')?.addEventListener('input', e => { if (e.target.closest('#productRecipeEditor') || e.target.closest('#sizeOptionEditor') || ['f_name', 'f_price'].includes(e.target.id)) updateRecipePrices(); });

function loadProductConfiguration(conf = {}) {
  const auto = !!conf.enabled && !conf.precoManual, withRecipe = !auto && (!!conf.enabled || Object.values(conf.recipes || {}).some(x => recipeGrams(x) > 0));
  $('#f_useConfig').checked = auto;
  $('#f_manualRecipe').checked = withRecipe;
  const mode = ['choices', 'color'].includes(conf.mode) ? conf.mode : 'fixed';
  $('#f_comboMode').value = mode;
  $('#f_manualPrice').checked = !auto;
  legacyGift = conf.giftEnabled ? { giftEnabled: true, giftExtra: Number(conf.giftExtra || 0) } : {};
  $('#f_file').value = conf.arquivo || '';
  $('#f_ringMode').value = ['valor', 'sem'].includes(conf.argola?.modo) ? conf.argola.modo : 'padrao';
  $('#f_ringValue').value = conf.argola?.modo === 'valor' ? conf.argola.valor : '';
  $('#f_ringValue').disabled = conf.argola?.modo !== 'valor';
  $('#f_giftOffer').checked = !conf.semPresente;
  $('#productModelEditor').innerHTML = '';
  $('#productComboEditor').innerHTML = '';
  recipeSeed = { recipes: conf.recipes || {}, files: conf.files || {}, embTam: conf.embTam || {} };
  (conf.models?.length ? conf.models : (conf.enabled ? [{ name: 'Modelo principal' }] : [])).forEach(m => addProductModel(m));
  (conf.combos?.length ? conf.combos : (conf.enabled ? [{ label: '', filamentIds: [] }] : [])).forEach(c => addProductCombo(c));
  refreshProductRecipes();
  recipeSeed = null;
  showPriceFields();
  handleComboModeChange();
}

function newProduct() {
  editingId = null;
  $('#productStockVariants').innerHTML = '';
  $('#productFormMsg').textContent = '';
  $('#formTitle').textContent = 'Novo produto';
  $('#productForm').reset();
  if ($('#photoUploadStatus')) { $('#photoUploadStatus').textContent = ''; $('#photoUploadStatus').className = 'photo-upload-status'; }
  showProductPhotoPreview('');
  setProductSizeOptions([]);
  loadProductConfiguration({ enabled: true });
  renderCategoryOptions((categories[0] || DEFAULT_CATEGORIES[0]).id);
  $('#f_id').value = '';
  $('#specsEditor').innerHTML = '';
  if ($('#f_active')) $('#f_active').checked = true;
  if ($('#f_trackStock')) {
    $('#f_trackStock').checked = false;
    $('#f_stockQty').value = 0;
    $('#f_stockMin').value = 0;
    $('#f_stockQty').disabled = false;
    toggleStockFields();
  }
  addSpec();
  $('#formCard').style.display = 'block';
  $('#formCard')?.scrollIntoView?.({ behavior: 'smooth' });
}
function editProduct(id) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;
  editingId = id;
  $('#productStockVariants').innerHTML = '';
  $('#productFormMsg').textContent = '';
  $('#formTitle').textContent = 'Editar produto';
  $('#f_id').value = p.id;
  $('#f_name').value = p.name || '';
  if (p.category && !categories.some(c => c.id === p.category)) {
    categories.push({ id: p.category, label: String(p.category) });
  }
  renderCategoryOptions(p.category || (categories[0] || DEFAULT_CATEGORIES[0]).id);
  $('#f_type').value = p.type || 'order';
  $('#f_price').value = p.price || 0;
  $('#f_priceLabel').value = p.priceLabel || '';
  $('#f_desc').value = p.description || '';
  $('#f_image').value = p.image || '';
  showProductPhotoPreview(p.image || '');
  if ($('#photoUploadStatus')) { $('#photoUploadStatus').textContent = ''; $('#photoUploadStatus').className = 'photo-upload-status'; }
  setProductSizeOptions(p.sizeOptions || [], p.productConfiguration?.medidas || {});
  loadProductConfiguration(p.productConfiguration || {});
  $('#f_featured').checked = !!p.featured;
  if ($('#f_active')) $('#f_active').checked = p.active !== false;
  if ($('#f_trackStock')) {
    $('#f_trackStock').checked = !!p.trackStock;
    $('#f_stockQty').value = Number(p.stockQty || 0);
    $('#f_stockMin').value = Number(p.stockMin || 0);
    // editar não mexe na quantidade (só o ajuste mexe, para ficar no histórico)
    $('#f_stockQty').disabled = !!p.trackStock;
    toggleStockFields();
  }
  const ed = $('#specsEditor');
  ed.innerHTML = '';
  Object.entries(p.specs || {}).forEach(([k, v]) => addSpec(k, v));
  if (!Object.keys(p.specs || {}).length) addSpec();
  $('#formCard').style.display = 'block';
  $('#formCard')?.scrollIntoView?.({ behavior: 'smooth' });
}
function cancelForm() {
  $('#formCard').style.display = 'none';
  editingId = null;
}
window.newProduct = newProduct;
window.editProduct = editProduct;
window.cancelForm = cancelForm;

function addSpec(key = '', val = '') {
  const row = document.createElement('div');
  row.className = 'item-row';
  row.style.gridTemplateColumns = '1fr 1fr 34px';
  row.innerHTML = `
    <input type="text" placeholder="Chave (ex: Material)" value="${escapeHtml(key)}">
    <input type="text" placeholder="Valor (ex: PLA)" value="${escapeHtml(val)}">
    <button type="button" class="rm" onclick="this.parentElement.remove()">✕</button>
  `;
  $('#specsEditor').appendChild(row);
}
window.addSpec = addSpec;

async function toggleProductActive(id) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;
  const novoEstado = p.active === false;   // estava inativo? vira ativo

  try {
    if (Server.online) {
      const r = await Server.call('product_toggle', { id, active: novoEstado });
      products = r.products;
    } else {
      p.active = novoEstado;
      store.set(KEYS.products, JSON.stringify(products, null, 2));
    }
    renderTable();
    showStatus(novoEstado
      ? 'Produto ativado — já aparece no site.'
      : 'Produto desativado — continua cadastrado, mas some do site.', 'ok');
  } catch (err) {
    alert('Não foi possível mudar: ' + err.message);
  }
}
window.toggleProductActive = toggleProductActive;

async function deleteProduct(id) {
  if (!confirm('Excluir este produto?')) return;
  try {
    if (Server.online) {
      const r = await Server.call('product_delete', { id });
      products = r.products;
    } else {
      products = products.filter(x => String(x.id) !== String(id));
      store.set(KEYS.products, JSON.stringify(products, null, 2));
    }
    renderTable();
    showStatus('Produto excluído.', 'ok');
  } catch (err) { alert(err.message); }
}
window.deleteProduct = deleteProduct;

// o navegador só leva o foco ao campo recusado; aqui a pessoa também lê o motivo
$('#productForm')?.addEventListener('invalid', e => {
  if ($('#productForm').querySelector(':invalid') !== e.target) return; // só o primeiro
  const nome = (e.target.closest('label')?.textContent || 'campo').trim().replace(/\s+/g, ' ');
  productFail(`Confira “${nome}”: ${e.target.validationMessage}`);
}, true);
/** Erro ao salvar: fica escrito ao lado do botão, e o aviso aparece na tela. */
function productFail(msg) {
  $('#productFormMsg').textContent = `O produto não foi salvo. ${msg}`;
  showStatus(`O produto não foi salvo. ${msg}`, 'warn');
}
$('#productForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#productFormMsg').textContent = '';
  const specs = {};
  document.querySelectorAll('#specsEditor .item-row').forEach(row => {
    const inputs = row.querySelectorAll('input');
    const k = inputs[0].value.trim();
    const v = inputs[1].value.trim();
    if (k) specs[k] = v;
  });
  const sizeOptions = getProductSizeOptions();
  const productConfiguration = readProductConfiguration();
  if ($('#f_manySizes').checked && !sizeOptions.length) { productFail('Marque ao menos um tamanho, ou escolha “Tamanho único”.'); return; }
  if (productConfiguration.precoManual && sizeOptions.some(o => o.price <= 0)) { productFail('Informe um preço maior que zero para cada tamanho marcado.'); return; }
  if (productConfiguration.precoManual && productConfiguration.enabled && !sizeOptions.length && !(num($('#f_price').value) > 0)) { productFail('Digite o preço manual.'); return; }
  if (productConfiguration.enabled) {
    const colorMode = productConfiguration.mode === 'color';
    const combosToCheck = productConfiguration.mode === 'fixed' ? productConfiguration.combos.slice(0, 1) : productConfiguration.combos;
    if (!productConfiguration.models.length) { productFail('Adicione ao menos um modelo com nome.'); return; }
    if (!combosToCheck.length) { productFail(colorMode ? 'Adicione ao menos uma cor com o rolo usado.' : 'Adicione a combinação de filamento usada neste produto.'); return; }
    for (const combo of combosToCheck) {
      if (!combo.filamentIds.length) {
        productFail(colorMode ? 'Escolha o rolo de cada cor.' : `Selecione ao menos um rolo para “${combo.label || 'a combinação'}”.`);
        return;
      }
      if (!colorMode && productConfiguration.mode === 'choices' && !combo.label) { productFail('Dê um nome a cada combinação de filamentos.'); return; }
      for (const model of productConfiguration.models) for (const size of productConfiguration.sizes) {
        const key = `${model.id}::${size}::${combo.id}`;
        const recipe = productConfiguration.recipes[key];
        const manual = productConfiguration.precoManual, needsTime = !manual && (recipe?.hours <= 0 || recipe?.parts?.some(p => p.hours <= 0));
        if (!recipe || needsTime || combo.filamentIds.some(fid => !(recipe.grams[fid] > 0))) {
          productFail(`Preencha os gramas de cada filamento${manual ? '' : ' e o tempo de cada impressão'} em ${model.name} · ${size}${colorMode || !combo.label ? '' : ` · ${combo.label}`}.`); return;
        }
      }
    }
  }
  const previousProduct = editingId ? products.find(x => String(x.id) === String(editingId)) : null;
  const data = {
    id: editingId || 'p' + Date.now(),
    name: $('#f_name').value.trim(),
    category: $('#f_category').value,
    trackStock: $('#f_trackStock') ? $('#f_trackStock').checked : false,
    stockMin: $('#f_stockMin') ? num($('#f_stockMin').value) : 0,
    stockQty: ($('#f_stockQty') && !$('#f_stockQty').disabled) ? num($('#f_stockQty').value) : (Server.online ? null : previousProduct?.stockQty ?? 0),
    type: $('#f_type').value,
    price: num($('#f_price').value),
    priceLabel: $('#f_priceLabel').value.trim(),
    description: $('#f_desc').value.trim(),
    image: $('#f_image').value.trim(),
    filamentOptions: productConfiguration.enabled ? [] : (previousProduct?.filamentOptions || []),
    sizeOptions,
    productConfiguration,
    featured: $('#f_featured').checked,
    active: $('#f_active') ? $('#f_active').checked : true,
    specs,
  };
  const readyRows = data.trackStock && !$('#f_stockQty').disabled ? readStockVariants($('#productStockVariants')) : [];
  if (readyRows.length) {
    data.stockVariants = readyRows.filter(v => v.qty > 0);
    data.stockQty = readyRows.reduce((s, v) => s + v.qty, 0);
  } else if (!Server.online) data.stockVariants = previousProduct?.stockVariants || [];

  const button = $('#productSaveButton');
  button.disabled = true; button.textContent = 'Salvando…';
  try {
    if (Server.online) {
      const r = await Server.call('product_save', { product: data });
      products = r.products;
    } else {
      if (editingId) {
        const idx = products.findIndex(x => x.id === editingId);
        if (idx >= 0) products[idx] = data;
      } else {
        products.unshift(data);
      }
      store.set(KEYS.products, JSON.stringify(products, null, 2));
    }
    renderTable();
    cancelForm();
    showStatus(`“${data.name}” foi salvo${data.active ? ' e já aparece no site' : ', mas está inativo e não aparece no site'}.`, 'ok');
  } catch (err) {
    productFail('Não foi possível salvar: ' + err.message);
  } finally { button.disabled = false; button.textContent = 'Salvar produto'; }
});

/* --------------------------- CONFIG / BACKUP ------------------------------ */
let currentConfig = {};

function loadConfigForm() {
  const localCfg = JSON.parse(store.get(KEYS.config, '{}'));
  const base = (typeof STORE_CONFIG !== 'undefined') ? STORE_CONFIG : {};
  currentConfig = Object.assign({}, base, localCfg, Server.online ? (window.__serverConfig || {}) : {});
  $('#c_name').value = currentConfig.name || '';
  $('#c_tagline').value = currentConfig.tagline || '';
  $('#c_whatsapp').value = currentConfig.whatsapp || '';
  $('#c_email').value = currentConfig.email || '';
  $('#c_instagram').value = currentConfig.instagram || '';
  $('#c_address').value = currentConfig.address || '';
  $('#c_legalName').value = currentConfig.legalName || '';
  $('#c_document').value = currentConfig.document || '';
  $('#c_legalAddress').value = currentConfig.legalAddress || '';
}

/** Confere os dígitos e devolve o CPF ou CNPJ com pontuação; null se for inválido. */
function formatDocument(value) {
  const d = String(value || '').replace(/\D/g, '');
  if ((d.length !== 11 && d.length !== 14) || /^(\d)\1+$/.test(d)) return null;
  const digit = (base) => {
    let weight = d.length === 11 ? base.length + 1 : base.length - 7, sum = 0;
    for (const c of base) { sum += Number(c) * weight--; if (weight < 2 && d.length === 14) weight = 9; }
    return String(sum % 11 < 2 ? 0 : 11 - sum % 11);
  };
  const base = d.slice(0, -2), first = digit(base);
  if (d !== base + first + digit(base + first)) return null;
  return d.length === 11
    ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
    : d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
}

async function saveConfigValues() {
  const typed = $('#c_document').value.trim();
  const documentText = typed ? formatDocument(typed) : '';
  if (documentText === null) {
    showStatus('CPF ou CNPJ inválido. Confira os números.', 'warn');
    $('#c_document').focus();
    return;
  }
  $('#c_document').value = documentText;
  const cfg = {
    name: $('#c_name').value.trim(),
    tagline: $('#c_tagline').value.trim(),
    whatsapp: $('#c_whatsapp').value.trim(),
    email: $('#c_email').value.trim(),
    instagram: $('#c_instagram').value.trim(),
    address: $('#c_address').value.trim(),
    legalName: $('#c_legalName').value.trim(),
    document: documentText,
    legalAddress: $('#c_legalAddress').value.trim(),
  };
  try {
    if (Server.online) {
      await Server.call('settings_save', { config: cfg });
      window.__serverConfig = cfg;
    } else {
      store.set(KEYS.config, JSON.stringify(cfg));
    }
    if (typeof STORE_CONFIG !== 'undefined') Object.assign(STORE_CONFIG, cfg);
    showStatus('Dados da loja salvos.', 'ok');
  } catch (err) {
    showStatus('Não foi possível salvar: ' + err.message, 'warn');
  }
}
window.saveConfigValues = saveConfigValues;

function loadSettingsForm() {
  $('#s_pla').value = settings.pla;
  $('#s_petg').value = settings.petg;
  $('#s_other').value = settings.other;
  $('#s_tariff').value = settings.tariff;
  $('#s_watts').value = settings.watts;
  $('#s_dep').value = settings.dep;
  $('#s_labor').value = settings.labor;
  $('#s_pack').value = settings.pack;
  $('#s_fail').value = settings.fail;
  $('#s_mult').value = settings.mult;
  $('#s_ring').value = lojaCfg.argola;
  $('#s_ring').disabled = !Server.online;
  $('#packPanel').style.display = Server.online ? '' : 'none';
  renderPacks();
}

async function saveSettings() {
  settings = {
    ...settings,
    pla: num($('#s_pla').value), petg: num($('#s_petg').value), other: num($('#s_other').value),
    tariff: num($('#s_tariff').value), watts: num($('#s_watts').value), dep: num($('#s_dep').value),
    labor: num($('#s_labor').value), pack: num($('#s_pack').value),
    fail: num($('#s_fail').value), mult: num($('#s_mult').value),
  };
  try {
    if (Server.online) lojaCfg = (await Server.call('loja_custos', { argola: num($('#s_ring').value) })).loja;
  } catch (err) { showStatus('Não foi possível salvar a argola: ' + err.message, 'warn'); return; }
  await persistSettings('Custos padrão salvos.');
  renderTable();
  fillCalcFromSettings();
  recalc();
}
window.saveSettings = saveSettings;

/* ------------------------------- Embalagens ------------------------------- */
function addPackRow(e = { nome: '', tamanho: 'P', valor: '', presente: false, ativa: true }) {
  const row = document.createElement('div');
  row.className = 'pack-row';
  row.dataset.id = e.id || '';
  row.innerHTML = `
    <label class="fld"><span>Nome</span><input type="text" class="pk-name" maxlength="40" value="${escapeHtml(e.nome)}" placeholder="Ex.: Caixa kraft com laço"></label>
    <label class="fld"><span>Tamanho</span><select class="pk-size">${Object.entries(PACK_SIZES).map(([k, t]) => `<option value="${k}" ${e.tamanho === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="fld"><span>Valor (R$)</span><input type="number" class="pk-value" min="0" step="0.01" value="${e.valor}"></label>
    <label class="check"><input type="checkbox" class="pk-gift" ${e.presente ? 'checked' : ''}> De presente</label>
    <label class="check"><input type="checkbox" class="pk-on" ${e.ativa ? 'checked' : ''}> Disponível</label>
    <button type="button" class="rm" aria-label="Remover embalagem" onclick="this.parentElement.remove()">✕</button>`;
  $('#packEditor').appendChild(row);
}

function renderPacks() {
  const host = $('#packEditor');
  if (!host) return;
  host.innerHTML = lojaCfg.embalagens.length ? '' : '<p class="hint">Nenhuma cadastrada: o preço usa o valor único de embalagem dos custos padrão, e o cliente não vê opções.</p>';
  lojaCfg.embalagens.forEach(e => addPackRow(e));
}

async function savePacks() {
  const embalagens = [...document.querySelectorAll('#packEditor .pack-row')].map(row => ({
    id: row.dataset.id, nome: row.querySelector('.pk-name').value.trim(), tamanho: row.querySelector('.pk-size').value,
    valor: row.querySelector('.pk-value').value, presente: row.querySelector('.pk-gift').checked, ativa: row.querySelector('.pk-on').checked,
  }));
  try {
    lojaCfg = (await Server.call('loja_custos', { embalagens })).loja;
    renderPacks(); renderTable(); fillMLProducts();
    showStatus('Embalagens salvas. Os preços automáticos já usam os valores novos.', 'ok');
  } catch (err) { showStatus('Não foi possível salvar: ' + err.message, 'warn'); }
}
window.savePacks = savePacks;

function exportJSON() {
  const content = `/* Catálogo exportado do painel - ${new Date().toLocaleString('pt-BR')} */
const CATEGORIES = ${JSON.stringify(typeof CATEGORIES !== 'undefined' ? CATEGORIES : [], null, 2)};

const PRODUCTS = ${JSON.stringify(products, null, 2)};

const STORE_CONFIG = ${JSON.stringify(Object.assign({}, (typeof STORE_CONFIG !== 'undefined' ? STORE_CONFIG : {}), currentConfig, { legalName: undefined, document: undefined, legalAddress: undefined }), null, 2)}; // nome, CPF e endereço ficam só no banco
`;
  downloadFile('products.js', content, 'text/javascript');
  showStatus('products.js baixado — serve de reserva caso o servidor fique fora do ar.', 'ok');
}
window.exportJSON = exportJSON;

function backupAll() {
  const data = {
    app: 'Maker Mineiro',
    version: 3,
    exportedAt: new Date().toISOString(),
    origem: Server.online ? 'servidor' : 'navegador',
    products, orders, expenses, settings, testimonials, testimonialsEnabled,
    config: currentConfig,
  };
  downloadFile(`backup-maker-mineiro-${todayISO()}.json`, JSON.stringify(data, null, 2), 'application/json');
  showStatus('Backup baixado. Guarde o arquivo em local seguro.', 'ok');
}
window.backupAll = backupAll;

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type: type || 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importBackup() {
  const input = $('#fileInput');
  input.onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      try {
        const data = JSON.parse(ev.target.result);
        if (Server.online) {
          // no servidor, a importação é feita item por item pela API
          if (Array.isArray(data.products)) {
            for (const p of data.products) {
              await Server.call('product_save', { product: p });
            }
          }
          if (Array.isArray(data.expenses)) {
            for (const x of data.expenses) {
              const { id, dbId, ...rest } = x;
              await Server.call('expense_save', { expense: rest });
            }
          }
          if (Array.isArray(data.orders)) {
            for (const o of data.orders) {
              const { id, dbId, total, ...rest } = o;
              await Server.call('order_save', { order: rest });
            }
          }
          if (data.settings) await Server.call('settings_save', { costs: data.settings });
          if (data.config) await Server.call('settings_save', { config: data.config });
          if (Array.isArray(data.testimonials)) await Server.call('settings_save', { testimonials: data.testimonials, testimonialsEnabled: !!data.testimonialsEnabled });
          await loadAll();
          renderAll();
        } else {
          if (Array.isArray(data.products)) {
            products = data.products;
            store.set(KEYS.products, JSON.stringify(products, null, 2));
          }
          if (Array.isArray(data.orders)) { orders = data.orders; saveLocalOrders(); }
          if (Array.isArray(data.expenses)) { expenses = data.expenses; saveLocalExpenses(); }
          if (data.settings) { settings = { ...DEFAULT_SETTINGS, ...data.settings }; saveLocalSettings(); }
          if (data.config) store.set(KEYS.config, JSON.stringify(data.config));
          if (Array.isArray(data.testimonials)) { testimonials = data.testimonials; testimonialsEnabled = !!data.testimonialsEnabled; saveLocalTestimonials(); }
          stats = computeLocalStats();
          renderAll();
        }
        showStatus('Backup restaurado com sucesso.', 'ok');
      } catch (err) {
        showStatus('Arquivo inválido: ' + err.message, 'warn');
      }
    };
    reader.readAsText(file);
    input.value = '';
  };
  input.click();
}
window.importBackup = importBackup;

async function resetToDefault() {
  if (!confirm('Restaurar o catálogo padrão? Os produtos atuais serão substituídos.')) return;
  try {
    if (Server.online) {
      for (const p of products) {
        await Server.call('product_delete', { id: p.id });
      }
      for (const seed of PRODUCTS) {
        await Server.call('product_save', { product: seed });
      }
      await loadAll();
      renderTable();
    } else {
      store.remove(KEYS.products);
      loadLocal();
      stats = computeLocalStats();
      renderTable();
    }
    showStatus('Catálogo padrão restaurado.', 'ok');
  } catch (err) { alert(err.message); }
}
window.resetToDefault = resetToDefault;

/* --------------------------------- UI geral -------------------------------- */
function showStatus(msg, type) {
  const el = $('#statusMsg');
  el.className = 'status ' + (type || 'ok');
  el.textContent = msg;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.textContent = ''; el.className = ''; }, type === 'warn' ? 9000 : 5200);
}

function fillSelects() {
  const filter = $('#expenseFilter');
  const catSel = $('#e_category');
  if (filter && filter.options.length <= 1) {
    EXPENSE_CATEGORIES.forEach(c => filter.insertAdjacentHTML('beforeend', `<option value="${c}">${c}</option>`));
  }
  if (catSel && !catSel.options.length) {
    catSel.innerHTML = EXPENSE_CATEGORIES.map(c => `<option>${c}</option>`).join('');
  }
  syncFilamentFields();
}

function renderTestimonialsAdmin() {
  const list = $('#testimonialsAdminList');
  if (!list) return;
  $('#testimonialsEnabled').checked = testimonialsEnabled;
  if (!testimonials.length) {
    list.innerHTML = '<div class="panel"><p>Ainda não há opiniões cadastradas. Quando tiver uma avaliação real e autorização do cliente, adicione-a aqui.</p></div>';
    return;
  }
  list.innerHTML = testimonials.map(t => `
    <article class="testimonial-admin-card ${t.active ? '' : 'inactive'}">
      <div class="testimonial-admin-main">
        <div class="testimonial-admin-stars">${'★'.repeat(Math.max(1,Math.min(5,Number(t.rating)||5)))}${'☆'.repeat(5-Math.max(1,Math.min(5,Number(t.rating)||5)))}</div>
        <blockquote>“${escapeHtml(t.text)}”</blockquote>
        <b>${escapeHtml(t.name)}</b>${t.role ? `<small>${escapeHtml(t.role)}</small>` : ''}
        <span class="testimonial-state">${t.active ? 'Ativa' : 'Desativada'}${testimonialsEnabled && t.active ? ' · aparece no site' : ''}</span>
      </div>
      <div class="row-actions">
        <button type="button" onclick="editTestimonial('${escapeHtml(t.id)}')">Editar</button>
        <button type="button" onclick="toggleTestimonial('${escapeHtml(t.id)}')">${t.active ? 'Desativar' : 'Ativar'}</button>
        <button type="button" class="del" onclick="deleteTestimonial('${escapeHtml(t.id)}')">Excluir</button>
      </div>
    </article>`).join('');
}
window.renderTestimonialsAdmin = renderTestimonialsAdmin;

async function persistTestimonials() {
  if (Server.online) {
    const r = await Server.call('settings_save', { testimonials, testimonialsEnabled });
    testimonials = Array.isArray(r.settings?.testimonials) ? r.settings.testimonials : testimonials;
    testimonialsEnabled = !!r.settings?.testimonials_enabled;
  } else saveLocalTestimonials();
  renderTestimonialsAdmin();
}

async function setTestimonialsEnabled() {
  const next = $('#testimonialsEnabled').checked;
  if (next && !testimonials.some(t => t.active && t.name && t.text)) {
    $('#testimonialsEnabled').checked = false;
    showStatus('Adicione e ative ao menos uma opinião real antes de exibir a seção.', 'warn');
    return;
  }
  const old = testimonialsEnabled;
  testimonialsEnabled = next;
  try { await persistTestimonials(); showStatus(next ? 'Seção de opiniões ativada no site.' : 'Seção de opiniões ocultada no site.', 'ok'); }
  catch (e) { testimonialsEnabled = old; $('#testimonialsEnabled').checked = old; showStatus('Não foi possível salvar: ' + e.message, 'warn'); }
}
window.setTestimonialsEnabled = setTestimonialsEnabled;

function newTestimonial() {
  $('#testimonialForm').reset();
  $('#t_id').value = '';
  $('#t_rating').value = '5';
  $('#t_active').checked = true;
  $('#testimonialFormTitle').textContent = 'Nova opinião';
  $('#testimonialFormCard').style.display = 'block';
  $('#testimonialFormCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
window.newTestimonial = newTestimonial;
function editTestimonial(id) {
  const t = testimonials.find(x => String(x.id) === String(id));
  if (!t) return;
  $('#t_id').value = t.id;
  $('#t_name').value = t.name || '';
  $('#t_role').value = t.role || '';
  $('#t_text').value = t.text || '';
  $('#t_rating').value = String(t.rating || 5);
  $('#t_active').checked = !!t.active;
  $('#testimonialFormTitle').textContent = 'Editar opinião';
  $('#testimonialFormCard').style.display = 'block';
  $('#testimonialFormCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
window.editTestimonial = editTestimonial;
function cancelTestimonialForm() { $('#testimonialFormCard').style.display = 'none'; }
window.cancelTestimonialForm = cancelTestimonialForm;

$('#testimonialForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const id = $('#t_id').value || `review-${Date.now()}`;
  const item = { id, name: $('#t_name').value.trim(), role: $('#t_role').value.trim(), text: $('#t_text').value.trim(), rating: Number($('#t_rating').value)||5, active: $('#t_active').checked };
  if (!item.name || !item.text) { alert('Preencha nome e opinião do cliente.'); return; }
  const index = testimonials.findIndex(t => String(t.id) === String(id));
  if (index >= 0) testimonials[index] = item; else testimonials.unshift(item);
  try { await persistTestimonials(); cancelTestimonialForm(); showStatus('Opinião salva.', 'ok'); }
  catch (err) { showStatus('Não foi possível salvar a opinião: ' + err.message, 'warn'); }
});

async function toggleTestimonial(id) {
  const t = testimonials.find(x => String(x.id) === String(id));
  if (!t) return;
  t.active = !t.active;
  try { await persistTestimonials(); showStatus(t.active ? 'Opinião ativada.' : 'Opinião desativada.', 'ok'); }
  catch (e) { t.active = !t.active; renderTestimonialsAdmin(); showStatus('Não foi possível salvar: ' + e.message, 'warn'); }
}
window.toggleTestimonial = toggleTestimonial;
async function deleteTestimonial(id) {
  const t = testimonials.find(x => String(x.id) === String(id));
  if (!t || !confirm(`Excluir a opinião de ${t.name}?`)) return;
  const old = testimonials;
  testimonials = testimonials.filter(x => String(x.id) !== String(id));
  try { await persistTestimonials(); showStatus('Opinião excluída.', 'ok'); }
  catch (e) { testimonials = old; renderTestimonialsAdmin(); showStatus('Não foi possível excluir: ' + e.message, 'warn'); }
}
window.deleteTestimonial = deleteTestimonial;

function renderAll() {
  renderDashboard();
  renderOrders();
  renderExpenses();
  renderFilaments();
  fillFilamentPick();
  renderCategoryOptions();
  renderTable();
  renderTestimonialsAdmin();
  loadConfigForm();
  loadSettingsForm();
  fillCalcFromSettings();
  recalc();
  fillMLProducts();
  fillMLFromSettings();
  recalcML();
}

/* --------------------------------- Eventos -------------------------------- */
$('#sideNav')?.addEventListener('click', e => {
  const btn = e.target.closest('button[data-view]');
  if (btn) showView(btn.dataset.view);
});

$('#orderForm')?.addEventListener('submit', saveOrder);
$('#expenseForm')?.addEventListener('submit', saveExpense);
['#o_shipping', '#o_discount'].forEach(sel => $(sel)?.addEventListener('input', updateOrderPreview));

$('#stockForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#s_id').value;
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;
  const op = $('#s_op').value;
  const rows = readStockVariants($('#s_variants'));
  const qtd = num($('#s_qty').value);
  if (qtd < 0) return;
  const reason = $('#s_reason').value;
  const note = $('#s_note').value.trim();

  try {
    if (Server.online) {
      const payload = { id, reason, note };
      if (rows.length) payload.variants = rows;
      else if (op === 'set') payload.qty = qtd;
      else payload.delta = op === 'out' ? -qtd : qtd;
      const r = await Server.call('product_stock_adjust', payload);
      products = r.products;
    } else {
      const atual = Number(p.stockQty || 0);
      if (rows.length) setLocalStock(p, rows);
      else p.stockQty = op === 'set' ? qtd : Math.max(0, atual + (op === 'out' ? -qtd : qtd));
      p.trackStock = true;
      store.set(KEYS.products, JSON.stringify(products, null, 2));
    }
    closeStockModal();
    renderStockProducts();
    renderTable();
    showStatus('Estoque atualizado.', 'ok');
  } catch (err) { alert(err.message); }
});

['#orderModal', '#expenseModal', '#catModal', '#stockModal', '#stockHistoryModal', '#pendingModal'].forEach(sel => {
  $(sel)?.addEventListener('click', e => {
    if (e.target.id === 'orderModal') closeOrderModal();
    if (e.target.id === 'expenseModal') closeExpenseModal();
    if (e.target.id === 'catModal') closeCategories();
    if (e.target.id === 'stockModal') closeStockModal();
    if (e.target.id === 'stockHistoryModal') closeStockHistory();
    if (e.target.id === 'pendingModal') closePendingFilaments();
  });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeOrderModal(); closeExpenseModal(); closeFilamentModal(); }
});

bindCalc();

// calculadora Mercado Livre
['mlCost', 'mlCommission', 'mlFixedFee', 'mlShipping', 'mlTax', 'mlMargin', 'mlPrice'].forEach(id => {
  const el = $('#' + id);
  if (!el) return;
  el.addEventListener('input', recalcML);
  el.addEventListener('change', recalcML);
});

// cor do rolo: acompanha o nome enquanto digita
$('#f_fil_color')?.addEventListener('input', syncFilamentHex);

// campos de filamento no modal de gasto
$('#e_category')?.addEventListener('change', syncFilamentFields);
$('#e_weight')?.addEventListener('input', updateFilamentFieldsCalc);
$('#e_amount')?.addEventListener('input', updateFilamentFieldsCalc);
$('#f_fil_weight')?.addEventListener('input', updateFilamentModalCalc);
$('#f_fil_price')?.addEventListener('input', updateFilamentModalCalc);
$('#filamentForm')?.addEventListener('submit', saveFilament);
$('#productTestUseForm')?.addEventListener('submit', submitTestUse);
$('#filamentModal')?.addEventListener('click', e => { if (e.target.id === 'filamentModal') closeFilamentModal(); });

/* --------------------------------- Versão --------------------------------- */
async function loadSiteVersion() {
  try {
    const response = await fetch('../version.json?v=' + Date.now(), { cache: 'no-store' });
    if (!response.ok) return;
    const info = await response.json();
    document.querySelectorAll('.app-version').forEach(el => {
      el.textContent = `Maker Mineiro v${info.appVersion || '—'}`;
      el.title = `Versão do site ${info.appVersion || '—'} · banco ${info.schemaVersion ?? '—'} · ${info.releaseDate || ''}`;
    });
  } catch (e) { /* mantém o número de reserva mostrado no HTML */ }
}

/* --------------------------------- Partida -------------------------------- */
(async function boot() {
  await loadSiteVersion();
  loadLocal();               // dados de reserva, para a tela nunca ficar vazia
  settings = settings || { ...DEFAULT_SETTINGS };
  loadSettingsForm();
  fillCalcFromSettings();
  fillFilamentPick();
  fillMLProducts();
  fillMLFromSettings();
  recalc();
  recalcML();

  const logged = await detectMode();
  updateModeBadge();

  if (logged) {
    await startPanel();
  } else if (Server.online) {
    showLogin('');
  } else {
    // sem servidor: modo local (prévia, arquivo solto)
    updateModeBadge();
    if (sess.get('pf_admin', '') === '1') {
      await startPanel();
    } else {
      showLogin('');
    }
  }
})();
