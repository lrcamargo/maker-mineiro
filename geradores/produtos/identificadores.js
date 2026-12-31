/* Identificadores de mochila, lancheira, garrafinha e estojo. */
import { camadas, limitar } from '../motor/nucleo.js';
import { Pecas, ziper, puxador, alca, olhal } from './comum.js';

/** Friso rebaixado que acompanha a borda, como a costura de uma etiqueta. */
const costura = (k, solido, cs, furo, T) => solido
  .subtract(k.ext(k.crescer(cs, -2).subtract(k.crescer(cs, -2.9)).subtract(k.crescer(furo, 1.8)), 2, T - 0.4))
  .subtract(k.ext(furo, 10, -1));

/* --------------------------------------------------------------- mochila -- */
function gerarMochila(k, cfg, txt) {
  const L = limitar(cfg.tamanho, 62, 90), A = L * 0.56, T = camadas(2.6), P = new Pecas(k);
  let cs, area, furo;
  if (cfg.formato === 'nuvem') {
    cs = k.uniao([k.circ(-L * 0.3, -A * 0.12, A * 0.36), k.circ(L * 0.31, -A * 0.12, A * 0.36), k.circ(-L * 0.1, A * 0.1, A * 0.42), k.circ(L * 0.16, A * 0.06, A * 0.4), k.ret(L * 0.62, A * 0.6, 3, 0, -A * 0.18),
      k.circ(0, A * 0.31, 7 + 4.2)]); // gomo de cima: deixa pelo menos 4,2 mm em volta da passagem de 14 mm, em qualquer tamanho
    cs = k.crescer(k.crescer(cs, 1.5), -1.5);
    area = { x: 0, y: -A * 0.13, w: L * 0.8, h: A * 0.5 }; furo = k.ret(14, 4.4, 2.2, 0, A * 0.31);
  } else if (cfg.formato === 'escudo') {
    const w = L * 0.78, h = L * 0.86;
    const lado = []; // escudo: topo reto com cantos suaves e ponta arredondada
    for (let i = 0; i <= 14; i++) { const a = i / 14; lado.push([w / 2 * Math.cos(a * Math.PI / 2) ** 0.8, h * (0.02 - 0.52 * Math.sin(a * Math.PI / 2) ** 1.25)]); }
    cs = k.crescer(k.crescer(k.poli([[-w / 2, h / 2], [w / 2, h / 2], ...lado, ...lado.slice(0, -1).reverse().map(([x, y]) => [-x, y])]), -5), 5);
    area = null; furo = k.ret(16, 4.4, 2.2, 0, h * 0.5 - 6.4);
    P.base.push(costura(k, k.placa(cs, T, 0.8), cs, furo, T));
    const tem = cfg.desenho !== 'nenhum', turma = (cfg.turma || '').trim();
    if (tem) P.figura(cfg, 0, h * 0.16, h * 0.32, T);
    P.texto(txt, cfg, cfg.nome || '', 0, tem ? -h * 0.13 : h * 0.06, w * 0.8, tem ? h * 0.17 : h * 0.3, T);
    if (turma) P.texto(txt, cfg, turma, 0, -h * 0.305, w * 0.46, h * 0.095, T, { duasLinhas: false });
    return P.fechar({ passagemTira: '16 x 4,4 mm' });
  } else {
    const c = A * 0.26; // etiqueta de bagagem: cantos cortados do lado da tira
    cs = k.crescer(k.poli([[-L / 2 + c, -A / 2], [L / 2, -A / 2], [L / 2, A / 2], [-L / 2 + c, A / 2], [-L / 2, A / 2 - c], [-L / 2, -A / 2 + c]]), -4);
    cs = k.crescer(cs, 4);
    area = { x: 5.2, y: 0, w: L - 21, h: A - 10 }; furo = k.ret(4.4, Math.min(16, A * 0.44), 2.2, -L / 2 + 6.2, 0);
  }
  P.base.push(costura(k, k.placa(cs, T, 0.8), cs, furo, T));
  const turma = (cfg.turma || '').trim(), hT = turma ? area.h * 0.24 : 0;
  P.linha(txt, cfg, area.x, area.y + (turma ? hT * 0.62 : 0), area.w, area.h - (turma ? hT + 1.5 : 0), T, { maxDesenho: L * 0.3, alturaNome: 0.85 });
  if (turma) P.texto(txt, cfg, turma, area.x, area.y - area.h / 2 + hT / 2, area.w, hT, T, { duasLinhas: false });
  return P.fechar({ passagemTira: '16 x 4,4 mm' });
}
export const tagMochila = {
  id: 'tag-mochila', nome: 'Identificador de mochila', curto: 'Tag de mochila', resumo: 'Etiqueta grande e firme, com passagem para tira ou argola.', categoria: 'mochila', materiais: ['PETG', 'PLA'],
  formatos: [{ id: 'bagagem', nome: 'Etiqueta de viagem' }, { id: 'nuvem', nome: 'Nuvem' }, { id: 'escudo', nome: 'Escudo' }], turma: true,
  parametros: [{ id: 'tamanho', rotulo: 'Largura', unidade: 'mm', min: 62, max: 90, passo: 1, padrao: 76 }],
  padrao: { nome: 'Alice', turma: '', fonte: 'fredoka', formato: 'bagagem', desenho: 'unicornio', modoDesenho: 'duas', material: 'PETG', cores: { base: 'Ciano', nome: 'Branco', desenho: 'Branco', borda: 'Rosa' } },
  maxNome: 20, acessorios: ['tira'], gerar: gerarMochila,
};

