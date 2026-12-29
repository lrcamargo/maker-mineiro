// Carrega o mesmo motor da loja no Node, para testes e medições.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import Module from '../geradores/vendor/manifold.js';
import * as OT from '../geradores/vendor/opentype.min.mjs';
import { criarMotor } from '../geradores/motor/motor.js';
import { FONTES } from '../geradores/motor/texto.js';
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'geradores');
export async function motorNode() {
  const wasm = await Module({ wasmBinary: fs.readFileSync(path.join(raiz, 'vendor/manifold.wasm')) }); wasm.setup();
  const parse = OT.parse || OT.default.parse, f = {};
  for (const x of FONTES) { const b = fs.readFileSync(path.join(raiz, 'fontes', x.arquivo)); f[x.id] = parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
  return criarMotor(wasm, f);
}
