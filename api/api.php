<?php
/**
 * ============================================================================
 *  MAKER MINEIRO — API do painel (protegida por login)
 * ============================================================================
 *  Uso: api.php?action=NOME   (POST em JSON para gravar)
 *  O painel (admin/admin.js) conversa com este arquivo.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

// ---------------------------------------------------------------------------
// Sessão
// ---------------------------------------------------------------------------
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

session_set_cookie_params([
    'lifetime' => 0,
    'path'     => '/',
    'httponly' => true,
    'secure'   => $isHttps,
    'samesite' => 'Lax',
]);
session_name('mm_sess');
session_start();

// Qualquer erro inesperado (tabela/coluna faltando, permissão etc.) vira JSON
// legível — nunca uma página em branco que deixa o painel vazio.
set_exception_handler(function (Throwable $e) {
    error_log('[maker-mineiro] ' . $e->getMessage());
    $msg = 'Erro no servidor.';
    if (!empty($_SESSION['mm_admin'])) {
        $msg .= ' Detalhe: ' . $e->getMessage();
    }
    mm_json([
        'ok'    => false,
        'error' => $msg,
        'dica'  => 'Se o erro continuar, veja o registro de erros do PHP na hospedagem.',
    ], 500);
});

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(24));
    }
    return $_SESSION['csrf'];
}

function require_auth(): void
{
    if (empty($_SESSION['mm_admin'])) {
        mm_fail('Sessão expirada. Entre novamente.', 401);
    }
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $sent = $_SERVER['HTTP_X_CSRF'] ?? '';
        if (!hash_equals($_SESSION['csrf'] ?? '', (string)$sent)) {
            mm_fail('Token de segurança inválido. Recarregue a página.', 419);
        }
    }
}

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

/** Mantém a loja de personalizados em dia quando um pedido muda por este painel. */
function mm_loja(string $o_que, int $id, bool $pago = false): void
{
    if ($id <= 0 || !mm_table_exists('loja_pedidos')) return;
    require_once __DIR__ . '/loja_nucleo.php';
    if ($o_que === 'apagar') loja_apagar($id);
    elseif ($o_que === 'situacao') loja_estoque($id);
    elseif ($pago) loja_confirmar($id);
    else loja_desfazer_pago($id);
}

function mm_loja_custos(): array
{
    require_once __DIR__ . '/loja_nucleo.php';
    loja_preparar();
    $a = loja_ajustes(true);
    return ['argola' => (float)$a['precos']['argolaPreco'], 'comArgola' => $a['comArgola'], 'embalagens' => $a['embalagens']];
}

