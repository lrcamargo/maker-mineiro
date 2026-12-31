/* ============================================
   Catálogo de produtos
   Cadastre os produtos no painel (/admin). Aqui ficam só
   os dados que o site usa enquanto o servidor não responde.
   ============================================ */

// Categorias disponíveis (usadas nos filtros)
const CATEGORIES = [
  { id: 'all', label: 'Todos' },
  { id: 'personalizado', label: 'Personalizados' },
  { id: 'generico', label: 'Genéricos' },
  { id: 'prototipo', label: 'Protótipos' },
  { id: 'maquete', label: 'Maquetes/Plantas' },
  { id: 'maker', label: 'Maker/Utilidades' },
];

// Tipos de produto (badge)
// custom  = feito sob encomenda/exclusivo
// stock   = em estoque (pronta entrega)
// order   = sob encomenda (produção)

// Os produtos vêm do painel (api/public.php). Sem servidor, a lista fica vazia.
const PRODUCTS = [];

// Configurações da loja (edite aqui)
const STORE_CONFIG = {
  name: 'Maker Mineiro',
  tagline: 'Do papel à peça: impressão 3D personalizada, protótipos e maquetes sob medida',
  whatsapp: '5535999592171', // formato: 55 + DDD + número (sem espaços)
  email: 'contato@makermineiro.com.br',
  instagram: '@makermineiro',
  address: 'Pouso Alegre - MG, Brasil',
  currency: 'R$',
};

// Se houver dados salvos no painel admin (localStorage), usa-os
(function loadOverride() {
  try {
    const saved = localStorage.getItem('pf_products');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length) {
        PRODUCTS.length = 0;
        parsed.forEach(p => PRODUCTS.push(p));
      }
    }
    const cfg = localStorage.getItem('pf_config');
    if (cfg) Object.assign(STORE_CONFIG, JSON.parse(cfg));
  } catch (e) { /* ignore */ }
})();
