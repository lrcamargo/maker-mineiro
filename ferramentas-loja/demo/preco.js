/* Cópia em JavaScript da conta de api/loja_nucleo.php, usada só na demonstração
   e no teste que compara as duas (ferramentas-loja/testar.mjs). */
const r2 = (x) => Math.round((x + 1e-9) * 100) / 100, meio = (x) => Math.ceil(x * 2 - 1e-6) / 2;
export function nCores(cfg, ref) { const p = ['base', 'nome']; if (cfg.desenho !== 'nenhum') { p.push('desenho'); if (cfg.modoDesenho === 'duas' && ref.papeis === 4) p.push('borda'); } return new Set(p.map((x) => cfg.cores[x])).size; }
export function custo(L, ref, id, material, g, trocas) {
  const P = L.precos, mesa = Math.max(1, P.pecasPorMesa), seg = P.segFixo / mesa + P.segPorGrama * g + (trocas * P.segTroca) / mesa, h = seg / 3600;
  const c = { filamento: ((g + (trocas * P.purgaG) / mesa) / 1000) * P.filamentoKg[material] * (1 + P.perdaPct / 100), maquina: h * ((P.watts / 1000) * P.tarifa + P.desgasteHora), maoDeObra: ((P.minutos[id] ?? 2) / 60) * P.maoDeObraHora, acessorios: (ref.argola ? P.argolaPreco : 0) + (ref.nfc ? P.nfc : 0), embalagem: P.embalagem };
  return { ...c, total: Object.values(c).reduce((a, b) => a + b, 0), segundos: seg };
}
export function unitario(L, ref, id, material, g, trocas, cores, qtd = 1) {
  const P = L.precos, c = custo(L, ref, id, material, g, trocas), resto = Math.max(0.1, 1 - (P.taxaPagamentoPct + P.impostoPct + P.comissaoPct + P.margemPct) / 100);
  let v = Math.max((c.total - (ref.argola ? P.argolaPreco : 0)) / resto, (P.piso[id] ?? 0) + P.corExtra * Math.max(0, cores - 2) + P.gramaExtra * Math.max(0, g - ref.gramas));
  if (ref.argola) v += P.argolaPreco;
  const a = L.atacado.filter((x) => x.produto === id && qtd >= x.min).sort((x, y) => y.min - x.min)[0]; if (a) v *= 1 - a.desconto / 100;
  return meio(v);
}
export const precoKit = (soma, desconto) => r2(Math.round(soma * (1 - desconto / 100) + 1e-9) - 0.1);
export function orcar(L, refs, itens, { frete = 0 } = {}) {
  const linhas = []; let avulsas = 0, somaAv = 0, desconto = 0, sub = 0;
  for (const i of itens) {
    if (i.kit) {
      const k = L.kits.find((x) => x.id === i.kit), s = i.pecas.reduce((a, p) => a + unitario(L, refs[p.produto], p.produto, p.cfg.material, p.metricas.gramas, p.metricas.trocasPorPlaca, nCores(p.cfg, refs[p.produto])), 0), u = precoKit(s, k.desconto);
      linhas.push({ unitario: u, total: r2(u * i.qtd), cores: 0 }); sub += s * i.qtd; desconto += (s - u) * i.qtd;
    } else {
      const n = nCores(i.cfg, refs[i.produto]), u = unitario(L, refs[i.produto], i.produto, i.cfg.material, i.metricas.gramas, i.metricas.trocasPorPlaca, n, i.qtd);
      linhas.push({ unitario: u, total: r2(u * i.qtd), cores: n }); sub += u * i.qtd;
      if (i.produto !== 'tag-lapis') { avulsas += i.qtd; somaAv += u * i.qtd; }
    }
  }
  const m = L.monte.filter((x) => avulsas >= x.pecas).sort((a, b) => b.pecas - a.pecas)[0]; if (m) desconto += somaAv * (m.desconto / 100);
  sub = r2(sub); desconto = r2(desconto); return { linhas, subtotal: sub, desconto, frete, total: r2(sub - desconto + frete), cupom: null };
}
export function vitrine(L, refs) {
  const a = {}; for (const [id, r] of Object.entries(refs)) a[id] = unitario(L, r, id, r.padrao.material, r.gramas, r.trocas, 2);
  return { aPartir: a, kits: L.kits.map((k) => { const s = k.pecas.reduce((t, p) => t + a[p], 0); return { id: k.id, nome: k.nome, frase: k.frase, pecas: k.pecas, avulso: s, aPartir: precoKit(s, k.desconto) }; }) };
}
