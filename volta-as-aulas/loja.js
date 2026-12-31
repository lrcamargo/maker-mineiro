/* ============================================================================
   MAKER MINEIRO — loja de personalizados
   ========================================================================== */
import { PRODUTOS, produto } from '../geradores/produtos/indice.js';
import { FONTES, normalizarNome } from '../geradores/motor/texto.js';
import { LISTA_DESENHOS } from '../geradores/motor/desenhos.js';
import { gerar, canal } from '../geradores/motor/cliente.js';
import { Visualizador, fotografar } from '../geradores/motor/visualizador.js';
import MINI from './miniaturas.js';
import { COMBINACOES, PAPEL, MATERIAL } from './dados.js';
import { $, h, reais, num, clone, uid, recado, figura, fundo, cor1 } from './util.js';
import { loja, api, salvarCarrinho, paraServidor, lembrarParceiro } from './estado.js';
import { telaFinalizar, telaPedido, telaPrivacidade, meusPedidos } from './compra.js';

const app = $('#app');
const foto = (id) => new URL(`fotos/${id}.webp`, import.meta.url).href;
/** Página geral (/loja/), com todos os produtos; sem isto, é a da campanha de volta às aulas. */
const GERAL = document.body.dataset.loja === 'geral';
const fotoSite = (u) => (!u ? foto('capa') : /^(https?:|data:|\/)/.test(u) ? u : '../' + u);

const hex = (nome, mat) => { for (const l of [loja.cat.materiais[mat] || [], ...Object.values(loja.cat.materiais)]) { const c = l.find((x) => x.nome === nome); if (c) return c.hex; } return '#C9BFA9'; };
const coresDe = (mat) => loja.cat.materiais[mat] || [];
const ativos = () => PRODUTOS.filter((p) => !loja.cat.desligados.includes(p.id) && p.materiais.some((m) => coresDe(m).length));

const luz = (c) => { const v = parseInt(cor1(c).slice(1), 16); return (0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255)) / 255; };
/** Sem combinação pronta no estoque: nome e desenho na cor que mais se destaca da peça. */
function porContraste(mat, base) {
  const l = coresDe(mat), longe = (ref) => [...l].sort((a, b) => Math.abs(luz(b.hex) - luz(ref)) - Math.abs(luz(a.hex) - luz(ref))), nome = longe(hex(base, mat))[0].nome;
  return [base, nome, nome, longe(hex(nome, mat)).find((c) => c.nome !== base && c.nome !== nome)?.nome || base];
}
/** Troca por cores que existem no estoque do material escolhido. */
function ajustarCores(cfg) {
  const l = coresDe(cfg.material).map((c) => c.nome); if (!l.length) return cfg;
  const tem = (c) => l.includes(c);
  if (!Object.values(cfg.cores).every(tem)) {
    const pronta = COMBINACOES.find((c) => c.every(tem) && c[0] === cfg.cores.base) || COMBINACOES.find((c) => c.every(tem));
    const [b, n, d, o] = pronta || porContraste(cfg.material, tem(cfg.cores.base) ? cfg.cores.base : l[0]);
    cfg.cores = { base: b, nome: n, desenho: d, borda: o };
  }
  return cfg;
}
function padraoDe(p) {
  const c = { ...clone(p.padrao), exemplo: true }; for (const q of p.parametros) c[q.id] = q.padrao;
  if (p.nfc && loja.cat.nfc) { c.nfcDiametro = loja.cat.nfc.diametro; c.nfcEspessura = loja.cat.nfc.espessura; }
  const varias = p.materiais.find((m) => coresDe(m).length > 1); if (coresDe(c.material).length < 2 && varias) c.material = varias;
  if (!p.materiais.includes(c.material) || !coresDe(c.material).length) c.material = p.materiais.find((m) => coresDe(m).length) || p.materiais[0];
  return ajustarCores(c);
}
const papeis = (p, c) => ['base', 'nome', ...(c.desenho !== 'nenhum' ? ['desenho', ...(c.modoDesenho === 'duas' && !p?.unicaCorDesenho ? ['borda'] : [])] : [])];
const corDe = (cfg) => (papel) => hex(cfg.cores[papel], cfg.material);
const resumo = (p, c) => [c.formato && p.formatos?.find((f) => f.id === c.formato)?.nome, c.material, [...new Set(papeis(p, c).map((x) => c.cores[x]))].join(', '), c.desenho !== 'nenhum' ? LISTA_DESENHOS.find((d) => d.id === c.desenho)?.nome : 'sem desenho'].filter(Boolean).join(' · ');
const enxuto = (m) => ({ gramas: m.gramas, trocasPorPlaca: m.trocasPorPlaca, dimensoes: m.dimensoes });

/** O nome da prévia é só exemplo: ninguém compra sem escrever o seu. */
function faltaNome(cfg) {
  if (!cfg.exemplo) return false;
  recado('Escreva o nome que vai na peça.'); const c = document.getElementById('c-nome'); c?.scrollIntoView({ block: 'center' }); c?.focus({ preventScroll: true }); return true;
}

