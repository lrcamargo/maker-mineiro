/* Arquivos de produção de um pedido: STL, 3MF por cor, imagem, ficha e dados.
   Usa os mesmos geradores da loja, a partir do que está gravado no pedido. */
import { gerar } from '../geradores/motor/cliente.js';
import { fotografar } from '../geradores/motor/visualizador.js';
import { fundo } from '../volta-as-aulas/util.js';
import { qr } from '../volta-as-aulas/compra.js';
import { stl, tresMF, zip } from '../geradores/motor/exportar.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const limpo = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'peca';
const reais = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const n1 = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const PAPEL = { base: 'peça', nome: 'nome', desenho: 'desenho', borda: 'borda do desenho' };
const bytes = (url) => Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
function volume({ pos, idx }) {
  let v = 0; for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3; v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]); }
  return Math.abs(v / 6);
}

/** O que gravar na etiqueta: um telefone só vira ligação direta; mais dados viram a página /c/, com os contatos no próprio endereço. */
export function linkNfc(cfg) {
  const l = cfg.nfcContatos || (cfg.nfcTelefone ? [{ nome: '', telefone: cfg.nfcTelefone }] : []); if (!l.length) return null;
  const ddi = (t) => (t.length > 11 ? t : '55' + t); if (l.length === 1 && !l[0].nome) return `tel:+${ddi(l[0].telefone)}`;
  const b = btoa(String.fromCharCode(...new TextEncoder().encode(l.map((c) => `${c.nome}|${c.telefone}`).join('|')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return new URL('../c/', location.href).href.replace('://www.', '://') + '#' + b;
}
/** Bytes ocupados na etiqueta (NTAG213 tem 144): o prefixo https:// ou tel: conta como 1. */
export const bytesNfc = (u) => u.replace(/^https?:\/\/|^tel:/, '').length + 8;

/** Lista de peças físicas do pedido (kits abertos). */
export const pecasDo = (pedido) => pedido.itens.flatMap((i) => (i.catalogo ? [] : i.kit ? i.pecas.map((p) => ({ ...p, qtd: i.qtd, kit: i.nome })) : [i]));
/** Produtos do catálogo da oficina: não têm gerador, saem dos arquivos que você já tem. */
export const outrosDo = (pedido) => pedido.itens.filter((i) => i.catalogo);
export const coresUsadas = (p) => { const c = p.cfg.cores, l = [c.base, c.nome]; if (p.cfg.desenho !== 'nenhum') { l.push(c.desenho); if (p.cfg.modoDesenho === 'duas') l.push(c.borda); } return [...new Set(l)]; };

export async function gerarArquivos(pedido, { hex, purgaG = 0.2, pecasPorMesa = 6 }, avanco = () => {}) {
  const lista = pecasDo(pedido), arq = [], fichas = [], usos = {}; let versao = '';
  for (const [i, p] of lista.entries()) {
    avanco(i + 1, lista.length);
    const r = await gerar(p.produto, p.cfg, { unido: true }), mat = r.cfg.material, cor = (papel) => hex(mat, r.cfg.cores[papel]); versao = r.versao || versao;
    const pasta = `${String(i + 1).padStart(2, '0')}-${p.produto}-${limpo(p.cfg.nome)}`, titulo = `${pedido.codigo} ${p.nome} ${p.cfg.nome}`;
    const partes = Object.entries(r.malhas).map(([papel, malha]) => ({ nome: PAPEL[papel] || papel, cor: { nome: r.cfg.cores[papel], hex: cor(papel).split('/')[0], tinta: cor(papel) }, malha }));
    const mf = await tresMF(partes, { titulo, copias: p.qtd, dimensoes: r.metricas.dimensoes, material: mat }), mesas = Math.ceil(p.qtd / mf.copias);
    const foto = fotografar(r.malhas, cor, 900, 760, undefined, 'image/png');
    arq.push([`${pasta}/${pasta}.3mf`, mf.dados], [`${pasta}/${pasta}.stl`, stl(r.unido, titulo)], [`${pasta}/referencia.png`, bytes(foto)]);
    const vols = partes.map((x) => volume(x.malha)), tot = vols.reduce((a, b) => a + b, 0), purga = (r.metricas.trocasPorPlaca * purgaG) / pecasPorMesa;
    partes.forEach((x, k) => { const c = `${mat}|${x.cor.nome}`; usos[c] = (usos[c] || 0) + ((r.metricas.gramas * vols[k]) / tot + purga / partes.length) * p.qtd; });
    fichas.push({ pasta, produto: p.nome, kit: p.kit || null, nome: p.cfg.nome, turma: p.cfg.turma || null, quantidade: p.qtd, copiasNo3mf: mf.copias, mesas, material: mat,
      cores: partes.map((x) => ({ parte: x.nome, cor: x.cor.nome, hex: x.cor.tinta, filamento: mf.cores.findIndex((c) => c.nome === x.cor.nome) + 1 })), desenho: r.cfg.desenho, dimensoesMm: r.metricas.dimensoes, gramasEstimadas: r.metricas.gramas, trocasDeCor: r.metricas.trocasPorPlaca,
      nfc: r.info.nfc ? { pausarEmMm: r.info.nfc.pausaZ, antesDaCamada: r.info.nfc.pausaCamada, cavidadeMm: `${r.info.nfc.diametro} × ${n1(r.info.nfc.altura)}`, gravar: linkNfc(p.cfg) } : null, avisos: r.avisos.map((a) => a.texto), foto });
  }
  const config = { camadaMm: 0.2, bicoMm: 0.4, paredes: 3, preenchimentoPct: 15, suportes: 'não', orientacao: 'como está no arquivo, face lisa na mesa', torreDePurga: 'ligada quando houver troca de cor' };
  const venda = { subtotal: pedido.subtotal, desconto: pedido.desconto, frete: pedido.frete, total: pedido.total, parceiro: pedido.parceiro ? { codigo: pedido.parceiro.codigo, nome: pedido.parceiro.nome, comissaoPct: pedido.parceiro.pct, comissao: pedido.parceiro.comissao } : null };
  arq.unshift(['ficha.html', ficha(pedido, fichas, config, venda)], ['pedido.json', JSON.stringify({ codigo: pedido.codigo, pagoEm: pedido.pagoEm, prazo: pedido.prazo, versaoGeradores: versao, configuracao: config, venda, pecas: fichas.map(({ foto, ...f }) => f), outrosProdutos: outrosDo(pedido).map((i) => ({ produto: i.nome, opcoes: i.opcoes, quantidade: i.qtd, arquivo: i.arquivo || null })), embalagensDePresente: pedido.itens.filter((i) => i.embalagem).map((i) => ({ item: i.nome, embalagem: i.embalagem.nome, quantidade: i.qtd })), aviso: 'Pesos são estimativas geométricas. Confira peso e tempo no fatiador.' }, null, 2)]);
  return { dados: await zip(arq), versao, usos: Object.entries(usos).map(([k, g]) => { const [material, c] = k.split('|'); return { material, cor: c, gramas: Math.round(g * 10) / 10 }; }) };
}

function ficha(p, fichas, c, v) {
  return `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(p.codigo)}</title><style>body{font:15px/1.45 system-ui,sans-serif;max-width:820px;margin:24px auto;padding:0 16px;color:#272a25}h1{margin:0}section{display:grid;grid-template-columns:240px 1fr;gap:18px;border-top:2px solid #272a25;padding:16px 0;break-inside:avoid}img{width:100%;background:#f1ece1}h2{margin:0 0 6px;font-size:19px}ul{margin:6px 0;padding-left:18px}i{display:inline-block;width:12px;height:12px;border:1px solid #555;vertical-align:-1px;margin-right:4px}.n{background:#fff0c9;padding:8px 10px;margin:8px 0}@media(max-width:560px){section{grid-template-columns:1fr}}</style>
<h1>Pedido ${esc(p.codigo)}</h1><p>${p.prazo ? `Entregar até ${esc(p.prazo.split('-').reverse().join('/'))}. ` : ''}${{ envio: 'Enviar para o cliente.', local: 'Entregar em Pouso Alegre.', parceiro: 'Retirada na papelaria.', retirada: 'Retirada na oficina.' }[p.entrega] || ''} ${v.parceiro ? `Indicação de ${esc(v.parceiro.nome)}, comissão ${reais(v.parceiro.comissao)}.` : 'Venda direta, sem comissão.'} Total ${reais(v.total)}.</p>
${p.pago || p.teste ? '' : `<div class="n"><b>Pedido ainda não pago.</b> Arquivos para conferir com o cliente.${p.freteCombinar ? ' O total ainda não inclui o frete.' : ''}</div>`}
<p>Camada ${n1(c.camadaMm)} mm, bico ${n1(c.bicoMm)} mm, ${c.paredes} paredes, ${c.preenchimentoPct}% de preenchimento, sem suportes, na posição em que o arquivo abre. Confira peso e tempo no fatiador: os pesos abaixo são estimativas.</p>
${outrosDo(p).length ? `<div class="n"><b>Também neste pedido, sem arquivo nesta pasta:</b><ul>${outrosDo(p).map((i) => `<li>${i.qtd} × ${esc(i.nome)}${i.opcoes ? ` (${esc(i.opcoes)})` : ''}${i.arquivo ? `. Arquivo: <b>${esc(i.arquivo)}</b>` : ''}</li>`).join('')}</ul></div>` : ''}
${p.itens.some((i) => i.embalagem) ? `<div class="n"><b>Embalagem de presente:</b><ul>${p.itens.filter((i) => i.embalagem).map((i) => `<li>${i.qtd} × ${esc(i.nome)}: ${esc(i.embalagem.nome)}</li>`).join('')}</ul></div>` : ''}
${fichas.map((f) => `<section><img src="${f.foto}" alt=""><div><h2>${f.quantidade} × ${esc(f.produto)}: ${esc(f.nome)}</h2>${f.kit ? `<div>${esc(f.kit)}</div>` : ''}${f.turma ? `<div>Turma: ${esc(f.turma)}</div>` : ''}<div>${esc(f.material)}, ${f.dimensoesMm.map(n1).join(' × ')} mm, cerca de ${n1(f.gramasEstimadas)} g cada</div><ul>${f.cores.map((x) => `<li><i style="background:${esc(fundo(x.hex))}"></i>${esc(x.parte)}: ${esc(x.cor)} (filamento ${x.filamento})</li>`).join('')}</ul>${f.mesas > 1 ? `<div>O 3MF traz ${f.copiasNo3mf} cópias por mesa: imprima ${f.mesas} mesas e confira a quantidade da última.</div>` : ''}${f.nfc ? `<div class="n"><b>NFC:</b> pause em ${n1(f.nfc.pausarEmMm)} mm, antes da camada ${f.nfc.antesDaCamada}, coloque a etiqueta e continue. ${f.nfc.gravar ? `Gravar como endereço (URL), ${bytesNfc(f.nfc.gravar)} bytes: <span style="word-break:break-all">${esc(f.nfc.gravar)}</span><br><img src="${qr(f.nfc.gravar, 150).toDataURL()}" alt="" style="width:150px"><br>Leia o código com o celular para copiar o endereço.` : 'O cliente não informou contato: combine o que gravar.'}</div>` : ''}${f.avisos.length ? `<ul>${f.avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}<small>Pasta ${esc(f.pasta)}</small></div></section>`).join('')}</html>`;
}
