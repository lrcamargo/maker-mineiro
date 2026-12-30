/* Estado compartilhado da loja: catálogo, carrinho, papelaria parceira e servidor. */
import { $, guardar, recado } from './util.js';

export const loja = { cat: null, carrinho: guardar.ler('mm_loja_carrinho', []), parceiro: null };
const DIAS = 30;                    // validade da indicação da papelaria

export async function api(acao, dados) {
  if (window.MM_DEMO) return window.MM_DEMO.api(acao, dados);
  const r = await fetch(`../api/loja.php?action=${acao}`, dados ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) } : {});
  let j; try { j = await r.json(); } catch { throw new Error('A loja não respondeu. Tente de novo em instantes.'); }
  if (!j.ok) throw new Error(j.error || 'Algo deu errado. Tente de novo.');
  return j;
}
export function salvarCarrinho() {
  if (!guardar.gravar('mm_loja_carrinho', loja.carrinho)) recado('Este navegador não guardou o carrinho. Finalize sem fechar a página.');
  const n = loja.carrinho.reduce((a, i) => a + i.qtd, 0), s = $('#selo'); s.textContent = n; s.hidden = !n;
}
export const paraServidor = (l = loja.carrinho) => l.map((i) => (i.catalogo ? { catalogo: i.catalogo, opcoes: i.opcoes, qtd: i.qtd, embalagem: i.embalagem } : i.kit ? { kit: i.kit, qtd: i.qtd, embalagem: i.embalagem, pecas: i.pecas.map(({ produto, cfg, metricas }) => ({ produto, cfg, metricas })) } : { produto: i.produto, cfg: i.cfg, metricas: i.metricas, qtd: i.qtd, embalagem: i.embalagem }));

function faixa() { const f = $('#faixa-parceiro'); f.hidden = !loja.parceiro; if (loja.parceiro) f.textContent = `Você está comprando com a indicação de ${loja.parceiro.nome}.`; }
/** Código digitado vale mais que o do link. */
export async function definirParceiro(codigo, digitado) {
  codigo = String(codigo || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
  if (!codigo) { loja.parceiro = null; guardar.gravar('mm_loja_parceiro', null); faixa(); return null; }
  const r = await api('parceiro', { codigo });
  loja.parceiro = { codigo: r.codigo, nome: r.nome, retirada: r.retirada, ate: Date.now() + DIAS * 864e5, digitado: !!digitado };
  guardar.gravar('mm_loja_parceiro', loja.parceiro); faixa(); return loja.parceiro;
}
export async function lembrarParceiro() {
  const g = guardar.ler('mm_loja_parceiro', null); if (g && g.ate > Date.now()) loja.parceiro = g;
  const q = new URLSearchParams(location.search).get('parceiro');
  if (q && !loja.parceiro?.digitado) { try { await definirParceiro(q); } catch { /* código inválido: segue como venda direta */ } }
  faixa();
}