/* ------------------------------------------------------------ controles --- */
function opcoes(titulo, lista, atual, mudar, classe = '') {
  const id = 'o' + uid();
  return h('fieldset', { classe: 'lj-campo ' + classe }, h('legend', {}, titulo), h('div', { classe: 'lj-opcoes' }, lista.map((o) =>
    h('label', { classe: 'lj-op' + (o.id === atual ? ' on' : ''), title: o.dica || null }, h('input', { type: 'radio', name: id, checked: o.id === atual, onchange: () => mudar(o.id) }), h('span', { estilo: o.fonte ? { fontFamily: o.fonte } : null }, o.conteudo || o.nome)))));
}
function contatoNfc(cfg, i) {
  const c = () => { cfg.nfcContatos ||= []; for (let j = 0; j <= i; j++) cfg.nfcContatos[j] ||= { nome: '', telefone: '' }; return cfg.nfcContatos[i]; }, v = cfg.nfcContatos?.[i] || {}, qual = i ? 'outro responsável' : 'responsável';
  return h('div', { classe: 'lj-dupla' }, h('input', { id: `c-nfc-nome-${i}`, type: 'text', value: v.nome || '', maxlength: 20, autocomplete: 'off', 'aria-label': `Nome do ${qual}`, placeholder: i ? 'Outro responsável' : 'Nome do responsável', oninput: (e) => { c().nome = e.target.value; } }),
    h('input', { id: `c-nfc-tel-${i}`, type: 'tel', inputmode: 'tel', value: v.telefone || '', maxlength: 16, autocomplete: 'off', 'aria-label': `Telefone do ${qual}`, placeholder: '(35) 99999-9999', oninput: (e) => { c().telefone = e.target.value.replace(/[^\d()+\- ]/g, ''); } }));
}
function faltaTelefone(cfg) {
  const i = (cfg.nfcContatos || []).findIndex((c) => { const n = c.telefone.replace(/\D/g, '').length; return (c.nome.trim() || n) && (n < 10 || n > 13); });
  if (i < 0) return false; recado('Confira o telefone do NFC, com DDD.'); document.getElementById(`c-nfc-tel-${i}`)?.focus(); return true;
}
function controles(p, cfg, mudar, { extras = true } = {}) {
  // p nulo = controles comuns do kit
  const raiz = h('div', { classe: 'lj-controles' }), modelo = cfg.exemplo ? cfg.nome : p?.padrao.nome || 'Helena';
  const troca = (parte) => { Object.assign(cfg, parte); mudar(cfg); desenhar(); };
  function desenhar() {
    const foco = document.activeElement?.dataset?.foco, mats = (p ? p.materiais : ['PETG', 'PLA']).filter((m) => coresDe(m).length);
    const max = p ? p.maxNome : 14, cores = coresDe(cfg.material);
    const partes = [
      h('div', { classe: 'lj-campo' }, h('label', { for: 'c-nome' }, 'Nome'),
        h('input', { id: 'c-nome', type: 'text', value: cfg.exemplo ? '' : cfg.nome, placeholder: `Exemplo: ${cfg.nome}`, maxlength: max, autocomplete: 'off', 'data-foco': 'nome', oninput: (e) => { const v = normalizarNome(e.target.value, max).trim(); cfg.exemplo = !v; cfg.nome = v || modelo; mudar(cfg); } }),
        h('small', {}, `Até ${max} letras. Use só o primeiro nome ou apelido.`)),
      p?.turma && extras && h('div', { classe: 'lj-campo' }, h('label', { for: 'c-turma' }, 'Turma ou segunda linha (opcional)'),
        h('input', { id: 'c-turma', type: 'text', value: cfg.turma || '', maxlength: 16, autocomplete: 'off', 'data-foco': 'turma', oninput: (e) => { cfg.turma = normalizarNome(e.target.value, 16); mudar(cfg); } })),
      p?.nfc && h('fieldset', { classe: 'lj-campo lj-nfc' }, h('legend', {}, 'Contatos no NFC (opcional)'), [0, 1].map((i) => contatoNfc(cfg, i)),
        h('small', {}, 'Quem encostar o celular vê esses contatos. Só um telefone, sem nome, abre direto a ligação. Com nome ou dois telefones, abre uma página com os botões de ligar e WhatsApp, que precisa de internet. Em branco, a etiqueta vai sem gravação.')),
      p?.formatos && opcoes('Formato', p.formatos, cfg.formato, (v) => troca({ formato: v })),
      opcoes('Letra', FONTES.map((f) => ({ ...f, fonte: `"mm-${f.id}"`, conteudo: cfg.nome.trim().slice(0, 9) || f.nome, dica: f.nome })), cfg.fonte, (v) => troca({ fonte: v }), 'lj-letras'),
      h('fieldset', { classe: 'lj-campo' }, h('legend', {}, 'Desenho'), h('div', { classe: 'lj-desenhos' }, LISTA_DESENHOS.filter((d) => !p?.desenhos || p.desenhos.includes(d.id)).map((d) =>
        h('button', { type: 'button', classe: d.id === cfg.desenho ? 'on' : '', 'aria-pressed': String(d.id === cfg.desenho), 'aria-label': d.nome, title: d.nome, onclick: () => troca({ desenho: d.id }) }, d.id === 'nenhum' ? 'Sem' : figura(MINI[d.id], '#FFFDF8', '#354839')))),
        h('small', {}, LISTA_DESENHOS.find((d) => d.id === cfg.desenho)?.nome)),
      cfg.desenho !== 'nenhum' && !p?.unicaCorDesenho && opcoes('Cores do desenho', [{ id: 'duas', nome: 'Preenchimento e borda' }, { id: 'uma', nome: 'Uma cor só' }], cfg.modoDesenho, (v) => troca({ modoDesenho: v })),
      mats.length > 1 && opcoes('Material', mats.map((m) => ({ id: m, nome: m })), cfg.material, (v) => troca(ajustarCores({ ...clone(cfg), material: v }))),
      h('p', { classe: 'lj-nota' }, `${cfg.material}: ${MATERIAL[cfg.material]}`),
      combinacoes(cores),
      h('div', { classe: 'lj-cores' }, papeis(p, cfg).map((papel) => h('fieldset', { classe: 'lj-campo' }, h('legend', {}, `${PAPEL[papel]}: `, h('b', {}, cfg.cores[papel])),
        h('div', { classe: 'lj-amostras' }, cores.map((c) => h('button', { type: 'button', classe: c.nome === cfg.cores[papel] ? 'on' : '', 'aria-label': `${PAPEL[papel]}: ${c.nome}`, 'aria-pressed': String(c.nome === cfg.cores[papel]), title: c.nome, estilo: { '--cor': fundo(c.hex) }, onclick: () => troca({ cores: { ...cfg.cores, [papel]: c.nome } }) })))))),
      p && extras && p.parametros.filter((q) => !q.soFormato || q.soFormato === cfg.formato).map((q) => {
        const s = h('output', {}, `${num(cfg[q.id], 1)} ${q.unidade}`);
        return h('div', { classe: 'lj-campo' }, h('label', { for: 'c-' + q.id }, q.rotulo, ' ', s), h('input', { id: 'c-' + q.id, type: 'range', min: q.min, max: q.max, step: q.passo, value: String(cfg[q.id]), 'data-foco': q.id, oninput: (e) => { cfg[q.id] = +e.target.value; s.textContent = `${num(cfg[q.id], 1)} ${q.unidade}`; mudar(cfg); } }), q.ajuda && h('small', {}, q.ajuda));
      }),
    ];
    raiz.replaceChildren(...partes.flat().filter(Boolean));
    if (foco) $(`[data-foco="${foco}"]`, raiz)?.focus({ preventScroll: true });
  }
  function combinacoes(cores) {
    const tem = (n) => cores.some((c) => c.nome === n), l = COMBINACOES.filter((c) => c.every(tem)); if (!l.length) return null;
    return h('fieldset', { classe: 'lj-campo' }, h('legend', {}, 'Combinações prontas'), h('div', { classe: 'lj-combos' }, l.map((c) => {
      const on = c[0] === cfg.cores.base && c[1] === cfg.cores.nome && c[2] === cfg.cores.desenho && c[3] === cfg.cores.borda;
      return h('button', { type: 'button', classe: on ? 'on' : '', 'aria-label': `Peça ${c[0]}, nome ${c[1]}, desenho ${c[2]}, borda ${c[3]}`, onclick: () => troca({ cores: { base: c[0], nome: c[1], desenho: c[2], borda: c[3] } }) }, h('i', { estilo: { background: fundo(hex(c[0], cfg.material)) } }, h('i', { estilo: { background: fundo(hex(c[1], cfg.material)) } }), h('i', { estilo: { background: cor1(hex(c[2], cfg.material)), borderColor: cor1(hex(c[3], cfg.material)) } })));
    })));
  }
  desenhar(); raiz.redesenhar = desenhar; return raiz;
}
const listaAvisos = (av) => av.map((a) => h('p', { classe: 'lj-aviso ' + a.nivel }, a.texto));
function avisosDe(p, cfg, r) {
  const av = [...r.avisos], c = cfg.cores;
  if (papeis(p, cfg).some((x) => hex(c[x], cfg.material).includes('/'))) av.push({ nivel: 'atencao', texto: 'Este filamento tem duas cores. A divisão entre elas varia em cada peça impressa.' });
  if (c.nome === c.base) av.push({ nivel: 'atencao', texto: 'O nome está na cor da peça. Ele vai aparecer só pelo relevo.' });
  if (cfg.desenho !== 'nenhum' && (cfg.modoDesenho === 'duas' && !p.unicaCorDesenho ? c.desenho === c.borda : c.desenho === c.base)) av.push({ nivel: 'atencao', texto: 'O desenho está todo em uma cor. Os detalhes vão aparecer só pelo relevo.' });
  return av;
}

