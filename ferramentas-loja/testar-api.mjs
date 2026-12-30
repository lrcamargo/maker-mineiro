/* Percorre a loja inteira pela API, num servidor de TESTE (cria pedidos!).
   Uso: LOJA_URL=http://127.0.0.1:8097 LOJA_SENHA=... node testar-api.mjs */
import fs from 'node:fs';
import * as JS from './demo/preco.js';
const U = process.env.LOJA_URL, SENHA = process.env.LOJA_SENHA; if (!U || !SENHA) { console.log('Defina LOJA_URL e LOJA_SENHA de um servidor de teste.'); process.exit(2); }
const L = JSON.parse(fs.readFileSync(new URL('../api/loja_padrao.json', import.meta.url))), R = JSON.parse(fs.readFileSync(new URL('../geradores/referencias.json', import.meta.url))).produtos;
let ok = 0, ruim = 0; const ve = (n, c, x = '') => { c ? ok++ : (ruim++, console.log('FALHOU', n, x)); };
let ck = '', csrf = '';
async function ch(arq, acao, corpo, op = {}) { const r = await fetch(`${U}/api/${arq}.php?action=${acao}`, { method: corpo ? 'POST' : 'GET', headers: { ...(ck && !op.anon ? { cookie: ck } : {}), ...(csrf && !op.semCsrf ? { 'X-CSRF': csrf } : {}) }, body: corpo && (corpo instanceof Uint8Array ? corpo : JSON.stringify(corpo)) }); const sc = r.headers.getSetCookie?.(); if (sc?.length && !op.anon) ck = sc.at(-1).split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { bruto: t }; } return { s: r.status, j }; }
const P = (acao, c) => ch('loja', acao, c, { anon: true, semCsrf: true }), A = (acao, c, op) => ch('loja_admin', acao, c, op);

// 1.6.0: a mochilinha com NFC começa desligada; o painel religa
{ const lg0 = await ch('api', 'login', { user: 'admin', password: SENHA }); csrf = lg0.j.csrf; const c0 = (await P('catalogo')).j;
  ve('NFC começa desligado', c0.desligados?.includes('mochilinha-nfc') && !c0.personalizaveis.some((x) => x.id === 'mochilinha-nfc') && !c0.kits.some((k) => k.id === 'conecta') && !c0.campanhas[0].itens.includes('mochilinha-nfc'), JSON.stringify(c0).slice(0, 300));
  const l0 = await A('ajustes', { ajustes: { desligados: ['kit:essencial', 'inventado'] } }); ve('desligar kit', l0.j.ok && l0.j.ajustes.desligados.join() === 'kit:essencial' && !(await P('catalogo')).j.kits.some((k) => k.id === 'essencial'), l0.j.error);
  await A('ajustes', { ajustes: { desligados: [] } }); ve('religar tudo', (await P('catalogo')).j.kits.length === 3); ck = ''; csrf = ''; }

// preços: PHP × JavaScript em sorteios
const sorte = (l) => l[Math.floor(Math.random() * l.length)], ent = (a, b) => a + Math.random() * (b - a);
const peca = (id) => { const r = R[id], m = sorte(r.materiais), c = L.cores[m].map((x) => x[0]); return { produto: id, cfg: { nome: 'Ana', fonte: 'fredoka', desenho: sorte(['nenhum', 'gato']), modoDesenho: sorte(['uma', 'duas']), material: m, cores: { base: sorte(c), nome: sorte(c), desenho: sorte(c), borda: sorte(c) } }, metricas: { gramas: +ent(r.min, r.max).toFixed(2), trocasPorPlaca: Math.floor(ent(0, r.maxTrocas + 1)) } }; };
let dif = 0; for (let k = 0; k < 400; k++) {
  const itens = Array.from({ length: 1 + Math.floor(Math.random() * 5) }, () => (Math.random() < 0.3 ? (() => { const q = sorte(L.kits); return { kit: q.id, qtd: 1 + Math.floor(Math.random() * 3), pecas: q.pecas.map(peca) }; })() : { ...peca(sorte(Object.keys(R))), qtd: sorte([1, 2, 3, 10, 25]) }));
  const a = JS.orcar(L, R, itens), b = (await P('orcar', { itens, entrega: 'retirada', cupom: '' })).j;
  if (!b.ok || a.total !== b.total || a.desconto !== b.desconto || a.linhas.some((l, i) => l.total !== b.linhas[i].total)) { if (dif++ < 3) console.log(JSON.stringify([a.subtotal, a.desconto, a.total, b])); }
} ve('400 orçamentos iguais em PHP e JavaScript', dif === 0, dif + ' diferentes');

