// Mede cada produto nos extremos e grava geradores/referencias.json.
// O servidor usa estes limites para recusar pesos adulterados no navegador.
import fs from 'node:fs'; import { motorNode } from './motor-node.mjs';
import { PRODUTOS, VERSAO_GERADORES } from '../geradores/produtos/indice.js';
const m = await motorNode(), out = {};
for (const p of PRODUTOS) {
  const med = (c) => m.gerar(p.id, { ...p.padrao, ...c }).metricas, ref = med({}); let min = ref.gramas, max = ref.gramas, tr = ref.trocasPorPlaca;
  const cores = [{ base: 'A', nome: 'B', desenho: 'C', borda: 'D' }], ext = (i) => Object.fromEntries(p.parametros.map((q) => [q.id, i ? q.max : q.min]));
  for (const formato of (p.formatos || [{}]).map((f) => f.id)) for (const i of [0, 1]) for (const nome of ['Io', 'W'.repeat(p.maxNome)]) for (const [desenho, modoDesenho] of [['nenhum', 'uma'], [p.desenhos ? 'coracao' : 'futebol', 'duas']]) for (const fonte of ['nunito', 'luckiest']) {
    const r = med({ ...ext(i), formato, nome, desenho, modoDesenho, fonte, cores: cores[0], turma: p.turma && i ? '2º ano B' : '' }); min = Math.min(min, r.gramas); max = Math.max(max, r.gramas); tr = Math.max(tr, r.trocasPorPlaca);
  }
  out[p.id] = { nome: p.nome, resumo: p.resumo, materiais: p.materiais, papeis: p.unicaCorDesenho ? 3 : 4, desenhos: p.desenhos || null, maxNome: p.maxNome, nfc: !!p.nfc, argola: p.acessorios.includes('argola'), gramas: ref.gramas, trocas: ref.trocasPorPlaca, min: +(min * 0.8).toFixed(2), max: +(max * 1.25).toFixed(2), maxTrocas: tr + 2, padrao: { material: p.padrao.material, desenho: p.padrao.desenho, modoDesenho: p.padrao.modoDesenho, cores: p.padrao.cores } };
  console.log(p.id, out[p.id].min, ref.gramas, out[p.id].max, 'trocas', ref.trocasPorPlaca, tr);
}
fs.writeFileSync(new URL('../geradores/referencias.json', import.meta.url), JSON.stringify({ versao: VERSAO_GERADORES, produtos: out }, null, 1) + '\n');