/* -------------------------------------------------------- personalizador --- */
let fecharTela = () => {};
/** ed: { cfg, qtd, titulo, botao, salvar(cfg, resultado, qtd), voltar, semPreco } */
function telaPersonalizar(p, ed) {
  const cfg = ed.cfg; let res = null, barrado = true, tPreco = 0, vez = 0, qtd = ed.qtd || 1;
  const canvas = h('canvas', { 'aria-label': 'Prévia 3D da peça', role: 'img' }), estado = h('p', { classe: 'lj-estado', role: 'status' }, 'Preparando a prévia 3D…'), medidas = h('p', { classe: 'lj-medidas' });
  const avisos = h('div', { classe: 'lj-avisos', 'aria-live': 'polite' }), preco = h('strong', { classe: 'lj-preco' }, '…'), detalhe = h('small', {});
  const botao = h('button', { classe: 'btn btn-primary', type: 'button', disabled: true, onclick: () => faltaNome(cfg) || faltaTelefone(cfg) || ed.salvar(clone(cfg), res, qtd, fotografar(res.malhas, corDe(cfg), 240, 240)) }, ed.botao);
  const qt = h('output', {}, String(qtd)), mudaQtd = (d) => { qtd = Math.min(99, Math.max(1, qtd + d)); qt.textContent = qtd; precificar(); };
  const palco = h('div', { classe: 'lj-palco' }, canvas, estado,
    h('div', { classe: 'lj-lentes' }, h('button', { type: 'button', 'aria-label': 'Aproximar', onclick: () => vis?.aproximar(0.82) }, '+'), h('button', { type: 'button', 'aria-label': 'Afastar', onclick: () => vis?.aproximar(1.22) }, '−'), h('button', { type: 'button', 'aria-label': 'Centralizar', onclick: () => vis?.enquadrar() }, '⟲')), medidas);
  const pedir = canal();
  const mudar = () => {
    vis?.colorir(corDe(cfg)); botao.disabled = true; barrado = true; vez++; clearTimeout(tPreco);
    pedir(p.id, clone(cfg), (r) => {
      if (!vis?.vivo) return; res = r; vis.mostrar(r.malhas, corDe(cfg)); estado.hidden = true;
      const m = r.metricas; medidas.textContent = `${m.dimensoes.map((x) => num(x)).join(' × ')} mm · cerca de ${num(m.gramas)} g (estimativa)`;
      const av = avisosDe(p, cfg, r); avisos.replaceChildren(...listaAvisos(av)); barrado = av.some((a) => a.nivel === 'erro'); botao.disabled = barrado; precificar();
    }, (e) => { estado.hidden = false; estado.textContent = 'Não consegui montar esta combinação. Mude o nome ou o tamanho.'; console.error(e); });
  };
  function precificar() {
    if (ed.semPreco || !res) return; clearTimeout(tPreco); const eu = ++vez; botao.disabled = true; // só libera com o preço novo na tela
    tPreco = setTimeout(async () => {
      try { const r = await api('orcar', { itens: [{ produto: p.id, cfg: { ...cfg, nfcContatos: undefined }, metricas: enxuto(res.metricas), qtd }] }); if (eu !== vez) return; botao.disabled = barrado; preco.textContent = reais(r.subtotal); detalhe.textContent = qtd > 1 ? `${reais(r.linhas[0].unitario)} cada` : `${r.linhas[0].cores} ${r.linhas[0].cores > 1 ? 'cores' : 'cor'}`; if (loja.cat.comArgola?.includes(p.id)) detalhe.textContent += ', com argola'; }
      catch (e) { if (eu === vez) { preco.textContent = '—'; detalhe.textContent = e.message; botao.disabled = true; } }
    }, 180);
  }
  let vis = null;
  app.replaceChildren(h('div', { classe: 'lj-perso container' },
    h('div', { classe: 'lj-lado' }, h('a', { classe: 'lj-voltar', href: ed.voltar }, 'Voltar'), palco),
    h('div', { classe: 'lj-form' }, h('h1', {}, ed.titulo || p.nome), h('p', { classe: 'lj-resumo' }, p.resumo), controles(p, cfg, mudar), avisos),
    h('div', { classe: 'lj-barra' }, !ed.semPreco && h('div', {}, preco, detalhe),
      !ed.semPreco && h('div', { classe: 'lj-qtd', role: 'group', 'aria-label': 'Quantidade' }, h('button', { type: 'button', 'aria-label': 'Menos um', onclick: () => mudaQtd(-1) }, '−'), qt, h('button', { type: 'button', 'aria-label': 'Mais um', onclick: () => mudaQtd(1) }, '+')), botao)));
  try { vis = new Visualizador(canvas); } catch (e) { estado.textContent = 'Este navegador não abre a prévia 3D. Tente em outro navegador ou fale com a gente pelo WhatsApp.'; return; }
  fecharTela = () => vis.fechar(); mudar();
  if (navigator.webdriver) window.__vis = vis;
}

