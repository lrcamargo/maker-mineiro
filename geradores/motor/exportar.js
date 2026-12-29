/* ============================================================================
   MAKER MINEIRO — arquivos de produção: STL binário, 3MF por cor e ZIP
   O 3MF leva um objeto com uma peça por cor. A numeração dos filamentos segue o
   padrão lido pelo Anycubic Slicer Next, OrcaSlicer e Bambu Studio.
   ========================================================================== */
const te = new TextEncoder();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

export function stl({ pos, idx }, titulo = 'Maker Mineiro') {
  const n = idx.length / 3, buf = new ArrayBuffer(84 + n * 50), v = new DataView(buf);
  new Uint8Array(buf).set(te.encode(titulo.normalize('NFD').replace(/[^\x20-\x7e]/g, '')).subarray(0, 79));
  v.setUint32(80, n, true);
  for (let t = 0, o = 84; t < n; t++, o += 50) {
    const p = [0, 1, 2].map((i) => { const q = idx[t * 3 + i] * 3; return [pos[q], pos[q + 1], pos[q + 2]]; });
    const a = p[1].map((x, i) => x - p[0][i]), b = p[2].map((x, i) => x - p[0][i]);
    const m = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...m) || 1;
    m.forEach((x, i) => v.setFloat32(o + i * 4, x / l, true));
    p.flat().forEach((x, i) => v.setFloat32(o + 12 + i * 4, x, true));
  }
  return new Uint8Array(buf);
}

/**
 * pecas: [{ nome, cor: { nome, hex }, malha }], já na ordem de impressão.
 * copias: quantidade na mesma mesa (organizadas em grade).
 */
export async function tresMF(pecas, { titulo = 'Maker Mineiro', copias = 1, dimensoes = [60, 60, 5], mesa = 260, material = 'PETG' } = {}) {
  const cores = []; const slot = (c) => { let i = cores.findIndex((x) => x.nome === c.nome); if (i < 0) { cores.push(c); i = cores.length - 1; } return i; };
  pecas.forEach((p) => slot(p.cor));
  const f = (x) => +x.toFixed(5);
  let obj = '';
  pecas.forEach((p, i) => {
    const { pos, idx } = p.malha, v = [], t = [];
    for (let q = 0; q < pos.length; q += 3) v.push(`<vertex x="${f(pos[q])}" y="${f(pos[q + 1])}" z="${f(pos[q + 2])}"/>`);
    for (let q = 0; q < idx.length; q += 3) t.push(`<triangle v1="${idx[q]}" v2="${idx[q + 1]}" v3="${idx[q + 2]}"/>`);
    obj += `<object id="${i + 2}" type="model" name="${esc(p.nome)}" pid="1" pindex="${slot(p.cor)}"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>\n`;
  });
  const pai = pecas.length + 2, vao = 4, [w, h] = dimensoes;
  const cols = Math.max(1, Math.min(copias, Math.floor((mesa - 20 + vao) / (w + vao)))), lins = Math.ceil(copias / cols);
  const cabem = cols * Math.floor((mesa - 20 + vao) / (h + vao));
  if (copias > cabem) copias = cabem;
  const itens = Array.from({ length: copias }, (_, i) => {
    const x = mesa / 2 + ((i % cols) - (cols - 1) / 2) * (w + vao), y = mesa / 2 - (Math.floor(i / cols) - (Math.min(lins, Math.ceil(copias / cols)) - 1) / 2) * (h + vao);
    return `<item objectid="${pai}" transform="1 0 0 0 1 0 0 0 1 ${f(x)} ${f(y)} 0" printable="1"/>`;
  }).join('');
  const modelo = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">${esc(titulo)}</metadata><metadata name="Designer">Maker Mineiro</metadata><metadata name="Application">Maker Mineiro Geradores</metadata>
<resources><basematerials id="1">${cores.map((c) => `<base name="${esc(material + ' ' + c.nome)}" displaycolor="${esc(c.hex)}"/>`).join('')}</basematerials>
${obj}<object id="${pai}" type="model" name="${esc(titulo)}"><components>${pecas.map((_, i) => `<component objectid="${i + 2}"/>`).join('')}</components></object>
</resources><build>${itens}</build></model>`;
  const cfg = `<?xml version="1.0" encoding="UTF-8"?>
<config><object id="${pai}"><metadata key="name" value="${esc(titulo)}"/><metadata key="extruder" value="1"/>
${pecas.map((p, i) => `<part id="${i + 2}" subtype="normal_part"><metadata key="name" value="${esc(p.nome)}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/><metadata key="extruder" value="${slot(p.cor) + 1}"/></part>`).join('\n')}
</object></config>`;
  const dados = await zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],
    ['3D/3dmodel.model', modelo], ['Metadata/model_settings.config', cfg],
  ]);
  return { dados, cores, copias };
}

/* ---------------------------------------------------------------- ZIP ---- */
const T = new Uint32Array(256).map((_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (d) => { let c = ~0; for (let i = 0; i < d.length; i++) c = T[(c ^ d[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
async function comprimir(d) {
  if (typeof CompressionStream === 'undefined' || d.length < 200) return null;
  try { return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch { return null; }
}
/** arquivos: [[caminho, texto | Uint8Array], ...] */
export async function zip(arquivos) {
  const partes = [], central = []; let off = 0;
  const h = new Date(), dt = ((h.getFullYear() - 1980) << 9) | ((h.getMonth() + 1) << 5) | h.getDate(), tm = (h.getHours() << 11) | (h.getMinutes() << 5) | (h.getSeconds() >> 1);
  for (const [nome, c] of arquivos) {
    const d = typeof c === 'string' ? te.encode(c) : c, n = te.encode(nome), z = await comprimir(d), corpo = z && z.length < d.length ? z : d, met = corpo === z ? 8 : 0;
    const cab = new DataView(new ArrayBuffer(26)); // campos comuns aos dois cabeçalhos
    [[0, 20], [2, 0x0800], [4, met], [6, tm], [8, dt]].forEach(([o, v]) => cab.setUint16(o, v, true));
    [[10, crc(d)], [14, corpo.length], [18, d.length]].forEach(([o, v]) => cab.setUint32(o, v, true));
    cab.setUint16(22, n.length, true);
    const c26 = new Uint8Array(cab.buffer);
    partes.push(Uint8Array.of(0x50, 0x4b, 3, 4), c26, n, corpo);
    const fim = new DataView(new ArrayBuffer(14)); fim.setUint32(10, off, true);
    central.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), c26, new Uint8Array(fim.buffer), n);
    off += 30 + n.length + corpo.length;
  }
  const tamC = central.reduce((a, p) => a + p.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, arquivos.length, true); e.setUint16(10, arquivos.length, true); e.setUint32(12, tamC, true); e.setUint32(16, off, true);
  const todos = [...partes, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(off + tamC + 22); let o = 0;
  for (const p of todos) { out.set(p, o); o += p.length; }
  return out;
}
