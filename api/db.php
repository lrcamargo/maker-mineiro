<?php
/**
 * ============================================================================
 *  MAKER MINEIRO — conexão e estrutura do banco
 * ============================================================================
 *  Não precisa editar este arquivo. Ele é usado por api.php, public.php
 *  e pelo instalador (tools/install.php).
 */

declare(strict_types=1);

require_once __DIR__ . '/config.php';

if (DEBUG) {
    ini_set('display_errors', '1');
    error_reporting(E_ALL);
}

// ---------------------------------------------------------------------------
// Erro sempre em JSON (o painel entende melhor que uma página HTML de erro)
// ---------------------------------------------------------------------------
function mm_json($data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function mm_fail(string $msg, int $code = 400): void
{
    mm_json(['ok' => false, 'error' => $msg], $code);
}

// ---------------------------------------------------------------------------
// Conexão
// ---------------------------------------------------------------------------
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        $pdo->exec("SET time_zone = '-03:00'");
    } catch (PDOException $e) {
        // a mensagem do MySQL traz o usuário do banco: fica só no registro do servidor
        error_log('[maker-mineiro] conexão com o banco: ' . $e->getMessage());
        mm_json([
            'ok'    => false,
            'error' => 'Não foi possível conectar ao banco de dados.',
            'dica'  => DEBUG ? $e->getMessage() : 'Tente de novo em instantes.',
        ], 500);
    }
    return $pdo;
}