/* --------------------------------------------------------------- vitrine --- */
const cartao = (p) => h('article', { classe: 'lj-cartao' }, h('a', { href: '#p-' + p.id, classe: 'lj-foto' }, h('img', { src: foto(p.id), alt: `${p.nome}, prévia 3D`, loading: 'lazy', width: 480, height: 480 })),
  h('h3', {}, p.nome), h('p', {}, p.resumo), h('p', { classe: 'lj-apartir' }, 'a partir de ', h('b', {}, reais(loja.cat.aPartir[p.id]))), h('a', { classe: 'btn btn-primary', href: '#p-' + p.id }, 'Personalizar e comprar'));
const cartaoKit = (k) => h('article', { classe: 'lj-kit' }, h('div', { classe: 'lj-kit-fotos' }, k.pecas.map((id) => h('img', { src: foto(id), alt: '', loading: 'lazy' }))), h('h3', {}, k.nome), h('p', {}, k.frase), h('ul', {}, k.pecas.map((id) => h('li', {}, produto(id).curto))),
  h('p', { classe: 'lj-apartir' }, 'a partir de ', h('b', {}, reais(k.aPartir)), h('s', {}, reais(k.avulso))), h('a', { classe: 'btn btn-primary', href: '#kit-' + k.id }, 'Montar este kit'));
const cartaoSite = (p) => { const u = '../?produto=' + encodeURIComponent(p.id); return h('article', { classe: 'lj-cartao' }, h('a', { href: u, classe: 'lj-foto' }, h('img', { src: fotoSite(p.imagem), alt: p.nome, loading: 'lazy', width: 480, height: 480 })),
  h('h3', {}, p.nome), h('p', {}, p.descricao), h('p', { classe: 'lj-apartir' }, p.soOrcamento || !p.aPartir ? 'sob orçamento' : [p.variaPreco && 'a partir de ', h('b', {}, reais(p.aPartir))]), h('a', { classe: 'btn btn-primary', href: u }, p.soOrcamento ? 'Ver o produto' : 'Escolher e comprar')); };
const cartaoMedida = () => h('article', { classe: 'lj-cartao' }, h('a', { href: '#sob-medida', classe: 'lj-foto lj-foto-padrao' }, h('img', { src: '../images/padrao-camadas.png', alt: '', loading: 'lazy', width: 480, height: 480 })),
  h('h3', {}, 'Peça sob medida'), h('p', {}, 'Você manda o arquivo 3D ou conta o que precisa, e a gente faz a modelagem e imprime.'), h('p', { classe: 'lj-apartir' }, 'sob orçamento'), h('a', { classe: 'btn btn-primary', href: '#sob-medida' }, 'Contar sua ideia'));
