/* Finalização, acompanhamento do pedido e privacidade. */
import qrcode from '../geradores/vendor/qrcode.mjs';
import { h, reais, guardar, recado } from './util.js';
import { loja, api, salvarCarrinho, paraServidor, definirParceiro } from './estado.js';

export function qr(texto, lado = 220) {
  const q = (qrcode.default || qrcode)(0, 'M'); q.addData(texto); q.make();
  const c = h('canvas', { role: 'img', 'aria-label': 'QR Code' }), n = q.getModuleCount(), e = Math.max(2, Math.floor((lado * 2) / (n + 8))); c.width = c.height = (n + 8) * e;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * e, (i + 4) * e, e, e);
  c.style.width = lado + 'px'; return c;
}
const campo = (rotulo, id, at = {}, dica) => h('div', { classe: 'lj-campo' }, h('label', { for: 'f-' + id }, rotulo), h('input', { id: 'f-' + id, name: id, type: 'text', ...at }), dica && h('small', {}, dica));

export function telaFinalizar(app) {
  if (!loja.carrinho.length) { location.hash = 'carrinho'; return; }
  if (window.MM_DEMO) return app.replaceChildren(h('div', { classe: 'container lj-vazio' }, h('h1', {}, 'Aqui termina a demonstração'), h('p', {}, 'O pedido e o pagamento funcionam na loja instalada no site, com o banco de dados. Nesta prévia nada é enviado.'), h('a', { classe: 'btn btn-primary', href: '#carrinho' }, 'Voltar ao carrinho')));
  const c = loja.cat, d = guardar.ler('mm_loja_cliente', {}), st = { entrega: 'retirada', cupom: '' };
  const total = h('div', { classe: 'lj-contas' }), erro = h('p', { classe: 'lj-aviso erro', hidden: true, role: 'alert' }), endereco = h('div', { hidden: true }), OUTRO = 'Outro bairro';
  const bairroEscolhido = () => { const s = form.elements.bairro?.value || ''; return s === OUTRO ? '' : s; };
  function pintarEndereco() {
    endereco.hidden = !['local', 'envio'].includes(st.entrega);
    if (st.entrega === 'envio') endereco.replaceChildren(campo('CEP', 'cep', { inputmode: 'numeric', autocomplete: 'postal-code', maxlength: 9, oninput: (e) => { if (e.target.value.replace(/\D/g, '').length === 8) contas(); } }), campo('Endereço completo', 'endereco', { autocomplete: 'street-address', maxlength: 200 }, 'Rua, número, complemento, bairro, cidade e estado.'));
    if (st.entrega === 'local') {
      const outro = campo('Nome do bairro', 'bairroNome', { maxlength: 60 }), l = c.entrega.bairrosGratis; outro.hidden = l.length > 0;
      endereco.replaceChildren(...[campo('Rua e número', 'endereco', { autocomplete: 'street-address', maxlength: 200 }, 'Com complemento, se houver.'), l.length > 0 && h('div', { classe: 'lj-campo' }, h('label', { for: 'f-bairro' }, 'Bairro'), h('select', { id: 'f-bairro', name: 'bairro', onchange: (e) => { outro.hidden = e.target.value !== OUTRO; contas(); } }, h('option', { value: '' }, 'Escolha o bairro'), l.map((b) => h('option', { value: b }, `${b}, grátis`)), h('option', { value: OUTRO }, OUTRO))), outro].filter(Boolean));
    }
  }
  const enviar = h('button', { classe: 'btn btn-primary', type: 'submit' }, 'Fazer o pedido');
  const falhar = (t) => { erro.textContent = t; erro.hidden = !t; if (t) erro.scrollIntoView({ block: 'center' }); };
  let vez = 0, somado = false;
  const faltaLocal = () => st.entrega === 'envio' && (form.elements.cep?.value || '').replace(/\D/g, '').length !== 8 ? 'informe o CEP' : st.entrega === 'local' && form.elements.bairro?.value === '' ? 'escolha o bairro' : '';
  async function contas() {
    const eu = ++vez; somado = false; enviar.disabled = true;
    try { const o = await api('orcar', { itens: paraServidor(), entrega: st.entrega, cupom: st.cupom, cep: form.elements.cep?.value || '', bairro: bairroEscolhido() }); if (eu !== vez) return; somado = true;
      total.replaceChildren(...[h('p', {}, 'Peças', h('b', {}, reais(o.subtotal))), o.desconto > 0 && h('p', {}, 'Descontos', h('b', {}, '− ' + reais(o.desconto))), h('p', {}, 'Entrega', h('b', {}, o.freteCombinar ? (faltaLocal() || 'a combinar') : o.frete > 0 ? reais(o.frete) : 'grátis')), h('p', { classe: 'tot' }, o.freteCombinar ? 'Total sem o frete' : 'Total', h('b', {}, reais(o.total))), o.freteCombinar && !faltaLocal() && h('p', { classe: 'lj-nota' }, 'Você envia o pedido agora, sem pagar. Definimos o frete, e o pagamento é liberado na página do pedido.')].filter(Boolean));
      if (st.cupom && !o.cupom) recado('Este cupom não vale para o pedido.'); falhar('');
    } catch (e) { if (eu !== vez) return; total.replaceChildren(); falhar(e.message); }
    enviar.disabled = false;
  }
  const entregas = [['retirada', 'Retirar na oficina, em Pouso Alegre', 'grátis'], loja.parceiro?.retirada && ['parceiro', `Retirar em ${loja.parceiro.nome}`, 'grátis'], c.entrega.local && ['local', 'Receber em Pouso Alegre', c.entrega.bairrosGratis.length ? 'grátis em alguns bairros' : 'conforme o local'], c.entrega.nacional && ['envio', 'Receber em outra cidade', 'com frete']].filter(Boolean);
  const cupom = h('input', { id: 'f-cupom', type: 'text', maxlength: 30, autocomplete: 'off' }), parc = h('input', { id: 'f-parceiro', type: 'text', maxlength: 40, autocomplete: 'off', value: loja.parceiro?.codigo || '' });
  const form = h('form', { classe: 'container lj-finalizar', novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault(); const f = new FormData(form), v = (k) => String(f.get(k) || '').trim();
    if (!v('nome')) return falhar('Escreva seu nome.'); if (v('telefone').replace(/\D/g, '').length < 10) return falhar('Confira o WhatsApp com DDD.'); if (!/^\S+@\S+\.\S+$/.test(v('email'))) return falhar('Confira o e-mail.');
    if (st.entrega === 'envio' && (v('cep').replace(/\D/g, '').length !== 8 || v('endereco').length < 10)) return falhar('Preencha o CEP e o endereço completo.');
    const bairro = bairroEscolhido() || v('bairroNome');
    if (st.entrega === 'local' && (v('endereco').length < 5 || bairro.length < 2)) return falhar('Preencha a rua, o número e o bairro.');
    if (!f.get('aceite')) return falhar('Confirme que você é o responsável e aceita o uso dos dados para o pedido.');
    if (!somado) return contas(); // ninguém envia sem ver o total
    enviar.disabled = true; enviar.textContent = 'Enviando…'; falhar('');
    try {
      const digitado = parc.value.trim().toLowerCase(); if (digitado !== (loja.parceiro?.codigo || '')) await definirParceiro(digitado, true);
      const cliente = { nome: v('nome'), telefone: v('telefone'), email: v('email'), cep: v('cep'), endereco: v('endereco'), bairro };
      const r = await api('pedido', { itens: paraServidor(), cliente, entrega: st.entrega, cupom: st.cupom, parceiro: loja.parceiro?.codigo || '', observacao: v('obs'), aceite: true, site: v('site') });
      guardar.gravar('mm_loja_cliente', { nome: cliente.nome, telefone: cliente.telefone, email: cliente.email }); lembrarPedido(r.token, r.codigo); loja.carrinho = []; salvarCarrinho(); location.hash = `pedido-${r.token}`;
    } catch (e) { falhar(e.message); enviar.disabled = false; enviar.textContent = 'Fazer o pedido'; }
  } },
    h('div', { classe: 'lj-form' }, h('h1', {}, 'Finalizar pedido'),
      campo('Seu nome', 'nome', { autocomplete: 'name', value: d.nome || '', maxlength: 120 }, 'Nome do adulto responsável pela compra.'), campo('WhatsApp', 'telefone', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', value: d.telefone || '', maxlength: 20 }), campo('E-mail', 'email', { type: 'email', autocomplete: 'email', value: d.email || '', maxlength: 128 }),
      h('fieldset', { classe: 'lj-campo' }, h('legend', {}, 'Entrega'), entregas.map(([id, t, v], i) => h('label', { classe: 'lj-radio' }, h('input', { type: 'radio', name: 'entrega', value: id, checked: i === 0, onchange: () => { st.entrega = id; pintarEndereco(); contas(); } }), h('span', {}, t), h('b', {}, v)))), endereco,
      campo('Observação (opcional)', 'obs', { maxlength: 300 }, 'Não escreva dados da criança aqui.'), h('div', { classe: 'lj-isca', 'aria-hidden': 'true' }, h('input', { name: 'site', tabindex: '-1', autocomplete: 'off' })),
      h('label', { classe: 'lj-radio' }, h('input', { type: 'checkbox', name: 'aceite' }), h('span', {}, 'Sou o adulto responsável e concordo com o uso destes dados para produzir e entregar o pedido. ', h('a', { classe: 'lj-link', href: '#privacidade', target: '_blank' }, 'Ler sobre privacidade')))),
    h('aside', { classe: 'lj-caixa' }, h('h2', {}, 'Resumo'), total,
      h('div', { classe: 'lj-campo lj-cupom' }, h('label', { for: 'f-cupom' }, 'Cupom'), cupom, h('button', { type: 'button', classe: 'btn btn-ghost btn-sm', onclick: () => { st.cupom = cupom.value.trim(); contas(); } }, 'Usar')),
      h('div', { classe: 'lj-campo' }, h('label', { for: 'f-parceiro' }, 'Código da papelaria (opcional)'), parc), erro, enviar, h('p', { classe: 'lj-nota' }, `Prazo de produção: ${c.prazo}. Ele começa a contar depois da confirmação do pagamento.`)));
  app.replaceChildren(form); contas();
}

