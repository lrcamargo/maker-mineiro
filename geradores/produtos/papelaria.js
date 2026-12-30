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

/* Luva com duas garras flexíveis por dentro. As garras são lâminas em pé, que nascem na mesa
   e correm ao longo do lápis: dobram no plano das camadas, sem suporte e sem separar camada. */
const LAPIS = { comum: { de: 6.5, ate: 8.6 }, jumbo: { de: 8.6, ate: 11.5 } };
function gerarLapis(k, cfg, txt) {
  const L = limitar(cfg.tamanho, 26, 48), P = new Pecas(k), F = LAPIS[cfg.formato] || LAPIS[cfg.diametro > 8.6 ? 'jumbo' : 'comum'];
  const r = F.ate / 2 + 0.15, par = 1.6, g = 1.2, yc = F.de / 2 - 0.5;   // g: espessura da garra; yc: onde ela encosta em repouso
  const yv = r + g + 0.15, W = 2 * (yv + 1.2), zc = par + r, H = camadas(par + 2 * r + 0.2 + 1.2), q = r * Math.SQRT1_2, zv = zc + 2 * q - yv;
  let c = k.ret(W, H, 1.2, 0, H / 2).extrude(L).rotate([90, 0, 90]).translate([-L / 2, 0, 0]);
  c = c.intersect(k.ext(k.ret(L, W + 2, 3), H + 1, 0));
  // passagem do lápis: teto em gota para dispensar suporte
  c = c.subtract(k.CS.hull([k.circ(0, zc, r), k.ret(r * 0.8, 0.02, 0, 0, zc + r + 0.2)]).extrude(L + 2).rotate([90, 0, 90]).translate([-L / 2 - 1, 0, 0]));
  const boca = k.M.cylinder(1.2, r + 0.7, r, 48).rotate([0, 90, 0]);
  c = c.subtract(boca.translate([-L / 2 - 0.01, 0, zc])).subtract(boca.mirror([1, 0, 0]).translate([L / 2 + 0.01, 0, zc]));
  // câmaras onde as garras abrem, com teto a 45 graus
  const comp = Math.min(L - 7, 21), x0 = -comp / 2, x1 = comp / 2, ye = yc + g / 2, yr = yv - g / 2;
  const camara = k.poli([[yc - 0.5, -1], [yv, -1], [yv, zv], [q, zc + q], [yc - 0.5, zc + q]]).extrude(comp).rotate([90, 0, 90]).translate([x0, 0, 0]);
  const pts = [[x0 - 1.6, yr], [x0 + 0.6, yr], [x1 - 5, ye + 0.15], [x1 - 3.6, ye], [x1 - 2.4, ye + 0.2], [x1 - 1, ye + 0.9]], fio = k.traco(pts, g), alt = camadas(zv - 0.35);
  const garra = k.ext(k.crescer(fio, -0.15), 0.21, 0).add(k.ext(fio, alt - 0.2, 0.2));
  for (const m of [camara, camara.mirror([0, 1, 0])]) c = c.subtract(m);
  P.base.push(c.add(garra).add(garra.mirror([0, 1, 0])));
  P.linha(txt, cfg, 0, 0, L - 3.4, W - 3.2, H, { duasLinhas: false, maxDesenho: W - 3, alturaNome: 0.82, relevo: RELEVO_FINO });
  return P.fechar({ lapis: `${F.de} a ${F.ate} mm`.replace(/\./g, ',') });
}
export const lapis = {
  id: 'tag-lapis', nome: 'Identificador de lápis e caneta', curto: 'Tag de lápis', resumo: 'Desliza no lápis ou na caneta, e duas garras por dentro seguram espessuras diferentes.', categoria: 'estojo', materiais: ['PETG', 'PLA'],
  formatos: [{ id: 'comum', nome: 'Lápis comum e caneta fina (6,5 a 8,6 mm)' }, { id: 'jumbo', nome: 'Jumbo e caneta grossa (8,6 a 11,5 mm)' }],
  parametros: [{ id: 'tamanho', rotulo: 'Comprimento', unidade: 'mm', min: 26, max: 48, passo: 1, padrao: 38 }],
  desenhos: ['nenhum', 'coracao', 'estrela', 'patinha'], unicaCorDesenho: true,
  padrao: { nome: 'Davi', fonte: 'fredoka', formato: 'comum', desenho: 'nenhum', modoDesenho: 'uma', material: 'PETG', cores: { base: 'Ciano', nome: 'Azul', desenho: 'Azul', borda: 'Azul' } },
  maxNome: 10, acessorios: [], gerar: gerarLapis,
};
