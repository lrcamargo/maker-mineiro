/* ============================================================================
   MAKER MINEIRO — núcleo geométrico
   Envolve o Manifold (WASM), que só produz sólidos fechados. A mesma geometria
   criada aqui alimenta a visualização 3D, o STL e o 3MF.
   Unidades: milímetros. Z=0 é a mesa da impressora.
   ========================================================================== */

export const CAMADA = 0.2;          // altura de camada de projeto
export const LINHA_MIN = 0.45;      // largura mínima de um traço (bico 0,4)
export const VAO_MIN = 0.4;         // menor vão que a impressora consegue abrir

/** Arredonda uma altura para múltiplo da camada. */
export const camadas = (mm) => Math.max(1, Math.round(mm / CAMADA)) * CAMADA;
export const limitar = (v, min, max) => Math.min(max, Math.max(min, Number.isFinite(+v) ? +v : min));

/** Cria o conjunto de ferramentas a partir do módulo WASM já iniciado. */
export function criarKit(wasm) {
  const { CrossSection: CS, Manifold: M } = wasm;
  const Q = 64;

  const uniao = (l) => { l = l.flat().filter(Boolean); return l.length === 1 ? l[0] : CS.union(l); };
  const vazio = () => CS.square([0, 0]);
  const circ = (x, y, r, q = Q) => CS.circle(r, q).translate([x, y]);
  const elip = (x, y, rx, ry, ang = 0) => CS.circle(1, Q).scale([rx, ry]).rotate(ang).translate([x, y]);
  const poli = (p) => {
    let a = 0;
    for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; }
    return CS.union([[a < 0 ? [...p].reverse() : p]]);
  };
  /** Curva fechada e suave que passa por todos os pontos (Catmull-Rom centrípeta). */
  const curva = (p, n = 10) => {
    const out = [], L = p.length;
    for (let i = 0; i < L; i++) {
      const P = [p[(i - 1 + L) % L], p[i], p[(i + 1) % L], p[(i + 2) % L]];
      const t = [0];
      for (let k = 1; k < 4; k++) t[k] = t[k - 1] + Math.max(1e-4, Math.sqrt(Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])));
      const mix = (a, b, ta, tb, u) => [0, 1].map((d) => (a[d] * (tb - u) + b[d] * (u - ta)) / (tb - ta));
      for (let s = 0; s < n; s++) {
        const u = t[1] + ((t[2] - t[1]) * s) / n;
        const a1 = mix(P[0], P[1], t[0], t[1], u), a2 = mix(P[1], P[2], t[1], t[2], u), a3 = mix(P[2], P[3], t[2], t[3], u);
        out.push(mix(mix(a1, a2, t[0], t[2], u), mix(a2, a3, t[1], t[3], u), t[1], t[2], u));
      }
    }
    return poli(out);
  };
  /** Traço de pontas redondas. */
  const traco = (pts, w) => {
    const cs = pts.map(([x, y]) => circ(x, y, w / 2, 24));
    return pts.length === 1 ? cs[0] : uniao(cs.slice(1).map((c, i) => CS.hull([cs[i], c])));
  };
  const ret = (w, h, r = 0, x = 0, y = 0) => {
    r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01);
    if (r <= 0) return CS.square([w, h], true).translate([x, y]);
    return CS.hull([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => circ(x + a * (w / 2 - r), y + b * (h / 2 - r), r)));
  };
  const crescer = (cs, d, q = 40) => (Math.abs(d) < 1e-6 ? cs : cs.offset(d, 'Round', 2, q));
  /** Remove traços mais finos que `min` e fecha vãos menores que `vao`. */
  const imprimivel = (cs, min = LINHA_MIN, vao = VAO_MIN) => {
    const aberto = crescer(crescer(cs, -min / 2 + 0.01), min / 2 - 0.01);
    return crescer(crescer(aberto, vao / 2), -vao / 2).simplify(0.01);
  };
  /** Contorno externo sem furos internos. */
  const semFuros = (cs) => {
    const ext = cs.toPolygons().filter((p) => {
      let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
      return a > 0;
    });
    return ext.length ? CS.union(ext.map((p) => [p])) : vazio();
  };
  const caixa = (cs) => { const b = cs.bounds(); return { x0: b.min[0], y0: b.min[1], x1: b.max[0], y1: b.max[1], w: b.max[0] - b.min[0], h: b.max[1] - b.min[1], cx: (b.max[0] + b.min[0]) / 2, cy: (b.max[1] + b.min[1]) / 2 }; };
  const centrar = (cs, x = 0, y = 0) => { const b = caixa(cs); return cs.translate([x - b.cx, y - b.cy]); };

  const ext = (cs, h, z = 0) => cs.extrude(h).translate([0, 0, z]);
  /** Placa com a borda superior arredondada; funciona com qualquer contorno. */
  const placa = (cs, h, r = 0.8, z = 0, pe = 0.2) => {
    r = Math.min(r, h - 0.4);
    const n = Math.max(1, Math.round(r / CAMADA)), l = [];
    if (pe > 0) l.push(ext(crescer(cs, -pe), pe, z));       // evita o "pé de elefante"
    l.push(ext(cs, h - r - pe, z + pe));
    for (let i = 0; i < n; i++) {
      const y = (i + 1) / n, recuo = r * (1 - Math.sqrt(Math.max(0, 1 - y * y))) * 0.9;
      l.push(ext(crescer(cs, -recuo), r / n, z + h - r + (i * r) / n));
    }
    return M.union(l);
  };
  /** Volume "fofinho" para contornos convexos: casco de fatias finas, borda lisa. */
  const almofada = (cs, h, r, z = 0, pe = 0.3) => {
    const f = [], N = 12, e = 0.01;
    f.push(ext(crescer(cs, -pe), e, z), ext(cs, e, z + pe), ext(cs, e, z + h - r - e));
    for (let i = 1; i <= N; i++) {
      const a = (i / N) * Math.PI / 2;
      f.push(ext(crescer(cs, -r * (1 - Math.cos(a))), e, z + h - r + r * Math.sin(a) - e));
    }
    return M.hull(f);
  };
  return { wasm, CS, M, uniao, vazio, circ, elip, poli, curva, traco, ret, crescer, imprimivel, semFuros, caixa, centrar, ext, placa, almofada };
}