// ---------------------------------------------------------------------------
// Estrutura (criada pelo instalador)
// ---------------------------------------------------------------------------
function mm_schema(): array
{
    return [
        "CREATE TABLE IF NOT EXISTS products (
            id VARCHAR(40) NOT NULL PRIMARY KEY,
            name VARCHAR(160) NOT NULL,
            category VARCHAR(40) NOT NULL DEFAULT 'maker',
            type VARCHAR(20) NOT NULL DEFAULT 'order',
            price DECIMAL(10,2) NOT NULL DEFAULT 0,
            price_label VARCHAR(60) NOT NULL DEFAULT '',
            description TEXT NULL,
            image VARCHAR(255) NOT NULL DEFAULT '',
            featured TINYINT(1) NOT NULL DEFAULT 0,
            active TINYINT(1) NOT NULL DEFAULT 1,
            specs LONGTEXT NULL,
            filament_options LONGTEXT NULL,
            size_options LONGTEXT NULL,
            product_configuration LONGTEXT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS orders (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            code VARCHAR(20) NULL,
            date DATE NOT NULL,
            customer VARCHAR(160) NOT NULL,
            phone VARCHAR(40) NOT NULL DEFAULT '',
            channel VARCHAR(40) NOT NULL DEFAULT '',
            status VARCHAR(20) NOT NULL DEFAULT 'novo',
            payment VARCHAR(30) NOT NULL DEFAULT '',
            paid TINYINT(1) NOT NULL DEFAULT 0,
            shipping DECIMAL(10,2) NOT NULL DEFAULT 0,
            discount DECIMAL(10,2) NOT NULL DEFAULT 0,
            items LONGTEXT NOT NULL,
            total DECIMAL(10,2) NOT NULL DEFAULT 0,
            notes TEXT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            KEY idx_date (date),
            KEY idx_status (status),
            KEY idx_paid (paid)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS expenses (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            code VARCHAR(20) NULL,
            date DATE NOT NULL,
            amount DECIMAL(10,2) NOT NULL,
            category VARCHAR(60) NOT NULL DEFAULT 'Outros',
            supplier VARCHAR(160) NOT NULL DEFAULT '',
            description VARCHAR(255) NOT NULL DEFAULT '',
            investment TINYINT(1) NOT NULL DEFAULT 0,
            notes TEXT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_date (date),
            KEY idx_inv (investment)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS filaments (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            material VARCHAR(20) NOT NULL DEFAULT 'PLA',
            color VARCHAR(60) NOT NULL DEFAULT '',
            color_hex VARCHAR(120) NOT NULL DEFAULT '',
            brand VARCHAR(120) NOT NULL DEFAULT '',
            weight_total_g DECIMAL(10,1) NOT NULL DEFAULT 0,
            weight_used_g DECIMAL(10,1) NOT NULL DEFAULT 0,
            price_total DECIMAL(10,2) NOT NULL DEFAULT 0,
            expense_id INT UNSIGNED NULL,
            notes TEXT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_mat (material),
            KEY idx_exp (expense_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS product_moves (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            product_id VARCHAR(40) NOT NULL,
            delta INT NOT NULL DEFAULT 0,
            qty_after INT NOT NULL DEFAULT 0,
            reason VARCHAR(40) NOT NULL DEFAULT 'Ajuste',
            note VARCHAR(255) NOT NULL DEFAULT '',
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_prod (product_id),
            KEY idx_date (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS filament_moves (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            filament_id INT UNSIGNED NOT NULL,
            grams DECIMAL(10,1) NOT NULL DEFAULT 0,
            reason VARCHAR(40) NOT NULL DEFAULT 'Manual',
            product_id VARCHAR(40) NOT NULL DEFAULT '',
            product_name VARCHAR(160) NOT NULL DEFAULT '',
            variant VARCHAR(255) NOT NULL DEFAULT '',
            prints INT UNSIGNED NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_filament (filament_id),
            KEY idx_date (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS settings (
            k VARCHAR(60) NOT NULL PRIMARY KEY,
            v LONGTEXT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];
}

/** Versão da estrutura — sobe quando há migração nova */
const MM_SCHEMA_VERSION = 11;

/**
 * Atualiza tabelas antigas sem apagar dados.
 * Roda uma vez por versão (marca em settings).
 */
function mm_migrate(): void
{
    try {
        if (!mm_is_installed()) {
            return;
        }
        $current = 0;
        $st = db()->prepare("SELECT v FROM settings WHERE k = 'schema_version'");
        $st->execute();
        $row = $st->fetch();
        if ($row) {
            $current = (int)json_decode((string)$row['v'], true);
        }

        if ($current >= MM_SCHEMA_VERSION) {
            return;
        }

        // v2: produtos podem ser desativados sem excluir
        if ($current < 2) {
            try {
                if (!mm_column_exists('products', 'active')) {
                    db()->exec('ALTER TABLE products ADD COLUMN active TINYINT(1) NOT NULL DEFAULT 1 AFTER featured');
                }
            } catch (Throwable $e) {
                error_log('[maker-mineiro] v2: ' . $e->getMessage());
            }
        }

        // v3: estoque de filamento (bancos antigos que pularam o instalador)
        if (!mm_table_exists('filaments')) {
            db()->exec(
                "CREATE TABLE IF NOT EXISTS filaments (
                    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    material VARCHAR(20) NOT NULL DEFAULT 'PLA',
                    color VARCHAR(60) NOT NULL DEFAULT '',
                    brand VARCHAR(120) NOT NULL DEFAULT '',
                    weight_total_g DECIMAL(10,1) NOT NULL DEFAULT 0,
                    weight_used_g DECIMAL(10,1) NOT NULL DEFAULT 0,
                    price_total DECIMAL(10,2) NOT NULL DEFAULT 0,
                    expense_id INT UNSIGNED NULL,
                    notes TEXT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    KEY idx_mat (material),
                    KEY idx_exp (expense_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
            );
        }

        // v4: estoque de produtos prontos
        try {
            foreach ([
                'track_stock' => "ALTER TABLE products ADD COLUMN track_stock TINYINT(1) NOT NULL DEFAULT 0",
                'stock_qty'   => "ALTER TABLE products ADD COLUMN stock_qty INT NOT NULL DEFAULT 0",
                'stock_min'   => "ALTER TABLE products ADD COLUMN stock_min INT NOT NULL DEFAULT 0",
            ] as $coluna => $sql) {
                if (!mm_column_exists('products', $coluna)) {
                    db()->exec($sql);
                }
            }
            if (!mm_table_exists('product_moves')) {
                db()->exec(
                    "CREATE TABLE IF NOT EXISTS product_moves (
                        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        product_id VARCHAR(40) NOT NULL,
                        delta INT NOT NULL DEFAULT 0,
                        qty_after INT NOT NULL DEFAULT 0,
                        reason VARCHAR(40) NOT NULL DEFAULT 'Ajuste',
                        note VARCHAR(255) NOT NULL DEFAULT '',
                        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        KEY idx_prod (product_id),
                        KEY idx_date (created_at)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
                );
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] v4: ' . $e->getMessage());
        }

        // v5: rolos de filamento permitidos por produto (IDs guardados em JSON)
        try {
            if (!mm_column_exists('products', 'filament_options')) {
                db()->exec('ALTER TABLE products ADD COLUMN filament_options LONGTEXT NULL');
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] v5: ' . $e->getMessage());
        }

        // v6: opções de tamanho e preço por produto
        try {
            if (!mm_column_exists('products', 'size_options')) {
                db()->exec('ALTER TABLE products ADD COLUMN size_options LONGTEXT NULL');
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] v6: ' . $e->getMessage());
        }

        // v7: modelos, combinações de filamentos e receita de precificação por produto
        try {
            if (!mm_column_exists('products', 'product_configuration')) {
                db()->exec('ALTER TABLE products ADD COLUMN product_configuration LONGTEXT NULL');
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] v7: ' . $e->getMessage());
        }

        // v8: histórico de consumo de filamento (manual e por teste de produto)
        try {
            if (!mm_table_exists('filament_moves')) {
                db()->exec(
                    "CREATE TABLE IF NOT EXISTS filament_moves (
                        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        filament_id INT UNSIGNED NOT NULL,
                        grams DECIMAL(10,1) NOT NULL DEFAULT 0,
                        reason VARCHAR(40) NOT NULL DEFAULT 'Manual',
                        product_id VARCHAR(40) NOT NULL DEFAULT '',
                        product_name VARCHAR(160) NOT NULL DEFAULT '',
                        variant VARCHAR(255) NOT NULL DEFAULT '',
                        prints INT UNSIGNED NOT NULL DEFAULT 0,
                        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        KEY idx_filament (filament_id),
                        KEY idx_date (created_at)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
                );
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] v8: ' . $e->getMessage());
        }

        // v9: cor real do rolo (hex) para os ícones de cor do site
        try {
            if (!mm_column_exists('filaments', 'color_hex')) {
                db()->exec("ALTER TABLE filaments ADD COLUMN color_hex VARCHAR(120) NOT NULL DEFAULT '' AFTER color");
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] v9: ' . $e->getMessage());
        }

        // v10: peças prontas contadas por cor, tamanho e modelo
        try {
            if (!mm_column_exists('products', 'stock_variants')) {
                db()->exec('ALTER TABLE products ADD COLUMN stock_variants LONGTEXT NULL');
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] v10: ' . $e->getMessage());
        }

        // v11: pedido marcado como teste, fora da receita; e a data da baixa do filamento dele
        try {
            if (!mm_column_exists('orders', 'teste')) {
                db()->exec('ALTER TABLE orders ADD COLUMN teste TINYINT(1) NOT NULL DEFAULT 0');
            }
            if (!mm_column_exists('orders', 'filamento_em')) {
                db()->exec('ALTER TABLE orders ADD COLUMN filamento_em DATETIME NULL');
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] v11: ' . $e->getMessage());
        }

        // categorias do catálogo existem? (cria padrão na primeira vez)
        try {
            if (!mm_setting_get('categories')) {
                mm_setting('categories', mm_default_categories());
            }
        } catch (Throwable $e) {
            error_log('[maker-mineiro] categorias: ' . $e->getMessage());
        }

        mm_setting('schema_version', MM_SCHEMA_VERSION);
    } catch (Throwable $e) {
        // sem permissão de ALTER? o painel avisa no primeiro save
    }
}

function mm_is_installed(): bool
{
    try {
        $rows = db()->query("SHOW TABLES LIKE 'orders'")->fetchAll();
        return count($rows) > 0;
    } catch (Throwable $e) {
        return false;
    }
}

/**
 * Nome seguro para interpolar em SHOW/DDL.
 * O PDO está em modo nativo (EMULATE_PREPARES = false) e o MySQL não aceita
 * `?` em SHOW TABLES LIKE ? — por isso aqui usamos literal escapado.
 */
function mm_sql_name(string $name): string
{
    $name = preg_replace('/[^A-Za-z0-9_]/', '', $name) ?? '';
    return $name;
}

function mm_table_exists(string $table): bool
{
    $table = mm_sql_name($table);
    if ($table === '') {
        return false;
    }
    try {
        $rows = db()->query("SHOW TABLES LIKE " . db()->quote($table))->fetchAll();
        return count($rows) > 0;
    } catch (Throwable $e) {
        // último recurso: information_schema (sempre aceita parâmetros)
        try {
            $st = db()->prepare(
                'SELECT COUNT(*) FROM information_schema.TABLES
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t'
            );
            $st->execute([':t' => $table]);
            return (int)$st->fetchColumn() > 0;
        } catch (Throwable $e2) {
            return false;
        }
    }
}

function mm_column_exists(string $table, string $column): bool
{
    $table = mm_sql_name($table);
    $column = mm_sql_name($column);
    if ($table === '' || $column === '') {
        return false;
    }
    try {
        $st = db()->prepare(
            'SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c'
        );
        $st->execute([':t' => $table, ':c' => $column]);
        return (int)$st->fetchColumn() > 0;
    } catch (Throwable $e) {
        return false;
    }
}

// ---------------------------------------------------------------------------
// Categorias do catálogo (personalizáveis pelo painel)
// ---------------------------------------------------------------------------
function mm_default_categories(): array
{
    return [
        ['id' => 'personalizado', 'label' => 'Personalizados'],
        ['id' => 'generico',      'label' => 'Genéricos'],
        ['id' => 'prototipo',     'label' => 'Protótipos'],
        ['id' => 'maquete',       'label' => 'Maquetes / Plantas'],
        ['id' => 'maker',         'label' => 'Maker / Utilidades'],
    ];
}

/** minúsculas funcionando com ou sem a extensão mbstring */
function mm_lower(string $s): string
{
    return function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
}

/** Apelido seguro a partir do nome: "Dia dos Pais" -> "dia-dos-pais" */
function mm_category_slug(string $label): string
{
    $label = trim($label);
    $map = [
        'á'=>'a','à'=>'a','ã'=>'a','â'=>'a','ä'=>'a','é'=>'e','è'=>'e','ê'=>'e','ë'=>'e',
        'í'=>'i','ì'=>'i','î'=>'i','ï'=>'i','ó'=>'o','ò'=>'o','õ'=>'o','ô'=>'o','ö'=>'o',
        'ú'=>'u','ù'=>'u','û'=>'u','ü'=>'u','ç'=>'c','ñ'=>'n',
        'Á'=>'a','À'=>'a','Ã'=>'a','Â'=>'a','Ä'=>'a','É'=>'e','È'=>'e','Ê'=>'e','Ë'=>'e',
        'Í'=>'i','Ì'=>'i','Î'=>'i','Ï'=>'i','Ó'=>'o','Ò'=>'o','Õ'=>'o','Ô'=>'o','Ö'=>'o',
        'Ú'=>'u','Ù'=>'u','Û'=>'u','Ü'=>'u','Ç'=>'c','Ñ'=>'n',
    ];
    $label = strtr($label, $map);
    $label = mm_lower($label);
    $label = preg_replace('/[^a-z0-9]+/', '-', $label) ?? '';
    return trim($label, '-');
}

/** Lista de categorias {id, label} — sempre com os padrões garantidos. */
function mm_categories(): array
{
    $stored = mm_setting_get('categories');
    $out = [];
    $seen = [];
    foreach ((array)$stored as $c) {
        $id = is_array($c) ? (string)($c['id'] ?? '') : '';
        $label = is_array($c) ? (string)($c['label'] ?? '') : (string)$c;
        if ($id === '' && $label !== '') {
            $id = mm_category_slug($label);
        }
        $id = preg_replace('/[^a-z0-9-]/', '', $id) ?? '';
        if ($id === '' || isset($seen[$id])) {
            continue;
        }
        $seen[$id] = true;
        $out[] = ['id' => $id, 'label' => $label !== '' ? $label : ucfirst($id)];
    }
    if (!$out) {
        $out = mm_default_categories();
    }
    return $out;
}

// ---------------------------------------------------------------------------
// Settings (chave/valor)
// ---------------------------------------------------------------------------
function mm_settings_all(): array
{
    $out = [];
    foreach (db()->query('SELECT k, v FROM settings') as $row) {
        $decoded = json_decode((string)$row['v'], true);
        $out[$row['k']] = $decoded === null ? $row['v'] : $decoded;
    }
    return $out;
}

function mm_setting_get(string $key, $default = null)
{
    try {
        $st = db()->prepare('SELECT v FROM settings WHERE k = :k');
        $st->execute([':k' => $key]);
        $row = $st->fetch();
        if (!$row) {
            return $default;
        }
        $decoded = json_decode((string)$row['v'], true);
        return $decoded === null ? $row['v'] : $decoded;
    } catch (Throwable $e) {
        return $default;
    }
}

function mm_setting(string $key, $value): void
{
    $st = db()->prepare(
        'INSERT INTO settings (k, v) VALUES (:k, :v)
         ON DUPLICATE KEY UPDATE v = VALUES(v)'
    );
    $st->execute([':k' => $key, ':v' => json_encode($value, JSON_UNESCAPED_UNICODE)]);
}

// ---------------------------------------------------------------------------
// Normalização (o painel manda objetos JS; o banco guarda texto/JSON)
// ---------------------------------------------------------------------------
function mm_product_row(array $p): array
{
    return [
        'id'          => (string)($p['id'] ?? ('p' . time())),
        'name'        => trim((string)($p['name'] ?? 'Sem nome')),
        'category'    => (string)($p['category'] ?? 'maker'),
        'type'        => (string)($p['type'] ?? 'order'),
        'price'       => round((float)($p['price'] ?? 0), 2),
        'priceLabel'  => (string)($p['priceLabel'] ?? ''),
        'description' => (string)($p['description'] ?? ''),
        'image'       => (string)($p['image'] ?? ''),
        'featured'    => !empty($p['featured']) ? 1 : 0,
        // ausente = ativo (mantém compatibilidade com cadastros antigos)
        'active'      => array_key_exists('active', $p) ? (!empty($p['active']) ? 1 : 0) : 1,
        'specs'       => $p['specs'] ?? [],
        // estoque de produto pronto
        'trackStock'  => !empty($p['trackStock']) || !empty($p['track_stock']) ? 1 : 0,
        'stockMin'    => (int)($p['stockMin'] ?? $p['stock_min'] ?? 0),
        // quantidade só entra na criação; depois só por ajuste (com histórico)
        'stockQty'    => isset($p['stockQty']) ? (int)$p['stockQty'] : (isset($p['stock_qty']) ? (int)$p['stock_qty'] : null),
        'stockVariants' => is_array($p['stockVariants'] ?? null) ? mm_stock_variants($p['stockVariants']) : null,
        'filamentOptions' => array_values(array_unique(array_filter(array_map('intval', (array)($p['filamentOptions'] ?? $p['filament_options'] ?? [])), fn($id) => $id > 0))),
        'sizeOptions' => array_values(array_filter(array_map(function ($o) {
            // nome livre: "15 cm", "Extra grande". O "::" separa as chaves das receitas
            $size = mb_substr(trim(str_replace('::', ' ', (string)($o['size'] ?? ''))), 0, 40);
            return $size !== '' && $size !== 'Único'
                ? ['size' => $size, 'price' => round(max(0, (float)($o['price'] ?? 0)), 2)] : null;
        }, (array)($p['sizeOptions'] ?? $p['size_options'] ?? [])))),
        'productConfiguration' => is_array($p['productConfiguration'] ?? null) ? $p['productConfiguration'] : [],
    ];
}

/** Peças prontas por opção: [{key: "modelo::tamanho::cor", label, qty}]. A chave vazia são as peças sem cor definida. */
function mm_stock_variants(array $raw): array
{
    $out = [];
    foreach (array_slice(array_values($raw), 0, 500) as $v) {
        if (!is_array($v)) continue;
        $qty = max(0, min(100000, (int)($v['qty'] ?? 0)));
        if (!$qty) continue;
        $k = mb_substr((string)($v['key'] ?? ''), 0, 160);
        $out[$k] = ['key' => $k, 'label' => mb_substr(trim((string)($v['label'] ?? '')), 0, 160), 'qty' => $qty + ($out[$k]['qty'] ?? 0)];
    }
    return array_values($out);
}

function mm_order_items(array $raw): array
{
    $items = [];
    foreach ($raw as $i) {
        $name = trim((string)($i['name'] ?? ''));
        if ($name === '') {
            continue;
        }
        $items[] = [
            'name'  => $name,
            'qty'   => max(1, (int)($i['qty'] ?? 1)),
            'price' => round((float)($i['price'] ?? 0), 2),
        ];
    }
    return $items;
}

function mm_order_total(array $items, float $shipping, float $discount): float
{
    $sum = 0.0;
    foreach ($items as $i) {
        $sum += $i['qty'] * $i['price'];
    }
    return round($sum + $shipping - $discount, 2);
}

// ---------------------------------------------------------------------------
// Filamento (estoque)
// ---------------------------------------------------------------------------
/** Aceita tanto snake_case (PHP) quanto camelCase (o painel em JS) */
function mm_pick(array $a, array $keys, $default = null)
{
    foreach ($keys as $k) {
        if (array_key_exists($k, $a) && $a[$k] !== null && $a[$k] !== '') {
            return $a[$k];
        }
    }
    return $default;
}

function mm_filament_row(array $f): array
{
    $total = max(0, (float)mm_pick($f, ['weight_total_g', 'weightTotalG', 'peso'], 0));
    $used  = max(0, (float)mm_pick($f, ['weight_used_g', 'weightUsedG', 'usado'], 0));
    if ($used > $total) {
        $used = $total;
    }
    return [
        'material'       => in_array(mm_pick($f, ['material'], 'PLA'), ['PLA', 'PETG', 'Outro'], true)
                                ? mm_pick($f, ['material'], 'PLA') : 'PLA',
        'color'          => trim((string)mm_pick($f, ['color', 'cor'], '')),
        'color_hex'      => mb_substr(trim((string)mm_pick($f, ['color_hex', 'colorHex'], '')), 0, 120),
        'brand'          => trim((string)mm_pick($f, ['brand', 'marca'], '')),
        'weight_total_g' => round($total, 1),
        'weight_used_g'  => round($used, 1),
        'price_total'    => round(max(0, (float)mm_pick($f, ['price_total', 'priceTotal', 'valor'], 0)), 2),
        'notes'          => (string)mm_pick($f, ['notes', 'observacoes'], ''),
    ];
}

/** Preço por quilo de um rolo */
function mm_price_per_kg(float $priceTotal, float $weightTotalG): float
{
    if ($weightTotalG <= 0) {
        return 0.0;
    }
    return round($priceTotal / ($weightTotalG / 1000), 2);
}

/** Saldo em gramas */
function mm_filament_left(array $f): float
{
    return round((float)$f['weight_total_g'] - (float)$f['weight_used_g'], 1);
}

/** Cria/atualiza o rolo ligado a um gasto */
function mm_sync_expense_filament(int $expenseId, array $data, string $category, float $amount = 0): void
{
    $isFilament = $category === 'Filamento';
    $hasData = $isFilament && (
        (float)mm_pick($data, ['weight_total_g', 'weightTotalG'], 0) > 0
        || trim((string)mm_pick($data, ['color', 'cor'], '')) !== ''
    );

    $hexSel = mm_column_exists('filaments', 'color_hex') ? ', color_hex' : '';
    $existing = db()->prepare('SELECT id, weight_used_g' . $hexSel . ' FROM filaments WHERE expense_id = :e LIMIT 1');
    $existing->execute([':e' => $expenseId]);
    $row = $existing->fetch();

    if (!$hasData) {
        // o rolo só sai daqui quando o gasto deixa de ser de filamento.
        // salvar de novo uma compra antiga (campos vazios) não pode apagar o rolo.
        if ($row && !$isFilament) {
            db()->prepare('DELETE FROM filaments WHERE id = :id')->execute([':id' => $row['id']]);
        }
        return;
    }

    $f = mm_filament_row($data);

    // sem preço no rolo? usa o valor pago na compra
    if ($f['price_total'] <= 0 && $amount > 0) {
        $f['price_total'] = round($amount, 2);
    }

    // se o painel não mandou o "já usado", preserva o que já estava no banco
    $sentUsed = mm_pick($data, ['weight_used_g', 'weightUsedG'], null) !== null;
    if (!$sentUsed && $row) {
        $f['weight_used_g'] = (float)$row['weight_used_g'];
    }

    // mesma ideia para a cor real: o formulário de gasto não manda hex
    $sentHex = array_key_exists('color_hex', $data) || array_key_exists('colorHex', $data);
    if (!$sentHex && $row) {
        $f['color_hex'] = (string)($row['color_hex'] ?? '');
    }

    if ($row) {
        // não deixa o saldo usado passar do novo total
        db()->prepare(
            'UPDATE filaments SET material=:material, color=:color, color_hex=:hex, brand=:brand,
             weight_total_g=:total, weight_used_g=:used, price_total=:price, notes=:notes
             WHERE id=:id'
        )->execute([
            ':material' => $f['material'], ':color' => $f['color'], ':hex' => $f['color_hex'], ':brand' => $f['brand'],
            ':total' => $f['weight_total_g'],
            ':used'  => min($f['weight_used_g'], $f['weight_total_g']),
            ':price' => $f['price_total'], ':notes' => $f['notes'], ':id' => $row['id'],
        ]);
        return;
    }

    db()->prepare(
        'INSERT INTO filaments (material, color, color_hex, brand, weight_total_g, weight_used_g, price_total, expense_id, notes)
         VALUES (:material, :color, :hex, :brand, :total, 0, :price, :expense, :notes)'
    )->execute([
        ':material' => $f['material'], ':color' => $f['color'], ':hex' => $f['color_hex'], ':brand' => $f['brand'],
        ':total' => $f['weight_total_g'], ':price' => $f['price_total'],
        ':expense' => $expenseId, ':notes' => $f['notes'],
    ]);
}

function mm_next_code(string $table, string $prefix): string
{
    $row = db()->query("SELECT COALESCE(MAX(id), 0) + 1 AS n FROM {$table}")->fetch();
    return $prefix . str_pad((string)$row['n'], 3, '0', STR_PAD_LEFT);
}