/** Pedido de orçamento: monta a mensagem e abre o WhatsApp. O arquivo e as fotos vão anexados lá. */
function telaSobMedida() {
  const zap = loja.cat.whatsapp || '', temZap = zap.length >= 10 && zap !== '5511999999999', erro = h('div', { role: 'alert' }), dicaArquivo = h('p', { classe: 'lj-nota' });
  const campo = (id, rotulo, at = {}, dica) => h('div', { classe: 'lj-campo' }, h('label', { for: 'sm-' + id }, rotulo), h(at.rows ? 'textarea' : 'input', { id: 'sm-' + id, name: id, ...(at.rows ? {} : { type: 'text' }), ...at }), dica && h('small', {}, dica));
  const link = campo('link', 'Link do modelo (opcional)', { type: 'url', maxlength: 300, placeholder: 'https://' }, 'Se o arquivo estiver no MakerWorld, no Drive ou em outro site. Confira se a licença permite imprimir para você.');
  const pintar = (tem) => { link.hidden = !tem; dicaArquivo.textContent = tem ? 'Depois de abrir a conversa, anexe lá o arquivo STL, OBJ ou 3MF.' : 'Depois de abrir a conversa, mande lá fotos ou um desenho com as medidas. Nem precisa ser bonito.'; };
  const opcao = (v, t, d, on) => h('label', { classe: 'lj-radio' }, h('input', { type: 'radio', name: 'tipo', value: v, checked: on, onchange: () => pintar(v === 'arquivo') }), h('span', {}, h('b', {}, t), h('small', {}, d)));
  const enviar = (e) => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)), t = (x) => (x || '').trim();
    if (t(v.descricao).length < 10) { erro.replaceChildren(...listaAvisos([{ nivel: 'erro', texto: 'Conte em uma ou duas frases o que é a peça e para que ela serve.' }])); return $('#sm-descricao').focus(); }
    erro.replaceChildren(); const arq = v.tipo === 'arquivo';
    const msg = ['Olá! Quero um orçamento de peça sob medida.', arq ? 'Já tenho o arquivo 3D e vou mandar aqui.' : 'Preciso da modelagem da peça.', `O que é: ${t(v.descricao)}`, t(v.medidas) && `Medidas: ${t(v.medidas)}`, t(v.material) && `Cor e material: ${t(v.material)}`, `Quantidade: ${v.qtd || 1}`, arq && t(v.link) && `Link: ${t(v.link)}`].filter(Boolean).join('\n');
    const u = `https://wa.me/${zap}?text=${encodeURIComponent(msg)}`; if (!open(u, '_blank')) location.href = u;
  };
  app.replaceChildren(h('section', { classe: 'container lj-secao lj-medida' }, h('h1', {}, 'Peça sob medida'), h('p', { classe: 'lj-resumo' }, 'Uma peça que só você precisa: um suporte, uma cantoneira, uma reposição que não se acha mais. Conte aqui, e a gente responde pelo WhatsApp com o valor e o prazo.'),
    temZap ? h('form', { classe: 'lj-form', novalidate: true, onsubmit: enviar }, h('fieldset', { classe: 'lj-campo' }, h('legend', {}, 'Como você quer começar?'), opcao('arquivo', 'Já tenho o arquivo 3D', 'A gente confere, indica o material e imprime.', true), opcao('modelagem', 'Preciso da modelagem', 'A gente desenha a peça a partir das suas medidas. A modelagem entra no orçamento.')),
      campo('descricao', 'O que é a peça e para que serve', { rows: 4, maxlength: 800, required: true }), campo('medidas', 'Medidas aproximadas (opcional)', { maxlength: 120, placeholder: 'Ex.: 10 × 4 × 2 cm' }), campo('material', 'Cor e material (opcional)', { maxlength: 120, placeholder: 'Ex.: PETG branco, vai ficar perto do fogão' }), campo('qtd', 'Quantidade', { type: 'number', min: 1, max: 999, value: '1' }), link, erro, h('button', { type: 'submit', classe: 'btn btn-primary' }, 'Pedir orçamento pelo WhatsApp'), dicaArquivo)
      : h('p', {}, 'O WhatsApp da loja está fora do ar no momento. ', h('a', { classe: 'lj-link', href: '../index.html#contato' }, 'Veja outros contatos'), '.')));
  pintar(true);
}
/** Página de uma campanha: os itens que a oficina marcou no painel. */
function telaCampanha(id) {
  const c = loja.cat.campanhas.find((x) => x.id === id); if (!c) return false;
  const l = ativos(), pecas = c.itens.map((i) => l.find((p) => p.id === i)).filter(Boolean), kits = c.itens.map((i) => loja.cat.kits.find((k) => 'kit:' + k.id === i)).filter((k) => k && k.pecas.every((x) => l.some((p) => p.id === x))), site = c.itens.map((i) => loja.cat.catalogo.find((p) => 'cat:' + p.id === i)).filter(Boolean);
  app.replaceChildren(h('section', { classe: 'container lj-secao' }, h('h1', {}, c.titulo), h('p', { classe: 'lj-resumo' }, c.texto), h('div', { classe: 'lj-grade' }, pecas.map(cartao), site.map(cartaoSite)), kits.length > 0 && [h('h2', { classe: 'lj-sub' }, 'Kits'), h('div', { classe: 'lj-kits-grade' }, kits.map(cartaoKit))], h('p', { classe: 'lj-nota' }, h('a', { classe: 'lj-link', href: '#produtos' }, 'Ver todos os produtos'))));
  return true;
}
function telaInicio(ancora) {
  const l = ativos(), tem = (k) => k.pecas.every((id) => l.some((p) => p.id === id)), c = loja.cat, meus = meusPedidos(), medida = !c.desligados.includes('sob-medida');
  app.replaceChildren(...[
    meus && h('div', { classe: 'container' }, meus),
    GERAL ? h('section', { classe: 'container lj-secao lj-abre' }, h('h1', {}, 'Produtos da oficina'), h('p', { classe: 'lj-resumo' }, 'Personalize com nome, desenho e cores, ou escolha uma peça pronta. Tudo vai para o mesmo carrinho.')) : h('section', { classe: 'lj-topo' }, h('div', { classe: 'container' }, h('div', {}, h('h1', {}, 'O nome de quem você ama, em cada item da mochila'), h('p', {}, 'Escolha o nome, o desenho e as cores. A prévia em 3D é a mesma peça que vai para a impressora, aqui em Pouso Alegre.'), h('p', { classe: 'lj-acoes' }, h('a', { classe: 'btn btn-primary', href: '#p-mochilinha' }, 'Personalizar a mochilinha'), h('a', { classe: 'btn btn-ghost', href: '#kits' }, 'Ver os kits'))),
      h('img', { src: foto('capa'), alt: 'Mochilinhas, chaveiro e identificadores em prévia 3D', width: 1080, height: 1000 }))),
    h('section', { classe: 'container lj-secao', id: 'produtos' }, h('h2', {}, GERAL ? 'Com o seu nome' : 'Escolha uma peça'), h('div', { classe: 'lj-grade' }, l.map(cartao))),
    GERAL && (c.catalogo.length > 0 || medida) && h('section', { classe: 'container lj-secao', id: 'pecas' }, h('h2', {}, 'Outras peças'), h('div', { classe: 'lj-grade' }, c.catalogo.map(cartaoSite), medida && cartaoMedida())),
    h('section', { classe: 'lj-kits', id: 'kits' }, h('div', { classe: 'container' }, h('h2', {}, 'Ou leve um kit com desconto'), h('p', {}, 'Um nome, um tema e as mesmas cores em tudo. Se quiser, mude peça por peça.'),
      h('div', { classe: 'lj-kits-grade' }, c.kits.filter(tem).map(cartaoKit)),
      h('div', { classe: 'lj-monte' }, h('div', {}, h('h3', {}, 'Monte seu kit'), h('p', {}, `Escolha as peças e as quantidades. ${c.monte.map((m) => `${m.pecas} peças ou mais: ${num(m.desconto)}% de desconto`).join('. ')}.`)), h('a', { classe: 'btn btn-ghost', href: '#kit-monte' }, 'Escolher as peças')))),
    h('section', { classe: 'container lj-secao lj-como' }, h('h2', {}, 'Como funciona'), h('ol', {}, h('li', {}, h('b', {}, 'Personalize'), 'Gire a peça, troque cores e veja o preço na hora.'), h('li', {}, h('b', {}, 'Pague'), 'O pedido entra na fila de impressão depois da confirmação.'), h('li', {}, h('b', {}, 'Receba'), `Retire grátis em Pouso Alegre${c.entrega?.local ? ', receba na cidade conforme o local' : ''}${c.entrega?.nacional ? `${c.entrega.local ? ' ou' : ', ou'} receba em todo o Brasil, com frete` : ''}.`)),
      h('p', { classe: 'lj-nota' }, 'As peças são acessórios de identificação, não brinquedos, e têm partes pequenas. Não use em contato com alimentos nem deixe com crianças menores de 3 anos.'))].filter(Boolean));
  if (ancora) requestAnimationFrame(() => document.getElementById(ancora)?.scrollIntoView());
}