/* ------------------------------------------------------------- lancheira -- */
function gerarLancheira(k, cfg, txt) {
  const L = limitar(cfg.tamanho, 52, 78), A = L * 0.66, T = camadas(4.6), P = new Pecas(k);
  const corpo2 = k.ret(L, A, L * 0.13);
  const a = alca(k, 0, A / 2 + 2.6, [L * 0.34, 6.2], 3.6);
  let c = k.almofada(corpo2, T, 1.8).subtract(k.ext(a.vao, 20, -1)).add(k.almofada(a.cheio, T - 0.6, 1.4).subtract(k.ext(a.vao, 20, -1)));
  // tampa: linha de fechamento e dois fechos em relevo
  const yT = A * 0.26, f = (x) => k.placa(k.ret(L * 0.12, L * 0.105, 1.3, x, yT - 0.4), 1.4, 0.4, T - 0.8, 0);
  c = c.subtract(k.ext(k.ret(L + 4, 1.2, 0, 0, yT), 3, T - 0.8)).add(f(-L * 0.29)).add(f(L * 0.29));
  // aberturas de ventilação na tampa, para lembrar uma lancheira térmica
  c = c.subtract(k.ext(k.uniao([-1, 0, 1].map((i) => k.ret(L * 0.07, 1.1, 0.5, i * L * 0.1, A * 0.385))), 3, T - 0.6));
  P.base.push(c);
  const h = yT + A / 2;
  P.linha(txt, cfg, 0, -A / 2 + h / 2 - 0.8, L - 8, h - 7, T, { maxDesenho: L * 0.32, alturaNome: 0.8 });
  return P.fechar({ vaoArgola: `${(L * 0.34).toFixed(0)} x 6,2 mm` });
}
export const tagLancheira = {
  id: 'tag-lancheira', nome: 'Identificador de lancheira', curto: 'Tag de lancheira', resumo: 'Uma minilancheira com tampa e fechos, para prender na alça.', categoria: 'lanche', materiais: ['PETG'],
  parametros: [{ id: 'tamanho', rotulo: 'Largura', unidade: 'mm', min: 52, max: 78, passo: 1, padrao: 62 }],
  padrao: { nome: 'Miguel', fonte: 'baloo', desenho: 'dinossauro', modoDesenho: 'duas', material: 'PETG', cores: { base: 'Azul', nome: 'Branco', desenho: 'Ciano', borda: 'Branco' } },
  maxNome: 14, acessorios: ['argola'], gerar: gerarLancheira,
};