// acesso
ve('painel exige login', (await A('painel', null, { anon: true })).s === 401);
ve('baixar exige login', (await ch('loja_admin', 'baixar&id=1', null, { anon: true })).s === 401);
const lg = await ch('api', 'login', { user: 'admin', password: SENHA }); csrf = lg.j.csrf; ve('login', !!csrf, JSON.stringify(lg.j));
ve('painel recusa sem CSRF', (await A('ajustes', { ajustes: {} }, { semCsrf: true })).s === 419);

// papelaria, cupom, ajustes
let r = await A('parceiro', { nome: 'Papelaria Teste', codigo: 'Papelaria01', pct: '', retirada: true, ativo: true }); ve('papelaria', r.j.ok, r.j.error); const pap = r.j.parceiros[0]; ve('código normalizado', pap.codigo === 'papelaria01');
ve('código repetido recusado', !(await A('parceiro', { nome: 'X', codigo: 'papelaria01', ativo: true })).j.ok);
ve('cupom', (await A('cupom', { codigo: 'volta10', tipo: 'pct', valor: 10, limite: 1, ativo: true })).j.ok);
ve('ajuste desconhecido recusado', !(await A('ajustes', { ajustes: { precos: { xis: 1 } } })).j.ok);
ve('margem absurda recusada', !(await A('ajustes', { ajustes: { precos: { margemPct: 90 } } })).j.ok);
r = await A('ajustes', { ajustes: { pix: { chave: 'teste@exemplo.com.br' }, entrega: { envio: 18 }, emailAviso: 'oficina@exemplo.com.br' } }); ve('ajustes', r.j.ok, r.j.error);
ve('público não vê custos', !JSON.stringify((await P('catalogo')).j).match(/margem|custo|"chave"/i));

// validações do pedido
const boa = { produto: 'mochilinha-nfc', cfg: { nome: 'Júlia', fonte: 'fredoka', desenho: 'gato', modoDesenho: 'duas', material: 'PETG', nfcContatos: [{ nome: 'Letícia <b>', telefone: '(35) 99999-0000' }, { nome: 'João', telefone: '35988887777' }], cores: { base: 'Rosa', nome: 'Branco', desenho: 'Azul', borda: 'Branco' } }, metricas: { gramas: R['mochilinha-nfc'].gramas, trocasPorPlaca: R['mochilinha-nfc'].trocas }, qtd: 2 };
const mud = (f) => { const x = structuredClone(boa); f(x); return x; }, cli = { nome: 'Cliente Teste', telefone: '35999990000', email: 'cliente@exemplo.com.br' };
const nega = async (n, x, extra = {}) => ve(n, !(await P('pedido', { itens: [x], cliente: cli, entrega: 'retirada', aceite: true, ...extra })).j.ok);
await nega('nega cor sem estoque', mud((x) => { x.cfg.cores.base = 'Marrom'; })); await nega('nega nome protegido', mud((x) => { x.cfg.nome = 'Disney'; })); await nega('nega peso falso', mud((x) => { x.metricas.gramas = 0.1; }));
await nega('nega nome vazio', mud((x) => { x.cfg.nome = ' '; })); await nega('nega produto inventado', mud((x) => { x.produto = 'xis'; })); await nega('nega sem aceite', boa, { aceite: false }); await nega('nega robô', boa, { site: 'x' }); await nega('nega retirada em papelaria sem parceiro', boa, { entrega: 'parceiro' });

