/* ==========================================================================
   MAKER MINEIRO — resgatar dados que ficaram no navegador
   ==========================================================================
   Para que serve:
     Se você cadastrou produtos/pedidos/gastos quando o painel estava em
     "Modo local" (sem conexão com o MySQL), esses dados ficaram salvos no
     localStorage DESTE navegador — não no banco. Este script lê esse
     armazenamento e baixa um arquivo de backup compatível com o painel.

   Como usar:
     1. Abra o painel no MESMO navegador e no MESMO endereço de antes
        (ex.: https://seudominio.com.br/admin/ ou http://localhost/...)
     2. Aperte F12 -> aba "Console"
     3. Cole todo este arquivo e aperte Enter
        (se o Chrome avisar "nao cole codigo aqui", digite: allow pasting)
     4. Ele mostra a contagem e baixa "backup-resgatado.json"
     5. No painel: Ajustes -> "Restaurar de um backup" -> escolha o arquivo
   ========================================================================== */

(() => {
  const K = {
    products:  'pf_products',
    orders:    'mm_orders',
    expenses:  'mm_expenses',
    filaments: 'mm_filaments',
    settings:  'mm_costs',
    config:    'pf_config',
  };

  const read = (k) => {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  };

  const data = {
    app: 'Maker Mineiro',
    version: 3,
    exportedAt: new Date().toISOString(),
    origem: 'navegador (resgate)',
    products:  read(K.products)  || [],
    orders:    read(K.orders)    || [],
    expenses:  read(K.expenses)  || [],
    filaments: read(K.filaments) || [],
    settings:  read(K.settings)  || null,
    config:    read(K.config)    || null,
  };

  const nProd = Array.isArray(data.products) ? data.products.length : 0;
  const nOrd  = Array.isArray(data.orders)   ? data.orders.length   : 0;
  const nExp  = Array.isArray(data.expenses) ? data.expenses.length : 0;
  const nFil  = Array.isArray(data.filaments)? data.filaments.length: 0;

  console.log('%cMAKER MINEIRO - resgate', 'font:bold 14px sans-serif');
  console.log('Produtos:', nProd, '| Pedidos:', nOrd, '| Gastos:', nExp, '| Rolos de filamento:', nFil);

  if (nProd + nOrd + nExp + nFil === 0) {
    console.warn('Nada encontrado neste navegador para este endereco.');
    console.warn('Confira se voce esta no mesmo navegador, no mesmo endereco (http/https, dominio) de quando cadastrou.');
    return;
  }

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'backup-resgatado.json';
  a.click();

  console.log('%cBackup gerado: backup-resgatado.json', 'color:#2A4A38;font-weight:bold');
  console.log('Agora va em Ajustes -> Restaurar de um backup e escolha esse arquivo.');
})();
