<?php
/**
 * ============================================================================
 *  MAKER MINEIRO — instalador
 * ============================================================================
 *  Só para uma instalação nova. Esta pasta é bloqueada no servidor; para usar:
 *    1. em api/config.php, escreva uma chave sua em INSTALL_KEY
 *    2. copie este arquivo para a pasta api/ do servidor
 *    3. abra https://seudominio.com.br/api/install.php?key=SUA_CHAVE
 *    4. apague a cópia da pasta api/
 *
 *  Ele:
 *    1. cria as tabelas no MySQL
 *    2. cadastra os 10 produtos iniciais
 *    3. grava os dados da loja
 *
 *  Pode rodar de novo sem medo: não duplica nem apaga o que já existe.
 */

declare(strict_types=1);
require_once __DIR__ . '/db.php';

$key = $_GET['key'] ?? '';
// a chave de exemplo é pública: com ela, ou sem chave, o instalador não abre
if (strlen(INSTALL_KEY) < 8 || INSTALL_KEY === 'instalar-maker-mineiro' || !is_string($key) || !hash_equals(INSTALL_KEY, $key)) {
    http_response_code(403);
    echo '<h1>403</h1><p>Não autorizado.</p>';
    exit;
}

header('Content-Type: text/html; charset=utf-8');
echo '<pre style="font:14px/1.6 monospace;padding:24px;background:#F2E9D8;color:#1A1613">';
echo "MAKER MINEIRO — instalação\n";
echo str_repeat('=', 40) . "\n\n";

// 1. conexão
try {
    $pdo = db();
    echo "✔ Conectado ao banco\n";
} catch (Throwable $e) {
    error_log('[maker-mineiro] instalador: ' . $e->getMessage());
    echo "✘ Falha na conexão\n";
    echo "  Confira api/config.php\n</pre>";
    exit;
}

// 2. tabelas
foreach (mm_schema() as $sql) {
    $pdo->exec($sql);
}
echo "✔ Tabelas criadas (products, orders, expenses, filaments, settings)\n";

// 2b. migrações (bancos antigos: tabela/colunas novas)
mm_migrate();
echo "✔ Estrutura atualizada (schema v" . MM_SCHEMA_VERSION . ")\n";