/* ------------------------------------------------------------------ kits --- */
let kit = null;
function novoKit(id, pecas, comum) {
  const PET = pecas.some((x) => produto(x).materiais.length === 1);
  comum = comum || ajustarCores({ nome: 'Helena', exemplo: true, fonte: 'fredoka', desenho: 'capivara', modoDesenho: 'duas', material: (PET && coresDe('PETG').length > 1) || !coresDe('PLA').length ? 'PETG' : 'PLA', cores: { base: 'Rosa', nome: 'Branco', desenho: 'Branco', borda: 'Azul' } });
  return { id, comum, qtd: 1, pecas: pecas.map((x) => ({ produto: x, cfg: padraoDe(produto(x)), solta: false })) };
}
function aplicarComum(pc, c) {
  const p = produto(pc.produto), mat = p.materiais.includes(c.material) ? c.material : p.materiais[0];
  Object.assign(pc.cfg, { nome: normalizarNome(c.nome, p.maxNome), exemplo: !!c.exemplo, fonte: c.fonte, material: mat, cores: clone(c.cores), modoDesenho: c.modoDesenho, desenho: !p.desenhos || p.desenhos.includes(c.desenho) ? c.desenho : 'nenhum' });
  ajustarCores(pc.cfg);
}
function telaKit(id) {
  const def = loja.cat.kits.find((k) => k.id === id), monte = id === 'monte';
  if (!def && !monte) return telaInicio();
  if (!kit || kit.id !== id) { kit = novoKit(id, def ? def.pecas : ['mochilinha', 'tag-lancheira', 'chaveiro']); }
  const eu = kit; let vivo = true, rodada = 0, t = 0; fecharTela = () => { vivo = false; };
  const lista = h('div', { classe: 'lj-pecas' }), preco = h('strong', { classe: 'lj-preco' }, '…'), detalhe = h('small', {}), avisos = h('div', { classe: 'lj-avisos', 'aria-live': 'polite' });
  const item = () => (monte ? { itens: eu.pecas.map((x) => ({ produto: x.produto, cfg: x.cfg, metricas: enxuto(x.res.metricas), qtd: x.qtd || 1 })) } : { itens: [{ kit: id, qtd: eu.qtd, pecas: eu.pecas.map((x) => ({ produto: x.produto, cfg: x.cfg, metricas: enxuto(x.res.metricas) })) }] });
  const botao = h('button', { classe: 'btn btn-primary', type: 'button', disabled: true, onclick: () => {
    if (eu.pecas.some((x) => faltaNome(x.cfg))) return;
    const l = eu.pecas.map((x) => ({ produto: x.produto, cfg: clone(x.cfg), metricas: enxuto(x.res.metricas), img: x.img }));
    if (monte) l.forEach((x, i) => loja.carrinho.push({ uid: uid(), qtd: eu.pecas[i].qtd || 1, ...x })); else loja.carrinho.push({ uid: uid(), kit: id, qtd: 1, pecas: l });
    kit = null; salvarCarrinho(); location.hash = 'carrinho';
  } }, 'Pôr no carrinho');
  async function atualizar() {
    const r = ++rodada; botao.disabled = true; avisos.replaceChildren();
    if (!eu.pecas.length) { preco.textContent = '—'; detalhe.textContent = 'Escolha pelo menos uma peça'; return; }
    const av = [];
    for (const x of eu.pecas) {
      const p = produto(x.produto), chave = JSON.stringify(x.cfg);
      if (x.chave !== chave) {
        x.fig?.classList.add('mudando');
        try { x.res = await gerar(x.produto, clone(x.cfg)); } catch (e) { console.error(e); if (vivo && r === rodada) avisos.replaceChildren(...listaAvisos([{ nivel: 'erro', texto: `${p.curto}: não consegui montar com esse nome.` }])); return; }
        if (!vivo || r !== rodada) return;
        x.img = fotografar(x.res.malhas, corDe(x.cfg), 300, 300); x.res.malhas = null; x.chave = chave; if (x.fig) { x.fig.src = x.img; x.fig.classList.remove('mudando'); }
      }
      avisosDe(p, x.cfg, x.res).forEach((a) => av.push({ ...a, texto: `${p.curto}: ${a.texto}` }));
    }
    avisos.replaceChildren(...listaAvisos(av));
    try {
      const o = await api('orcar', item()); if (!vivo || r !== rodada) return; preco.textContent = reais(o.total);
      detalhe.textContent = o.desconto > 0 ? `você economiza ${reais(o.desconto)}` : `${eu.pecas.length} ${eu.pecas.length > 1 ? 'peças' : 'peça'}`; botao.disabled = av.some((a) => a.nivel === 'erro');
    } catch (e) { preco.textContent = '—'; detalhe.textContent = e.message; }
  }
  const agendar = () => { clearTimeout(t); botao.disabled = true; t = setTimeout(atualizar, 220); };
  function desenharPecas() {
    lista.replaceChildren(...eu.pecas.map((x, i) => {
      const p = produto(x.produto); x.fig = h('img', { src: x.img || foto(p.id), alt: p.nome, width: 300, height: 300, classe: x.img ? '' : 'mudando' });
      return h('article', {}, x.fig, h('h3', {}, p.curto), h('p', {}, x.solta ? 'Personalizada à parte' : 'Segue o kit'), h('a', { classe: 'lj-link', href: `#peca-${i}` }, 'Mudar só esta'),
        x.solta && h('button', { type: 'button', classe: 'lj-link', onclick: () => { x.solta = false; aplicarComum(x, eu.comum); desenharPecas(); agendar(); } }, 'Voltar ao padrão do kit'),
        monte && h('div', { classe: 'lj-qtd', role: 'group', 'aria-label': 'Quantidade' }, h('button', { type: 'button', 'aria-label': 'Menos um', onclick: () => { x.qtd = (x.qtd || 1) - 1; if (x.qtd < 1) eu.pecas.splice(i, 1); desenharPecas(); agendar(); } }, '−'), h('output', {}, String(x.qtd || 1)), h('button', { type: 'button', 'aria-label': 'Mais um', onclick: () => { x.qtd = Math.min(99, (x.qtd || 1) + 1); desenharPecas(); agendar(); } }, '+')));
    }));
  }
  const comum = controles(null, eu.comum, (c) => { eu.pecas.forEach((x) => { if (!x.solta) aplicarComum(x, c); }); agendar(); });
  app.replaceChildren(h('div', { classe: 'container lj-telakit' }, h('a', { classe: 'lj-voltar', href: '#kits' }, 'Voltar'), h('h1', {}, monte ? 'Monte seu kit' : def.nome), h('p', { classe: 'lj-resumo' }, monte ? 'Acrescente as peças que quiser. O nome, o tema e as cores valem para todas.' : def.frase),
    monte && h('div', { classe: 'lj-opcoes lj-add' }, ativos().map((p) => h('button', { type: 'button', classe: 'lj-op', onclick: () => { const x = { produto: p.id, cfg: padraoDe(p), solta: false, qtd: 1 }; aplicarComum(x, eu.comum); eu.pecas.push(x); desenharPecas(); agendar(); } }, '+ ' + p.curto))),
    h('div', { classe: 'lj-kitduas' }, h('div', {}, lista, avisos), h('div', { classe: 'lj-form' }, h('h2', {}, 'Vale para o kit todo'), comum)),
    h('div', { classe: 'lj-barra' }, h('div', {}, preco, detalhe), botao)));
  eu.pecas.forEach((x) => { if (!x.solta) aplicarComum(x, eu.comum); }); desenharPecas(); atualizar();
}

