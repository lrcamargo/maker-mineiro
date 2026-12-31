/* Painel da loja de personalizados. Usa o mesmo login do painel da oficina. */
import { h, $, reais, num, recado, fundo } from '../volta-as-aulas/util.js';
import { qr } from '../volta-as-aulas/compra.js';
import { gerarArquivos, pecasDo, outrosDo, coresUsadas, linkNfc } from './producao.js?v=20261231-7'; // muda a cada versão: a hospedagem já guardou este arquivo por 7 dias

let D = null, csrf = '', aba = location.hash.slice(1) || 'pedidos', andamento = '', gerando = false; const falhas = new Map(), abertos = new Set();
const SIT = { novo: 'Na fila', producao: 'Em produção', pronto: 'Pronto', entregue: 'Entregue', cancelado: 'Cancelado' };
const ABAS = [['pedidos', 'Pedidos'], ['producao', 'Produção'], ['vitrine', 'Vitrine'], ['papelarias', 'Papelarias'], ['precos', 'Preços e kits'], ['cupons', 'Cupons'], ['ajustes', 'Ajustes']];
const data = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
const zap = (t) => { const d = String(t).replace(/\D/g, ''); return `https://wa.me/${d.length > 11 ? d : '55' + d}`; };
const hex = (m, c) => D.cores[m]?.find((x) => x.nome === c)?.hex || D.ajustes.cores[m]?.find((x) => x[0] === c)?.[1] || '#C9BFA9';
const teste = (p) => p.canal === 'Peça teste';
const conta = (p) => !p.teste && !teste(p) && p.status !== 'cancelado'; // entra no caixa
const liberado = (p) => p.pago || p.teste;
// arquivos gerados para conversar com o cliente, antes do pagamento: saem de novo na confirmação, já com prazo, frete e total definitivos
const previos = (p) => p.arquivos.length > 0 && !!p.pagoEm && p.arquivos.at(-1).criado < p.pagoEm;
const naFila = (p) => liberado(p) && ['novo', 'producao'].includes(p.status);

async function pedir(acao, corpo, extra = '') {
  const bin = corpo instanceof Uint8Array, r = await fetch(`../api/loja_admin.php?action=${acao}${extra}`, corpo ? { method: 'POST', headers: { 'X-CSRF': csrf, 'Content-Type': bin ? 'application/octet-stream' : 'application/json' }, body: bin ? corpo : JSON.stringify(corpo) } : { cache: 'no-store' });
  let j; try { j = await r.json(); } catch { throw new Error('O servidor não respondeu direito. Confira se o PHP está ativo.'); }
  if (r.status === 401) { location.href = 'index.html'; throw new Error('Entre no painel.'); }
  if (!j.ok) throw new Error(j.error); return j;
}
async function fazer(acao, corpo, ok) { try { const j = await pedir(acao, corpo); if (j.pedidos) D = j; recado(j.aviso || ok || 'Salvo.'); desenhar(); gerarPendentes(); return true; } catch (e) { recado(e.message); return false; } }
const bt = (t, f, c = 'btn-ghost') => h('button', { type: 'button', classe: `btn btn-sm ${c}`, onclick: f }, t);
/* O navegador avisa a cada data válida, mesmo no meio da digitação (0002, 0020, 0202…). Salvar ali redesenhava a tela e cortava o ano:
   por isso só salva ao sair do campo ou com Enter. */
