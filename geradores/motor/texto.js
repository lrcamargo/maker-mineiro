/* ============================================================================
   MAKER MINEIRO — texto para impressão 3D
   Converte nomes (com acentos) em contornos, ajusta ao espaço disponível e
   garante espessura mínima para o bico de 0,4 mm.
   ========================================================================== */
import { LINHA_MIN } from './nucleo.js';

export const FONTES = [
  { id: 'fredoka', nome: 'Fredoka', arquivo: 'fredoka.ttf' },
  { id: 'lilita', nome: 'Lilita One', arquivo: 'lilita.ttf' },
  { id: 'baloo', nome: 'Baloo', arquivo: 'baloo.ttf' },
  { id: 'luckiest', nome: 'Luckiest Guy', arquivo: 'luckiest.ttf' },
  { id: 'pacifico', nome: 'Pacifico', arquivo: 'pacifico.ttf' },
  { id: 'nunito', nome: 'Nunito', arquivo: 'nunito.ttf' },
];
const ALTURA_X_MIN = 2.6;           // menor altura de letra minúscula legível, em mm

export const normalizarNome = (s, max = 24) => String(s ?? '').normalize('NFC').replace(/[\u2018\u2019`´]/g, "'").replace(/\s+/g, ' ').trimStart().slice(0, max);

/** Caracteres que a fonte não tem (emoji, por exemplo). */
export function naoSuportados(fonte, s) {
  return [...new Set([...s].filter((c) => c !== ' ' && fonte.charToGlyphIndex(c) === 0))];
}

export function criarTexto(k, fontes) {
  const cache = new Map();
  function glifo(f, idFonte, c) {
    const chave = idFonte + c;
    if (cache.has(chave)) return cache.get(chave);
    const pol = []; let at = null, x = 0, y = 0;
    const N = 7;
    for (const m of f.charToGlyph(c).getPath(0, 0, 100).commands) {
      if (m.type === 'M') { at = [[m.x, -m.y]]; pol.push(at); }
      else if (m.type === 'L') at.push([m.x, -m.y]);
      else if (m.type === 'Q') for (let i = 1; i <= N; i++) { const t = i / N, u = 1 - t; at.push([u * u * x + 2 * u * t * m.x1 + t * t * m.x, -(u * u * y + 2 * u * t * m.y1 + t * t * m.y)]); }
      else if (m.type === 'C') for (let i = 1; i <= N; i++) { const t = i / N, u = 1 - t; at.push([u ** 3 * x + 3 * u * u * t * m.x1 + 3 * u * t * t * m.x2 + t ** 3 * m.x, -(u ** 3 * y + 3 * u * u * t * m.y1 + 3 * u * t * t * m.y2 + t ** 3 * m.y)]); }
      if (m.type !== 'Z') { x = m.x; y = m.y; }
    }
    const area = (p) => p.reduce((a, [x1, y1], i) => { const [x2, y2] = p[(i + 1) % p.length]; return a + x1 * y2 - x2 * y1; }, 0);
    const uteis = pol.filter((p) => p.length > 2 && Math.abs(area(p)) > 1);
    const maior = uteis.reduce((a, p) => (Math.abs(area(p)) > Math.abs(a) ? area(p) : a), 0);
    // a loja guarda só os pontos: objetos do WASM não sobrevivem à troca do módulo
    const r = uteis.map((p) => (maior < 0 ? [...p].reverse() : p));
    cache.set(chave, r);
    return r;
  }
  /** Uma linha em corpo 100, começando em x=0 na linha de base. */
  function linha(idFonte, s) {
    const f = fontes[idFonte], g = []; let x = 0, ant = null;
    for (const c of s) {
      const gl = f.charToGlyph(c);
      if (ant) x += (f.getKerningValue(ant, gl) || 0) * (100 / f.unitsPerEm);
      const p = glifo(f, idFonte, c);
      if (p.length) g.push(k.CS.union([p]).translate([x, 0]));
      x += gl.advanceWidth * (100 / f.unitsPerEm) + (idFonte === 'pacifico' ? 0 : 2);
      ant = gl;
    }
    return g.length ? k.uniao(g) : null;
  }
  const alturaX = (idFonte) => { const p = glifo(fontes[idFonte], idFonte, 'x'); const ys = p.flat().map((q) => q[1]); return ys.length ? Math.max(...ys) - Math.min(...ys) : 50; };

  /**
   * Encaixa o texto em uma área L x A (mm), centrado na origem.
   * Usa duas linhas quando isso deixa as letras maiores.
   */
  function encaixar(s, idFonte, L, A, { duasLinhas = true, maxAltura = Infinity } = {}) {
    const avisos = []; s = s.trim();
    const f = fontes[idFonte], ruins = naoSuportados(f, s);
    if (ruins.length) { avisos.push({ nivel: 'erro', texto: `Esta fonte não tem o caractere ${ruins.join(' ')}. Troque ou apague.` }); s = [...s].filter((c) => !ruins.includes(c)).join('').trim(); }
    if (!s) return { cs: null, avisos };
    const opcoes = [[s]], pal = s.split(' ');
    if (duasLinhas) for (let i = 1; i < pal.length; i++) opcoes.push([pal.slice(0, i).join(' '), pal.slice(i).join(' ')]);
    let melhor = null;
    for (const o of opcoes) {
      const ls = o.map((t) => linha(idFonte, t)).filter(Boolean);
      if (!ls.length) continue;
      const esp = f.ascender / f.unitsPerEm > 1.1 ? 92 : 86;
      const cs = k.uniao(ls.map((l, i) => { const b = k.caixa(l); return l.translate([-b.cx, -i * esp]); }));
      const b = k.caixa(cs), e = Math.min(L / b.w, A / b.h, (maxAltura * o.length) / b.h);
      if (!melhor || e > melhor.e * 1.08) melhor = { cs: cs.translate([-b.cx, -b.cy]), e, linhas: o.length };
    }
    if (!melhor) return { cs: null, avisos };
    const ax = alturaX(idFonte) * melhor.e;
    let cs = melhor.cs.scale(melhor.e).simplify(0.008);
    // engrossa só o necessário para nenhum traço ficar mais fino que o bico
    const orig = cs.area();
    for (const g of [0, 0.06, 0.12, 0.18]) {
      const t = k.crescer(cs, g, 24), ab = k.crescer(k.crescer(t, -LINHA_MIN / 2), LINHA_MIN / 2);
      if (ab.area() > t.area() * 0.965 || g === 0.18) { cs = t; break; }
    }
    if (ax < ALTURA_X_MIN * 0.72) avisos.push({ nivel: 'erro', texto: 'O nome ficou pequeno demais para imprimir. Use um nome mais curto ou uma peça maior.' });
    else if (ax < ALTURA_X_MIN) avisos.push({ nivel: 'atencao', texto: 'As letras ficaram pequenas. Um nome mais curto, ou uma peça maior, melhora a leitura.' });
    const final = k.caixa(cs);
    if (final.w > L + 0.4 || final.h > A + 0.4) cs = cs.scale(Math.min(L / final.w, A / final.h));
    return { cs, avisos, alturaX: ax, linhas: melhor.linhas, orig };
  }
  return { encaixar };
}