function body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === '' || $raw === false) {
        return $_POST;
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : $_POST;
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------
const LOGIN_MAX = 5;        // senhas erradas permitidas...
const LOGIN_MINUTOS = 15;   // ...neste período

/** Assina o cookie do aparelho; trocar a senha do painel invalida os antigos. */
function login_assinar(string $id): string
{
    return hash_hmac('sha256', 'aparelho|' . $id, DB_PASS . '|' . ADMIN_PASSWORD . '|' . ADMIN_PASSWORD_HASH);
}

/**
 * Quem está tentando entrar. Um aparelho que já entrou conta separado dos outros,
 * para um robô na mesma rede (ou atrás do mesmo proxy) não trancar a dona do painel.
 */
function login_origem(): string
{
    $c = explode('.', is_string($_COOKIE['mm_aparelho'] ?? null) ? $_COOKIE['mm_aparelho'] : '');
    if (count($c) === 2 && preg_match('/^[a-f0-9]{32}$/', $c[0]) && hash_equals(login_assinar($c[0]), $c[1])) {
        return hash('sha256', 'aparelho|' . $c[0]);
    }
    return hash_hmac('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? ''), DB_PASS . 'login');
}

/** Registra a tentativa antes de conferir a senha: pedidos simultâneos também contam. */
function login_tentar(string $origem): void
{
    db()->exec(
        "CREATE TABLE IF NOT EXISTS login_tentativas (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            origem CHAR(64) NOT NULL,
            criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_origem (origem, criado_em)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
    db()->exec('DELETE FROM login_tentativas WHERE criado_em < NOW() - INTERVAL 1 DAY');
    db()->prepare('INSERT INTO login_tentativas (origem) VALUES (:o)')->execute([':o' => $origem]);
    $id = (int)db()->lastInsertId();
    $st = db()->prepare('SELECT COUNT(*) FROM login_tentativas WHERE origem = :o AND id <= :id AND criado_em > NOW() - INTERVAL ' . LOGIN_MINUTOS . ' MINUTE');
    $st->execute([':o' => $origem, ':id' => $id]);
    if ((int)$st->fetchColumn() > LOGIN_MAX) {
        // a tentativa barrada não conta: o bloqueio termina 15 minutos depois dos erros
        db()->prepare('DELETE FROM login_tentativas WHERE id = :id')->execute([':id' => $id]);
        header('Retry-After: ' . LOGIN_MINUTOS * 60);
        mm_fail('Muitas senhas erradas. Espere ' . LOGIN_MINUTOS . ' minutos e tente de novo.', 429);
    }
}

if ($action === 'login' && $method === 'POST') {
    $in = body();
    $user = trim((string)($in['user'] ?? ''));
    $pass = (string)($in['password'] ?? '');
    $origem = login_origem();
    login_tentar($origem);

    $userOk = hash_equals((string)ADMIN_USER, $user);
    if (ADMIN_PASSWORD_HASH !== '') {
        $passOk = password_verify($pass, ADMIN_PASSWORD_HASH);
    } else {
        $passOk = hash_equals((string)ADMIN_PASSWORD, $pass);
    }

    if (!$userOk || !$passOk) {
        usleep(400000); // atrasa tentativa errada
        mm_fail('Usuário ou senha incorretos.', 401);
    }

    db()->prepare('DELETE FROM login_tentativas WHERE origem = :o')->execute([':o' => $origem]);
    $aparelho = bin2hex(random_bytes(16));
    setcookie('mm_aparelho', $aparelho . '.' . login_assinar($aparelho), [
        'expires' => time() + 180 * 86400, 'path' => '/', 'httponly' => true, 'secure' => $isHttps, 'samesite' => 'Lax',
    ]);

    session_regenerate_id(true);
    $_SESSION['mm_admin'] = true;
    $_SESSION['mm_user']  = $user;

    mm_json(['ok' => true, 'csrf' => csrf_token(), 'user' => $user]);
}

if ($action === 'logout') {
    $_SESSION = [];
    session_destroy();
    mm_json(['ok' => true]);
}

if ($action === 'session') {
    mm_json([
        'ok'            => true,
        'authenticated' => !empty($_SESSION['mm_admin']),
        'csrf'          => !empty($_SESSION['mm_admin']) ? csrf_token() : null,
        'user'          => $_SESSION['mm_user'] ?? null,
        'installed'     => mm_is_installed(),
    ]);
}

// ---------------------------------------------------------------------------
// A partir daqui tudo exige login
// ---------------------------------------------------------------------------
require_auth();

// atualiza a estrutura do banco se o site foi atualizado
mm_migrate();

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------
function fetch_products(): array
{
    $rows = db()->query('SELECT * FROM products ORDER BY sort_order ASC, created_at DESC')->fetchAll();
    return array_map(function ($r) {
        return [
            'id'          => $r['id'],
            'name'        => $r['name'],
            'category'    => $r['category'],
            'type'        => $r['type'],
            'price'       => (float)$r['price'],
            'priceLabel'  => $r['price_label'],
            'description' => $r['description'],
            'image'       => $r['image'],
            'featured'    => (bool)$r['featured'],
            'active'      => (bool)($r['active'] ?? 1),
            'trackStock'  => (bool)($r['track_stock'] ?? 0),
            'stockQty'    => (int)($r['stock_qty'] ?? 0),
            'stockMin'    => (int)($r['stock_min'] ?? 0),
            'stockVariants' => json_decode((string)($r['stock_variants'] ?? '[]'), true) ?: [],
            'specs'       => json_decode((string)$r['specs'], true) ?: new stdClass(),
            'filamentOptions' => array_values(array_map('intval', json_decode((string)($r['filament_options'] ?? '[]'), true) ?: [])),
            'sizeOptions' => json_decode((string)($r['size_options'] ?? '[]'), true) ?: [],
            'productConfiguration' => json_decode((string)($r['product_configuration'] ?? '[]'), true) ?: [],
        ];
    }, $rows);
}

function fetch_orders(): array
{
    $rows = db()->query('SELECT * FROM orders ORDER BY date DESC, id DESC')->fetchAll();
    return array_map(function ($r) {
        return [
            'id'       => $r['code'] ?: ('PED-' . str_pad((string)$r['id'], 3, '0', STR_PAD_LEFT)),
            'dbId'     => (int)$r['id'],
            'date'     => $r['date'],
            'customer' => $r['customer'],
            'phone'    => $r['phone'],
            'channel'  => $r['channel'],
            'status'   => $r['status'],
            'payment'  => $r['payment'],
            'paid'     => (bool)$r['paid'],
            'test'     => !empty($r['teste']),
            'shipping' => (float)$r['shipping'],
            'discount' => (float)$r['discount'],
            'items'    => json_decode((string)$r['items'], true) ?: [],
            'total'    => (float)$r['total'],
            'notes'    => $r['notes'],
        ];
    }, $rows);
}

function fetch_filaments(): array
{
    if (!mm_table_exists('filaments')) {
        return [];
    }
    $rows = db()->query('SELECT * FROM filaments ORDER BY created_at DESC, id DESC')->fetchAll();
    return array_map(function ($r) {
        $total = (float)$r['weight_total_g'];
        $used  = (float)$r['weight_used_g'];
        $price = (float)$r['price_total'];
        return [
            'dbId'         => (int)$r['id'],
            'material'     => $r['material'],
            'color'        => $r['color'],
            'colorHex'     => (string)($r['color_hex'] ?? ''),
            'brand'        => $r['brand'],
            'weightTotalG' => $total,
            'weightUsedG'  => $used,
            'weightLeftG'  => round($total - $used, 1),
            'priceTotal'   => $price,
            'pricePerKg'   => mm_price_per_kg($price, $total),
            'expenseId'    => $r['expense_id'] !== null ? (int)$r['expense_id'] : null,
            'notes'        => $r['notes'],
            'createdAt'    => $r['created_at'],
        ];
    }, $rows);
}

function fetch_expenses(): array
{
    $rows = db()->query('SELECT * FROM expenses ORDER BY date DESC, id DESC')->fetchAll();

    // rolo ligado a cada gasto (para o painel saber quem já virou estoque)
    $porGasto = [];
    if (mm_table_exists('filaments')) {
        foreach (db()->query('SELECT id, expense_id FROM filaments WHERE expense_id IS NOT NULL') as $fr) {
            $porGasto[(int)$fr['expense_id']] = (int)$fr['id'];
        }
    }

    return array_map(function ($r) use ($porGasto) {
        $id = (int)$r['id'];
        return [
            'id'          => $r['code'] ?: ('G-' . str_pad((string)$id, 3, '0', STR_PAD_LEFT)),
            'dbId'        => $id,
            'date'        => $r['date'],
            'amount'      => (float)$r['amount'],
            'category'    => $r['category'],
            'supplier'    => $r['supplier'],
            'description' => $r['description'],
            'investment'  => (bool)$r['investment'],
            'notes'       => $r['notes'],
            'filamentId'  => $porGasto[$id] ?? null,
        ];
    }, $rows);
}

// ---------------------------------------------------------------------------
// Números do negócio (calculados no servidor)
// ---------------------------------------------------------------------------
function mm_stats(): array
{
    $pdo = db();
    // pedidos marcados como teste ficam fora de todas as contas
    $t = mm_column_exists('orders', 'teste') ? 'AND teste = 0' : '';

    $revenue    = (float)$pdo->query("SELECT COALESCE(SUM(total),0) FROM orders WHERE paid=1 AND status<>'cancelado' {$t}")->fetchColumn();
    $receivable = (float)$pdo->query("SELECT COALESCE(SUM(total),0) FROM orders WHERE paid=0 AND status<>'cancelado' {$t}")->fetchColumn();
    $openCount  = (int)$pdo->query("SELECT COUNT(*) FROM orders WHERE paid=0 AND status<>'cancelado' {$t} AND channel<>'Peça teste'")->fetchColumn();
    $paidCount  = (int)$pdo->query("SELECT COUNT(*) FROM orders WHERE paid=1 AND status<>'cancelado' {$t} AND channel<>'Peça teste'")->fetchColumn();

    $investment = (float)$pdo->query("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE investment=1")->fetchColumn();
    $opExpenses = (float)$pdo->query("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE investment=0")->fetchColumn();

    $result    = round($revenue - $opExpenses, 2);
    $netProfit = round($result - $investment, 2);
    $payback   = $investment > 0 ? max(0, min(100, ($result / $investment) * 100)) : 0;

    $monthStart = date('Y-m-01');
    $stRev = $pdo->prepare("SELECT COALESCE(SUM(total),0) FROM orders WHERE paid=1 AND status<>'cancelado' {$t} AND date>=:d");
    $stRev->execute([':d' => $monthStart]);
    $monthRevenue = (float)$stRev->fetchColumn();

    $stExp = $pdo->prepare("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE investment=0 AND date>=:d");
    $stExp->execute([':d' => $monthStart]);
    $monthExpenses = (float)$stExp->fetchColumn();

    // série dos últimos 6 meses
    $months = [];
    for ($i = 5; $i >= 0; $i--) {
        $key = date('Y-m', strtotime("first day of -{$i} month"));
        $months[$key] = ['key' => $key, 'revenue' => 0.0, 'expenses' => 0.0];
    }

    $revRows = $pdo->query("SELECT DATE_FORMAT(date,'%Y-%m') m, COALESCE(SUM(total),0) v
                            FROM orders WHERE paid=1 AND status<>'cancelado' {$t}
                            GROUP BY m")->fetchAll();
    foreach ($revRows as $r) {
        if (isset($months[$r['m']])) {
            $months[$r['m']]['revenue'] = (float)$r['v'];
        }
    }
    $expRows = $pdo->query("SELECT DATE_FORMAT(date,'%Y-%m') m, COALESCE(SUM(amount),0) v
                            FROM expenses WHERE investment=0
                            GROUP BY m")->fetchAll();
    foreach ($expRows as $r) {
        if (isset($months[$r['m']])) {
            $months[$r['m']]['expenses'] = (float)$r['v'];
        }
    }

    $recentOrders = $pdo->query(
        "SELECT code, id, date, customer, status, paid, total FROM orders WHERE channel<>'Peça teste' {$t}
         ORDER BY date DESC, id DESC LIMIT 5"
    )->fetchAll();

    $recentExpenses = $pdo->query(
        "SELECT date, description, category, amount, investment FROM expenses
         ORDER BY date DESC, id DESC LIMIT 5"
    )->fetchAll();

    return [
        'revenue'      => $revenue,
        'receivable'   => $receivable,
        'openCount'    => $openCount,
        'paidCount'    => $paidCount,
        'investment'   => $investment,
        'opExpenses'   => $opExpenses,
        'result'       => $result,
        'netProfit'    => $netProfit,
        'payback'      => round($payback, 1),
        'missing'      => max(0, round($investment - $result, 2)),
        'margin'       => $revenue > 0 ? round(($result / $revenue) * 100, 1) : 0,
        'monthRevenue' => $monthRevenue,
        'monthExpenses' => $monthExpenses,
        'monthProfit'  => round($monthRevenue - $monthExpenses, 2),
        'series'       => array_values($months),
        'recentOrders' => array_map(fn($r) => [
            'id'     => $r['code'] ?: ('PED-' . str_pad((string)$r['id'], 3, '0', STR_PAD_LEFT)),
            'date'   => $r['date'],
            'customer' => $r['customer'],
            'status' => $r['status'],
            'paid'   => (bool)$r['paid'],
            'total'  => (float)$r['total'],
        ], $recentOrders),
        'recentExpenses' => array_map(fn($r) => [
            'date' => $r['date'],
            'description' => $r['description'],
            'category' => $r['category'],
            'amount' => (float)$r['amount'],
            'investment' => (bool)$r['investment'],
        ], $recentExpenses),
    ];
}

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------
switch ($action) {

    // ------------------------------ foto produto ---------------------------
    case 'product_image_upload':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        if (empty($_FILES['image']) || !is_uploaded_file($_FILES['image']['tmp_name'])) {
            mm_fail('Selecione uma foto para enviar.');
        }
        $upload = $_FILES['image'];
        if (($upload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) mm_fail('O envio da foto falhou.');
        if ((int)$upload['size'] > 8 * 1024 * 1024) mm_fail('A foto deve ter no máximo 8 MB.');
        $info = @getimagesize($upload['tmp_name']);
        if (!$info || empty($info['mime'])) mm_fail('O arquivo enviado não parece ser uma imagem válida.');
        $extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        $mime = (string)$info['mime'];
        if (!isset($extensions[$mime])) mm_fail('Use uma foto JPG, PNG ou WebP.');
        if ((int)$info[0] > 10000 || (int)$info[1] > 10000) mm_fail('A foto tem dimensões muito grandes.');

        $folder = dirname(__DIR__) . '/uploads/products';
        if (!is_dir($folder) && !mkdir($folder, 0755, true) && !is_dir($folder)) {
            mm_fail('Não foi possível preparar a pasta de fotos no servidor.', 500);
        }
        $filename = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
        if (!move_uploaded_file($upload['tmp_name'], $folder . '/' . $filename)) {
            mm_fail('Não foi possível gravar a foto no servidor.', 500);
        }
        mm_json(['ok' => true, 'image' => 'uploads/products/' . $filename]);
        break;

    // ------------------------------- leitura -------------------------------
    case 'bootstrap':
        mm_json([
            'ok'       => true,
            'products' => fetch_products(),
            'orders'   => fetch_orders(),
            'expenses'  => fetch_expenses(),
            'filaments' => fetch_filaments(),
            'categories' => mm_categories(),
            'settings'  => mm_settings_all(),
            'testimonials' => mm_setting_get('testimonials', []),
            'testimonialsEnabled' => (bool)mm_setting_get('testimonials_enabled', false),
            'stats'    => mm_stats(),
            'loja'     => mm_loja_custos(),
        ]);
        break;

    // ------------------------------ produtos -------------------------------
    case 'product_save':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $p = mm_product_row(body()['product'] ?? []);

        // já existe? (para não zerar o estoque a cada edição)
        $stExiste = db()->prepare('SELECT stock_qty, track_stock, stock_variants, size_options FROM products WHERE id = :id');
        $stExiste->execute([':id' => $p['id']]);
        $anterior = $stExiste->fetch();

        // a quantidade enviada só vale na criação ou quando o controle
        // de estoque está sendo ligado agora (primeira vez)
        $podeDefinirQtd = !$anterior || !(int)$anterior['track_stock'];

        $st = db()->prepare(
            'INSERT INTO products (id, name, category, type, price, price_label, description, image, featured, active, specs,
                                   track_stock, stock_qty, stock_min, filament_options, size_options, product_configuration)
             VALUES (:id, :name, :category, :type, :price, :price_label, :description, :image, :featured, :active, :specs,
                     :track, :qty, :min, :filament_options, :size_options, :product_configuration)
             ON DUPLICATE KEY UPDATE
               name=VALUES(name), category=VALUES(category), type=VALUES(type), price=VALUES(price),
               price_label=VALUES(price_label), description=VALUES(description), image=VALUES(image),
               featured=VALUES(featured), active=VALUES(active), specs=VALUES(specs),
               track_stock=VALUES(track_stock), stock_min=VALUES(stock_min),
               filament_options=VALUES(filament_options), size_options=VALUES(size_options),
               product_configuration=VALUES(product_configuration)'
        );
        $st->execute([
            ':id' => $p['id'], ':name' => $p['name'], ':category' => $p['category'],
            ':type' => $p['type'], ':price' => $p['price'], ':price_label' => $p['priceLabel'],
            ':description' => $p['description'], ':image' => $p['image'],
            ':featured' => $p['featured'], ':active' => $p['active'],
            ':specs' => json_encode($p['specs'], JSON_UNESCAPED_UNICODE),
            ':track' => $p['trackStock'],
            ':qty' => (int)($anterior['stock_qty'] ?? 0),
            ':min' => max(0, (int)$p['stockMin']),
            ':filament_options' => json_encode($p['filamentOptions'], JSON_UNESCAPED_UNICODE),
            ':size_options' => json_encode($p['sizeOptions'], JSON_UNESCAPED_UNICODE),
            ':product_configuration' => json_encode($p['productConfiguration'], JSON_UNESCAPED_UNICODE),
        ]);

        // um tamanho só que mudou de nome (Médio virou Tamanho único): as peças prontas vão junto
        $um = fn(array $l) => count($l) > 1 ? null : (string)($l[0]['size'] ?? 'Único');
        $de = $anterior ? $um(json_decode((string)$anterior['size_options'], true) ?: []) : null;
        $para = $um($p['sizeOptions']);
        if ($de !== null && $para !== null && $de !== $para && $anterior['stock_variants']) {
            $l = json_decode((string)$anterior['stock_variants'], true) ?: [];
            foreach ($l as &$v) $v['key'] = str_replace("::{$de}::", "::{$para}::", (string)$v['key']);
            unset($v);
            db()->prepare('UPDATE products SET stock_variants = :v WHERE id = :id')->execute([':v' => json_encode($l, JSON_UNESCAPED_UNICODE), ':id' => $p['id']]);
        }

        // quantidade inicial (produto novo ou estoque recém-ligado).
        // Fica fora do ON DUPLICATE para uma edição comum nunca mexer no saldo.
        if ($podeDefinirQtd && $p['stockVariants'] !== null) {
            $p['stockQty'] = array_sum(array_column($p['stockVariants'], 'qty'));
            db()->prepare('UPDATE products SET stock_variants = :v WHERE id = :id')
                ->execute([':v' => json_encode(array_values(array_filter($p['stockVariants'], fn($v) => $v['key'] !== '')), JSON_UNESCAPED_UNICODE), ':id' => $p['id']]);
        }
        if ($podeDefinirQtd && $p['stockQty'] !== null) {
            db()->prepare('UPDATE products SET stock_qty = :q WHERE id = :id')
                ->execute([':q' => max(0, (int)$p['stockQty']), ':id' => $p['id']]);
        }

        if ($podeDefinirQtd && $p['stockQty'] !== null && (int)$p['stockQty'] > 0) {
            db()->prepare(
                'INSERT INTO product_moves (product_id, delta, qty_after, reason, note)
                 VALUES (:id, :delta, :after, :reason, :note)'
            )->execute([
                ':id' => $p['id'], ':delta' => (int)$p['stockQty'], ':after' => (int)$p['stockQty'],
                ':reason' => 'Cadastro', ':note' => 'Quantidade inicial',
            ]);
        }

        mm_json(['ok' => true, 'id' => $p['id'], 'products' => fetch_products()]);
        break;

    // ------------------------ estoque de produtos ---------------------------
    case 'product_stock_adjust':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in  = body();
        $id  = (string)($in['id'] ?? '');
        if ($id === '') mm_fail('Produto não informado.');

        $st = db()->prepare('SELECT id, name, stock_qty, stock_variants FROM products WHERE id = :id');
        $st->execute([':id' => $id]);
        $prod = $st->fetch();
        if (!$prod) mm_fail('Produto não encontrado.', 404);

        $atual = (int)$prod['stock_qty'];
        $tem = [];
        foreach (mm_stock_variants(json_decode((string)$prod['stock_variants'], true) ?: []) as $v) $tem[$v['key']] = $v;
        // o que sobra do total sem estar em nenhuma opção fica na chave vazia
        $tem[''] = ['key' => '', 'label' => 'Sem cor definida', 'qty' => max(0, $atual - array_sum(array_column($tem, 'qty')))];
        $antes = $tem;

        if (is_array($in['variants'] ?? null)) {
            // lista completa: o que não veio vale zero
            $tem = ['' => ['key' => '', 'label' => 'Sem cor definida', 'qty' => 0]];
            foreach (mm_stock_variants($in['variants']) as $v) $tem[$v['key']] = $v;
        } else {
            $k = mb_substr((string)($in['variant'] ?? ''), 0, 160);
            $tem[$k] ??= ['key' => $k, 'label' => mb_substr(trim((string)($in['label'] ?? '')), 0, 160), 'qty' => 0];
            $ha = $tem[$k]['qty'];
            if (array_key_exists('qty', $in) && $in['qty'] !== null && $in['qty'] !== '') {
                $tem[$k]['qty'] = max(0, (int)$in['qty']);
            } else {
                $delta = (int)($in['delta'] ?? 0);
                if ($delta === 0) mm_fail('Informe a quantidade.');
                if ($delta < 0 && abs($delta) > $ha) {
                    mm_fail($ha > 0
                        ? "Só há {$ha} peça(s) em estoque. Ajuste a quantidade ou registre a saída em partes."
                        : ($atual > 0 && $k === '' ? 'Todas as peças prontas estão ligadas a uma cor. Ajuste pela cor.' : 'Não há peça pronta nessa opção.'));
                }
                $tem[$k]['qty'] = $ha + $delta;
            }
        }

        $novo   = array_sum(array_column($tem, 'qty'));
        $reason = trim((string)($in['reason'] ?? ''));
        $note   = trim((string)($in['note'] ?? ''));
        $guardar = array_values(array_filter($tem, fn($v) => $v['key'] !== '' && $v['qty'] > 0));

        db()->prepare('UPDATE products SET stock_qty = :q, stock_variants = :v, track_stock = 1 WHERE id = :id')
            ->execute([':q' => $novo, ':v' => json_encode($guardar, JSON_UNESCAPED_UNICODE), ':id' => $id]);
        $mov = db()->prepare(
            'INSERT INTO product_moves (product_id, delta, qty_after, reason, note)
             VALUES (:id, :delta, :after, :reason, :note)'
        );
        $total = $atual;
        foreach ($antes + $tem as $k => $v) {
            $delta = ($tem[$k]['qty'] ?? 0) - ($antes[$k]['qty'] ?? 0);
            if (!$delta) continue;
            $total += $delta;
            $rotulo = $k === '' ? (count($antes + $tem) > 1 ? 'Sem cor definida' : '') : $v['label'];
            $mov->execute([':id' => $id, ':delta' => $delta, ':after' => $total,
                ':reason' => $reason ?: ($delta > 0 ? 'Entrada' : 'Saída'),
                ':note' => mb_substr(implode(' · ', array_filter([$rotulo, $note])), 0, 255)]);
        }

        mm_json(['ok' => true, 'qty' => $novo, 'products' => fetch_products()]);
        break;

    case 'product_stock_history':
        $id = (string)(body()['id'] ?? $_GET['id'] ?? '');
        if ($id === '') mm_fail('Produto não informado.');
        $st = db()->prepare(
            'SELECT delta, qty_after, reason, note, created_at
             FROM product_moves WHERE product_id = :id ORDER BY id DESC LIMIT 60'
        );
        $st->execute([':id' => $id]);
        mm_json(['ok' => true, 'moves' => array_map(function ($r) {
            return [
                'delta'    => (int)$r['delta'],
                'qtyAfter' => (int)$r['qty_after'],
                'reason'   => $r['reason'],
                'note'     => $r['note'],
                'date'     => $r['created_at'],
            ];
        }, $st->fetchAll())]);
        break;

    case 'product_toggle':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        $id = (string)($in['id'] ?? '');
        if ($id === '') mm_fail('Produto não informado.');
        $active = !empty($in['active']) ? 1 : 0;
        db()->prepare('UPDATE products SET active = :a WHERE id = :id')
            ->execute([':a' => $active, ':id' => $id]);
        mm_json(['ok' => true, 'active' => $active, 'products' => fetch_products()]);
        break;

    case 'product_delete':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $id = (string)(body()['id'] ?? '');
        $st = db()->prepare('DELETE FROM products WHERE id = :id');
        $st->execute([':id' => $id]);
        mm_json(['ok' => true, 'products' => fetch_products()]);
        break;

    // ------------------------------ categorias ------------------------------
    case 'category_save':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in    = body();
        $label = trim((string)($in['label'] ?? ''));
        $id    = trim((string)($in['id'] ?? ''));
        if ($label === '') mm_fail('Digite o nome da categoria.');

        $list = mm_categories();
        $found = false;
        foreach ($list as $i => $c) {
            if ($id !== '' && $c['id'] === $id) {
                $list[$i]['label'] = $label;
                $found = true;
                break;
            }
            if ($id === '' && mm_lower($c['label']) === mm_lower($label)) {
                mm_fail('Já existe uma categoria com esse nome.');
            }
        }

        if (!$found) {
            if ($id === '') {
                $id = mm_category_slug($label);
                if ($id === '') $id = 'cat';
                $base = $id;
                $n = 2;
                $ids = array_column($list, 'id');
                while (in_array($id, $ids, true)) {
                    $id = $base . '-' . $n++;
                }
            }
            $list[] = ['id' => $id, 'label' => $label];
        }

        mm_setting('categories', $list);
        mm_json(['ok' => true, 'categories' => mm_categories()]);
        break;

    case 'category_delete':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $id = (string)(body()['id'] ?? '');
        if ($id === '') mm_fail('Categoria não informada.');

        $st = db()->prepare('SELECT COUNT(*) FROM products WHERE category = :c');
        $st->execute([':c' => $id]);
        $usando = (int)$st->fetchColumn();
        if ($usando > 0) {
            mm_fail("Esta categoria está em {$usando} produto(s). Mude a categoria deles antes de excluir.", 409);
        }

        $list = array_values(array_filter(mm_categories(), fn($c) => $c['id'] !== $id));
        if (!$list) mm_fail('O catálogo precisa de pelo menos uma categoria.');
        mm_setting('categories', $list);
        mm_json(['ok' => true, 'categories' => mm_categories()]);
        break;

    // ------------------------------- pedidos -------------------------------
    case 'order_save':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $o = body()['order'] ?? [];
        $items = mm_order_items($o['items'] ?? []);
        if (!$items) mm_fail('O pedido precisa de pelo menos um item.');

        $shipping = round((float)($o['shipping'] ?? 0), 2);
        $discount = round((float)($o['discount'] ?? 0), 2);
        $total    = mm_order_total($items, $shipping, $discount);

        $fields = [
            ':date'     => (string)($o['date'] ?? date('Y-m-d')),
            ':customer' => trim((string)($o['customer'] ?? '')),
            ':phone'    => (string)($o['phone'] ?? ''),
            ':channel'  => (string)($o['channel'] ?? ''),
            ':status'   => (string)($o['status'] ?? 'novo'),
            ':payment'  => (string)($o['payment'] ?? ''),
            ':paid'     => !empty($o['paid']) ? 1 : 0,
            ':shipping' => $shipping,
            ':discount' => $discount,
            ':items'    => json_encode($items, JSON_UNESCAPED_UNICODE),
            ':total'    => $total,
            ':notes'    => (string)($o['notes'] ?? ''),
        ];
        if ($fields[':customer'] === '') mm_fail('Informe o nome do cliente.');

        $dbId = isset($o['dbId']) ? (int)$o['dbId'] : 0;
        if ($dbId > 0) {
            $fields[':id'] = $dbId;
            db()->prepare(
                'UPDATE orders SET date=:date, customer=:customer, phone=:phone, channel=:channel,
                 status=:status, payment=:payment, paid=:paid, shipping=:shipping, discount=:discount,
                 items=:items, total=:total, notes=:notes WHERE id=:id'
            )->execute($fields);
        } else {
            db()->prepare(
                'INSERT INTO orders (date, customer, phone, channel, status, payment, paid, shipping, discount, items, total, notes)
                 VALUES (:date, :customer, :phone, :channel, :status, :payment, :paid, :shipping, :discount, :items, :total, :notes)'
            )->execute($fields);
            $dbId = (int)db()->lastInsertId();
            $code = 'PED-' . str_pad((string)$dbId, 3, '0', STR_PAD_LEFT);
            db()->prepare('UPDATE orders SET code=:c WHERE id=:id')->execute([':c' => $code, ':id' => $dbId]);
        }
        if (array_key_exists('test', $o)) db()->prepare('UPDATE orders SET teste = :t WHERE id = :id')->execute([':t' => !empty($o['test']) ? 1 : 0, ':id' => $dbId]);
        mm_loja('pago', $dbId, (bool)$fields[':paid']);

        mm_json(['ok' => true, 'orders' => fetch_orders(), 'stats' => mm_stats()]);
        break;

    case 'order_delete':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        mm_loja('apagar', (int)(body()['dbId'] ?? 0));
        db()->prepare('DELETE FROM orders WHERE id=:id')->execute([':id' => (int)(body()['dbId'] ?? 0)]);
        mm_json(['ok' => true, 'orders' => fetch_orders(), 'stats' => mm_stats()]);
        break;

    case 'order_status':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        db()->prepare('UPDATE orders SET status=:s WHERE id=:id')
            ->execute([':s' => (string)($in['status'] ?? 'novo'), ':id' => (int)($in['dbId'] ?? 0)]);
        mm_loja('situacao', (int)($in['dbId'] ?? 0));
        mm_json(['ok' => true, 'orders' => fetch_orders(), 'stats' => mm_stats()]);
        break;

    case 'order_paid':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        db()->prepare('UPDATE orders SET paid=:p WHERE id=:id')
            ->execute([':p' => !empty($in['paid']) ? 1 : 0, ':id' => (int)($in['dbId'] ?? 0)]);
        mm_loja('pago', (int)($in['dbId'] ?? 0), !empty($in['paid']));
        mm_json(['ok' => true, 'orders' => fetch_orders(), 'stats' => mm_stats()]);
        break;

    // -------------------------------- gastos ------------------------------
    case 'expense_save':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $e = body()['expense'] ?? [];
        $amount = round((float)($e['amount'] ?? 0), 2);
        if ($amount <= 0) mm_fail('Informe um valor maior que zero.');

        $fields = [
            ':date'        => (string)($e['date'] ?? date('Y-m-d')),
            ':amount'      => $amount,
            ':category'    => (string)($e['category'] ?? 'Outros'),
            ':supplier'    => (string)($e['supplier'] ?? ''),
            ':description' => (string)($e['description'] ?? ''),
            ':investment'  => !empty($e['investment']) ? 1 : 0,
            ':notes'       => (string)($e['notes'] ?? ''),
        ];
        $dbId = isset($e['dbId']) ? (int)$e['dbId'] : 0;
        if ($dbId > 0) {
            $fields[':id'] = $dbId;
            db()->prepare(
                'UPDATE expenses SET date=:date, amount=:amount, category=:category, supplier=:supplier,
                 description=:description, investment=:investment, notes=:notes WHERE id=:id'
            )->execute($fields);
        } else {
            db()->prepare(
                'INSERT INTO expenses (date, amount, category, supplier, description, investment, notes)
                 VALUES (:date, :amount, :category, :supplier, :description, :investment, :notes)'
            )->execute($fields);
            $dbId = (int)db()->lastInsertId();
            $code = 'G-' . str_pad((string)$dbId, 3, '0', STR_PAD_LEFT);
            db()->prepare('UPDATE expenses SET code=:c WHERE id=:id')->execute([':c' => $code, ':id' => $dbId]);
        }

        // se é compra de filamento, mantém o rolo em estoque em sincronia
        $fil = is_array($e['filament'] ?? null) ? $e['filament'] : [];
        mm_sync_expense_filament($dbId, $fil, (string)$fields[':category'], $amount);

        mm_json([
            'ok'        => true,
            'dbId'      => $dbId,
            'expenses'  => fetch_expenses(),
            'filaments' => fetch_filaments(),
            'stats'     => mm_stats(),
        ]);
        break;

    case 'expense_delete':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $id = (int)(body()['dbId'] ?? 0);
        db()->prepare('DELETE FROM filaments WHERE expense_id=:id')->execute([':id' => $id]);
        db()->prepare('DELETE FROM expenses WHERE id=:id')->execute([':id' => $id]);
        mm_json([
            'ok'        => true,
            'expenses'  => fetch_expenses(),
            'filaments' => fetch_filaments(),
            'stats'     => mm_stats(),
        ]);
        break;

    // ------------------------------- filamento ----------------------------
    case 'filament_save':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $f = mm_filament_row(body()['filament'] ?? []);
        $dbId = (int)(body()['filament']['dbId'] ?? 0);

        if ($f['weight_total_g'] <= 0) mm_fail('Informe o peso do rolo em gramas.');
        if ($f['color'] === '') mm_fail('Informe a cor do filamento.');

        if ($dbId > 0) {
            db()->prepare(
                'UPDATE filaments SET material=:material, color=:color, color_hex=:hex, brand=:brand,
                 weight_total_g=:total, weight_used_g=:used, price_total=:price, notes=:notes
                 WHERE id=:id'
            )->execute([
                ':material' => $f['material'], ':color' => $f['color'], ':hex' => $f['color_hex'], ':brand' => $f['brand'],
                ':total' => $f['weight_total_g'],
                ':used'  => min($f['weight_used_g'], $f['weight_total_g']),
                ':price' => $f['price_total'], ':notes' => $f['notes'], ':id' => $dbId,
            ]);
        } else {
            db()->prepare(
                'INSERT INTO filaments (material, color, color_hex, brand, weight_total_g, weight_used_g, price_total, notes)
                 VALUES (:material, :color, :hex, :brand, :total, :used, :price, :notes)'
            )->execute([
                ':material' => $f['material'], ':color' => $f['color'], ':hex' => $f['color_hex'], ':brand' => $f['brand'],
                ':total' => $f['weight_total_g'],
                ':used'  => min($f['weight_used_g'], $f['weight_total_g']),
                ':price' => $f['price_total'], ':notes' => $f['notes'],
            ]);
        }
        mm_json(['ok' => true, 'filaments' => fetch_filaments()]);
        break;

    // cria o rolo a partir de uma compra já lançada em Gastos
    case 'filament_from_expense':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        $expId = (int)($in['dbId'] ?? 0);
        if ($expId <= 0) mm_fail('Compra não informada.');

        $st = db()->prepare('SELECT * FROM expenses WHERE id = :id');
        $st->execute([':id' => $expId]);
        $exp = $st->fetch();
        if (!$exp) mm_fail('Compra não encontrada.', 404);
        if (($exp['category'] ?? '') !== 'Filamento') mm_fail('Essa compra não é da categoria Filamento.');

        $jaTem = db()->prepare('SELECT id FROM filaments WHERE expense_id = :e LIMIT 1');
        $jaTem->execute([':e' => $expId]);
        if ($jaTem->fetch()) mm_fail('Essa compra já tem rolo no estoque.', 409);

        $peso = round((float)($in['weightTotalG'] ?? 0), 1);
        $cor  = trim((string)($in['color'] ?? ''));
        if ($peso <= 0) mm_fail('Informe o peso do rolo em gramas.');
        if ($cor === '') mm_fail('Informe a cor do filamento.');

        db()->prepare(
            'INSERT INTO filaments (material, color, color_hex, brand, weight_total_g, weight_used_g, price_total, expense_id, notes)
             VALUES (:material, :color, :hex, :brand, :total, 0, :price, :expense, :notes)'
        )->execute([
            ':material' => trim((string)($in['material'] ?? 'PLA')) ?: 'PLA',
            ':color'    => $cor,
            ':hex'      => mb_substr(trim((string)($in['colorHex'] ?? $in['color_hex'] ?? '')), 0, 120),
            ':brand'    => trim((string)($in['brand'] ?? '')),
            ':total'    => $peso,
            ':price'    => round((float)$exp['amount'], 2),
            ':expense'  => $expId,
            ':notes'    => 'Criado a partir da compra ' . ($exp['code'] ?: ('#' . $expId)),
        ]);

        mm_json(['ok' => true, 'filaments' => fetch_filaments(), 'expenses' => fetch_expenses()]);
        break;

    case 'filament_use':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        $dbId = (int)($in['dbId'] ?? 0);
        $grams = round((float)($in['grams'] ?? 0), 1);
        if ($grams <= 0) mm_fail('Informe quantos gramas foram usados.');

        $st = db()->prepare('SELECT weight_total_g, weight_used_g FROM filaments WHERE id=:id');
        $st->execute([':id' => $dbId]);
        $row = $st->fetch();
        if (!$row) mm_fail('Rolo não encontrado.', 404);

        $available = max(0, (float)$row['weight_total_g'] - (float)$row['weight_used_g']);
        if ($grams > $available) mm_fail('O rolo não tem saldo suficiente para essa baixa.');
        $newUsed = (float)$row['weight_used_g'] + $grams;
        db()->prepare('UPDATE filaments SET weight_used_g=:u WHERE id=:id')
            ->execute([':u' => $newUsed, ':id' => $dbId]);
        db()->prepare("INSERT INTO filament_moves (filament_id, grams, reason) VALUES (:id, :grams, 'Manual')")
            ->execute([':id' => $dbId, ':grams' => $grams]);

        mm_json(['ok' => true, 'filaments' => fetch_filaments()]);
        break;

    case 'product_test_filament_use':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        $productId = trim((string)($in['productId'] ?? ''));
        $prints = max(1, (int)($in['prints'] ?? 1));
        // sem produto: uma peça que não está no catálogo, com nome escrito na hora
        $nomeAvulso = mb_substr(trim((string)($in['name'] ?? '')), 0, 160);
        if ($productId === '' && $nomeAvulso === '') mm_fail('Escolha um produto ou escreva o nome da peça.');
        if ($prints > 5000) mm_fail('Informe no máximo 5.000 impressões por baixa.');

        $stProduct = db()->prepare('SELECT id, name, product_configuration FROM products WHERE id=:id');
        $stProduct->execute([':id' => $productId]);
        $product = $productId === '' ? ['id' => '', 'name' => $nomeAvulso, 'product_configuration' => ''] : $stProduct->fetch();
        if (!$product) mm_fail('Produto não encontrado.', 404);

        $conf = json_decode((string)$product['product_configuration'], true) ?: [];
        $modelId = trim((string)($in['modelId'] ?? ''));
        $size = trim((string)($in['size'] ?? 'Único'));
        $comboId = trim((string)($in['comboId'] ?? ''));
        $key = $modelId . '::' . $size . '::' . $comboId;
        $recipe = ($conf['recipes'][$key] ?? null);
        $gramsPerPrint = [];
        $variant = '';

        if (is_array($recipe) && !empty($recipe['grams'])) {
            foreach ($recipe['grams'] as $fid => $grams) {
                $fid = (int)$fid; $grams = round((float)$grams, 1);
                if ($fid > 0 && $grams > 0) $gramsPerPrint[$fid] = $grams;
            }
            $modelName = '';
            foreach (($conf['models'] ?? []) as $model) if ((string)($model['id'] ?? '') === $modelId) $modelName = (string)($model['name'] ?? '');
            $comboLabel = '';
            foreach (($conf['combos'] ?? []) as $combo) if ((string)($combo['id'] ?? '') === $comboId) $comboLabel = (string)($combo['label'] ?? '');
            $variant = trim(implode(' · ', array_filter([$modelName, $size !== 'Único' ? $size : '', $comboLabel])));
        } else {
            foreach (($in['manualGrams'] ?? []) as $fid => $grams) {
                $fid = (int)$fid; $grams = round((float)$grams, 1);
                if ($fid > 0 && $grams > 0) $gramsPerPrint[$fid] = $grams;
            }
            $variant = 'Consumo informado na hora';
            $recipe = null;
        }
        if (!$gramsPerPrint) mm_fail('Não há receita de filamento para essa opção. Informe os gramas por impressão ou configure a receita no produto.');

        $toUse = [];
        foreach ($gramsPerPrint as $fid => $g) $toUse[$fid] = round($g * $prints, 1);
        $pdo = db();
        $pdo->beginTransaction();
        $rows = [];
        foreach ($toUse as $fid => $gramsTotal) {
            $stRoll = $pdo->prepare('SELECT id, color, material, weight_total_g, weight_used_g FROM filaments WHERE id=:id FOR UPDATE');
            $stRoll->execute([':id' => $fid]);
            $roll = $stRoll->fetch();
            if (!$roll) mm_fail('Um dos rolos da receita não existe mais. Atualize o produto.');
            $available = max(0, (float)$roll['weight_total_g'] - (float)$roll['weight_used_g']);
            if ($gramsTotal > $available) mm_fail("Saldo insuficiente no rolo #{$fid}: precisa {$gramsTotal} g, há {$available} g.");
            $rows[$fid] = ['roll' => $roll, 'grams' => $gramsTotal];
        }
        foreach ($rows as $fid => $entry) {
            $used = (float)$entry['roll']['weight_used_g'] + $entry['grams'];
            $pdo->prepare('UPDATE filaments SET weight_used_g=:used WHERE id=:id')->execute([':used' => $used, ':id' => $fid]);
            $pdo->prepare("INSERT INTO filament_moves (filament_id, grams, reason, product_id, product_name, variant, prints) VALUES (:fid,:grams,'Teste',:pid,:pname,:variant,:prints)")
                ->execute([':fid' => $fid, ':grams' => $entry['grams'], ':pid' => $productId, ':pname' => $product['name'], ':variant' => $variant, ':prints' => $prints]);
        }
        // fica nos pedidos como "Peça teste": sem valor, sem pagamento e fora da receita
        $motivo = mb_substr(trim((string)($in['purpose'] ?? '')), 0, 60) ?: 'Teste';
        $gasto = implode('; ', array_map(fn($e) => trim($e['roll']['color'] . ' ' . $e['roll']['material']) . ' ' . number_format($e['grams'], 1, ',', '.') . ' g', $rows));
        $notas = implode(' ', array_filter([$motivo . '.', "Filamento: {$gasto}.", mb_substr(trim((string)($in['note'] ?? '')), 0, 500)]));
        $nomeItem = $product['name'] . ($recipe && $variant !== '' ? " ({$variant})" : '');
        $dia = preg_match('/^\d{4}-\d\d-\d\d$/', (string)($in['date'] ?? '')) ? $in['date'] : date('Y-m-d');
        $pdo->prepare("INSERT INTO orders (date, customer, phone, channel, status, payment, paid, shipping, discount, items, total, notes)
                       VALUES (:d, 'Peça teste', '', 'Peça teste', 'entregue', '', 0, 0, 0, :i, 0, :n)")
            ->execute([':d' => $dia, ':i' => json_encode([['name' => $nomeItem, 'qty' => $prints * ($recipe ? max(1, (int)($recipe['pieces'] ?? 1)) : 1), 'price' => 0]], JSON_UNESCAPED_UNICODE), ':n' => $notas]);
        $novoId = (int)$pdo->lastInsertId();
        $codigo = 'PED-' . str_pad((string)$novoId, 3, '0', STR_PAD_LEFT);
        $pdo->prepare('UPDATE orders SET code=:c WHERE id=:id')->execute([':c' => $codigo, ':id' => $novoId]);
        $pdo->commit();
        mm_json(['ok' => true, 'filaments' => fetch_filaments(), 'orders' => fetch_orders(), 'stats' => mm_stats(), 'code' => $codigo, 'prints' => $prints, 'variant' => $variant]);
        break;

    case 'filament_delete':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        db()->prepare('DELETE FROM filaments WHERE id=:id')->execute([':id' => (int)(body()['dbId'] ?? 0)]);
        mm_json(['ok' => true, 'filaments' => fetch_filaments()]);
        break;

    // ----------------------------- configurações --------------------------
    // argola e embalagens valem para o site todo e ficam nos ajustes da loja
    case 'loja_custos':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        mm_loja_custos();
        $s = (array)mm_setting_get('loja', []);
        try {
            if (isset($in['argola'])) {
                if (!is_numeric($in['argola']) || $in['argola'] < 0 || $in['argola'] > 1000) throw new LojaErro('Confira o valor da argola.');
                $s['precos']['argolaPreco'] = round((float)$in['argola'], 2);
            }
            if (isset($in['embalagens'])) $s['embalagens'] = loja_embalagens_limpar((array)$in['embalagens']);
        } catch (LojaErro $e) { mm_fail($e->getMessage(), 422); }
        mm_setting('loja', $s);
        mm_json(['ok' => true, 'loja' => mm_loja_custos()]);
        break;

    case 'settings_save':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        if (isset($in['config']) && is_array($in['config'])) {
            mm_setting('config', $in['config']);
        }
        if (isset($in['costs']) && is_array($in['costs'])) {
            mm_setting('costs', $in['costs']);
        }
        if (isset($in['testimonials']) && is_array($in['testimonials'])) {
            $reviews = [];
            foreach ($in['testimonials'] as $review) {
                if (!is_array($review)) continue;
                $text = trim((string)($review['text'] ?? ''));
                $name = trim((string)($review['name'] ?? ''));
                if ($name === '' || $text === '') continue;
                $reviews[] = [
                    'id' => preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($review['id'] ?? bin2hex(random_bytes(5)))),
                    'name' => mb_substr($name, 0, 100),
                    'role' => mb_substr(trim((string)($review['role'] ?? '')), 0, 120),
                    'text' => mb_substr($text, 0, 1200),
                    'rating' => max(1, min(5, (int)($review['rating'] ?? 5))),
                    'active' => !empty($review['active']),
                ];
            }
            mm_setting('testimonials', $reviews);
        }
        if (array_key_exists('testimonialsEnabled', $in)) {
            mm_setting('testimonials_enabled', (bool)$in['testimonialsEnabled']);
        }
        mm_json(['ok' => true, 'settings' => mm_settings_all()]);
        break;

    case 'password_change':
        if ($method !== 'POST') mm_fail('Use POST.', 405);
        $in = body();
        if (ADMIN_PASSWORD_HASH !== '') {
            mm_fail('A senha está definida por hash em config.php. Altere lá.');
        }
        if (!hash_equals((string)ADMIN_PASSWORD, (string)($in['current'] ?? ''))) {
            mm_fail('Senha atual incorreta.', 401);
        }
        $new = (string)($in['new'] ?? '');
        if (strlen($new) < 6) mm_fail('A nova senha precisa ter ao menos 6 caracteres.');
        mm_fail('Para trocar a senha, edite ADMIN_PASSWORD em api/config.php.', 400);
        break;

    default:
        mm_fail('Ação desconhecida: ' . htmlspecialchars($action), 404);
}
