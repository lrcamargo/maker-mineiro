/* Peças reutilizadas por vários produtos: relevo do nome, do desenho, zíper e argola. */
import { CAMADA, camadas, limitar } from '../motor/nucleo.js';
import { montarDesenho } from '../motor/desenhos.js';

// Alturas de relevo (múltiplos de 0,2 mm para gastar o mínimo de trocas de cor)
export const RELEVO = { nome: 0.8, borda: 0.4, cheio: 0.6 };
export const RELEVO_FINO = { nome: 0.6, borda: 0.4, cheio: 0.4 };

/** Junta as peças de um produto, separadas por função (e por cor). */
export class Pecas {
  constructor(k) { this.k = k; this.base = []; this.nome = []; this.desenho = []; this.borda = []; this.avisos = []; }
  avisar(l) { for (const a of l) if (!this.avisos.some((b) => b.texto === a.texto)) this.avisos.push(a); }
  /** Nome em relevo dentro de uma área retangular. */
  texto(txt, cfg, s, x, y, L, A, z, op = {}) {
    const t = txt.encaixar(s, cfg.fonte, L, A, op); this.avisar(t.avisos);
    if (!t.cs) return null;
    const cs = (op.girar ? t.cs.rotate(op.girar) : t.cs).translate([x, y]);
    this.nome.push(this.k.ext(cs, (op.relevo || RELEVO).nome, z));
    return { ...t, cs };
  }
  /** Desenho em relevo. Uma cor: só as ilhas. Duas cores: silhueta por baixo + ilhas por cima. */
  figura(cfg, x, y, tam, z, op = {}) {
    if (!cfg.desenho || cfg.desenho === 'nenhum' || tam < 6) return null;
    const d = montarDesenho(this.k, cfg.desenho, cfg.modoDesenho === 'duas' ? tam - 1.8 : tam), R = op.relevo || RELEVO;
    if (!d) return null;
    const mv = (c) => (op.girar ? c.rotate(op.girar) : c).translate([x, y]);
    if (cfg.modoDesenho === 'duas') {
      this.borda.push(this.k.ext(mv(d.borda), R.borda, z));
      this.desenho.push(this.k.ext(mv(d.cheio), R.cheio, z + R.borda));
    } else this.desenho.push(this.k.ext(mv(d.cheio), R.nome, z));
    if (tam < 11) this.avisar([{ nivel: 'atencao', texto: 'O desenho está pequeno e pode perder detalhes. Aumente a peça para um resultado melhor.' }]);
    return d;
  }
  /** Desenho à esquerda e nome à direita, lado a lado, centralizados em uma área. */
  linha(txt, cfg, x, y, L, A, z, op = {}) {
    const tem = cfg.desenho && cfg.desenho !== 'nenhum', nome = (cfg.nome || '').trim();
    if (!nome) { this.figura(cfg, x, y, Math.min(A, L), z, op); return; }
    if (!tem) { this.texto(txt, cfg, nome, x, y, L, A * (op.alturaNome || 0.8), z, op); return; }
    const td = Math.min(A, L * 0.36, op.maxDesenho || 99), vao = 2;
    const d = montarDesenho(this.k, cfg.desenho, td), ld = d.caixa.w;
    const t = txt.encaixar(nome, cfg.fonte, L - ld - vao, A * (op.alturaNome || 0.8), op);
    const lt = t.cs ? this.k.caixa(t.cs).w : 0, tot = ld + vao + lt;
    this.figura(cfg, x - tot / 2 + ld / 2, y, td, z, op);
    this.texto(txt, cfg, nome, x - tot / 2 + ld + vao + lt / 2, y, L - ld - vao, A * (op.alturaNome || 0.8), z, op);
  }
  /** Fecha o produto: um sólido por função. */
  fechar(info = {}) {
    const M = this.k.M, out = {};
    for (const p of ['base', 'borda', 'desenho', 'nome']) if (this[p].length) out[p] = this[p].length === 1 ? this[p][0] : M.union(this[p]);
    return { pecas: out, avisos: this.avisos, info };
  }
}

/**
 * Zíper: canal rebaixado com dentes, ao longo de uma linha.
 * Devolve { canal, dentes } em 2D. O canal é cortado da peça e os dentes voltam em relevo.
 */
export function ziper(k, pts, { largura = 2.4, passo = 1.9 } = {}) {
  const canal = k.traco(pts, largura), dentes = [];
  let resto = passo / 2;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], d = Math.hypot(bx - ax, by - ay), ang = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
    while (resto <= d) { const t = resto / d; dentes.push(k.CS.square([0.95, largura - 1], true).rotate(ang).translate([ax + (bx - ax) * t, ay + (by - ay) * t])); resto += passo; }
    resto -= d;
  }
  return { canal, dentes: k.uniao(dentes) };
}
/** Puxador do zíper (peça em relevo, grossa o bastante para não quebrar). */
export const puxador = (k, x, y, ang = 0, e = 1) => k.uniao([k.ret(2.8 * e, 2.6 * e, 0.7), k.ret(2 * e, 4.6 * e, 0.9, 0, -3 * e)]).rotate(ang).translate([x, y]);

/** Alça fechada que também recebe a argola metálica. `furo` = [largura, altura] do vão. */
export function alca(k, x, y, furo, parede) {
  const [w, h] = furo, r = Math.min(w, h) / 2;
  return { cheio: k.ret(w + 2 * parede, h + 2 * parede, r + parede, x, y), vao: k.ret(w, h, r, x, y) };
}
export const olhal = (k, x, y, furo = 4.6, parede = 2.6) => ({ cheio: k.circ(x, y, furo / 2 + parede), vao: k.circ(x, y, furo / 2) });

/** Alojamento interno do NFC: a etiqueta entra durante uma pausa e fica lacrada dentro da peça. */
export function bolsoNFC(k, cfg, x, y, zPiso = 1.2) {
  const d = limitar(cfg.nfcDiametro ?? 25, 18, 32) + 0.8, h = camadas(limitar(cfg.nfcEspessura ?? 0.4, 0.2, 1.6) + 0.15);
  const topo = Math.round((zPiso + h) / CAMADA) * CAMADA;
  return { solido: k.ext(k.circ(x, y, d / 2), h, zPiso), diametro: d, altura: h, pausaZ: +topo.toFixed(2), pausaCamada: Math.round(topo / CAMADA) + 1 };
}
/** Símbolo de aproximação, gravado nas costas para mostrar onde encostar o celular. */
export function ondasNFC(k, x, y, e = 1) {
  const l = [k.circ(-4 * e, 0, 1.2 * e)];
  for (const r of [3.4, 6, 8.6]) { const p = []; for (let a = -42; a <= 42; a += 7) p.push([(-4 + r * Math.cos((a * Math.PI) / 180)) * e, r * Math.sin((a * Math.PI) / 180) * e]); l.push(k.traco(p, 1.1 * e)); }
  return k.uniao(l).translate([x - 0.3 * e, y]);
}
