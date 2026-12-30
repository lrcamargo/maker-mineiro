/* Quem vende, no rodapé: nome, CPF ou CNPJ, endereço e e-mail (Decreto 7.962/2013).
   Os dados vêm de Ajustes, no painel. Sem nome e documento, a linha não aparece. */
function mostrarEmpresa(cfg) {
  const p = document.getElementById('empresa');
  if (!p) return;
  const nome = String(cfg?.legalName || '').trim(), doc = String(cfg?.document || '').trim();
  p.hidden = !(nome && doc);
  if (p.hidden) return;
  const tipo = doc.replace(/\D/g, '').length === 14 ? 'CNPJ' : 'CPF';
  p.textContent = [nome, `${tipo} ${doc}`, cfg.legalAddress, cfg.email].map(v => String(v || '').trim()).filter(Boolean).join(' · ');
}
// páginas da loja: buscam os dados aqui; a página principal já os recebe com o catálogo
if (document.currentScript?.dataset.buscar) {
  fetch(document.currentScript.dataset.buscar).then(r => r.json()).then(d => { if (d.ok) mostrarEmpresa(d.config); }).catch(() => {});
}