function campoPrazo(p) {
  const era = p.prazo || '', salvar = (e) => {
    const v = e.target.value;
    if (v === era && !e.target.validity.badInput) return;
    if (e.target.validity.badInput || (v && v < '2020')) { recado('O prazo não foi salvo. Escreva a data completa, com o ano de quatro números.'); e.target.value = era; return; }
    fazer('pedido', { id: p.id, prazo: v }, v ? `Prazo de ${p.codigo}: ${data(v)}.` : `Prazo de ${p.codigo} retirado.`);
  };
  return h('input', { type: 'date', value: era, max: '2099-12-31', onblur: salvar, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
}
const topo = (t, s, ...acoes) => h('div', { classe: 'pl-topo' }, h('div', {}, h('h1', {}, t), h('p', {}, s)), h('div', { classe: 'pl-acoes' }, acoes));

/* ------------------------------------------------- arquivos de produção */
async function gerarUm(p) {
  const r = await gerarArquivos(p, { hex, purgaG: D.ajustes.precos.purgaG, pecasPorMesa: D.ajustes.precos.pecasPorMesa }, (i, n) => { andamento = `Gerando os arquivos do pedido ${p.codigo}: peça ${i} de ${n}.`; pintarAndamento(); });
  const envio = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join(''), T = 1500000, n = Math.ceil(r.dados.length / T); let j;
  for (let i = 0; i < n; i++) j = await pedir('arquivo', r.dados.slice(i * T, (i + 1) * T), `&id=${p.id}&envio=${envio}&parte=${i}` + (i === n - 1 ? `&fim=1&bytes=${r.dados.length}&versao=${encodeURIComponent(r.versao)}&usos=${encodeURIComponent(JSON.stringify(r.usos))}` : ''));
  D = j; falhas.delete(p.id);
}
async function gerarPendentes() {
  if (gerando || !D) return; gerando = true;
  try { let p; while ((p = D.pedidos.find((x) => naFila(x) && !x.anonimo && pecasDo(x).length && (!x.arquivos.length || previos(x)) && !falhas.has(x.id)))) { try { await gerarUm(p); } catch (e) { console.error(e); falhas.set(p.id, e.message); } desenhar(); } } finally { gerando = false; andamento = ''; pintarAndamento(); }
}
const pintarAndamento = () => { const e = $('#andamento'); if (e) { e.textContent = andamento; e.hidden = !andamento; } };

/* Gravação direta: só existe no Chrome para Android, com NFC ligado. */
function gravarNfc(x) {
  const u = linkNfc(x.cfg), quem = (x.cfg.nfcContatos || [{ nome: '', telefone: x.cfg.nfcTelefone }]).map((c) => [c.nome, c.telefone].filter(Boolean).join(' ')).join(' e ');
  return h('div', { classe: 'pl-acoes' }, h('small', {}, `NFC: ${quem}`), 'NDEFReader' in window && bt('Gravar etiqueta', async () => { try { recado('Encoste a etiqueta no celular.'); await new NDEFReader().write({ records: [{ recordType: 'url', data: u }] }); recado('Etiqueta gravada. Encoste de novo para conferir.'); } catch (e) { recado('Não gravou: ' + e.message); } }), bt('Copiar endereço', () => copiar(u)));
}

/* ------------------------------------------------------------- pedidos */
function cartao(p) {
  const pecas = pecasDo(p), f = p.arquivos[0], entradas = [], usos = (f?.usos || []).map((u) => ({ ...u }));
  const avulsos = outrosDo(p).length > 0 && !teste(p) && p.status !== 'cancelado'; // produto do catálogo ou item anotado
  if (p.teste || avulsos) for (const s of [...p.sugestao, ...D.rolos.map((r) => ({ ...r, gramas: 0 }))]) { const u = usos.find((x) => x.material === s.material && x.cor === s.cor); if (u) u.gramas = Math.round((u.gramas + s.gramas) * 10) / 10; else usos.push({ ...s }); }
  const sel = h('select', { 'aria-label': 'Situação do pedido', onchange: (e) => fazer('pedido', { id: p.id, status: e.target.value }) }, Object.entries(SIT).map(([k, t]) => h('option', { value: k, selected: k === p.status }, t)));
  const meio = h('select', { 'aria-label': 'Forma de pagamento' }, ['Pix', 'Dinheiro', 'Cartão', 'Mercado Pago'].map((m) => h('option', {}, m)));
  if (teste(p)) return h('details', { classe: 'pl-ped', open: abertos.has(p.id), ontoggle: (e) => (e.target.open ? abertos.add(p.id) : abertos.delete(p.id)) },
    h('summary', {}, h('b', {}, p.codigo), h('span', {}, p.itens.map((x) => `${x.qtd} × ${x.nome}`).join(', ')), h('span', { classe: 'st' }, 'Peça teste'), h('span', { classe: 'fim' }, data(p.criado))),
    h('div', { classe: 'pl-corpo' }, h('p', {}, p.observacao), h('p', {}, 'O filamento já foi baixado do estoque. Este registro não entra na receita.'),
      h('div', { classe: 'pl-acoes' }, bt('Excluir', () => confirm(`Excluir o registro ${p.codigo}? O filamento baixado não volta sozinho ao rolo. Não dá para desfazer.`) && fazer('excluir', { id: p.id })))));
  return h('details', { classe: 'pl-ped', open: abertos.has(p.id), ontoggle: (e) => (e.target.open ? abertos.add(p.id) : abertos.delete(p.id)) },
    h('summary', {}, h('b', {}, p.codigo), h('span', {}, p.cliente), h('span', { classe: `st ${p.status}` }, SIT[p.status] || p.status), p.teste ? h('span', { classe: 'st' }, p.pago ? 'Teste, estava pago' : 'Teste') : h('span', { classe: `st ${p.pago ? 'pago' : 'aberto'}` }, p.pago ? 'Pago' : p.freteCombinar ? 'Falta o frete' : 'Aguardando pagamento'), h('span', {}, ((n) => `${n} ${n === 1 ? 'peça' : 'peças'}`)([...pecas, ...outrosDo(p)].reduce((a, x) => a + x.qtd, 0))), p.prazo && h('span', {}, `até ${data(p.prazo)}`), h('b', { classe: 'fim' }, reais(p.total))),
    h('div', { classe: 'pl-corpo' },
      p.teste && h('p', { classe: 'pl-aviso' }, 'Pedido de teste: não entra na receita, no “a receber” nem na comissão, e não precisa de pagamento.'),
      h('p', {}, h('b', {}, p.cliente), p.telefone && [' · ', h('a', { href: zap(p.telefone), target: '_blank', rel: 'noopener' }, p.telefone)], p.email && ` · ${p.email}`),
      p.manual ? h('p', {}, `Pedido anotado à mão${p.canal ? `, pelo canal ${p.canal}` : ''}, em ${data(p.criado)}.`, p.observacao && ` Observação: ${p.observacao}`) : h('p', {}, { envio: `Enviar para: ${p.endereco}`, local: `Entregar em: ${p.endereco}`, parceiro: `Retirada em ${p.parceiro?.nome || 'papelaria'}`, retirada: 'Retirada na oficina' }[p.entrega], p.observacao && ` · Observação: ${p.observacao}`),
      h('ul', { classe: 'pl-pecas' }, pecas.map((x) => h('li', {}, `${x.qtd} × ${x.nome}: `, h('b', {}, x.cfg.nome), x.cfg.turma && ` (${x.cfg.turma})`, h('small', {}, x.kit && `${x.kit} · `, x.cfg.material, coresUsadas(x).map((c) => [h('i', { classe: 'pl-cor', estilo: { background: fundo(hex(x.cfg.material, c)) } }), c]), ' · cerca de ', num(x.metricas.gramas, 1), ' g cada'), linkNfc(x.cfg) && gravarNfc(x))), outrosDo(p).map((x) => h('li', {}, `${x.qtd} × ${x.nome}`, x.opcoes && `: ${x.opcoes}`, x.prontas > 0 && h('small', {}, h('b', {}, x.prontas >= x.qtd ? 'Já está pronta no estoque' : `${x.prontas} do estoque, ${x.qtd - x.prontas} para imprimir`)), x.arquivo && h('small', {}, 'Arquivo: ', h('b', {}, x.arquivo)), h('small', {}, x.catalogo === 'manual' ? reais(x.unitario) + ' cada' : 'Produto do catálogo da oficina')))),
      p.itens.some((x) => x.embalagem) && h('p', {}, 'Embalagem: ', p.itens.filter((x) => x.embalagem).map((x) => `${x.qtd} × ${x.nome} em ${x.embalagem.nome}`).join('; '), p.itens.every((x) => x.embalagem) ? '.' : '. As outras peças vão na embalagem comum.'),
      p.parceiro && h('p', {}, `Indicação de ${p.parceiro.nome}: comissão de ${num(p.parceiro.pct, 1)}% = ${reais(p.parceiro.comissao)}${p.parceiro.pagaEm ? `, paga em ${data(p.parceiro.pagaEm)}` : ''}.`),
      contaDo(p) && h('p', {}, contaDo(p)),
      falhas.has(p.id) && h('p', { classe: 'pl-aviso' }, `Os arquivos não foram gerados: ${falhas.get(p.id)}`),
      p.freteCombinar && !p.pago && !p.teste && p.status !== 'cancelado' && h('div', { classe: 'pl-aviso' }, h('p', {}, `O cliente só paga depois que você definir o frete. Total sem ele: ${reais(p.total)}.`), form([['valor', 'Frete (R$), 0 para grátis', { type: 'number', min: 0, step: 0.01, required: true }]], {}, (v) => fazer('frete', { id: p.id, valor: v.valor }), 'Definir frete')),
      h('div', { classe: 'pl-acoes' }, h('label', {}, 'Situação '), sel, !p.manual && h('label', {}, 'Prazo ', campoPrazo(p)),
        !p.pago && !p.teste && !p.freteCombinar && p.status !== 'cancelado' && [p.token && p.telefone && h('a', { classe: 'btn btn-ghost btn-sm', target: '_blank', rel: 'noopener', href: `${zap(p.telefone)}?text=${encodeURIComponent(`Olá! O total do pedido ${p.codigo} é ${reais(p.total)}${p.frete > 0 ? `, com ${reais(p.frete)} de frete` : ''}. O pagamento e o andamento ficam nesta página: ${new URL('../loja/#pedido-' + p.token, location.href)}`)}` }, 'Mandar o total no WhatsApp'), meio, bt('Confirmar pagamento', () => confirm(`Você conferiu o recebimento de ${reais(p.total)} do pedido ${p.codigo}?`) && fazer('pedido', { id: p.id, pago: true, meio: meio.value }, 'Pagamento confirmado.'), 'btn-primary'), !p.manual && D.servicos.mercadoPago && bt('Conferir no Mercado Pago', () => fazer('conferir_mp', { id: p.id }))],
        f && h('a', { classe: 'btn btn-primary btn-sm', href: `../api/loja_admin.php?action=baixar&id=${f.id}` }, `Baixar ZIP (${num(f.bytes / 1048576, 1)} MB)`),
        (liberado(p) || p.status !== 'cancelado') && !p.anonimo && pecas.length > 0 && bt(f ? 'Gerar de novo' : 'Gerar arquivos', async (e) => { if (gerando) return recado('Já estou gerando outro pedido. Aguarde.'); gerando = true; e.target.disabled = true; try { await gerarUm(p); recado('Arquivos prontos.'); } catch (x) { falhas.set(p.id, x.message); } gerando = false; andamento = ''; desenhar(); gerarPendentes(); }),
        p.manual && h('a', { classe: 'btn btn-ghost btn-sm', href: `index.html#pedido-${p.id}` }, 'Editar pedido'),
        bt('Excluir', () => confirm(`Excluir o pedido ${p.codigo}? Ele também sai do caixa. Não dá para desfazer.`) && fazer('excluir', { id: p.id })),
        bt(p.teste ? 'Não é teste' : 'Marcar como teste', () => confirm(p.teste ? `Voltar ${p.codigo} para pedido normal? Ele entra de novo na receita ou no “a receber”.` : `Marcar ${p.codigo} como teste? Ele sai da receita, do “a receber” e da comissão, e vai para a produção sem pagamento. Você pode desfazer.${p.pago ? ' O pagamento registrado não é devolvido ao cliente.' : ''}`) && fazer('teste', { id: p.id, teste: !p.teste }, p.teste ? 'Voltou a ser um pedido normal.' : 'Marcado como teste.')),
        p.pago && !p.teste && bt('Desfazer pagamento', () => confirm(`Marcar ${p.codigo} como não pago?`) && fazer('pedido', { id: p.id, pago: false })),
        ['entregue', 'cancelado'].includes(p.status) && !p.anonimo && !p.manual && bt('Apagar dados pessoais', () => confirm(`Apagar nomes, contatos e arquivos de ${p.codigo}? Não dá para desfazer. Valores e datas continuam no caixa.`) && fazer('anonimizar', { id: p.id }))),
      !liberado(p) && f && h('p', {}, 'Estes arquivos são para conferir com o cliente. O pedido continua aguardando pagamento e fora da produção. Quando o pagamento for confirmado, eles são gerados de novo.'),
      liberado(p) && (f || ((p.teste || avulsos) && usos.length > 0)) && !p.baixaEm && h('details', {}, h('summary', {}, 'Dar baixa no filamento'), h('p', {}, p.teste || avulsos ? 'Escreva os gramas que o fatiador mostrou. Os valores já preenchidos são estimativas; deixe 0 nas cores que não usou.' : 'Os valores são estimativas. Troque pelos pesos do fatiador.'), h('div', { classe: 'pl-linha' }, usos.map((u) => { const i = h('input', { type: 'number', min: 0, step: 0.1, value: String(u.gramas) }); entradas.push([u, i]); return h('label', {}, `${u.material} ${u.cor} (g)`, i); }), bt('Dar baixa', () => fazer('baixa', { id: p.id, usos: entradas.map(([u, i]) => ({ ...u, gramas: +i.value })) }, 'Baixa feita no estoque.'), 'btn-primary'))),
      p.baixaEm && h('p', {}, `Baixa do filamento em ${data(p.baixaEm)}.`)));
}
function telaProducao() {
  const fila = D.pedidos.filter(naFila).sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9')), grupos = new Map();
  for (const p of fila) for (const x of pecasDo(p)) { const k = `${x.cfg.material}|${coresUsadas(x).sort().join('|')}`; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push([p, x]); }
  const aviso = 'Notification' in window && Notification.permission === 'default' && bt('Avisar neste computador', async () => { await Notification.requestPermission(); desenhar(); });
  return [topo('Produção', fila.length ? `${fila.length} ${fila.length === 1 ? 'pedido' : 'pedidos'} para produzir, do prazo mais curto ao mais longo.` : 'Nenhum pedido esperando produção.', aviso), fila.map(cartao),
    fila.length > 0 && h('section', { classe: 'panel' }, h('h2', {}, 'Imprimir juntas'), h('p', {}, 'Peças com o mesmo material e as mesmas cores. Juntá-las em uma mesa reduz trocas de cor e purga.'), h('div', { classe: 'tbl-wrap' }, h('table', { classe: 'tbl' }, h('thead', {}, h('tr', {}, ['Material e cores', 'Peças', 'Quantidade'].map((t) => h('th', {}, t)))), h('tbody', {}, [...grupos].sort((a, b) => b[1].length - a[1].length).map(([k, l]) => { const [m, ...c] = k.split('|'); return h('tr', {}, h('td', {}, m, c.map((x) => [h('i', { classe: 'pl-cor', estilo: { background: fundo(hex(m, x)) } }), x])), h('td', {}, l.map(([p, x]) => `${p.codigo} ${x.nome} ${x.cfg.nome}`).join(', ')), h('td', { classe: 'num' }, l.reduce((a, [, x]) => a + x.qtd, 0))); })))))];
}
/** Como o total foi formado, com os valores gravados na compra. */
function contaDo(p) {
  if (!p.linhas.length) return '';
  const soma = p.linhas.reduce((s, l) => s + l.qty * l.price, 0), desc = Math.round((soma + p.frete - p.total) * 100) / 100;
  return `Conta: ${p.linhas.map((l) => `${l.qty} × ${reais(l.price)}`).join(' + ')}${p.frete > 0 ? ` + ${reais(p.frete)} de frete` : ''}${desc ? ` ${desc > 0 ? '−' : '+'} ${reais(Math.abs(desc))} de ${desc > 0 ? 'desconto' : 'acréscimo'}` : ''}${p.cupom ? ` (cupom ${p.cupom})` : ''} = ${reais(p.total)}.`;
}
let filtro = 'abertos';
function telaPedidos() {
  const F = { abertos: ['Em aberto', (p) => !['entregue', 'cancelado'].includes(p.status)], pagar: ['Aguardando pagamento', (p) => !p.pago && conta(p)], pronto: ['Prontos', (p) => p.status === 'pronto'], fim: ['Encerrados', (p) => ['entregue', 'cancelado'].includes(p.status)], todos: ['Todos', () => true], site: ['Só os do site', (p) => !p.manual], manual: ['Só os anotados à mão', (p) => p.manual && !teste(p)], teste: ['Só testes', (p) => p.teste || teste(p)] };
  const l = D.pedidos.filter(F[filtro][1]);
  return [topo('Pedidos', `${l.length} nesta lista, somando ${reais(l.filter(conta).reduce((a, p) => a + p.total, 0))}. A receber: ${reais(l.filter((p) => !p.pago && conta(p)).reduce((a, p) => a + p.total, 0))}.`, h('a', { classe: 'btn btn-primary btn-sm', href: 'index.html#pedido-novo' }, 'Anotar pedido'), h('a', { classe: 'btn btn-ghost btn-sm', href: 'index.html#peca-teste' }, 'Registrar peça teste'), h('select', { 'aria-label': 'Filtrar pedidos', onchange: (e) => { filtro = e.target.value; desenhar(); } }, Object.entries(F).map(([k, v]) => h('option', { value: k, selected: k === filtro }, v[0])))), l.map(cartao), !l.length && h('p', {}, 'Nenhum pedido aqui.')];
}

/* ----------------------------------------------------------- papelarias */
function form(campos, valores, salvar, rotulo = 'Salvar') {
  const e = {}; const f = h('form', { classe: 'pl-linha', onsubmit: (ev) => { ev.preventDefault(); salvar(Object.fromEntries(Object.entries(e).map(([k, i]) => [k, i.type === 'checkbox' ? i.checked : i.value]))); } },
    campos.map(([k, t, at = {}]) => { const i = e[k] = at.opcoes ? h('select', {}, at.opcoes.map(([v, n]) => h('option', { value: v, selected: v === valores[k] }, n))) : at.linhas ? h('textarea', { rows: at.linhas }, valores[k] ?? '') : h('input', { type: 'text', ...at, ...(at.type === 'checkbox' ? { checked: !!valores[k] } : { value: String(valores[k] ?? '') }) }); return at.type === 'checkbox' ? h('label', { classe: 'pl-check' }, i, t) : h('label', at.linhas ? { classe: 'pl-larga' } : {}, t, i); }), h('button', { type: 'submit', classe: 'btn btn-primary btn-sm' }, rotulo)); return f;
}
const copiar = async (t) => { try { await navigator.clipboard.writeText(t); recado('Copiado.'); } catch { prompt('Copie o endereço:', t); } };
function cartaz(p, tela) {
  const w = open('', '_blank'); if (!w) return recado('O navegador bloqueou a janela. Libere pop-ups para este site.');
  const d = w.document; d.title = `Cartaz ${p.nome}`; d.documentElement.lang = 'pt-BR';
  d.head.append(Object.assign(d.createElement('style'), { textContent: '@page{size:A5;margin:12mm}body{font-family:"DM Sans",system-ui,sans-serif;text-align:center;color:#354839;max-width:124mm;margin:0 auto}h1{font:700 30pt/1.05 Fraunces,Georgia,serif;margin:8mm 0 4mm}p{font-size:13pt;margin:3mm 0}.q{width:64mm}.l{width:60mm}' }));
  const im = (src, c) => Object.assign(d.createElement('img'), { src, className: c, alt: '' }), t = (tag, s) => Object.assign(d.createElement(tag), { textContent: s });
  const logo = im(new URL('../images/logo-horizontal.png', location.href).href, 'l'); logo.onload = () => w.print();
  d.body.append(logo, t('h1', 'O nome da criança em cada peça'), t('p', 'Aponte a câmera, escolha o desenho e as cores e veja a peça em 3D antes de comprar.'), im(tela.toDataURL('image/png'), 'q'), t('p', `Indicação: ${p.nome}. Código ${p.codigo}`));
}
const CAMPOS_PAP = [['nome', 'Nome', { required: true }], ['codigo', 'Código do link', { required: true, placeholder: 'papelaria01' }], ['contato', 'Contato'], ['pct', 'Comissão % (vazio usa o padrão)', { type: 'number', min: 0, max: 50, step: 0.5 }], ['retirada', 'Aceita retirada na papelaria', { type: 'checkbox' }], ['ativo', 'Ativa', { type: 'checkbox' }]];
function telaPapelarias() {
  return [topo('Papelarias', `Comissão padrão de ${num(D.ajustes.precos.comissaoPct, 1)}% sobre as peças personalizadas, já com descontos e sem o frete. Os outros produtos do site não geram comissão.`), h('section', { classe: 'panel' }, h('h2', {}, 'Nova papelaria'), form(CAMPOS_PAP, { ativo: true }, (v) => fazer('parceiro', v, 'Papelaria cadastrada.'), 'Cadastrar')),
    D.parceiros.map((p) => {
      const l = D.pedidos.filter((x) => x.parceiro?.id === p.id && x.pago && !x.teste && x.status !== 'cancelado'), soma = (f) => l.filter(f).reduce((a, x) => a + x.parceiro.comissao, 0), pagar = soma((x) => !x.parceiro.pagaEm && x.status === 'entregue'), tela = qr(p.link, 480);
      return h('section', { classe: 'panel' }, h('h2', {}, p.nome, !p.ativo && ' (inativa)'), h('p', {}, `${l.length} ${l.length === 1 ? 'venda confirmada' : 'vendas confirmadas'}, ${reais(l.reduce((a, x) => a + x.total - x.frete, 0))} em peças. A pagar agora: ${reais(pagar)}. A liberar na entrega: ${reais(soma((x) => !x.parceiro.pagaEm && x.status !== 'entregue'))}.`),
        h('div', { classe: 'pl-qr' }, tela, h('div', {}, h('p', {}, 'Link de vendas: ', h('code', {}, p.link)), h('p', { classe: 'pl-acoes' }, bt('Copiar link', () => copiar(p.link)), bt('Baixar QR Code', () => h('a', { href: tela.toDataURL('image/png'), download: `qr-${p.codigo}.png` }).click()), bt('Imprimir cartaz', () => cartaz(p, tela)), bt('Copiar link do relatório', () => copiar(p.relatorio)), bt('Trocar link do relatório', () => confirm('O link antigo do relatório deixa de funcionar. Continuar?') && fazer('parceiro_chave', { id: p.id }, 'Link trocado.')), pagar > 0 && bt(`Marcar ${reais(pagar)} como pago`, () => confirm(`Você já pagou ${reais(pagar)} para ${p.nome}?`) && fazer('comissao_paga', { id: p.id }), 'btn-primary')))),
        h('details', {}, h('summary', {}, 'Editar cadastro'), form(CAMPOS_PAP, p, (v) => fazer('parceiro', { ...v, id: p.id }))));
    })];
}

/* -------------------------------------------------------- preços e kits */
const PRECOS = [['taxaPagamentoPct', 'Taxa de pagamento (%)'], ['impostoPct', 'Impostos (%)'], ['comissaoPct', 'Comissão padrão da papelaria (%)'], ['margemPct', 'Margem de lucro (%)'], ['maoDeObraHora', 'Mão de obra (R$/hora)'], ['tarifa', 'Energia (R$/kWh)'], ['watts', 'Potência média (W)'], ['desgasteHora', 'Desgaste da impressora (R$/hora)'], ['argolaPreco', 'Argola de cada chaveiro (R$)'], ['nfc', 'Etiqueta NFC (R$)'], ['embalagem', 'Embalagem comum, se não houver uma cadastrada (R$)'], ['perdaPct', 'Perdas de filamento (%)'], ['purgaG', 'Purga por troca (g)'], ['segTroca', 'Tempo por troca (s)'], ['segPorGrama', 'Tempo por grama (s)'], ['segFixo', 'Preparo por mesa (s)'], ['pecasPorMesa', 'Peças por mesa'], ['corExtra', 'Acréscimo por cor acima de 2 (R$)'], ['gramaExtra', 'Acréscimo por grama extra (R$)']];
const nPos = { type: 'number', min: 0, step: 'any', required: true };
function telaPrecos() {
  const P = D.ajustes.precos, kits = D.ajustes.kits;
  return [topo('Preços e kits', 'O preço é o maior valor entre o mínimo de cada produto e o custo com taxas e margem.'),
    h('section', { classe: 'panel' }, h('h2', {}, 'Conta de cada produto'), h('p', {}, 'Peso e tempo são estimativas geométricas na configuração padrão. Compare com o fatiador e ajuste as premissas.'), h('div', { classe: 'tbl-wrap' }, h('table', { classe: 'tbl' }, h('thead', {}, h('tr', {}, ['Produto', 'Peso est.', 'Tempo est.', 'Filamento', 'Máquina', 'Mão de obra', 'Acessórios', 'Custo', 'Preço'].map((t) => h('th', {}, t)))), h('tbody', {}, D.produtos.map((x) => h('tr', {}, h('td', { classe: 'strong' }, x.nome), h('td', { classe: 'num' }, num(x.gramas, 1) + ' g'), h('td', { classe: 'num' }, num(x.custo.segundos / 60) + ' min'), [x.custo.filamento, x.custo.maquina, x.custo.maoDeObra, x.custo.acessorios + x.custo.embalagem, x.custo.total, x.preco].map((v) => h('td', { classe: 'num' }, reais(v))))))))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Preço mínimo por produto (R$)'), form(D.produtos.map((x) => [x.id, x.nome, nPos]), P.piso, (v) => fazer('ajustes', { ajustes: { precos: { piso: v } } }))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Tamanho da embalagem'), h('p', {}, 'Define qual embalagem comum entra no custo e quais de presente o cliente pode escolher. As embalagens são cadastradas em Ajustes, no painel da oficina.'), form([...D.produtos.map((x) => [x.id, x.nome]), ...kits.map((k) => ['kit:' + k.id, k.nome])].map(([k, t]) => [k, t, { opcoes: [['P', 'Pequena'], ['M', 'Média'], ['G', 'Grande']] }]), { ...Object.fromEntries([...D.produtos.map((x) => [x.id, 'P']), ...kits.map((k) => ['kit:' + k.id, 'M'])]), ...D.ajustes.embalagemTam }, (v) => fazer('ajustes', { ajustes: { embalagemTam: v } }))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Minutos de trabalho por peça'), form(D.produtos.map((x) => [x.id, x.nome, nPos]), P.minutos, (v) => fazer('ajustes', { ajustes: { precos: { minutos: v } } }))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Custos, taxas e margem'), h('p', {}, `Filamento: PLA ${reais(P.filamentoKg.PLA)}/kg e PETG ${reais(P.filamentoKg.PETG)}/kg, ${D.semRolos ? 'valores iniciais, porque não há rolos cadastrados.' : 'o maior custo entre os rolos com saldo.'}`), form(PRECOS.map(([k, t]) => [k, t, nPos]), P, (v) => fazer('ajustes', { ajustes: { precos: v } }))),
    kits.map((k, i) => { const x = D.kits.find((q) => q.id === k.id), marc = new Set(k.pecas); return h('section', { classe: 'panel' }, h('h2', {}, k.nome), h('p', {}, x && `Separado ${reais(x.avulso)}, no kit a partir de ${reais(x.aPartir)}.`),
      form([['nome', 'Nome', { required: true }], ['frase', 'Frase'], ['desconto', 'Desconto (%)', { ...nPos, max: 60 }], ...D.produtos.map((q) => ['p_' + q.id, q.nome, { type: 'checkbox' }])], { ...k, ...Object.fromEntries([...marc].map((q) => ['p_' + q, true])) }, (v) => fazer('ajustes', { ajustes: { kits: kits.map((o, j) => (j === i ? { id: k.id, nome: v.nome, frase: v.frase, desconto: v.desconto, pecas: D.produtos.filter((q) => v['p_' + q.id]).map((q) => q.id) } : o)) } })), kits.length > 1 && bt('Excluir kit', () => confirm(`Excluir ${k.nome}?`) && fazer('ajustes', { ajustes: { kits: kits.filter((_, j) => j !== i) } }))); }),
    h('p', {}, bt('Criar kit', () => fazer('ajustes', { ajustes: { kits: [...kits, { id: 'kit-' + Date.now().toString(36), nome: 'Novo kit', frase: '', desconto: 10, pecas: ['mochilinha', 'tag-estojo'] }] } }, 'Kit criado. Edite abaixo.')))];
}

