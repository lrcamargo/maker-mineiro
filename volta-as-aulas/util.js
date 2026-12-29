/* Ajudantes da interface: montam elementos sem HTML solto (nada digitado vira código). */
export const $ = (s, c = document) => c.querySelector(s);
export function h(tag, at, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'estilo') Object.entries(v).forEach(([a, b]) => (a.startsWith('--') ? e.style.setProperty(a, b) : (e.style[a] = b)));
    else if (k in e && !['list', 'form', 'width', 'height', 'type'].includes(k) && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k === 'classe' ? 'class' : k, v === true ? '' : v);
  }
  e.append(...filhos.flat(9).filter((f) => f !== null && f !== undefined && f !== false).map((f) => (f instanceof Node ? f : String(f))));
  return e;
}
export const reais = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = (n, c = 0) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: c, minimumFractionDigits: 0 });
/** Cor vinda do estoque: "#a" ou, em filamento de duas cores, "#a/#b". */
export const fundo = (c) => { const [a, b] = c.split('/'); return b ? `linear-gradient(135deg, ${a} 50%, ${b} 50%)` : a; };
export const cor1 = (c) => c.split('/')[0];
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const uid = () => Math.random().toString(36).slice(2, 10);
export const guardar = {
  ler(k, p) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? p; } catch { return p; } },
  gravar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
export function recado(t) { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('show'), 2800); }
const NS = 'http://www.w3.org/2000/svg';
export function figura(m, cheio, borda) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', m.v); s.setAttribute('aria-hidden', 'true');
  for (const [d, c] of [[m.b, borda], [m.c, cheio]]) { if (!c) continue; const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', c); s.append(p); }
  return s;
}