/* Pedidos feitos neste aparelho: só número e endereço, por 60 dias. */
const pedidos = () => guardar.ler('mm_loja_pedidos', []).filter((p) => /^[a-f0-9]{40}$/.test(p.token) && Date.now() - p.em < 60 * 864e5);
const lembrarPedido = (token, codigo) => guardar.gravar('mm_loja_pedidos', [{ token, codigo, em: Date.now() }, ...pedidos().filter((p) => p.token !== token)].slice(0, 5));
export function meusPedidos() {
  const l = pedidos(); if (!l.length) return null;
  return h('div', { classe: 'lj-meus' }, h('b', {}, l.length > 1 ? 'Seus pedidos neste aparelho' : 'Seu pedido neste aparelho'), l.map((p) => h('span', {}, h('a', { classe: 'lj-link', href: '#pedido-' + p.token }, p.codigo))),
    h('button', { type: 'button', classe: 'lj-link', onclick: (e) => { guardar.gravar('mm_loja_pedidos', []); e.target.closest('.lj-meus').remove(); } }, 'Esquecer'));
}

const SITUACAO = { novo: 'Na fila de impressão', producao: 'Em produção', pronto: 'Pronto para entrega', enviado: 'Enviado', entregue: 'Entregue', cancelado: 'Cancelado' };
export async function telaPedido(app, token) {
  if (window.MM_DEMO) { location.hash = ''; return; }
  app.replaceChildren(h('p', { classe: 'container lj-carregando' }, 'Buscando o pedido…'));
  let p; try { p = (await api('acompanhar', { token })).pedido; } catch (e) { return app.replaceChildren(h('div', { classe: 'container lj-vazio' }, h('h1', {}, 'Pedido não encontrado'), h('p', {}, e.message))); }
  const pagar = [];
  if (p.teste) pagar.push(h('p', { classe: 'lj-aviso' }, 'Este é um pedido de teste da oficina. Não há nada a pagar.'));
  else if (p.freteCombinar && !p.pago && p.situacao !== 'cancelado') pagar.push(h('p', { classe: 'lj-aviso' }, 'Falta definir o frete. Assim que a oficina informar o valor, o pagamento aparece nesta página. Toque em “Atualizar situação” para conferir.'));
  else if (!p.pago && p.situacao !== 'cancelado') {
    if (p.mercadoPago) pagar.push(h('button', { type: 'button', classe: 'btn btn-primary', onclick: async (e) => { e.target.disabled = true; try { location.href = (await api('pagar', { token })).url; } catch (x) { recado(x.message); e.target.disabled = false; } } }, 'Pagar com Pix ou cartão pelo Mercado Pago'));
    if (p.pix) pagar.push(h('div', { classe: 'lj-pix' }, qr(p.pix), h('div', {}, h('h2', {}, 'Pague com Pix'), h('p', {}, `Aponte o aplicativo do banco para o código, ou copie e cole. Confira se o valor é ${reais(p.total)} e o favorecido é ${p.pixNome}.`), h('button', { type: 'button', classe: 'btn btn-ghost', onclick: async () => { try { await navigator.clipboard.writeText(p.pix); recado('Código Pix copiado.'); } catch { recado('Não consegui copiar. Selecione o código abaixo.'); } } }, 'Copiar código Pix'), h('code', {}, p.pix), h('p', { classe: 'lj-nota' }, 'A confirmação deste Pix é feita pela oficina, em horário de atendimento.'))));
    if (!pagar.length) pagar.push(h('p', {}, 'Vamos combinar o pagamento pelo WhatsApp informado no pedido.'));
  }
  const zap = p.situacao !== 'cancelado' && p.situacao !== 'entregue' && p.whatsapp?.length >= 10 && p.whatsapp !== '5511999999999';
  const conversa = zap && h('div', { classe: 'lj-zap' }, h('a', { classe: 'btn btn-ghost', target: '_blank', rel: 'noopener', href: `https://wa.me/${p.whatsapp}?text=${encodeURIComponent(p.pago ? `Olá! Meu pedido é o ${p.codigo}. Podemos combinar o prazo de entrega?` : p.freteCombinar ? `Olá! Fiz o pedido ${p.codigo}. Quero combinar o frete e o prazo de entrega.` : `Olá! Fiz o pedido ${p.codigo}, de ${reais(p.total)}. Quero enviar os dados do pagamento e combinar o prazo de entrega.`)}` }, 'Combinar a entrega pelo WhatsApp'), h('p', { classe: 'lj-nota' }, p.pago || p.freteCombinar ? 'A conversa já abre com o número do seu pedido.' : 'Por lá você também pode mandar os dados do pagamento, se quiser.'));
  app.replaceChildren(h('div', { classe: 'container lj-pedido' }, h('h1', {}, p.teste ? 'Pedido de teste' : p.pago ? 'Pagamento confirmado' : p.situacao === 'cancelado' ? 'Pedido cancelado' : 'Pedido recebido'), h('p', { classe: 'lj-resumo' }, `Pedido ${p.codigo}. `, p.pago || p.teste || p.situacao === 'cancelado' ? SITUACAO[p.situacao] || p.situacao : 'A produção começa depois do pagamento.'),
    pagar, conversa, h('div', { classe: 'lj-caixa' }, h('h2', {}, 'Itens'), p.itens.map((i) => h('p', {}, `${i.qtd} × ${i.nome}`, h('b', {}, reais(i.total)))), p.desconto > 0 && h('p', {}, 'Descontos', h('b', {}, '− ' + reais(p.desconto))), (p.frete > 0 || p.freteCombinar) && h('p', {}, 'Entrega', h('b', {}, p.freteCombinar ? 'a combinar' : reais(p.frete))), h('p', { classe: 'tot' }, p.freteCombinar ? 'Total sem o frete' : 'Total', h('b', {}, reais(p.total)))),
    h('p', { classe: 'lj-nota' }, 'Este aparelho lembra do pedido por 60 dias, no carrinho e na página da loja. Para abrir em outro, copie o endereço. Quem tiver o endereço vê as informações acima.'),
    h('button', { type: 'button', classe: 'btn btn-ghost', onclick: async () => { try { await navigator.clipboard.writeText(location.href); recado('Endereço do pedido copiado.'); } catch { recado('Não consegui copiar. Use o endereço no alto do navegador.'); } } }, 'Copiar endereço do pedido'), h('button', { type: 'button', classe: 'btn btn-ghost', onclick: () => telaPedido(app, token) }, 'Atualizar situação')));
}