/* ------------------------------------------------------------- carrinho --- */
const escolherEmbalagem = (i, l, n) => { const s = h('select', { id: 'emb-' + n, onchange: () => { i.embalagem = s.value || undefined; salvarCarrinho(); telaCarrinho(); } }, h('option', { value: '' }, 'Comum, incluída'), l.map((e) => h('option', { value: e.id, selected: e.id === i.embalagem }, `${e.nome}, + ${reais(e.valor)}`))); return h('label', { for: 'emb-' + n }, i.qtd > 1 ? 'Embalagem de cada um ' : 'Embalagem ', s); };
function telaCarrinho() {
  if (!loja.carrinho.length) return app.replaceChildren(h('div', { classe: 'container lj-vazio' }, h('h1', {}, 'Seu carrinho está vazio'), h('p', {}, 'Personalize uma peça ou monte um kit para começar.'), meusPedidos(), h('a', { classe: 'btn btn-primary', href: '#produtos' }, 'Ver os produtos')));
  const total = h('strong', { classe: 'lj-preco' }, '…'), linhas = [], embs = [], desc = h('p', { classe: 'lj-desconto' }), erro = h('div', { classe: 'lj-avisos' }), ir = h('a', { classe: 'btn btn-primary', href: '#finalizar' }, 'Finalizar pedido');
  const lista = h('div', { classe: 'lj-itens' }, loja.carrinho.map((i, n) => {
    const v = h('b', {}, '…'), emb = h('div', { classe: 'lj-emb' }); linhas.push(v); embs.push(emb); const p = i.kit || i.catalogo ? null : produto(i.produto), mudar = (d) => { i.qtd = Math.min(99, i.qtd + d); if (i.qtd < 1) loja.carrinho.splice(n, 1); salvarCarrinho(); telaCarrinho(); };
    return h('article', { classe: 'lj-item' }, h('div', { classe: 'lj-item-fotos' }, (i.kit ? i.pecas : [i]).map((x) => h('img', { src: i.catalogo ? fotoSite(i.img) : x.img || foto(x.produto), alt: '' }))),
      h('div', {}, h('h3', {}, i.catalogo ? i.nome : i.kit ? loja.cat.kits.find((k) => k.id === i.kit)?.nome : p.nome), h('p', {}, i.catalogo ? i.variante || '' : i.kit ? i.pecas.map((x) => `${produto(x.produto).curto} (${x.cfg.nome})`).join(', ') : `“${i.cfg.nome}” · ${resumo(p, i.cfg)}`),
        h('p', { classe: 'lj-item-acoes' }, p && h('a', { classe: 'lj-link', href: '#editar-' + i.uid }, 'Editar'), h('button', { type: 'button', classe: 'lj-link', onclick: () => { loja.carrinho.splice(n, 1); salvarCarrinho(); telaCarrinho(); } }, 'Tirar')), emb),
      h('div', { classe: 'lj-item-fim' }, h('div', { classe: 'lj-qtd', role: 'group', 'aria-label': 'Quantidade' }, h('button', { type: 'button', 'aria-label': 'Menos um', onclick: () => mudar(-1) }, '−'), h('output', {}, String(i.qtd)), h('button', { type: 'button', 'aria-label': 'Mais um', onclick: () => mudar(1) }, '+')), v));
  }));
  app.replaceChildren(h('div', { classe: 'container lj-telacarrinho' }, h('h1', {}, 'Seu carrinho'), lista, erro, desc, h('div', { classe: 'lj-fecho' }, h('span', {}, 'Total sem entrega ', total), h('a', { classe: 'btn btn-ghost', href: '#produtos' }, 'Continuar comprando'), ir)));
  api('orcar', { itens: paraServidor() }).then((o) => { o.linhas.forEach((l, i) => { linhas[i].textContent = reais(l.total); if (l.embalagens?.length) embs[i].replaceChildren(escolherEmbalagem(loja.carrinho[i], l.embalagens, i)); }); total.textContent = reais(o.total); desc.textContent = o.desconto > 0 ? `Descontos já aplicados: ${reais(o.desconto)}` : ''; })
    .catch((e) => { if (loja.carrinho.some((i) => i.embalagem) && /embalagem/i.test(e.message)) { loja.carrinho.forEach((i) => { delete i.embalagem; }); salvarCarrinho(); recado('Uma embalagem escolhida acabou. Confira as embalagens do carrinho.'); return telaCarrinho(); }
      total.textContent = '—'; ir.classList.add('lj-off'); ir.removeAttribute('href'); erro.replaceChildren(...listaAvisos([{ nivel: 'erro', texto: e.message }])); });
}

