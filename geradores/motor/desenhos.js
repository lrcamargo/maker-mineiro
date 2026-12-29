/* ============================================================================
   MAKER MINEIRO — desenhos decorativos
   Desenhados para impressão 3D: ilhas cheias separadas por vãos largos.
   Cada função devolve um CrossSection num quadro de ~100x100.
   Os vãos (olhos, linhas) mostram a cor de baixo: a da borda do desenho no modo
   de duas cores, ou a da base no modo de uma cor.
   Traços e vãos têm pelo menos 3,4 unidades (≈0,5 mm num desenho de 15 mm).
   Para incluir um desenho novo, acrescente uma entrada em DESENHOS.
   ========================================================================== */

const espelhar = (cs) => cs.mirror([1, 0]).translate([100, 0]);

export const DESENHOS = {
  capivara: { nome: 'Capivara', f: (k) => {
    // focinho alto e quadrado, orelha pequena e corpo de "pãozinho"
    const cabeca = k.curva([[50, 58], [53, 75], [61, 84], [74, 85], [88, 82], [98, 79], [101, 68], [101, 54], [97, 45], [84, 42], [70, 42], [58, 45]]);
    const corpo = k.uniao([
      k.curva([[4, 34], [5, 50], [14, 63], [30, 69], [48, 68], [62, 60], [72, 46], [74, 32], [66, 22], [40, 19], [14, 21]]),
      k.ret(13, 20, 5, 19, 16), k.ret(13, 20, 5, 61, 16),
    ]);
    const orelha = k.elip(54, 87, 5, 5.6, 30);
    const laranja = k.circ(75, 96, 9.5), folha = k.elip(90, 106, 7, 3.6, 25);
    return k.uniao([
      corpo.subtract(k.uniao([k.crescer(cabeca, 0.1), k.traco([[52, 53], [58, 44.5], [72, 40], [84, 40]], 3.4), k.traco([[40, 6], [40, 25]], 3.4)])),
      cabeca.subtract(k.uniao([k.crescer(orelha, 3), k.crescer(laranja, 3.2), k.elip(73, 71, 3.2, 3.6), k.elip(93, 72.5, 2.6, 2.6), k.traco([[80, 53], [87, 52], [94, 55]], 3.4)])),
      orelha, laranja, folha.subtract(k.crescer(laranja, 2.6)),
    ]);
  } },
  dinossauro: { nome: 'Dinossauro', f: (k) => {
    const corpo = k.uniao([
      k.curva([[52, 92], [66, 97], [82, 94], [92, 86], [93, 76], [84, 69], [73, 67], [73, 56], [74, 40], [66, 26], [48, 21], [30, 22], [16, 28], [5, 40], [3, 46], [16, 41], [28, 42], [36, 52], [42, 68], [45, 82]]),
      k.ret(14, 22, 5, 40, 15), k.ret(14, 22, 5, 61, 15),
    ]);
    const esp = [[43, 92, 48], [35, 75, 28], [28, 58, 38], [17, 50, 62]].map(([x, y, a]) =>
      k.poli([[-7, 0], [7, 0], [0, 11]]).rotate(a).translate([x, y]));
    const braco = k.traco([[72, 51], [83, 49], [85, 45]], 7);
    return k.uniao([
      corpo.subtract(k.uniao([k.circ(70, 84, 3.6), k.circ(88, 85, 1.9), k.traco([[78, 74.5], [86, 77], [94, 78]], 3.4), k.circ(46, 38, 3.4), k.circ(56, 45, 2.7), k.circ(54, 32, 2.4)])),
      k.uniao(esp).subtract(k.crescer(corpo, 3)), braco,
    ]);
  } },
  borboleta: { nome: 'Borboleta', f: (k) => {
    const cima = k.curva([[55, 55], [60, 74], [74, 90], [90, 92], [97, 80], [92, 64], [78, 54], [62, 51]]);
    const baixo = k.curva([[55, 47], [66, 47], [82, 43], [88, 31], [82, 17], [70, 11], [60, 22], [55, 36]]);
    const asa = k.uniao([
      cima.subtract(k.uniao([k.elip(80, 76, 9, 6.5, 45), k.circ(66, 62, 3)])),
      k.elip(80, 76, 4.6, 2.6, 45),
      baixo.subtract(k.uniao([k.elip(73, 29, 6.5, 8.5, -20)])), k.elip(73, 29, 2.6, 4.4, -20),
    ]);
    const corpo = k.uniao([k.elip(50, 45, 3.6, 24), k.circ(50, 71, 5)]);
    const ant = k.uniao([k.traco([[51, 75], [55, 87], [62, 94]], 3.4), k.circ(62, 94, 3.3)]);
    return k.uniao([k.uniao([asa, espelhar(asa)]).subtract(k.crescer(corpo, 1.6)), corpo, ant.subtract(k.crescer(cima, 3)), espelhar(ant.subtract(k.crescer(cima, 3)))]);
  } },
  flor: { nome: 'Flor', f: (k) => {
    const pet = [];
    for (let i = 0; i < 6; i++) {
      const a = i * 60 + 90;
      const p = k.elip(27, 0, 20, 14.2).subtract(k.traco([[21, 0], [32, 0]], 3.4)).rotate(a).translate([50, 50]);
      pet.push(p);
    }
    const sep = [];
    for (let i = 0; i < 6; i++) { const a = ((i * 60 + 60) * Math.PI) / 180; sep.push(k.traco([[50, 50], [50 + 60 * Math.cos(a), 50 + 60 * Math.sin(a)]], 3.4)); }
    return k.uniao([k.uniao(pet).subtract(k.uniao([k.circ(50, 50, 15.5), ...sep])), k.circ(50, 50, 11.8)]);
  } },
  laco: { nome: 'Laço', f: (k) => {
    const alca = k.curva([[56, 60], [68, 74], [84, 82], [95, 78], [97, 62], [95, 47], [84, 42], [68, 49], [56, 56]]);
    const furo = k.curva([[68, 61], [78, 69], [87, 70], [88, 61], [86, 53], [77, 54]]);
    const fita = k.poli([[53, 50], [62, 47], [82, 14], [71, 17], [63, 8]]);
    const lado = k.uniao([alca.subtract(furo), k.crescer(k.crescer(fita, -1.5), 1.5).subtract(k.crescer(alca, 3.4))]);
    const no = k.ret(17, 21, 7, 50, 59);
    return k.uniao([k.uniao([lado, espelhar(lado)]).subtract(k.crescer(no, 3.4)), no]);
  } },
  coracao: { nome: 'Coração', f: (k) => {
    const p = [];
    for (let i = 0; i < 90; i++) { const t = (i / 90) * 2 * Math.PI; p.push([50 + 2.85 * 16 * Math.sin(t) ** 3, 55 + 2.85 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); }
    const c = k.crescer(k.crescer(k.poli(p), -3), 3);
    return c.subtract(k.uniao([k.traco([[17, 58], [18, 68], [24, 76]], 5), k.circ(33, 80.5, 2.6)]));
  } },
  estrela: { nome: 'Estrela', f: (k) => {
    const p = [];
    for (let i = 0; i < 10; i++) { const a = ((90 + i * 36) * Math.PI) / 180, r = i % 2 ? 25 : 50; p.push([50 + r * Math.cos(a), 47 + r * Math.sin(a)]); }
    const e = k.crescer(k.crescer(k.poli(p), -5), 9);
    const rosto = k.uniao([k.elip(40, 53, 3, 4.6), k.elip(60, 53, 3, 4.6), k.traco([[41, 40], [45, 36.5], [50, 35.3], [55, 36.5], [59, 40]], 3.6)]);
    return e.subtract(rosto);
  } },
  futebol: { nome: 'Futebol', f: (k) => {
    const R = 47, pent = (r, ang, x = 50, y = 50) => k.poli([0, 1, 2, 3, 4].map((i) => { const a = ((ang + i * 72) * Math.PI) / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; }));
    const bola = k.circ(50, 50, R), cortes = [pent(15.5, 90)];
    for (let i = 0; i < 5; i++) {
      const a = ((90 + i * 72) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      cortes.push(k.traco([[50 + 14 * c, 50 + 14 * s], [50 + 32 * c, 50 + 32 * s]], 3.6));
      cortes.push(pent(14.5, 90 + i * 72 + 180, 50 + 45 * c, 50 + 45 * s));
      const b1 = a - 0.27, b2 = a + 0.27, m1 = a - Math.PI / 5, m2 = a + Math.PI / 5;
      for (const [b, m] of [[b1, m1], [b2, m2]]) cortes.push(k.traco([[50 + 37 * Math.cos(b), 50 + 37 * Math.sin(b)], [50 + 31.5 * Math.cos(m), 50 + 31.5 * Math.sin(m)]], 3.6));
          }
    return bola.subtract(k.uniao(cortes).intersect(k.circ(50, 50, R - 4)));
  } },
  videogame: { nome: 'Controle de videogame', f: (k) => {
    const c = k.curva([[28, 74], [40, 71], [60, 71], [72, 74], [86, 70], [95, 50], [97, 30], [90, 21], [80, 24], [70, 37], [50, 39], [30, 37], [20, 24], [10, 21], [3, 30], [5, 50], [14, 70]]);
    const cruz = k.uniao([k.ret(17, 6, 1.5, 28, 56), k.ret(6, 17, 1.5, 28, 56)]);
    const bot = [[72, 63.5], [72, 48.5], [64.5, 56], [79.5, 56]].map(([x, y]) => k.circ(x, y, 3.3));
    const gat = k.uniao([k.ret(17, 6, 3, 24, 82), k.ret(17, 6, 3, 76, 82)]);
    return k.uniao([c.subtract(k.uniao([cruz, ...bot, k.ret(9, 3.6, 1.7, 50, 62), k.circ(43, 47, 3.2), k.circ(57, 47, 3.2), k.crescer(gat, 3)])), gat]);
  } },
  foguete: { nome: 'Foguete', f: (k) => {
    const casco = k.curva([[50, 99], [61, 86], [67, 68], [67, 48], [62, 32], [50, 30], [38, 32], [33, 48], [33, 68], [39, 86]]);
    const faixa = k.traco([[25, 78], [75, 78]], 3.6);
    const barb = k.curva([[69, 54], [80, 44], [84, 28], [82, 20], [72, 28], [64, 33]]);
    const fogo = k.curva([[41, 26], [59, 26], [61, 18], [55, 12], [50, 1], [45, 12], [39, 18]]);
    const foguinho = k.elip(50, 19, 3.4, 5);
    const r = k.uniao([casco.subtract(k.uniao([faixa, k.circ(50, 60, 10.5)])), k.circ(50, 60, 6.6), barb.subtract(k.crescer(casco, 3.4)), espelhar(barb).subtract(k.crescer(casco, 3.4)), fogo.subtract(k.uniao([k.crescer(casco, 3.4), foguinho]))]);
    return r.translate([-50, -50]).rotate(-32).translate([50, 50]);
  } },
  astronauta: { nome: 'Astronauta', f: (k) => {
    const cap = k.circ(50, 65, 32), visor = k.ret(46, 34, 16, 50, 65), dentro = k.ret(38.5, 26.5, 12.5, 50, 65);
    const traje = k.curva([[20, 2], [80, 2], [86, 14], [80, 30], [66, 40], [34, 40], [20, 30], [14, 14]]);
    const fone = k.ret(8, 19, 3.5, 87.5, 65);
    return k.uniao([
      cap.subtract(visor), dentro.subtract(k.uniao([k.traco([[38, 71], [46, 74]], 4.2), k.circ(53, 73.5, 2.2)])),
      fone, espelhar(fone),
      traje.intersect(k.ret(100, 60, 0, 50, 32)).subtract(k.uniao([k.crescer(cap, 3.6), k.ret(25, 13, 3, 50, 15)])),
      k.ret(17.5, 5.5, 1.5, 50, 15), 
    ]);
  } },
  patinha: { nome: 'Patinha', f: (k) => k.uniao([
    k.curva([[50, 52], [62, 46], [71, 33], [76, 20], [70, 10], [58, 11], [50, 14], [42, 11], [30, 10], [24, 20], [29, 33], [38, 46]]),
    k.elip(36, 77, 10.5, 15, 8), k.elip(64, 77, 10.5, 15, -8), k.elip(13.5, 54, 9.5, 13.5, 22), k.elip(86.5, 54, 9.5, 13.5, -22),
  ]) },
  gato: { nome: 'Gato', f: (k) => {
    const cab = k.uniao([k.curva([[50, 74], [70, 72], [88, 58], [92, 38], [82, 18], [62, 9], [50, 8], [38, 9], [18, 18], [8, 38], [12, 58], [30, 72]]),
      k.crescer(k.poli([[14, 50], [15, 89], [46, 68]]), 3), k.crescer(k.poli([[86, 50], [85, 89], [54, 68]]), 3)]);
    const or = k.poli([[21, 66], [21, 80], [32, 71]]);
    const big = k.uniao([k.traco([[4, 37], [20, 36]], 3.4), k.traco([[6, 24], [21, 27]], 3.4)]);
    const boca = k.uniao([k.traco([[50, 29], [50, 24], [44, 20], [38, 22]], 3.4), k.traco([[50, 24], [56, 20], [62, 22]], 3.4)]);
    const listra = k.uniao([k.traco([[50, 73], [50, 63]], 4), k.traco([[41, 73], [42, 66]], 3.6), k.traco([[59, 73], [58, 66]], 3.6)]);
    return cab.subtract(k.uniao([k.elip(31, 43, 5.2, 7), k.elip(69, 43, 5.2, 7), k.crescer(k.poli([[45, 34], [55, 34], [50, 29]]), 1.3), boca, big, espelhar(big), k.crescer(or, 1), espelhar(k.crescer(or, 1)), listra]));
  } },
  cachorro: { nome: 'Cachorro', f: (k) => {
    const cab = k.curva([[50, 88], [70, 84], [80, 66], [80, 44], [74, 24], [60, 12], [50, 10], [40, 12], [26, 24], [20, 44], [20, 66], [30, 84]]);
    const or = k.curva([[72, 88], [86, 84], [96, 66], [97, 44], [90, 33], [81, 38], [77, 56], [71, 72], [65, 82]]);
    const foc = k.uniao([k.elip(50, 45, 8.5, 6.2), k.traco([[50, 42], [50, 32], [42, 27], [35, 30]], 3.4), k.traco([[50, 32], [58, 27], [65, 30]], 3.4)]);
    const ling = k.uniao([k.ret(13, 12, 5.5, 50, 19.5)]);
    const olho = k.circ(64, 61, 4.6);
    return k.uniao([
      cab.subtract(k.uniao([k.crescer(or, 3.4), espelhar(k.crescer(or, 3.4)), foc, k.circ(36, 61, 4.6), olho, k.traco([[60, 72.5], [67, 73]], 3.4), k.traco([[40, 72.5], [33, 73]], 3.4), k.crescer(ling, 3.2)])),
      or, espelhar(or), ling,
    ]);
  } },
  unicornio: { nome: 'Unicórnio', f: (k) => {
    const cab = k.curva([[44, 74], [54, 77], [64, 70], [74, 56], [88, 42], [92, 31], [86, 22], [75, 21], [65, 28], [60, 24], [60, 4], [22, 4], [24, 28], [28, 50], [34, 66]]);
    const orelha = k.crescer(k.poli([[36, 72], [38, 90], [50, 76]]), 1.6);
    const chifre = k.poli([[54, 78], [66, 71], [80, 101]]);
    const lis = k.uniao([k.traco([[54, 85.5], [76, 78]], 3.4), k.traco([[60, 95], [80, 86]], 3.4)]);
    const crina = [k.elip(27, 77, 10, 8, 50), k.elip(16, 60, 11, 8.6, 70), k.elip(12, 41, 11.5, 8.6, 85), k.elip(12, 21, 11.5, 8.8, 95)];
    const sep = crina.slice(0, 3).map((c, i) => k.crescer(crina[i + 1], 3).intersect(c));
    const crinas = k.uniao(crina.map((c, i) => (i < 3 ? c.subtract(sep[i]) : c)));
    const base = k.crescer(k.uniao(crina), 3.2);
    return k.uniao([
      cab.subtract(k.uniao([base, k.crescer(orelha, 3.2), k.elip(57, 56, 3.4, 5, -10), k.circ(83, 34, 2.4), k.traco([[74, 28], [80, 27.5]], 3.2)])),
      orelha.subtract(base), chifre.subtract(k.uniao([lis, k.crescer(cab, 3), k.crescer(orelha, 3)])), crinas,
    ]);
  } },
  bruxinho: { nome: 'Bruxinho', f: (k) => {
    // tema genérico de magia: chapéu pontudo, varinha e estrelas
    const est = (x, y, r) => k.crescer(k.poli(Array.from({ length: 10 }, (_, i) => { const a = ((90 + i * 36) * Math.PI) / 180, q = i % 2 ? r * 0.48 : r; return [x + q * Math.cos(a), y + q * Math.sin(a)]; })), 0.8);
    const cone = k.curva([[20, 30], [26, 48], [33, 68], [44, 84], [60, 93], [74, 90], [78, 82], [68, 82], [62, 76], [65, 62], [70, 46], [74, 30], [47, 26]]);
    const aba = k.elip(47, 21, 45, 11);
    const faixa = k.uniao([k.traco([[10, 38], [30, 34.5], [47, 33.5], [64, 34.5], [90, 38]], 3.6), k.traco([[10, 50], [30, 46.5], [47, 45.5], [64, 46.5], [90, 50]], 3.6)]);
    const fivela = k.ret(15, 17, 3, 47, 39.5);
    const varinha = k.traco([[82, 38], [92, 58]], 4.6);
    return k.uniao([
      cone.subtract(k.uniao([k.crescer(aba, 3.4), faixa, k.crescer(fivela, 3), est(48, 64, 7.5)])),
      fivela.subtract(k.ret(6, 7.5, 1.5, 47, 39.5)), aba,
      varinha.subtract(k.uniao([k.crescer(aba, 3), k.crescer(cone, 3)])), est(95, 71, 9), est(14, 72, 7.5), est(24, 90, 5.5),
    ]);
  } },
  // Tema de magia: desenhos próprios. Nada de símbolos ou personagens de marcas registradas.
  'oculos-raio': { nome: 'Óculos e raio', f: (k) => {
    const aro = (x) => k.circ(x, 34, 25).subtract(k.circ(x, 34, 17)), brilho = (x) => k.traco([[x - 7, 31], [x + 1, 41]], 4.2);
    const raio = k.crescer(k.poli([[58, 112], [36, 84], [49, 84], [42, 58], [66, 90], [53, 90], [68, 112]]), 1.2);
    return k.uniao([aro(23), aro(77), k.traco([[44, 40], [50, 44], [56, 40]], 8), k.traco([[3, 48], [-6, 57]], 7.5), k.traco([[97, 48], [106, 57]], 7.5), brilho(23), brilho(77), raio]);
  } },
  raio: { nome: 'Raio', f: (k) => k.crescer(k.poli([[60, 100], [22, 46], [46, 46], [34, 0], [80, 60], [54, 60], [76, 100]]), 1.5) },
  coruja: { nome: 'Coruja', f: (k) => {
    const corpo = k.uniao([k.curva([[50, 88], [72, 84], [84, 66], [84, 40], [74, 16], [50, 6], [26, 16], [16, 40], [16, 66], [28, 84]]), k.poli([[20, 98], [44, 84], [22, 66]]), k.poli([[80, 98], [56, 84], [78, 66]])]);
    const olho = (x) => k.circ(x, 64, 13), asa = (x, s) => k.traco([[x, 48], [x + 5 * s, 34], [x + 13 * s, 22]], 3.8);
    const bico = k.crescer(k.poli([[45, 55], [55, 55], [50, 45]]), 1);
    const penas = k.uniao([[42, 34], [58, 34], [50, 23]].map(([x, y]) => k.traco([[x - 5, y + 3], [x, y - 2], [x + 5, y + 3]], 3.6)));
    return k.uniao([corpo.subtract(k.uniao([olho(35), olho(65), k.crescer(bico, 3), asa(25, 1), asa(75, -1), penas])), k.circ(35, 64, 7.5), k.circ(65, 64, 7.5), bico]);
  } },
  pocao: { nome: 'Poção mágica', f: (k) => {
    const vidro = k.uniao([k.circ(50, 34, 33), k.ret(22, 34, 3, 50, 70)]);
    const liquido = k.circ(50, 34, 25.5).subtract(k.ret(80, 40, 0, 50, 61)), dentro = k.uniao([k.circ(50, 34, 25.5), k.ret(13, 30, 1, 50, 66)]);
    return k.uniao([vidro.subtract(dentro), liquido.subtract(k.uniao([k.circ(41, 28, 4.6), k.circ(57, 20, 3.6), k.circ(60, 32, 3)])), k.ret(32, 7.5, 3, 50, 86), k.ret(17, 9, 3, 50, 97), k.circ(50, 52, 4.4)]);
  } },
  livro: { nome: 'Livro de feitiços', f: (k) => {
    const est = k.crescer(k.poli(Array.from({ length: 10 }, (_, i) => { const a = ((90 + i * 36) * Math.PI) / 180, q = i % 2 ? 7.5 : 16; return [57 + q * Math.cos(a), 56 + q * Math.sin(a)]; })), 0.8);
    return k.uniao([k.ret(78, 96, 8, 50, 50).subtract(k.uniao([k.traco([[25, 104], [25, 18]], 3.8), k.traco([[17, 17], [92, 17]], 3.8), est, k.circ(38, 84, 3.4), k.circ(76, 84, 3.4), k.circ(38, 30, 3.4), k.circ(76, 30, 3.4)]))]);
  } },
  varinha: { nome: 'Varinha mágica', f: (k) => {
    const est = (x, y, r) => k.crescer(k.poli(Array.from({ length: 10 }, (_, i) => { const a = ((90 + i * 36) * Math.PI) / 180, q = i % 2 ? r * 0.48 : r; return [x + q * Math.cos(a), y + q * Math.sin(a)]; })), 1);
    const grande = est(66, 68, 27), haste = k.traco([[8, 8], [54, 56]], 10);
    return k.uniao([haste.subtract(k.uniao([k.crescer(grande, 3.4), k.traco([[16, 28], [30, 14]], 3.8)])), grande, est(24, 78, 10), est(86, 26, 10), k.circ(52, 22, 4), k.circ(12, 52, 4)]);
  } },
  aviao: { nome: 'Avião', f: (k) => {
    const nariz = k.curva([[50, 104], [57, 97], [60, 84], [60, 20], [55, 4], [50, 0], [45, 4], [40, 20], [40, 84], [43, 97]]);
    const asa = k.crescer(k.poli([[60, 68], [103, 40], [103, 30], [60, 42]]), 2), cauda = k.crescer(k.poli([[58, 20], [76, 9], [76, 2], [56, 8]]), 1.6), motor = k.ret(7, 15, 3, 80, 57);
    const lado = k.uniao([asa.subtract(k.uniao([k.crescer(nariz, 3.2), k.crescer(motor, 3)])), cauda.subtract(k.crescer(nariz, 3.2)), motor]);
    const janelas = k.uniao([k.traco([[45, 88], [50, 91], [55, 88]], 4), ...[72, 60, 48, 36].map((y) => k.circ(50, y, 2.7))]);
    return k.uniao([nariz.subtract(janelas), lado, espelhar(lado)]).rotate(-35);
  } },
  carro: { nome: 'Carro', f: (k) => {
    const corpo = k.curva([[2, 24], [3, 42], [12, 50], [24, 53], [34, 70], [44, 75], [64, 75], [74, 69], [83, 52], [96, 47], [99, 36], [98, 24], [90, 20], [10, 20]]), roda = (x) => k.circ(x, 20, 12.5);
    const v1 = k.crescer(k.poli([[33, 53], [40, 66], [51, 67], [51, 53]]), 1.2), v2 = k.crescer(k.poli([[58, 53], [58, 67], [66, 66], [74, 53]]), 1.2);
    return k.uniao([corpo.subtract(k.uniao([v1, v2, k.circ(25, 20, 16), k.circ(76, 20, 16), k.traco([[46, 42], [54, 42]], 3.8), k.circ(92, 38, 3.4)])), ...[25, 76].map((x) => roda(x).subtract(k.circ(x, 20, 5)))]);
  } },
  planeta: { nome: 'Planeta', f: (k) => {
    const bola = k.circ(50, 50, 33), anel = k.elip(50, 50, 56, 17, 20).subtract(k.elip(50, 50, 44, 7.5, 20));
    const atras = k.poli([[-30, 21], [130, 79], [130, 150], [-30, 150]]).intersect(k.circ(50, 50, 36.4)), frente = anel.subtract(atras);
    return k.uniao([bola.subtract(k.uniao([k.crescer(frente, 3.4), k.circ(38, 69, 4.6), k.circ(55, 72, 3), k.circ(58, 27, 3.6)])), frente]);
  } },
  tulipa: { nome: 'Tulipa', f: (k) => {
    const meio = k.curva([[50, 102], [60, 88], [64, 72], [59, 57], [50, 52], [41, 57], [36, 72], [40, 88]]), lado = k.curva([[25, 96], [40, 86], [52, 66], [50, 50], [36, 50], [26, 60], [22, 76]]);
    const folha = k.curva([[53, 2], [58, 20], [70, 33], [86, 40], [82, 20], [70, 6]]), cabo = k.traco([[50, 45], [50, 2]], 6.5);
    const petala = lado.subtract(k.crescer(meio, 3.4)); const f = folha.subtract(k.crescer(cabo, 3));
    return k.uniao([meio, petala, espelhar(petala), cabo, f, espelhar(f)]);
  } },
  rosa: { nome: 'Rosa', f: (k) => {
    const flor = k.uniao([k.circ(50, 70, 26), k.circ(33, 64, 17), k.circ(67, 64, 17), k.circ(50, 55, 19)]);
    const espiral = k.traco(Array.from({ length: 40 }, (_, i) => { const a = i * 0.29, r = 2 + i * 0.4; return [50 + r * Math.cos(a), 72 + r * Math.sin(a)]; }), 3.8);
    const cabo = k.traco([[50, 36], [49, 20], [50, 0]], 6.5), folha = k.curva([[54, 12], [62, 25], [76, 30], [88, 28], [80, 14], [66, 8]]).subtract(k.traco([[62, 16], [76, 23]], 3.6));
    const f = folha.subtract(k.crescer(cabo, 3));
    return k.uniao([flor.subtract(k.uniao([espiral, k.traco([[18, 62], [30, 50], [44, 44]], 3.6), k.traco([[82, 62], [70, 50], [56, 44]], 3.6)])), cabo.subtract(k.crescer(flor, 3)), f, espelhar(f)]);
  } },
};

export const LISTA_DESENHOS = [{ id: 'nenhum', nome: 'Sem desenho' }, ...Object.entries(DESENHOS).map(([id, d]) => ({ id, nome: d.nome }))];

/**
 * Monta um desenho no tamanho pedido (maior lado, em mm), já limpo para o bico de 0,4 mm.
 * Devolve { cheio, borda }: `borda` é a silhueta que fica por baixo no modo de duas cores.
 */
export function montarDesenho(k, id, tamanho, folga = 0.9) {
  const d = DESENHOS[id];
  if (!d) return null;
  let c = d.f(k);
  const b = k.caixa(c), s = tamanho / Math.max(b.w, b.h);
  c = c.translate([-b.cx, -b.cy]).scale(s);
  const cheio = k.imprimivel(c);
  // fecha vãos até a silhueta virar uma peça só
  let borda;
  for (const f of [0.5, 1, 1.6, 2.4, 3.5]) { borda = k.semFuros(k.crescer(k.crescer(cheio, folga + f), -f)).simplify(0.01); if (borda.decompose().length === 1) break; }
  return { cheio, borda, caixa: k.caixa(borda) };
}