/* ------------------------------------------------- vitrine e campanhas */
const marcados = (v) => Object.keys(v).filter((k) => v[k]);
function telaVitrine() {
  const a = D.ajustes, off = new Set(a.desligados), camp = a.campanhas, cat = D.catalogo, cx = { type: 'checkbox' };
  const venda = [...D.produtos.map((x) => [x.id, x.nome, cx]), ...a.kits.map((k) => ['kit:' + k.id, k.nome, cx])], medida = ['sob-medida', 'Peça sob medida (orçamento pelo WhatsApp)', cx], aVenda = [...venda, medida];
  const parados = a.kits.filter((k) => !off.has('kit:' + k.id) && k.pecas.some((x) => off.has(x)));
  const itens = [...venda, ...cat.map((p) => ['cat:' + p.id, p.nome, cx])], salvar = (l, ok) => fazer('ajustes', { ajustes: { campanhas: l } }, ok), hoje = new Date().toLocaleDateString('sv');
  const noAr = (c) => c.ativa && (!c.inicio || hoje >= c.inicio) && (!c.fim || hoje <= c.fim);
  return [topo('Vitrine', 'O que está à venda e o que aparece em destaque na página principal.'),
    h('section', { classe: 'panel' }, h('h2', {}, 'À venda agora'), h('p', {}, 'Desmarque o que você não consegue produzir no momento, como a mochilinha com NFC enquanto faltam etiquetas. Um kit sai da loja se uma das peças dele estiver desmarcada.'),
      parados.length > 0 && h('p', { classe: 'pl-aviso' }, `Fora da loja por falta de peça: ${parados.map((k) => k.nome).join(', ')}.`),
      form(aVenda, Object.fromEntries(aVenda.map(([k]) => [k, !off.has(k)])), (v) => fazer('ajustes', { ajustes: { desligados: Object.keys(v).filter((k) => !v[k]) } }))),
    cat.length > 0 && h('section', { classe: 'panel' }, h('h2', {}, 'Outros produtos: compra pelo site'), h('p', {}, 'Marcados, têm carrinho e pagamento. Desmarcados, o cliente pede orçamento pelo WhatsApp. Nome, foto e preço continuam no painel da oficina.'),
      cat.some((p) => p.semPreco) && h('p', {}, `Sem preço fechado, ficam só para orçamento: ${cat.filter((p) => p.semPreco).map((p) => p.nome).join(', ')}.`),
      form(cat.filter((p) => !p.semPreco).map((p) => [p.id, p.nome, cx]), Object.fromEntries(cat.map((p) => [p.id, !a.soOrcamento.includes(p.id)])), (v) => fazer('ajustes', { ajustes: { soOrcamento: Object.keys(v).filter((k) => !v[k]) } }))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Produtos com argola'), h('p', {}, `Cada chaveiro recebe ${reais(a.precos.argolaPreco)} pela argola. Já entram: ${[...D.produtos.filter((x) => x.argola), ...cat.filter((p) => p.chaveiroNoNome)].map((x) => x.nome).join(', ')}.`),
      form([['argolaPreco', 'Valor da argola (R$)', nPos]], a.precos, (v) => fazer('ajustes', { ajustes: { precos: v } })),
      cat.some((p) => !p.chaveiroNoNome) && [h('p', {}, 'Outros produtos que também vão com argola:'), form(cat.filter((p) => !p.chaveiroNoNome).map((p) => [p.id, p.nome, cx]), Object.fromEntries(a.comArgola.map((k) => [k, true])), (v) => fazer('ajustes', { ajustes: { comArgola: marcados(v) } }))]),
    h('h2', { classe: 'pl-sub' }, 'Campanhas'), h('p', {}, 'As campanhas no ar aparecem em destaque na página principal, com os quatro primeiros itens da lista e um botão para ver todos. Datas vazias valem sempre.'),
    camp.map((c, i) => h('section', { classe: 'panel' }, h('h2', {}, c.nome, ' ', h('span', { classe: `st ${noAr(c) ? 'pago' : 'aberto'}` }, noAr(c) ? 'No ar' : c.ativa ? 'Fora do período' : 'Desligada')),
      form([['ativa', 'Ligada', cx], ['nome', 'Nome', { required: true, maxlength: 40 }], ['titulo', 'Título', { required: true, maxlength: 90 }], ['inicio', 'Começa em (opcional)', { type: 'date' }], ['fim', 'Termina em (opcional)', { type: 'date' }], ['texto', 'Texto', { linhas: 2 }], ...itens.map(([k, t, at]) => ['i_' + k, t, at])], { ...c, ...Object.fromEntries(c.itens.map((k) => ['i_' + k, true])) },
        (v) => { const sel = new Set(itens.map(([k]) => k).filter((k) => v['i_' + k])); salvar(camp.map((o, j) => (j === i ? { id: c.id, nome: v.nome, titulo: v.titulo, texto: v.texto, ativa: v.ativa, inicio: v.inicio, fim: v.fim, itens: [...c.itens.filter((k) => sel.has(k)), ...[...sel].filter((k) => !c.itens.includes(k))] } : o))); }),
      h('div', { classe: 'pl-acoes' }, i > 0 && bt('Mostrar antes', () => salvar(camp.map((o, j) => (j === i - 1 ? camp[i] : j === i ? camp[i - 1] : o)))), bt('Excluir campanha', () => confirm(`Excluir a campanha ${c.nome}?`) && salvar(camp.filter((_, j) => j !== i)))))),
    h('p', {}, bt('Criar campanha', () => { const nome = prompt('Nome da campanha, por exemplo Dia das Mães:'); if (nome?.trim()) salvar([...camp, { nome: nome.trim(), titulo: nome.trim(), texto: '', itens: [], ativa: false, inicio: '', fim: '' }], 'Campanha criada. Complete e ligue abaixo.'); }))];
}
function telaCupons() {
  const C = [['codigo', 'Código', { required: true, maxlength: 30 }], ['tipo', 'Tipo', { opcoes: [['pct', 'Porcentagem'], ['reais', 'Valor em reais']] }], ['valor', 'Desconto', { ...nPos }], ['validade', 'Vale até (opcional)', { type: 'date' }], ['limite', 'Limite de usos (0 = sem limite)', { type: 'number', min: 0 }], ['ativo', 'Ativo', { type: 'checkbox' }]];
  return [topo('Cupons', 'O cupom vale sobre as peças, depois dos descontos de kit, e não sobre o frete.'), h('section', { classe: 'panel' }, h('h2', {}, 'Novo cupom'), form(C, { tipo: 'pct', limite: 0, ativo: true }, (v) => fazer('cupom', v, 'Cupom salvo.'), 'Criar')),
    D.cupons.map((c) => h('section', { classe: 'panel' }, h('h2', {}, c.codigo), form(C, { ...c, ativo: +c.ativo }, (v) => fazer('cupom', v))))];
}
const REGIOES = [['MG', 'Minas Gerais'], ['SE', 'SP, RJ e ES'], ['S', 'Sul'], ['CO', 'Centro-Oeste'], ['NE', 'Nordeste'], ['N', 'Norte']], vazio = { type: 'number', min: 0, step: 0.01, placeholder: 'a combinar' };
function telaAjustes() {
  const a = D.ajustes, s = D.servicos;
  return [topo('Ajustes', 'Prazo, entrega, pagamento, avisos e NFC.'),
    h('section', { classe: 'panel' }, h('h2', {}, 'Prazo e avisos'), form([['prazo', 'Prazo mostrado ao cliente'], ['emailAviso', 'E-mail para avisar de pedido pago', { type: 'email' }], ['estoqueMinimoG', 'Esconder cor com menos de (g)', nPos]], a, (v) => fazer('ajustes', { ajustes: v })), h('p', {}, bt('Enviar e-mail de teste', () => fazer('testar_aviso', { x: 1 })))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Entrega'), h('p', {}, 'A retirada em Pouso Alegre é sempre grátis. Quando o frete fica a combinar, o pedido entra sem pagamento: você define o valor em Pedidos, e só então o cliente paga.'),
      form([['local', 'Entregar em Pouso Alegre', { type: 'checkbox' }], ['nacional', 'Enviar para outras cidades', { type: 'checkbox' }], ['bairros', 'Bairros de Pouso Alegre com entrega grátis, um por linha. Os outros ficam a combinar.', { linhas: 5 }], ...REGIOES.map(([k, t]) => ['r' + k, `Frete ${t} (R$)`, vazio]), ['envio', 'Frete das regiões em branco (R$)', vazio]],
        { ...a.entrega, bairros: a.entrega.bairrosGratis.join('\n'), ...Object.fromEntries(REGIOES.map(([k]) => ['r' + k, a.entrega.regioes[k]])) },
        (v) => fazer('ajustes', { ajustes: { entrega: { local: v.local, nacional: v.nacional, envio: v.envio, bairrosGratis: v.bairros.split('\n'), regioes: Object.fromEntries(REGIOES.map(([k]) => [k, v['r' + k]])) } } })), h('p', {}, 'Região em branco, sem valor geral, fica a combinar. O valor vale por pedido, seja qual for o peso.')),
    h('section', { classe: 'panel' }, h('h2', {}, 'Pix'), h('p', {}, a.pix.chave ? 'O cliente recebe o QR Code com o valor. Você confirma o recebimento no pedido.' : 'Sem chave cadastrada, o Pix não aparece para o cliente.'), form([['chave', 'Chave Pix'], ['nome', 'Nome do recebedor', { maxlength: 25 }], ['cidade', 'Cidade', { maxlength: 15 }]], a.pix, (v) => fazer('ajustes', { ajustes: { pix: v } }))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Mercado Pago'), h('p', {}, s.mercadoPago ? 'Credencial encontrada no config.php. Faça uma compra de teste antes de divulgar.' : 'Desligado. Para ligar, coloque MP_ACCESS_TOKEN em api/config.php, como explica o guia LOJA.md.'), h('p', {}, 'Endereço para os avisos de pagamento: ', h('code', {}, s.urlAviso)), !s.segredoAviso && s.mercadoPago && h('p', {}, 'Falta MP_WEBHOOK_SECRET em api/config.php, que confere a assinatura dos avisos.')),
    !s.pasta && h('p', { classe: 'pl-aviso' }, 'O servidor não consegue gravar em api/privado/pedidos. Ajuste a permissão da pasta para guardar os arquivos.'),
    h('section', { classe: 'panel' }, h('h2', {}, 'Etiqueta NFC'), h('p', {}, 'Meça a etiqueta com paquímetro. A cavidade recebe folga automática.'), form([['diametro', 'Diâmetro (mm)', { ...nPos, min: 18, max: 32 }], ['espessura', 'Espessura (mm)', { ...nPos, min: 0.2, max: 1.6 }]], a.nfc, (v) => fazer('ajustes', { ajustes: { nfc: v } }))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Cores à venda'), h('p', {}, D.semRolos ? 'Nenhum rolo cadastrado: a loja mostra a lista inicial de cores. Ao cadastrar o primeiro rolo no Estoque de filamento, passam a valer só as cores com saldo.' : 'Vêm do Estoque de filamento, no painel da oficina. Se a cor mostrada não for igual à do rolo, edite o rolo e escolha a cor exata.'), Object.entries(D.cores).map(([m, l]) => h('p', {}, h('b', {}, m), l.length ? l.map((c) => [h('i', { classe: 'pl-cor', estilo: { background: fundo(c.hex) } }), c.nome, c.saldo !== null && ` (${num(c.saldo)} g)`, c.hex === '#C9BFA9' && ' (sem cor definida)']) : ' sem cores disponíveis'))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Nomes bloqueados'), h('p', {}, 'Marcas e personagens que exigem licença, um por linha.'), form([['l', 'Lista', { linhas: 8 }]], { l: a.nomesBloqueados.join('\n') }, (v) => fazer('ajustes', { ajustes: { nomesBloqueados: v.l.split('\n') } }))),
    h('section', { classe: 'panel' }, h('h2', {}, 'Privacidade'), h('p', {}, 'Apaga nomes, contatos e arquivos de pedidos entregues ou cancelados há mais de 90 dias. Valores e datas ficam para o caixa.'), bt('Apagar dados antigos', () => confirm('Apagar os dados pessoais desses pedidos? Não dá para desfazer.') && fazer('anonimizar', { todos: true })))];
}

/* ----------------------------------------------------------------- base */
const TELAS = { producao: telaProducao, pedidos: telaPedidos, vitrine: telaVitrine, papelarias: telaPapelarias, precos: telaPrecos, cupons: telaCupons, ajustes: telaAjustes };
function desenhar() {
  if (!TELAS[aba]) aba = 'pedidos'; const fila = D.pedidos.filter(naFila).length;
  $('#abas').replaceChildren(...ABAS.map(([k, t]) => h('button', { type: 'button', classe: k === aba && 'on', onclick: () => { location.hash = k; } }, t, k === 'producao' && h('span', { classe: `pill ${fila ? '' : 'zero'}` }, fila))));
  $('#tela').replaceChildren(h('p', { id: 'andamento', classe: 'pl-andamento', role: 'status', hidden: !andamento }, andamento), ...TELAS[aba]().flat(9).filter(Boolean)); document.title = `${fila ? `(${fila}) ` : ''}Pedidos e loja | Painel Maker Mineiro`;
}
addEventListener('hashchange', () => { aba = location.hash.slice(1); desenhar(); scrollTo(0, 0); });
async function vigiar() {
  if (gerando) return; const antes = new Set(D.pedidos.filter((p) => p.pago).map((p) => p.id));
  try { const j = await pedir('painel'), novos = j.pedidos.filter((p) => p.pago && !antes.has(p.id)); if (JSON.stringify(j.pedidos) === JSON.stringify(D.pedidos)) return; D = j;
    if (['producao', 'pedidos'].includes(aba) && !$('#tela').contains(document.activeElement)) desenhar();
    if (novos.length) { recado(`${novos.map((p) => p.codigo).join(', ')}: pagamento confirmado.`); if ('Notification' in window && Notification.permission === 'granted') new Notification('Pedido liberado para produção', { body: novos.map((p) => p.codigo).join(', ') }); }
    gerarPendentes(); } catch { /* tenta de novo no próximo minuto */ }
}
try {
  const s = await (await fetch('../api/api.php?action=session', { cache: 'no-store' })).json(); csrf = s.csrf || '';
  if (!csrf) location.href = 'index.html'; else { D = await pedir('painel'); desenhar(); gerarPendentes(); setInterval(vigiar, 60000); }
} catch (e) { $('#tela').replaceChildren(h('div', { classe: 'pl-aviso' }, h('h1', {}, 'O painel da loja não abriu'), h('p', {}, e.message))); }
