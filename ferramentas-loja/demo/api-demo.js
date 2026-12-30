/* Servidor de mentira só da DEMONSTRAÇÃO: calcula preços com as premissas iniciais. Não recebe pedidos. */
import { orcar, vitrine } from './preco.js';
const L = await (await fetch(new URL('../../api/loja_padrao.json', import.meta.url))).json(), R = (await (await fetch(new URL('../../geradores/referencias.json', import.meta.url))).json()).produtos;
window.MM_DEMO = { async api(acao, d) {
  if (acao === 'catalogo') return { ok: true, materiais: Object.fromEntries(Object.entries(L.cores).map(([m, l]) => [m, l.map(([nome, hex]) => ({ nome, hex }))])), ...vitrine(L, R), catalogo: [], campanhas: [], comArgola: Object.keys(R).filter((k) => R[k].argola), monte: L.monte, desligados: [], entrega: L.entrega, prazo: L.prazo };
  if (acao === 'orcar') return { ok: true, ...orcar(L, R, d.itens) };
  throw new Error('Esta é uma demonstração. Pedidos e parceiros funcionam na loja instalada no site.');
} };