// 3. produtos iniciais
$count = (int)$pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
if ($count === 0) {
    $seed = [
        ['id' => 'p001', 'name' => 'Chaveiro Personalizado 3D', 'category' => 'personalizado', 'type' => 'custom', 'price' => 25.0, 'priceLabel' => 'a partir de', 'description' => 'Chaveiro com nome, logo ou desenho exclusivo. Ideal para presentes e brindes corporativos.', 'image' => 'images/prod-chaveiro.jpg', 'featured' => true, 'specs' => '{"Material": "PLA", "Tamanho": "até 6cm", "Prazo": "3-5 dias", "Cores": "à escolha"}'],
        ['id' => 'p002', 'name' => 'Suporte para Celular / Tablet', 'category' => 'maker', 'type' => 'stock', 'price' => 35.0, 'priceLabel' => '', 'description' => 'Suporte ajustável para mesa, estável e resistente. Várias cores disponíveis em estoque.', 'image' => 'images/prod-suporte.jpg', 'featured' => true, 'specs' => '{"Material": "PETG", "Tamanho": "12x8x10cm", "Prazo": "pronta entrega", "Cores": "5 opções"}'],
        ['id' => 'p003', 'name' => 'Protótipo Funcional sob Medida', 'category' => 'prototipo', 'type' => 'order', 'price' => 120.0, 'priceLabel' => 'a partir de', 'description' => 'Desenvolvimento e impressão de protótipos funcionais para testes, validação e apresentação.', 'image' => 'images/prod-prototipo.jpg', 'featured' => true, 'specs' => '{"Material": "PLA ou PETG", "Tamanho": "sob medida", "Prazo": "5-10 dias", "Acabamento": "lixado/pintado"}'],
        ['id' => 'p004', 'name' => 'Maquete Arquitetônica 3D', 'category' => 'maquete', 'type' => 'order', 'price' => 350.0, 'priceLabel' => 'a partir de', 'description' => 'Maquete física de projeto arquitetônico em escala, com alto nível de detalhe para apresentação.', 'image' => 'images/prod-maquete.jpg', 'featured' => true, 'specs' => '{"Escala": "1:50 a 1:200", "Material": "PLA", "Prazo": "10-20 dias", "Detalhes": "pintura inclusa"}'],
        ['id' => 'p005', 'name' => 'Organizador de Mesa Modular', 'category' => 'maker', 'type' => 'stock', 'price' => 45.0, 'priceLabel' => '', 'description' => 'Conjunto de organizadores modulares para mesa: porta-canetas, bandeja e suporte de fones.', 'image' => 'images/prod-organizador.jpg', 'featured' => false, 'specs' => '{"Material": "PLA", "Peças": "3 módulos", "Prazo": "pronta entrega", "Cores": "4 opções"}'],
        ['id' => 'p006', 'name' => 'Topo de Bolo Personalizado', 'category' => 'personalizado', 'type' => 'custom', 'price' => 40.0, 'priceLabel' => 'a partir de', 'description' => 'Topo de bolo com nome, idade ou tema. Perfeito para festas e celebrações.', 'image' => '', 'featured' => false, 'specs' => '{"Material": "PLA", "Tamanho": "até 15cm", "Prazo": "3-5 dias", "Cores": "à escolha"}'],
        ['id' => 'p007', 'name' => 'Planta Baixa em 3D (Relevo)', 'category' => 'maquete', 'type' => 'order', 'price' => 180.0, 'priceLabel' => 'a partir de', 'description' => 'Relevo 3D da planta baixa do seu imóvel, ótimo para apresentação a clientes.', 'image' => '', 'featured' => false, 'specs' => '{"Material": "PLA", "Tamanho": "até 30cm", "Prazo": "7-12 dias", "Arquivo": "DWG/PDF"}'],
        ['id' => 'p008', 'name' => 'Miniatura / Action Figure', 'category' => 'personalizado', 'type' => 'custom', 'price' => 90.0, 'priceLabel' => 'a partir de', 'description' => 'Miniatura personalizada a partir de foto ou modelo 3D. Ideal para presentes únicos.', 'image' => 'images/prod-miniatura.jpg', 'featured' => false, 'specs' => '{"Material": "PLA", "Altura": "até 12cm", "Prazo": "7-10 dias", "Acabamento": "pintura"}'],
        ['id' => 'p009', 'name' => 'Gancho / Suporte Multiuso', 'category' => 'maker', 'type' => 'stock', 'price' => 15.0, 'priceLabel' => '', 'description' => 'Gancho adesivo para parede, suporte de fone, organizador de cabos. Peça prática e barata.', 'image' => '', 'featured' => false, 'specs' => '{"Material": "PLA", "Prazo": "pronta entrega", "Cores": "6 opções", "Fixação": "fita 3M"}'],
        ['id' => 'p010', 'name' => 'Engrenagem / Peça de Reposição', 'category' => 'prototipo', 'type' => 'order', 'price' => 60.0, 'priceLabel' => 'a partir de', 'description' => 'Reprodução de peças quebradas ou desgastadas. Envie a peça ou o desenho técnico.', 'image' => '', 'featured' => false, 'specs' => '{"Material": "PLA ou PETG", "Prazo": "3-7 dias", "Tolerância": "±0.2mm", "Acabamento": "ajuste"}'],
    ];
    $st = $pdo->prepare(
        'INSERT INTO products (id, name, category, type, price, price_label, description, image, featured, specs, sort_order)
         VALUES (:id, :name, :category, :type, :price, :price_label, :description, :image, :featured, :specs, :ord)'
    );
    $n = 0;
    foreach ($seed as $ord => $p) {
        $st->execute([
            ':id' => $p['id'], ':name' => $p['name'], ':category' => $p['category'],
            ':type' => $p['type'], ':price' => $p['price'], ':price_label' => $p['priceLabel'],
            ':description' => $p['description'], ':image' => $p['image'],
            ':featured' => $p['featured'] ? 1 : 0, ':specs' => $p['specs'], ':ord' => $ord,
        ]);
        $n++;
    }
    echo "✔ {$n} produtos cadastrados\n";
} else {
    echo "• Produtos já existem ({$count}) — nada foi duplicado\n";
}

// 4. configurações iniciais
$existing = mm_settings_all();
if (empty($existing['config'])) {
    mm_setting('config', [        'name' => 'Maker Mineiro', 'tagline' => 'Do papel à peça: impressão 3D personalizada, protótipos e maquetes sob medida', 'whatsapp' => '5511999999999', 'email' => 'contato@makermineiro.com.br', 'instagram' => '@makermineiro', 'address' => 'Pouso Alegre - MG, Brasil', 'currency' => 'R$']);
    echo "✔ Dados da loja gravados\n";
} else {
    echo "• Dados da loja já configurados\n";
}
if (empty($existing['costs'])) {
    mm_setting('costs', [
        'pla' => 120, 'petg' => 140, 'other' => 150,
        'tariff' => 0.95, 'watts' => 120, 'dep' => 0.40,
        'labor' => 40, 'pack' => 2.50, 'fail' => 10, 'mult' => 3,
    ]);
    echo "✔ Custos padrão da calculadora gravados\n";
}

echo "\n" . str_repeat('=', 40) . "\n";
echo "INSTALAÇÃO CONCLUÍDA\n\n";
echo "Acesse o painel: /admin/\n";
echo "Usuário e senha: os que estão em api/config.php\n\n";
echo "⚠️  Apague agora este arquivo da pasta api/.\n";
echo "   (O original continua guardado na pasta tools/.)\n";
echo '</pre>';
