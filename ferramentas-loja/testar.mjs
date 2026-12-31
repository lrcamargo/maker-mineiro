/* Testa a geometria de todos os produtos, em casos comuns e extremos.
   Uso: npm test  (ou: node testar.mjs 200 para mais sorteios por produto) */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { motorNode } from './motor-node.mjs';
import { PRODUTOS, produto } from '../geradores/produtos/indice.js';
import { LISTA_DESENHOS } from '../geradores/motor/desenhos.js';
import { FONTES, normalizarNome } from '../geradores/motor/texto.js';
import { stl, tresMF } from '../geradores/motor/exportar.js';

const NOMES = ['Ana', 'Iá', 'Jô', 'Conceição', 'Maria Fernanda', 'Wwwwwwwwwwwwww', 'iiiiiiiiii', 'Mônica', "D'Ávila", 'João-Ü', 'Ílson', 'Ângela', 'Zoé', 'Bartholomeu', 'X'];
const CORES = ['Rosa', 'Branco', 'Azul', 'Ciano'];
function fechada({ pos, idx }) { // toda aresta precisa de exatamente uma gêmea no sentido contrário
  const v = new Map(), id = []; for (let i = 0; i < pos.length; i += 3) { const k = `${pos[i]},${pos[i + 1]},${pos[i + 2]}`; if (!v.has(k)) v.set(k, v.size); id.push(v.get(k)); }
  const e = new Map(); for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) { const a = id[idx[i + j]], b = id[idx[i + ((j + 1) % 3)]]; if (a === b) continue; const k = a < b ? a * 1e7 + b : b * 1e7 + a; e.set(k, (e.get(k) || 0) + (a < b ? 1 : -1)); }
  for (const n of e.values()) if (n) return false; return idx.length > 0;
}
// menor quantidade de material entre um furo que atravessa a base e a beirada, em mm (corte a 1 mm da mesa, ou no meio das peças finas)
const area = (p) => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + (x * v - u * y) / 2; }, 0);
const pontoLado = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
function paredeDoFuro(base) {
  const l = base.slice(Math.min(1, base.boundingBox().max[2] / 2)).toPolygons(), fora = l.filter((p) => area(p) > 0), furos = l.filter((p) => area(p) < -8); let d = Infinity;
  for (const f of furos) for (const e of fora) for (const [P, Q] of [[f, e], [e, f]]) for (const p of P) for (let i = 0; i < Q.length; i++) d = Math.min(d, pontoLado(p, Q[i], Q[(i + 1) % Q.length]));
  return d;
}
if (isMainThread) {
  const por = +(process.argv[2] || 45), casos = [];
  let semente = 7; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647, um = (l) => l[Math.floor(rnd() * l.length)];
  for (const p of PRODUTOS) {
    const des = ['nenhum', ...LISTA_DESENHOS.map((d) => d.id)].filter((d) => d === 'nenhum' || !p.desenhos || p.desenhos.includes(d)), forms = p.formatos?.map((f) => f.id) || [null];
    for (let i = 0; i < Math.max(por, des.length); i++) {
      const c = { ...structuredClone(p.padrao), nome: normalizarNome(NOMES[i % NOMES.length], p.maxNome), fonte: um(FONTES).id, desenho: des[i % des.length], modoDesenho: um(['uma', 'duas']) };
      if (forms[0]) c.formato = forms[i % forms.length]; if (p.turma && i % 2) c.turma = '2º ano B'; if (p.nfc) { c.nfcDiametro = um([18, 25, 30, 32]); c.nfcEspessura = um([0.2, 0.4, 1.6]); }
      for (const q of p.parametros) c[q.id] = um([q.min, q.padrao, q.max]); c.cores = Object.fromEntries(['base', 'nome', 'desenho', 'borda'].map((k, j) => [k, CORES[j]])); casos.push([p.id, c]);
    }
  }
  const n = Math.max(1, Math.min(os.cpus().length - 1, 4)); let feitos = 0, erros = [], recusas = 0, max = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: casos.filter((_, i) => i % n === k) }); w.on('message', (m) => { feitos++; max = Math.max(max, m.ms); if (m.recusa) recusas++; if (m.erro) erros.push(m); }); w.on('error', (e) => { erros.push({ erro: String(e) }); ok(); }); w.on('exit', ok); })));
  erros.slice(0, 25).forEach((e) => console.log('FALHOU', JSON.stringify(e)));
  console.log(`${feitos} de ${casos.length} peças testadas, ${erros.length} com falha, ${recusas} recusadas com aviso ao cliente. Mais lenta: ${Math.round(max)} ms. Total: ${Math.round((Date.now() - t0) / 1000)} s.`); process.exit(erros.length || feitos !== casos.length ? 1 : 0);
} else {
  const R = JSON.parse(fs.readFileSync(new URL('../geradores/referencias.json', import.meta.url))).produtos; let m = await motorNode(), i = 0;
  for (const [id, c] of workerData) {
    if (++i % 60 === 0) m = await motorNode();
    const t = performance.now(), f = []; let recusa = false;
    try {
      const r = m.gerar(id, c), ms = m.malhas(r); recusa = r.avisos.some((a) => a.nivel === 'erro');
      if (!recusa) {
        const u = m.k.M.union(Object.values(r.solidos)), n = u.decompose().length; if (n !== 1) f.push(`${n} pedaços soltos`);
        for (const [q, x] of Object.entries(ms)) if (!fechada(x)) f.push(`malha aberta em ${q}`);
        if (!fechada(m.unido(r))) f.push('STL aberto'); const z = u.boundingBox().min[2]; if (Math.abs(z) > 0.001) f.push('não apoia na mesa: ' + z);
        const pf = id === 'tag-lapis' ? Infinity : paredeDoFuro(r.solidos.base); if (pf < 2.6) f.push(`só ${pf.toFixed(2)} mm em volta do furo`); // as garras do lápis são finas de propósito
        const g = r.metricas.gramas, k = R[id]; if (g < k.min || g > k.max || r.metricas.trocasPorPlaca > k.maxTrocas) f.push(`fora dos limites do servidor: ${g} g (${k.min} a ${k.max}), ${r.metricas.trocasPorPlaca} trocas (máx. ${k.maxTrocas})`);
        if (i % 6 === 0) { const s = stl(m.unido(r)), nt = new DataView(s.buffer, s.byteOffset).getUint32(80, true); if (s.length !== 84 + nt * 50) f.push('STL com tamanho errado'); const z3 = await tresMF(Object.entries(ms).map(([q, malha]) => ({ nome: q, cor: { nome: c.cores[q], hex: '#123456' }, malha })), { dimensoes: r.metricas.dimensoes, copias: 40 }); if (z3.dados[0] !== 0x50 || z3.copias < 1) f.push('3MF inválido'); }
      }
    } catch (e) { f.push(String(e.stack || e).slice(0, 300)); }
    parentPort.postMessage({ ms: performance.now() - t, recusa, ...(f.length ? { erro: f.join('; '), id, c: { nome: c.nome, fonte: c.fonte, desenho: c.desenho, modo: c.modoDesenho, formato: c.formato, tamanho: c.tamanho, turma: c.turma, nfc: c.nfcDiametro, esp: c.nfcEspessura } } : {}) });
  }
}