await nega('nega telefone do NFC incompleto', mud((x) => { x.cfg.nfcContatos = [{ nome: 'Ana', telefone: '123' }]; }));
// pedido com papelaria e cupom
const cor = await P('parceiro', { codigo: 'papelaria01' }); ve('parceiro público', cor.j.nome === 'Papelaria Teste' && cor.j.retirada === true && !cor.j.chave);
r = await P('pedido', { itens: [boa], cliente: { ...cli, cep: '37550000', endereco: 'Rua das Flores, 10, Centro' }, entrega: 'envio', cupom: 'VOLTA10', parceiro: 'papelaria01', aceite: true }); ve('pedido', r.j.ok, r.j.error); const tk = r.j.token;
let v = (await P('acompanhar', { token: tk })).j.pedido; const bruto = v.itens.reduce((a, i) => a + i.total, 0); ve('total confere', Math.abs(v.total - (bruto * 0.9 + 18)) < 0.011, JSON.stringify(v));
ve('Pix com valor e CRC', v.pix?.includes('54' + String(v.total.toFixed(2).length).padStart(2, '0') + v.total.toFixed(2)) && crc(v.pix.slice(0, -4)) === v.pix.slice(-4)); ve('acompanhamento sem dados pessoais', !JSON.stringify(v).match(/Júlia|Cliente|35999/));
ve('limite do cupom', (await P('orcar', { itens: [boa], cupom: 'VOLTA10' })).j.cupom === null);
let d = (await A('painel')).j, p = d.pedidos[0]; ve('comissão sobre peças, sem frete', Math.abs(p.parceiro.comissao - Math.round((p.total - p.frete) * 15) / 100) < 0.011, JSON.stringify(p.parceiro));
const zipFalso = new Uint8Array([0x50, 0x4b, 3, 4, ...Array(200).fill(7)]), sobe = (id, n = zipFalso.length) => A(`arquivo&id=${id}&envio=0123456789abcdef&parte=0&fim=1&bytes=${n}&versao=1&usos=${encodeURIComponent('[{"material":"PETG","cor":"Rosa","gramas":12.3}]')}`, zipFalso);
const ct = p.itens[0].cfg.nfcContatos; ve('contatos do NFC', ct?.length === 2 && ct[0].nome === 'Letícia b' && ct[0].telefone === '35999990000', JSON.stringify(ct));
ve('arquivo só depois de pago', !(await sobe(p.id)).j.ok);
d = (await A('pedido', { id: p.id, pago: true, meio: 'Pix' })).j; p = d.pedidos[0]; ve('pagamento manual', p.pago && p.pagoEm && p.prazo && p.meio === 'Pix'); ve('aviso por e-mail', !!p.avisadoEm); ve('confirmar de novo não repete', (await A('pedido', { id: p.id, pago: true, meio: 'Pix' })).j.pedidos[0].pagoEm === p.pagoEm);
ve('pix some depois de pago', (await P('acompanhar', { token: tk })).j.pedido.pix === null);
ve('arquivo incompleto recusado', !(await sobe(p.id, 999)).j.ok); d = (await sobe(p.id)).j; ve('arquivo guardado', d.pedidos?.[0].arquivos.length === 1, d.error); const fid = d.pedidos[0].arquivos[0].id;
const bx = await fetch(`${U}/api/loja_admin.php?action=baixar&id=${fid}`, { headers: { cookie: ck } }); ve('baixa com login', bx.status === 200 && (await bx.arrayBuffer()).byteLength === zipFalso.length); ve('não baixa sem login', (await fetch(`${U}/api/loja_admin.php?action=baixar&id=${fid}`)).status === 401);
// estoque real
ve('baixa sem rolo é recusada', !(await A('baixa', { id: p.id, usos: d.pedidos[0].arquivos[0].usos })).j.ok);
await ch('api', 'filament_save', { filament: { material: 'PETG', color: 'rosa', brand: 'X', weightTotalG: 1000, priceTotal: 90 } }); let c = (await A('painel')).j; ve('rolo entra na loja', c.cores.PETG.length === 1 && c.cores.PETG[0].nome === 'Rosa' && c.cores.PLA.length === 0, JSON.stringify(c.cores)); ve('custo vem do rolo', c.ajustes.precos.filamentoKg.PETG === 90, JSON.stringify(c.ajustes.precos.filamentoKg));
ve('cor sem rolo é recusada', !(await P('orcar', { itens: [boa] })).j.ok);
c = (await A('baixa', { id: p.id, usos: [{ material: 'PETG', cor: 'Rosa', gramas: 12.3 }] })).j; ve('baixa no rolo', c.ok && Math.abs(c.cores.PETG[0].saldo - 987.7) < 0.05, c.error); ve('baixa só uma vez', !(await A('baixa', { id: p.id, usos: [] })).j.ok);
// cor a partir do nome do rolo, da cor escolhida e de filamentos de duas cores
for (const [color, colorHex] of [['Vermelho velvet', ''], ['Bege caucasiano', '#C9BFA9'], ['Azul e vermelho matte', ''], ['Carvalho', ''], ['Azul claro', ''], ['Especial', '#123456'], ['Vulcão', '']]) await ch('api', 'filament_save', { filament: { material: 'PLA', color, colorHex, weightTotalG: 1000, priceTotal: 90 } });
const tom = Object.fromEntries((await P('catalogo')).j.materiais.PLA.map((x) => [x.nome, x.hex])); ve('cores pelo nome', tom['Vermelho velvet'] === '#B8261D' && tom['Bege caucasiano'] === '#D8C6A5' && tom['Azul e vermelho matte'] === '#2B62A8/#B8261D' && tom.Carvalho === '#AD8150' && tom['Azul claro'] === '#7FAFD4' && tom.Especial === '#123456' && tom['Vulcão'] === '#C9BFA9', JSON.stringify(tom));
// comissão, relatório, anonimização, exclusão
const chave = pap.relatorio.split('#')[1]; let rel = (await P('relatorio', { chave })).j; ve('relatório', rel.pedidos.length === 1 && rel.pedidos[0].comissao === p.parceiro.comissao && !JSON.stringify(rel).match(/Cliente|Júlia|Letícia|359/)); ve('relatório com chave errada', !(await P('relatorio', { chave: 'a'.repeat(40) })).j.ok);
ve('não apaga dados de pedido aberto', !(await A('anonimizar', { id: p.id })).j.ok); await A('pedido', { id: p.id, status: 'entregue' }); d = (await A('comissao_paga', { id: pap.id })).j; ve('comissão paga', !!d.pedidos[0].parceiro.pagaEm);
d = (await A('anonimizar', { id: p.id })).j; ve('dados apagados', !JSON.stringify(d.pedidos[0]).match(/Júlia|Letícia|Cliente Teste|3599999|Flores|cliente@/) && d.pedidos[0].arquivos.length === 0 && d.pedidos[0].total === p.total, JSON.stringify(d.pedidos[0]));
// produtos da oficina no mesmo carrinho
const cfgP = (x) => ({ enabled: false, mode: 'fixed', models: [], sizes: [], combos: [], recipes: {}, giftEnabled: false, giftExtra: 0, ...x });
const salvaP = async (x) => { const q = await ch('api', 'product_save', { product: { category: 'infantil', type: 'order', description: 'd', image: '', specs: {}, priceLabel: '', filamentOptions: [], sizeOptions: [], active: true, productConfiguration: cfgP(), ...x } }); if (!q.j.ok) console.log('product_save', q.j); };
await salvaP({ id: 'tdino', name: 'Dino <b>fidget', price: 16 }); await salvaP({ id: 'tchav', name: 'Chaveiro da escola', price: 20 }); await salvaP({ id: 'torc', name: 'Maquete', price: 350, priceLabel: 'a partir de' });
await salvaP({ id: 'ttam', name: 'Estrela', price: 0, sizeOptions: [{ size: 'Médio', price: 27 }, { size: 'Grande', price: 35 }], productConfiguration: cfgP({ giftEnabled: true, giftExtra: 4 }) });
const pub = async () => Object.fromEntries((await (await fetch(U + '/api/public.php')).json()).products.map((x) => [x.id, x])), oc = async (catalogo, opcoes = {}, qtd = 1, embalagem) => (await P('orcar', { itens: [{ catalogo, opcoes, qtd, embalagem }] })).j;
let pb = await pub(); const arg = (await A('painel')).j.ajustes.precos.argolaPreco; ve('site mostra a argola no chaveiro', pb.tchav.price === 20 + arg && pb.tdino.price === 16 && pb.torc.soOrcamento && !pb.tdino.soOrcamento, JSON.stringify(pb.tchav));
ve('preço cobrado é o mostrado', (await oc('tchav')).total === pb.tchav.price && (await oc('tdino', {}, 3)).total === 48); ve('tamanho e presente', (await oc('ttam', { tamanho: 'Grande' }, 1, 'presente')).total === 39);
ve('tamanho inventado recusado', !(await oc('ttam', { tamanho: 'Gigante' })).ok && !(await oc('ttam')).ok); ve('sem preço fechado é só orçamento', !(await oc('torc')).ok); ve('produto inexistente recusado', !(await oc('nada')).ok);
await A('ajustes', { ajustes: { comArgola: ['tdino'], soOrcamento: ['tchav'] } }); pb = await pub(); ve('argola e orçamento por escolha', pb.tdino.price === 16 + arg && !(await oc('tchav')).ok); await A('ajustes', { ajustes: { comArgola: [], soOrcamento: [] } });
const rosa = mud((x) => { x.produto = 'mochilinha'; x.cfg.cores = { base: 'Rosa', nome: 'Rosa', desenho: 'Rosa', borda: 'Rosa' }; x.metricas = { gramas: R.mochilinha.gramas, trocasPorPlaca: R.mochilinha.trocas }; });
r = await P('pedido', { itens: [rosa, { catalogo: 'tdino', opcoes: {}, qtd: 2 }], cliente: cli, entrega: 'retirada', parceiro: 'papelaria01', aceite: true }); d = (await A('painel')).j; { const x = d.pedidos[0], m = (await P('acompanhar', { token: r.j.token })).j.pedido; ve('pedido misto', r.j.ok && m.itens.length === 2 && Math.abs(m.total - m.itens[0].total - 32) < 0.01, r.j.error); ve('comissão só nos personalizados', Math.abs(x.parceiro.comissao - Math.round(m.itens[0].total * 15) / 100) < 0.011, JSON.stringify(x.parceiro)); await ch('api', 'order_delete', { dbId: x.id }); }
// embalagens, preço automático, argola própria, arquivo e pedido anotado à mão
{ const lc = (x) => ch('api', 'loja_custos', x), E = (nome, tamanho, valor, presente = false, ativa = true) => ({ nome, tamanho, valor, presente, ativa });
  ve('loja_custos exige login', (await ch('api', 'loja_custos', { argola: 9 }, { anon: true })).s === 401); ve('embalagem sem valor recusada', !(await lc({ embalagens: [E('Caixa', 'P', '')] })).j.ok);
  const em = (await lc({ embalagens: [E('Saco', 'P', 1), E('Caixa comum', 'G', 4), E('Laço P', 'P', 3, true), E('Laço G', 'G', 8, true), E('Lata', 'P', 9, true, false)] })).j.loja.embalagens, lp = em[2].id, lg = em[3].id;
  let q = await P('orcar', { itens: [{ ...rosa, qtd: 2, embalagem: lp }] }), z = await P('orcar', { itens: [{ ...rosa, qtd: 2 }] }); ve('presente soma no personalizado', q.j.ok && Math.abs(q.j.total - z.j.total - 6) < 0.001 && q.j.linhas[0].embalagens.length === 1, JSON.stringify(q.j)); ve('embalagem de outro tamanho recusada', !(await P('orcar', { itens: [{ ...rosa, embalagem: lg }] })).j.ok);
  const g = (await oc('ttam', { tamanho: 'Médio' }, 1, lg)); ve('sem embalagem média, vale a maior', g.ok && g.total === 35, JSON.stringify(g));
  await lc({ argola: 2.5 }); ve('argola editável no site todo', (await pub()).tchav.price === 22.5); await lc({ argola: arg });
  const fil = (await ch('api', 'bootstrap')).j, F = fil.filaments.filter((x) => x.weightLeftG > 0).slice(0, 2), C = { ...{ tariff: 0.95, watts: 120, dep: 0.4, labor: 40, pack: 2.5, fail: 10, mult: 3 }, ...(fil.settings.costs || {}) };
  const rec = { grams: { [F[0].dbId]: 40, [F[1].dbId]: 10 }, hours: 3, laborMinutes: 6, pieces: 2, extra: 0.5 }, conta = (x, emb, n = 2) => { const m = (40 * F[0].pricePerKg + 10 * F[1].pricePerKg) / 1000 / n, h = 3 / n, k = (C.watts / 1000 * C.tariff + C.dep) * h; return Math.ceil(((m + k) * (1 + C.fail / 100) + 6 / 60 * C.labor + 0.5 + emb) * C.mult * 2 - 1e-6) / 2; };
  await salvaP({ id: 'tauto', name: 'Peça multicor', price: 0, productConfiguration: cfgP({ enabled: true, models: [{ id: 'm', name: 'Modelo principal' }], sizes: ['Pequeno', 'Grande'], combos: [{ id: 'c', label: '', filamentIds: F.map((x) => x.dbId) }], recipes: { 'm::Pequeno::c': rec, 'm::Grande::c': { ...rec, pieces: 1 } }, files: { 'm::Grande': 'grande.3mf' }, arquivo: 'multi.3mf', argola: { modo: 'valor', valor: 1.7 } }) });
  pb = (await pub()).tauto; const pr2 = pb.productConfiguration.prices; ve('preço automático por tamanho', pr2['m::Pequeno::c'] === +(conta(rec, 1) + 1.7).toFixed(2) && pr2['m::Grande::c'] === +(conta(rec, 4, 1) + 1.7).toFixed(2), JSON.stringify([pr2, conta(rec, 1), conta(rec, 4, 1)])); ve('arquivo não aparece no site', !JSON.stringify(pb).includes('.3mf'));
  const op = (tamanho) => ({ modelo: 'm', tamanho, combo: 'c' }); r = await P('pedido', { itens: [{ catalogo: 'tauto', opcoes: op('Grande'), qtd: 1, embalagem: lg }, { catalogo: 'tauto', opcoes: op('Pequeno'), qtd: 1 }], cliente: cli, entrega: 'retirada', aceite: true }); d = (await A('painel')).j; const x = d.pedidos[0], ac = (await P('acompanhar', { token: r.j.token })).j.pedido;
  ve('arquivo e embalagem no pedido', x.itens[0].arquivo === 'grande.3mf' && x.itens[1].arquivo === 'multi.3mf' && x.itens[0].embalagem.nome === 'Laço G' && Math.abs(x.total - pr2['m::Grande::c'] - 8 - pr2['m::Pequeno::c']) < 0.01, JSON.stringify(x.itens)); ve('cliente vê a embalagem, não o arquivo', ac.itens[0].nome.endsWith('Laço G') && !JSON.stringify(ac).includes('3mf'));
  await A('excluir', { id: x.id }); await ch('api', 'order_save', { order: { customer: 'Balcão', channel: 'WhatsApp', payment: 'Pix', items: [{ name: 'peça multicor', qty: 2, price: 30 }], discount: 5, shipping: 0 } }); d = (await A('painel')).j; const mn = d.pedidos[0];
  ve('pedido manual na mesma tela', mn.manual && mn.total === 55 && mn.desconto === 5 && mn.itens[0].arquivo === 'multi.3mf', JSON.stringify(mn)); d = (await A('pedido', { id: mn.id, pago: true, meio: 'Pix', status: 'producao' })).j; ve('pedido manual muda situação', d.pedidos?.[0].pago && d.pedidos[0].status === 'producao', d.error); ve('manual não é anonimizado', !(await A('anonimizar', { id: mn.id })).j.ok);
  d = (await A('excluir', { id: mn.id })).j; ve('excluir pedido manual', !d.pedidos.some((y) => y.id === mn.id)); ve('tamanho da embalagem do personalizado', (await A('ajustes', { ajustes: { embalagemTam: { mochilinha: 'G', xis: 'G' } } })).j.ajustes.embalagemTam.mochilinha === 'G' && (await P('orcar', { itens: [{ ...rosa, embalagem: lg }] })).j.ok); await A('ajustes', { ajustes: { embalagemTam: {}, embalagens: [] } }); }
