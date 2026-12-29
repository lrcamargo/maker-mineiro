/* ============================================================================
   MAKER MINEIRO — motor dos geradores
   Funciona igual no navegador (dentro do worker) e no Node (testes).
   ========================================================================== */
import { criarKit, CAMADA, limitar } from './nucleo.js';
import { criarTexto, FONTES, normalizarNome } from './texto.js';
import { DESENHOS } from './desenhos.js';
import { produto, VERSAO_GERADORES } from '../produtos/indice.js';

export const DENSIDADE = { PLA: 1.24, PETG: 1.27 };   // g/cm³
export const PAPEIS = ['base', 'borda', 'desenho', 'nome'];

/** Completa e limita a configuração: nada fora da faixa segura chega ao gerador. */
export function normalizarConfig(p, c = {}) {
  const out = { nome: normalizarNome(c.nome ?? p.padrao.nome, p.maxNome), fonte: FONTES.some((f) => f.id === c.fonte) ? c.fonte : p.padrao.fonte };
  out.material = p.materiais.includes(c.material) ? c.material : (p.materiais.includes(p.padrao.material) ? p.padrao.material : p.materiais[0]);
  const perm = p.desenhos || ['nenhum', ...Object.keys(DESENHOS)];
  out.desenho = perm.includes(c.desenho) ? c.desenho : (c.desenho ? 'nenhum' : p.padrao.desenho);
  out.modoDesenho = p.unicaCorDesenho ? 'uma' : (['uma', 'duas'].includes(c.modoDesenho) ? c.modoDesenho : p.padrao.modoDesenho);
  if (p.formatos) out.formato = p.formatos.some((f) => f.id === c.formato) ? c.formato : (p.padrao.formato || p.formatos[0].id);
  if (p.turma) out.turma = normalizarNome(c.turma ?? '', 16);
  for (const q of p.parametros) out[q.id] = +limitar(c[q.id] ?? q.padrao, q.min, q.max).toFixed(2);
  if (p.nfc) { out.nfcDiametro = limitar(c.nfcDiametro ?? 25, 18, 32); out.nfcEspessura = limitar(c.nfcEspessura ?? 0.4, 0.2, 1.6); }
  out.cores = { ...p.padrao.cores, ...(c.cores || {}) };
  return out;
}

export function criarMotor(wasm, fontes) {
  const k = criarKit(wasm), txt = criarTexto(k, fontes);

  function gerar(idProduto, config) {
    const p = produto(idProduto);
    if (!p) throw new Error(`Produto desconhecido: ${idProduto}`);
    const cfg = normalizarConfig(p, config), r = p.gerar(k, cfg, txt);
    if (!cfg.nome.trim()) r.avisos.push({ nivel: 'erro', texto: 'Escreva um nome para continuar.' });
    const usadas = Object.keys(r.pecas).sort((a, b) => PAPEIS.indexOf(a) - PAPEIS.indexOf(b));
    for (const n of usadas) if (r.pecas[n].status() !== 'NoError') throw new Error(`Geometria inválida em ${n}: ${r.pecas[n].status()}`);
    // apoia na mesa e centraliza
    const b = k.M.union(usadas.map((n) => r.pecas[n])).boundingBox();
    const mv = [-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2, -b.min[2]];
    const solidos = Object.fromEntries(usadas.map((n) => [n, r.pecas[n].translate(mv)]));
    return { produto: p.id, cfg, solidos, avisos: r.avisos, info: r.info, metricas: medir(solidos, cfg, b), versao: VERSAO_GERADORES };
  }

  function medir(sol, cfg, b) {
    const dens = DENSIDADE[cfg.material] || 1.25, pecas = {};
    let gramas = 0;
    for (const [n, s] of Object.entries(sol)) {
      const vol = s.volume() / 1000, area = s.surfaceArea() / 100, bb = s.boundingBox();
      // paredes, topo e fundo cheios (≈0,75 mm) e miolo a 15%: aproxima o que o fatiador faz
      const casca = Math.min(vol, area * 0.074), g = (casca + (vol - casca) * 0.15) * dens;
      gramas += g;
      pecas[n] = { gramas: +g.toFixed(2), volume: +vol.toFixed(3), z: [bb.min[2], bb.max[2]] };
    }
    // trocas de cor por camada, reaproveitando a última cor carregada
    const cor = (n) => cfg.cores[n], alt = Math.max(...Object.values(pecas).map((p) => p.z[1])), N = Math.round(alt / CAMADA);
    let atual = cor('base'), trocas = 0;
    for (let i = 0; i < N; i++) {
      const z = (i + 0.5) * CAMADA, cs = [...new Set(Object.entries(pecas).filter(([, p]) => p.z[0] < z && p.z[1] > z).map(([n]) => cor(n)))];
      if (!cs.length) continue;
      const tem = cs.includes(atual); trocas += tem ? cs.length - 1 : cs.length;
      const resto = cs.filter((c) => c !== atual); if (resto.length) atual = resto[resto.length - 1];
    }
    return {
      dimensoes: [0, 1, 2].map((i) => +(b.max[i] - b.min[i]).toFixed(1)), gramas: +gramas.toFixed(2), pecas,
      camadas: N, trocasPorPlaca: trocas, cores: new Set(Object.keys(sol).map(cor)).size,
    };
  }

  /** Malha simples (posições + índices) para a tela e para os arquivos. */
  function malha(solido) {
    const m = solido.getMesh();
    let pos = m.vertProperties;
    if (m.numProp !== 3) { const n = pos.length / m.numProp, q = new Float32Array(n * 3); for (let i = 0; i < n; i++) q.set(pos.subarray(i * m.numProp, i * m.numProp + 3), i * 3); pos = q; }
    return { pos: new Float32Array(pos), idx: new Uint32Array(m.triVerts) };
  }
  const malhas = (r) => Object.fromEntries(Object.entries(r.solidos).map(([n, s]) => [n, malha(s)]));
  /** Tudo em um só sólido fechado, para o STL de uma cor. */
  const unido = (r) => malha(k.M.union(Object.values(r.solidos)));
  return { k, gerar, malhas, unido };
}
