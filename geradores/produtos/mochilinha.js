/* Mochilinha: miniatura de mochila com bolsos, zíper, alça e nome. Com ou sem NFC. */
import { camadas, limitar } from '../motor/nucleo.js';
import { Pecas, ziper, puxador, bolsoNFC, ondasNFC } from './comum.js';

function gerar(k, cfg, txt, comNFC) {
  const H = limitar(cfg.tamanho, 50, 65), s = H / 58, W = 45 * s;
  const T = camadas(comNFC ? 7.4 : 6.8), R = 3, zB = camadas(1.8), zTopo = T + zB;
  const P = new Pecas(k), M = k.M;

  // corpo: base quase reta e topo em arco, como uma mochila escolar
  const corpo2 = k.CS.hull([k.circ(-W / 2 + 7 * s, 7 * s, 7 * s), k.circ(W / 2 - 7 * s, 7 * s, 7 * s), k.circ(-W / 2 + 17.5 * s, H - 17.5 * s, 17.5 * s), k.circ(W / 2 - 17.5 * s, H - 17.5 * s, 17.5 * s)]);
  let corpo = k.almofada(corpo2, T, R);

  // bolsos laterais
  const lat = (l) => k.almofada(k.ret(11 * s, 19 * s, 4 * s, l * (W / 2 - 2 * s), 15 * s), T - 1.6, 2.4);
  // alça superior reforçada: vão livre para argola metálica de até 25 mm
  const vaoL = 11 * s, vaoA = 6.4, par = 3.6, yA = H + vaoA / 2 - 0.6;
  const alcaCheia = k.CS.hull([k.ret(vaoL + 2 * par, vaoA + 2 * par, 6.2, 0, yA), k.ret(vaoL + 2 * par + 3, 2, 0.8, 0, H - 4)]);
  const alcaV = k.ret(vaoL, vaoA, 3.1, 0, yA);
  const alcaS = k.almofada(alcaCheia, 5.2, 1.6).subtract(k.ext(alcaV, 20, -1));

  corpo = M.union([corpo, lat(-1), lat(1)]).subtract(k.ext(alcaV, 20, -1)).add(alcaS);

  // zíper principal em arco
  const zp = [], ins = 5.2 * s, raio = 17.5 * s - ins, cx = W / 2 - 17.5 * s, cy = H - 17.5 * s, yBolso = 24.5 * s;
  zp.push([W / 2 - ins, yBolso + 3.2 * s]);
  for (let a = 0; a <= 180; a += 6) { const r = (a * Math.PI) / 180, lado = a <= 90 ? 1 : -1; zp.push([lado * cx + raio * Math.cos(r), cy + raio * Math.sin(r)]); }
  zp.push([-W / 2 + ins, yBolso + 3.2 * s]);
  const z1 = ziper(k, zp, { largura: 2.4 });
  corpo = corpo.subtract(k.ext(z1.canal, 3, T - 0.8)).add(k.ext(z1.dentes, 0.61, T - 0.81));
  corpo = corpo.add(k.placa(puxador(k, W / 2 - ins, yBolso + 9 * s, 0, 1), 1.41, 0.4, T - 0.81, 0));

  // bolso frontal em relevo, com zíper próprio
  const bL = W * 0.84, bA = 21.5 * s, bY = 3 * s + bA / 2;
  let bolso = k.almofada(k.ret(bL, bA, 5 * s, 0, bY), zTopo - 1, 1.2, 1, 0);
  const yz = bY + bA / 2 - 3.3, z2 = ziper(k, [[-bL / 2 + 4.6 * s, yz], [bL / 2 - 4.6 * s, yz]], { largura: 2.2 });
  bolso = bolso.subtract(k.ext(z2.canal, 3, zTopo - 0.6)).add(k.ext(z2.dentes, 0.41, zTopo - 0.61));
  corpo = corpo.add(bolso);

  let info = { altura: H + vaoA + par - 0.6, vaoArgola: `${vaoL.toFixed(0)} x ${vaoA} mm` };
  if (comNFC) {
    const n = bolsoNFC(k, cfg, 0, H * 0.46);
    corpo = corpo.subtract(n.solido).subtract(k.ext(ondasNFC(k, 0, H * 0.46, 1.1).mirror([1, 0]), 0.4, 0));
    info = { ...info, nfc: n };
  }
  P.base.push(corpo);
  P.texto(txt, cfg, cfg.nome || '', 0, bY - 1.9, bL - 5 * s, bA - 7.8, zTopo);
  // área livre entre o bolso e o zíper
  const y0 = bY + bA / 2 + 1, y1 = H - ins - 2, tam = Math.min(y1 - y0, W - 2 * ins - 5);
  P.figura(cfg, 0, (y0 + y1) / 2 - 0.2, tam, T);
  return P.fechar(info);
}

const comum = {
  categoria: 'mochila', materiais: ['PLA', 'PETG'], relevo: true,
  parametros: [{ id: 'tamanho', rotulo: 'Altura do corpo', unidade: 'mm', min: 50, max: 65, passo: 1, padrao: 58 }],
  padrao: { nome: 'Helena', fonte: 'fredoka', desenho: 'capivara', modoDesenho: 'duas', material: 'PETG', cores: { base: 'Rosa', nome: 'Branco', desenho: 'Branco', borda: 'Azul' } },
  maxNome: 14, acessorios: ['argola'],
};
export const mochilinha = { ...comum, id: 'mochilinha', nome: 'Mochilinha personalizada', curto: 'Mochilinha', resumo: 'Uma miniatura de mochila com bolsos, zíper e o nome da criança.', gerar: (k, c, t) => gerar(k, c, t, false) };
export const mochilinhaNFC = { ...comum, id: 'mochilinha-nfc', nome: 'Mochilinha com NFC', curto: 'Mochilinha NFC', resumo: 'A mesma mochilinha com etiqueta NFC lacrada por dentro: encoste o celular e abra o contato.', nfc: true, acessorios: ['argola', 'nfc'],
  padrao: { ...comum.padrao, nome: 'Theo', desenho: 'foguete', cores: { base: 'Azul', nome: 'Branco', desenho: 'Branco', borda: 'Ciano' } },
  gerar: (k, c, t) => gerar(k, c, t, true) };