/* ------------------------------------------------------------ garrafinha -- */
function gerarGarrafa(k, cfg, txt) {
  const L = limitar(cfg.tamanho, 46, 70), T = camadas(2.4), P = new Pecas(k), A = L * 0.46;
  if (cfg.formato === 'elastico') {
    const w = L + 15, cs = k.ret(w, A, A * 0.3);
    const f = k.uniao([k.ret(3.6, A * 0.56, 1.7, -w / 2 + 5, 0), k.ret(3.6, A * 0.56, 1.7, w / 2 - 5, 0)]);
    P.base.push(k.placa(cs, T, 0.8).subtract(k.ext(f, 10, -1)));
    P.linha(txt, cfg, 0, 0, L - 5, A - 6, T, { maxDesenho: L * 0.32 });
    return P.fechar({ passagemElastico: `3,6 x ${(A * 0.56).toFixed(0)} mm` });
  }
  // argola que veste o gargalo, por baixo da tampa, com a plaquinha pendurada
  const D = limitar(cfg.gargalo, 24, 60), r = D / 2 + 0.4, y = A / 2 + r + 1.6, par = 4.2;
  let cs = k.uniao([k.ret(L, A, A * 0.3), k.circ(0, y, r + par, 128), k.CS.hull([k.ret(Math.min(L * 0.62, D * 0.8), 2, 0.9, 0, A / 2 - 2), k.ret(Math.min(L * 0.4, D * 0.5), 2, 0.9, 0, A / 2 + 5)])]);
  cs = k.crescer(k.crescer(cs, 3), -3).subtract(k.circ(0, y, r, 128));
  P.base.push(k.placa(cs, T, 0.6));
  P.linha(txt, cfg, 0, -0.4, L - 6, A - 6.4, T, { maxDesenho: L * 0.34 });
  return P.fechar({ gargalo: `Ø ${D} mm` });
}
export const tagGarrafa = {
  id: 'tag-garrafa', nome: 'Identificador de garrafinha', curto: 'Tag de garrafinha', resumo: 'Fica do lado de fora: veste o gargalo ou prende com elástico.', categoria: 'lanche', materiais: ['PETG'],
  formatos: [{ id: 'gargalo', nome: 'Argola no gargalo' }, { id: 'elastico', nome: 'Com elástico' }],
  parametros: [
    { id: 'tamanho', rotulo: 'Largura da plaquinha', unidade: 'mm', min: 46, max: 70, passo: 1, padrao: 56 },
    { id: 'gargalo', rotulo: 'Diâmetro do gargalo', unidade: 'mm', min: 24, max: 60, passo: 0.5, padrao: 38, soFormato: 'gargalo', ajuda: 'Meça o gargalo da garrafa logo abaixo da tampa.' },
  ],
  padrao: { nome: 'Sofia', fonte: 'fredoka', formato: 'gargalo', desenho: 'borboleta', modoDesenho: 'uma', material: 'PETG', cores: { base: 'Branco', nome: 'Rosa', desenho: 'Ciano', borda: 'Rosa' } },
  maxNome: 14, acessorios: [], gerar: gerarGarrafa,
};

/* ---------------------------------------------------------------- estojo -- */
function gerarEstojo(k, cfg, txt) {
  const L = limitar(cfg.tamanho, 52, 78), A = L * 0.44, T = camadas(5.4), P = new Pecas(k);
  // miniestojo de lona: bojo arredondado, zíper no alto e aba lateral com olhal
  const corpo2 = k.CS.hull([k.circ(-L / 2 + A * 0.3, A * 0.2, A * 0.3), k.circ(L / 2 - A * 0.3, A * 0.2, A * 0.3), k.circ(-L / 2 + A * 0.42, -A * 0.08, A * 0.42), k.circ(L / 2 - A * 0.42, -A * 0.08, A * 0.42)]);
  const o = olhal(k, L / 2 + 3, A * 0.2, 5, 2.9);
  let c = k.almofada(corpo2, T, 2.6).add(k.almofada(k.CS.hull([o.cheio, k.circ(L / 2 - 5, A * 0.2, 5.4)]), 3.8, 1)).subtract(k.ext(o.vao, 20, -1));
  const yz = A * 0.265, z = ziper(k, [[-L / 2 + 5, yz], [L / 2 - 6, yz]], { largura: 2.4 });
  c = c.subtract(k.ext(z.canal, 5, T - 0.8)).add(k.ext(z.dentes, 0.61, T - 0.81)).add(k.placa(puxador(k, L / 2 - 9, yz, 90, 1), 1.61, 0.4, T - 0.81, 0));
  // costuras laterais
  c = c.subtract(k.ext(k.uniao([k.traco([[-L / 2 + 4.6, yz - 4], [-L / 2 + 4.6, -A * 0.3]], 0.8)]), 3, T - 0.4));
  P.base.push(c);
  const y1 = yz - 2, y0 = -A / 2 + 2.4;
  P.linha(txt, cfg, 1.4, (y0 + y1) / 2, L - 14, y1 - y0, T, { maxDesenho: L * 0.28, alturaNome: 0.8 });
  return P.fechar({ vaoArgola: 'Ø 5 mm' });
}
export const tagEstojo = {
  id: 'tag-estojo', nome: 'Identificador de estojo', curto: 'Tag de estojo', resumo: 'Um miniestojo com zíper em relevo, preso por argola. O zíper original continua no lugar.', categoria: 'estojo', materiais: ['PLA', 'PETG'],
  parametros: [{ id: 'tamanho', rotulo: 'Largura', unidade: 'mm', min: 52, max: 78, passo: 1, padrao: 64 }],
  padrao: { nome: 'Laura', fonte: 'pacifico', desenho: 'flor', modoDesenho: 'duas', material: 'PLA', cores: { base: 'Vermelho', nome: 'Branco', desenho: 'Branco', borda: 'Amarelo' } },
  maxNome: 14, acessorios: ['argola'], gerar: gerarEstojo,
};
