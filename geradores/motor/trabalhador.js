/* Worker: gera a geometria fora da tela principal, sem travar o celular. */
import Module from '../vendor/manifold.js';
import * as OT from '../vendor/opentype.min.mjs';
import { FONTES } from './texto.js';
import { criarMotor } from './motor.js';

const base = new URL('../', import.meta.url), parse = OT.parse || OT.default.parse;
let fontes = null, motor = null, usos = 0;

async function iniciar() {
  if (!fontes) {
    const l = await Promise.all(FONTES.map(async (f) => {
      const r = await fetch(new URL('fontes/' + f.arquivo, base)); if (!r.ok) throw new Error('Fonte não carregou: ' + f.nome);
      return [f.id, parse(await r.arrayBuffer())];
    }));
    fontes = Object.fromEntries(l);
  }
  // o módulo é reciclado de tempos em tempos para a memória não crescer sem limite
  if (!motor || ++usos > 120) {
    const wasm = await Module({ locateFile: (n) => new URL('vendor/' + n, base).href }); wasm.setup();
    motor = criarMotor(wasm, fontes); usos = 0;
  }
  return motor;
}
let fila = Promise.resolve();
self.onmessage = ({ data }) => {
  fila = fila.then(async () => {
    try {
      const m = await iniciar(), r = m.gerar(data.produto, data.cfg);
      const malhas = m.malhas(r), out = { id: data.id, ok: true, cfg: r.cfg, avisos: r.avisos, info: r.info, metricas: r.metricas, versao: r.versao, malhas };
      if (data.unido) out.unido = m.unido(r);
      const tr = Object.values(malhas).flatMap((x) => [x.pos.buffer, x.idx.buffer]);
      if (out.unido) tr.push(out.unido.pos.buffer, out.unido.idx.buffer);
      self.postMessage(out, tr);
    } catch (e) { self.postMessage({ id: data.id, ok: false, erro: String(e?.message || e) }); }
  });
};