// entrega: bairros, regiões e frete a combinar
{ const E = (entrega) => A('ajustes', { ajustes: { entrega } }), qt = async (x) => (await P('orcar', { itens: [rosa], ...x })).j, ped = (entrega, c) => P('pedido', { itens: [rosa], cliente: { ...cli, ...c }, entrega, aceite: true });
  r = await E({ envio: '', local: true, nacional: true, bairrosGratis: ['Centro', ' Centro ', '', 'Fátima'], regioes: { MG: 15, SE: '22.5', S: '', CO: 0, NE: '', N: 60 } }); ve('ajustes de entrega', r.j.ok && r.j.ajustes.entrega.bairrosGratis.join() === 'Centro,Fátima' && r.j.ajustes.entrega.regioes.S === null && r.j.ajustes.entrega.envio === null, r.j.error); ve('frete inválido recusado', !(await E({ regioes: { MG: -1 } })).j.ok && !(await E({ regioes: { XX: 1 } })).j.ok);
  const cep = { 37550000: 15, '01310-100': 22.5, 29010000: 22.5, 70040000: 0, 78005000: 0, 79002000: 0, 69005000: 60, 76801000: 60, 77001000: 60, 40010000: null, 65010000: null, 90010000: null, 80010000: null }; for (const [k, x] of Object.entries(cep)) { const q = await qt({ entrega: 'envio', cep: k }); ve('frete do CEP ' + k, q.ok && q.freteCombinar === (x === null) && q.frete === (x ?? 0), JSON.stringify([q.frete, q.freteCombinar])); }
  ve('bairro grátis', (await qt({ entrega: 'local', bairro: 'centro' })).freteCombinar === false); ve('outro bairro a combinar', (await qt({ entrega: 'local', bairro: 'Outro' })).freteCombinar === true); ve('CEP inválido', !(await ped('envio', { cep: '00000000', endereco: 'Rua das Flores, 10, Centro' })).j.ok); ve('local exige bairro', !(await ped('local', { endereco: 'Rua A, 10' })).j.ok);
  r = await ped('local', { endereco: 'Rua A, 10', bairro: 'Centro' }); let a = (await P('acompanhar', { token: r.j.token })).j.pedido; ve('local grátis já pode pagar', r.j.ok && !a.freteCombinar && !!a.pix, r.j.error);
  r = await ped('envio', { cep: '40010000', endereco: 'Rua das Flores, 10, Centro, Salvador' }); a = (await P('acompanhar', { token: r.j.token })).j.pedido; ve('a combinar não mostra pagamento', a.freteCombinar && a.pix === null && (await P('pagar', { token: r.j.token })).j.error.includes('frete')); let x = (await A('painel')).j.pedidos[0]; ve('painel mostra frete pendente', x.freteCombinar && x.entrega === 'envio'); ve('não confirma sem frete', !(await A('pedido', { id: x.id, pago: true })).j.ok); ve('frete vazio recusado', !(await A('frete', { id: x.id, valor: '' })).j.ok);
  const antes = x.total; x = (await A('frete', { id: x.id, valor: '31.9' })).j.pedidos[0]; ve('frete somado', !x.freteCombinar && Math.abs(x.total - antes - 31.9) < 0.001 && x.frete === 31.9 && Math.abs(x.desconto) < 0.001, JSON.stringify(x)); ve('frete não soma duas vezes', !(await A('frete', { id: x.id, valor: 5 })).j.ok); a = (await P('acompanhar', { token: r.j.token })).j.pedido; ve('Pix com o frete', a.pix?.includes(a.total.toFixed(2)) && a.total === x.total);
  await E({ nacional: false, local: false }); ve('entregas desligadas', !(await qt({ entrega: 'envio', cep: '37550000' })).ok && !(await qt({ entrega: 'local' })).ok); await E({ nacional: true, local: true, envio: 18, bairrosGratis: [], regioes: { MG: '', SE: '', S: '', CO: '', NE: '', N: '' } }); }
