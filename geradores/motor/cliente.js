/* Conversa com o worker. Pedidos repetidos do mesmo canal descartam os anteriores. */
const w = new Worker(new URL('./trabalhador.js', import.meta.url), { type: 'module' });
const esperas = new Map(); let n = 0;
w.onmessage = ({ data }) => { const e = esperas.get(data.id); if (!e) return; esperas.delete(data.id); data.ok ? e.ok(data) : e.erro(new Error(data.erro)); };
w.onerror = (ev) => { for (const e of esperas.values()) e.erro(new Error(ev.message || 'O gerador 3D não abriu neste navegador.')); esperas.clear(); };
export const gerar = (produto, cfg, op = {}) => new Promise((ok, erro) => { const id = ++n; esperas.set(id, { ok, erro }); w.postMessage({ id, produto, cfg, ...op }); });

/** Canal com "só o último vale": ideal para digitação e controles deslizantes. */
export function canal() {
  let ocupado = false, prox = null;
  const rodar = async (p) => {
    ocupado = true;
    try { const r = await gerar(p.produto, p.cfg, p.op); if (!prox) p.ok(r); } catch (e) { if (!prox) p.erro(e); }
    ocupado = false; if (prox) { const q = prox; prox = null; rodar(q); }
  };
  return (produto, cfg, ok, erro, op) => { const p = { produto, cfg, ok, erro, op }; ocupado ? (prox = p) : rodar(p); };
}
