/* Chaveiro de nome: a base acompanha o contorno das letras, em uma única peça. */
import { camadas, limitar } from '../motor/nucleo.js';
import { Pecas, olhal } from './comum.js';
import { montarDesenho } from '../motor/desenhos.js';

function gerar(k, cfg, txt) {
  const L = limitar(cfg.tamanho, 45, 85), T = camadas(3), P = new Pecas(k);
  const nome = (cfg.nome || '').trim() || 'Nome', tem = cfg.desenho && cfg.desenho !== 'nenhum';
  const Amax = L * 0.27, td = tem ? limitar(L * 0.27, 14, 22) : 0;
  const t = txt.encaixar(nome, cfg.fonte, L - (tem ? td + 2 : 0) - 9, Amax, { duasLinhas: false }); P.avisar(t.avisos);
  const cb = t.cs ? k.caixa(t.cs) : { w: 10, h: 8 };
  const d = tem ? montarDesenho(k, cfg.desenho, cfg.modoDesenho === 'duas' ? td - 1.8 : td) : null;
  const xd = -cb.w / 2 - 2 - (d ? d.caixa.w / 2 : 0);
  const partes = [];
  if (t.cs) partes.push(t.cs);
  if (d) partes.push(d.borda.translate([xd, 0]));
  let base;
  if (cfg.formato === 'plaquinha') {
    const x0 = d ? xd - d.caixa.w / 2 : -cb.w / 2, x1 = cb.w / 2, h = Math.max(cb.h, d ? d.caixa.h : 0) + 5;
    base = k.ret(x1 - x0 + 7, h, Math.min(6, h / 2 - 0.1), (x0 + x1) / 2, 0);
  } else {
    // aumenta o fechamento até letras, acentos e desenho virarem uma peça só
    const alvo = k.uniao(partes);
    for (const f of [1, 2, 3, 4.5, 6, 9]) { base = k.semFuros(k.crescer(k.crescer(alvo, 2.2 + f), -f)); if (base.decompose().length === 1) break; }
    if (base.decompose().length > 1) base = base.hull();
  }
  // olhal encostado na borda esquerda, na altura do centro
  const cx = k.caixa(base), corte = k.caixa(base.intersect(k.ret(200, 5, 0, cx.cx, 0)));
  const o = olhal(k, corte.x0 - 2.1, 0, 4.6, 2.7);
  base = k.uniao([base, o.cheio, k.ret(5, 6.5, 0.5, corte.x0 + 0.6, 0)]);
  P.base.push(k.placa(base.simplify(0.01), T, 0.8).subtract(k.ext(o.vao, 10, -1)));
  if (t.cs) P.nome.push(k.ext(t.cs, 0.8, T));
  if (d) P.figura(cfg, xd, 0, td, T);
  return P.fechar({ vaoArgola: 'Ø 4,6 mm' });
}
export default {
  id: 'chaveiro', nome: 'Chaveiro de nome', curto: 'Chaveiro', resumo: 'O nome vira a própria peça, com contorno e argola.', categoria: 'mochila', materiais: ['PLA', 'PETG'],
  formatos: [{ id: 'contorno', nome: 'Contorno do nome' }, { id: 'plaquinha', nome: 'Plaquinha' }],
  parametros: [{ id: 'tamanho', rotulo: 'Comprimento máximo', unidade: 'mm', min: 45, max: 85, passo: 1, padrao: 68 }],
  padrao: { nome: 'João', fonte: 'lilita', formato: 'contorno', desenho: 'futebol', modoDesenho: 'duas', material: 'PLA', cores: { base: 'Verde', nome: 'Branco', desenho: 'Branco', borda: 'Azul' } },
  maxNome: 14, acessorios: ['argola'], gerar,
};
