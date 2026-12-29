/* Marcador de página e identificador de lápis. */
import { camadas, limitar } from '../motor/nucleo.js';
import { Pecas, RELEVO_FINO } from './comum.js';

function gerarMarcador(k, cfg, txt) {
  const H = limitar(cfg.tamanho, 100, 150), W = cfg.formato === 'fino' ? 25 : 34, T = camadas(1), P = new Pecas(k), op = { relevo: RELEVO_FINO };
  const tem = cfg.desenho !== 'nenhum';
  let cs = k.ret(W, H, 5);
  const furo = k.circ(0, H / 2 - 5.5, 2);
  // frisos vazados na ponta de baixo: menos material e mais flexível
  const fr = k.uniao([0, 1, 2].map((i) => k.ret(W * (0.56 - i * 0.14), 1.8, 0.89, 0, -H / 2 + 12 - i * 3.6)));
  P.base.push(k.placa(cs.subtract(k.uniao([furo, fr])), T, 0.4, 0, 0));
  const td = tem ? Math.min(W - 6, 26) : 0, yD = H / 2 - 11 - td / 2;
  if (tem) P.figura(cfg, 0, yD, td, T, op);
  const y1 = tem ? yD - td / 2 - 3 : H / 2 - 11, y0 = -H / 2 + 17;
  P.texto(txt, cfg, cfg.nome || '', 0, (y0 + y1) / 2, y1 - y0, W - 11, T, { ...op, girar: 90, maxAltura: 17 });
  return P.fechar({ furoFita: 'Ø 4 mm' });
}
export const marcador = {
  id: 'marcador', nome: 'Marcador de página', curto: 'Marcador', resumo: 'Fino e leve, com desenho no topo e furo para fita.', categoria: 'livro', materiais: ['PLA', 'PETG'],
  formatos: [{ id: 'classico', nome: 'Clássico' }, { id: 'fino', nome: 'Fino' }],
  parametros: [{ id: 'tamanho', rotulo: 'Comprimento', unidade: 'mm', min: 100, max: 150, passo: 5, padrao: 125 }],
  padrao: { nome: 'Beatriz', fonte: 'lilita', formato: 'classico', desenho: 'gato', modoDesenho: 'duas', material: 'PLA', cores: { base: 'Amarelo', nome: 'Azul', desenho: 'Branco', borda: 'Azul' } },
  maxNome: 18, acessorios: [], gerar: gerarMarcador,
};

function gerarLapis(k, cfg, txt) {
  const L = limitar(cfg.tamanho, 26, 48), D = limitar(cfg.diametro, 6.8, 12) + 0.3, P = new Pecas(k);
  const r = D / 2, W = Math.max(13, D + 4.4), par = 1.6, H = camadas(D + 2 * par + 0.6), zc = par + r;
  // luva deitada: base plana na mesa, teto em gota para dispensar suporte
  const perfil = k.crescer(k.crescer(k.CS.hull([k.ret(D * 0.8, 0.4, 0, 0, 0.2), k.ret(D + 2 * par, 0.4, 0, 0, zc), k.ret(W, 1.6, 0, 0, H - 0.8)]), -0.8), 0.8);
  const gota = k.CS.hull([k.circ(0, zc, r), k.ret(r * 0.8, 0.02, 0, 0, zc + r * 1.0 + 0.2)]);
  let c = perfil.subtract(gota).extrude(L).rotate([90, 0, 90]).translate([-L / 2, 0, 0]);
  // cantos arredondados vistos de cima e entrada chanfrada
  c = c.intersect(k.ext(k.ret(L, W + 2, 3), H + 1, 0));
  const boca = k.M.cylinder(1.2, r + 0.7, r, 48).rotate([0, 90, 0]);
  c = c.subtract(boca.translate([-L / 2 - 0.01, 0, zc])).subtract(boca.mirror([1, 0, 0]).translate([L / 2 + 0.01, 0, zc]));
  P.base.push(c);
  P.linha(txt, cfg, 0, 0, L - 3.4, W - 2.6, H, { duasLinhas: false, maxDesenho: W - 2, alturaNome: 0.82, relevo: RELEVO_FINO });
  return P.fechar({ furoLapis: `Ø ${D.toFixed(1)} mm` });
}
export const lapis = {
  id: 'tag-lapis', nome: 'Identificador de lápis e caneta', curto: 'Tag de lápis', resumo: 'Uma luva leve que desliza no lápis ou na caneta, com o nome no alto.', categoria: 'estojo', materiais: ['PETG', 'PLA'],
  parametros: [
    { id: 'tamanho', rotulo: 'Comprimento', unidade: 'mm', min: 26, max: 48, passo: 1, padrao: 38 },
    { id: 'diametro', rotulo: 'Diâmetro do lápis ou caneta', unidade: 'mm', min: 6.8, max: 12, passo: 0.1, padrao: 7.4, ajuda: 'Lápis comum: cerca de 7,4 mm. Lápis jumbo: cerca de 10 mm.' },
  ],
  desenhos: ['nenhum', 'coracao', 'estrela', 'patinha'], unicaCorDesenho: true,
  padrao: { nome: 'Davi', fonte: 'fredoka', desenho: 'nenhum', modoDesenho: 'uma', material: 'PETG', cores: { base: 'Ciano', nome: 'Azul', desenho: 'Azul', borda: 'Azul' } },
  maxNome: 10, acessorios: [], gerar: gerarLapis,
};
