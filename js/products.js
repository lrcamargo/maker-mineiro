/* ============================================
   Catálogo de produtos
   Edite este arquivo (ou use o painel admin em /admin)
   para cadastrar novos produtos. Basta adicionar um objeto
   ao array `PRODUCTS`.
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

const PRODUCTS = [
  {
    id: 'p001',
    name: 'Chaveiro Personalizado 3D',
    category: 'personalizado',
    type: 'custom',
    price: 25,
    priceLabel: 'a partir de',
    description: 'Chaveiro com nome, logo ou desenho exclusivo. Ideal para presentes e brindes corporativos.',
    image: 'images/prod-chaveiro.jpg',
    specs: { Material: 'PLA', Tamanho: 'até 6cm', Prazo: '3-5 dias', Cores: 'à escolha' },
    featured: true,
  },
  {
    id: 'p002',
    name: 'Suporte para Celular / Tablet',
    category: 'maker',
    type: 'stock',
    price: 35,
    priceLabel: '',
    description: 'Suporte ajustável para mesa, estável e resistente. Várias cores disponíveis em estoque.',
    image: 'images/prod-suporte.jpg',
    specs: { Material: 'PETG', Tamanho: '12x8x10cm', Prazo: 'pronta entrega', Cores: '5 opções' },
    featured: true,
  },
  {
    id: 'p003',
    name: 'Protótipo Funcional sob Medida',
    category: 'prototipo',
    type: 'order',
    price: 120,
    priceLabel: 'a partir de',
    description: 'Desenvolvimento e impressão de protótipos funcionais para testes, validação e apresentação.',
    image: 'images/prod-prototipo.jpg',
    specs: { Material: 'PLA ou PETG', Tamanho: 'sob medida', Prazo: '5-10 dias', Acabamento: 'lixado/pintado' },
    featured: true,
  },
  {
    id: 'p004',
    name: 'Maquete Arquitetônica 3D',
    category: 'maquete',
    type: 'order',
    price: 350,
    priceLabel: 'a partir de',
    description: 'Maquete física de projeto arquitetônico em escala, com alto nível de detalhe para apresentação.',
    image: 'images/prod-maquete.jpg',
    specs: { Escala: '1:50 a 1:200', Material: 'PLA', Prazo: '10-20 dias', Detalhes: 'pintura inclusa' },
    featured: true,
  },
  {
    id: 'p005',
    name: 'Organizador de Mesa Modular',
    category: 'maker',
    type: 'stock',
    price: 45,
    priceLabel: '',
    description: 'Conjunto de organizadores modulares para mesa: porta-canetas, bandeja e suporte de fones.',
    image: 'images/prod-organizador.jpg',
    specs: { Material: 'PLA', Peças: '3 módulos', Prazo: 'pronta entrega', Cores: '4 opções' },
    featured: false,
  },
  {
    id: 'p006',
    name: 'Topo de Bolo Personalizado',
    category: 'personalizado',
    type: 'custom',
    price: 40,
    priceLabel: 'a partir de',
    description: 'Topo de bolo com nome, idade ou tema. Perfeito para festas e celebrações.',
    image: '',
    specs: { Material: 'PLA', Tamanho: 'até 15cm', Prazo: '3-5 dias', Cores: 'à escolha' },
    featured: false,
  },
  {
    id: 'p007',
    name: 'Planta Baixa em 3D (Relevo)',
    category: 'maquete',
    type: 'order',
    price: 180,
    priceLabel: 'a partir de',
    description: 'Relevo 3D da planta baixa do seu imóvel, ótimo para apresentação a clientes.',
    image: '',
    specs: { Material: 'PLA', Tamanho: 'até 30cm', Prazo: '7-12 dias', Arquivo: 'DWG/PDF' },
    featured: false,
  },
  {
    id: 'p008',
    name: 'Miniatura / Action Figure',
    category: 'personalizado',
    type: 'custom',
    price: 90,
    priceLabel: 'a partir de',
    description: 'Miniatura personalizada a partir de foto ou modelo 3D. Ideal para presentes únicos.',
    image: 'images/prod-miniatura.jpg',
    specs: { Material: 'PLA', Altura: 'até 12cm', Prazo: '7-10 dias', Acabamento: 'pintura' },
    featured: false,
  },
  {
    id: 'p009',
    name: 'Gancho / Suporte Multiuso',
    category: 'maker',
    type: 'stock',
    price: 15,
    priceLabel: '',
    description: 'Gancho adesivo para parede, suporte de fone, organizador de cabos. Peça prática e barata.',
    image: '',
    specs: { Material: 'PLA', Prazo: 'pronta entrega', Cores: '6 opções', Fixação: 'fita 3M' },
    featured: false,
  },
  {
    id: 'p010',
    name: 'Engrenagem / Peça de Reposição',
    category: 'prototipo',
    type: 'order',
    price: 60,
    priceLabel: 'a partir de',
    description: 'Reprodução de peças quebradas ou desgastadas. Envie a peça ou o desenho técnico.',
    image: '',
    specs: { Material: 'PLA ou PETG', Prazo: '3-7 dias', Tolerância: '±0.2mm', Acabamento: 'ajuste' },
    featured: false,
  },
];

// Configurações da loja (edite aqui)
const STORE_CONFIG = {
  name: 'Maker Mineiro',
  tagline: 'Do papel à peça: impressão 3D personalizada, protótipos e maquetes sob medida',
  whatsapp: '5511999999999', // formato: 55 + DDD + número (sem espaços)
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