// campanhas
const cp = (x) => ({ id: 'carnaval', nome: 'Carnaval', titulo: 'Bloco', texto: '', itens: ['chaveiro', 'cat:tdino', 'xis'], ativa: true, inicio: '', fim: '', ...x }), no = async (l) => { const q = await A('ajustes', { ajustes: { campanhas: l } }); return q.j.ok ? (await P('catalogo')).j.campanhas : q.j.error; };
let cs = await no([cp()]); ve('campanha no ar', cs.length === 1 && cs[0].itens.join() === 'cat:tdino' || cs[0].itens.join() === 'chaveiro,cat:tdino', JSON.stringify(cs)); ve('campanha futura não aparece', (await no([cp({ inicio: '2099-01-01' })])).length === 0); ve('campanha vencida não aparece', (await no([cp({ fim: '2020-01-01' })])).length === 0); ve('datas trocadas recusadas', typeof (await no([cp({ inicio: '2027-02-02', fim: '2027-01-01' })])) === 'string');
// venda direta e painel antigo
const pr = mud((x) => { x.cfg.cores = { base: 'Rosa', nome: 'Rosa', desenho: 'Rosa', borda: 'Rosa' }; }); r = await P('pedido', { itens: [pr], cliente: cli, entrega: 'retirada', aceite: true }); d = (await A('painel')).j; ve('venda direta sem comissão', r.j.ok && d.pedidos[0].parceiro === null, r.j.error); const id2 = d.pedidos[0].id;
await ch('api', 'order_paid', { dbId: id2, paid: true }); d = (await A('painel')).j; ve('pago no painel da oficina libera produção', !!d.pedidos[0].pagoEm); await ch('api', 'order_paid', { dbId: id2, paid: false }); ve('desmarcar volta a esperar', !(await A('painel')).j.pedidos[0].pagoEm);
await ch('api', 'order_delete', { dbId: id2 }); ve('excluir limpa a loja', !(await A('painel')).j.pedidos.some((x) => x.id === id2));
ve('Mercado Pago desligado avisa', !(await P('pagar', { token: tk })).j.ok);
function crc(s) { let c = 0xffff; for (const x of s) { c ^= x.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, '0'); }
console.log(`${ok} verificações certas, ${ruim} com falha`); process.exit(ruim ? 1 : 0);