export function telaPrivacidade(app) {
  app.replaceChildren(h('div', { classe: 'container lj-texto' }, h('h1', {}, 'Privacidade'),
    h('p', {}, 'Usamos seu nome, WhatsApp, e-mail e endereço (quando há entrega) para produzir, cobrar e entregar o pedido. O nome escrito em uma peça personalizada é usado só para fabricá-la.'),
    h('h2', {}, 'Dados de crianças'), h('p', {}, 'Pedimos só o primeiro nome ou apelido. Não escreva sobrenome, escola, endereço ou documento na peça. A compra deve ser feita por um adulto responsável.'),
    h('h2', {}, 'NFC'), h('p', {}, 'A etiqueta NFC pode ser lida por qualquer celular encostado nela. Por isso gravamos só os nomes e telefones de responsáveis que você informar, nunca o nome da criança. Quando há mais de um dado, a etiqueta abre uma página do nosso site; os contatos ficam no próprio endereço gravado na etiqueta e não são enviados ao servidor.'),
    h('h2', {}, 'Com quem compartilhamos'), h('p', {}, 'Com o serviço de pagamento e com a transportadora, no que for necessário. A papelaria que indicou a compra vê o número do pedido, a data, o valor e a comissão, sem nomes nem contatos.'),
    h('h2', {}, 'Seus direitos'), h('p', {}, 'Você pode pedir acesso, correção ou exclusão dos dados pelo e-mail contato@makermineiro.com.br. Registros exigidos por lei, como os fiscais, são mantidos pelo prazo legal. O número e o endereço dos seus pedidos ficam guardados neste aparelho por 60 dias, para você voltar ao pagamento; toque em Esquecer para apagar.')));
}