/* ----------------------------------------------------------------- rotas --- */
function rota() {
  fecharTela(); fecharTela = () => {}; const r = location.hash.slice(1); let m;
  if (r !== 'produtos' && r !== 'kits') scrollTo(0, 0);
  if ((m = r.match(/^p-(.+)$/)) && produto(m[1]) && ativos().some((p) => p.id === m[1])) {
    const p = produto(m[1]); return telaPersonalizar(p, { cfg: padraoDe(p), botao: 'Pôr no carrinho', voltar: '#produtos', salvar: (cfg, res, qtd, img) => { loja.carrinho.push({ uid: uid(), produto: p.id, cfg, qtd, metricas: enxuto(res.metricas), img }); salvarCarrinho(); recado('Peça no carrinho.'); location.hash = 'carrinho'; } });
  }
  if ((m = r.match(/^editar-(.+)$/))) { const i = loja.carrinho.find((x) => x.uid === m[1]); if (i && !i.kit && !i.catalogo) return telaPersonalizar(produto(i.produto), { cfg: ajustarCores(clone(i.cfg)), qtd: i.qtd, botao: 'Salvar mudanças', voltar: '#carrinho', salvar: (cfg, res, qtd, img) => { Object.assign(i, { cfg, qtd, img, metricas: enxuto(res.metricas) }); salvarCarrinho(); location.hash = 'carrinho'; } }); }
  if ((m = r.match(/^kit-(.+)$/))) return telaKit(m[1]);
  if ((m = r.match(/^peca-(\d+)$/)) && kit?.pecas[+m[1]]) { const x = kit.pecas[+m[1]]; return telaPersonalizar(produto(x.produto), { cfg: clone(x.cfg), semPreco: true, botao: 'Usar no kit', voltar: '#kit-' + kit.id, salvar: (cfg) => { x.cfg = cfg; x.solta = true; location.hash = 'kit-' + kit.id; } }); }
  if ((m = r.match(/^campanha-(.+)$/)) && telaCampanha(m[1])) return;
  if (r === 'sob-medida' && !loja.cat.desligados.includes('sob-medida')) return telaSobMedida();
  if (r === 'carrinho') return telaCarrinho();
  if (r === 'finalizar') return telaFinalizar(app);
  if ((m = r.match(/^pedido-([\w-]+)$/))) return telaPedido(app, m[1]);
  if (r === 'privacidade') return telaPrivacidade(app);
  telaInicio(r === 'produtos' || r === 'kits' ? r : null);
}

async function iniciar() {
  const css = FONTES.map((f) => `@font-face{font-family:"mm-${f.id}";src:url("${new URL('../geradores/fontes/' + f.arquivo, import.meta.url)}");font-display:swap}`).join(''); document.head.append(h('style', {}, css));
  try { loja.cat = await api('catalogo'); } catch (e) {
    return app.replaceChildren(h('div', { classe: 'container lj-vazio' }, h('h1', {}, 'A loja está fora do ar'), h('p', {}, 'Tente de novo em alguns minutos ou fale com a gente pelo site principal.'), h('a', { classe: 'btn btn-primary', href: '../index.html#contato' }, 'Falar com a Maker Mineiro')));
  }
  await lembrarParceiro();
  loja.carrinho = loja.carrinho.filter((i) => (i.catalogo ? loja.cat.catalogo.some((x) => x.id === i.catalogo) : i.kit ? loja.cat.kits.some((k) => k.id === i.kit) && i.pecas.every((x) => produto(x.produto)) : produto(i.produto)));
  salvarCarrinho(); addEventListener('hashchange', rota); rota();
}
iniciar();
