// Gera volta-as-aulas/miniaturas.js: o contorno dos desenhos, tirado da geometria real.
import fs from 'node:fs'; import { motorNode } from './motor-node.mjs';
import { DESENHOS, montarDesenho } from '../geradores/motor/desenhos.js';
const { k } = await motorNode(), out = {};
const via = (cs) => cs.toPolygons().map((p) => 'M' + p.map(([x, y]) => `${+x.toFixed(2)} ${+(-y).toFixed(2)}`).join('L') + 'Z').join('');
for (const id of Object.keys(DESENHOS)) { const d = montarDesenho(k, id, 18), b = d.caixa, l = Math.max(b.w, b.h) + 1; out[id] = { v: [b.cx - l / 2, -b.cy - l / 2, l, l].map((x) => +x.toFixed(2)).join(' '), c: via(d.cheio.simplify(0.04)), b: via(d.borda.simplify(0.04)) }; }
fs.writeFileSync(new URL('../volta-as-aulas/miniaturas.js', import.meta.url), '// Gerado por ferramentas-loja/miniaturas.mjs\nexport default ' + JSON.stringify(out) + ';\n');
console.log(Object.keys(out).length, 'desenhos');
