<?php
/**
 * ============================================================================
 *  MAKER MINEIRO — catálogo público
 * ============================================================================
 *  É daqui que o site (index.html) puxa os produtos e os contatos.
 *  Não exige login: só devolve o que já é público.
 *
 *  Se o banco ainda não estiver instalado, devolve ok:false e o site passa a
 *  usar o catálogo de reserva que está em js/products.js.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

// cache curto: 60 segundos deixa o site rápido sem segurar produto novo
header('Cache-Control: public, max-age=60');

try {
    if (!mm_is_installed()) {
        mm_json(['ok' => false, 'error' => 'Banco ainda não instalado. Rode /api/install.php.']);
    }

    // garante que a coluna `active` exista (bancos criados antes desta versão)
    mm_migrate();

    if (mm_column_exists('products', 'active')) {
        $cols = mm_column_exists('products', 'stock_qty')
            ? 'stock_qty, stock_min, track_stock'
            : '0 AS stock_qty, 0 AS stock_min, 0 AS track_stock';
        $rows = db()->query(
            "SELECT id, name, category, type, price, price_label, description, image, featured, specs, filament_options, size_options, $cols
             FROM products WHERE active = 1 ORDER BY sort_order ASC, created_at DESC"
        )->fetchAll();
    } else {
        // banco antigo sem a coluna e sem permissão de ALTER: mostra tudo
        $cols = mm_column_exists('products', 'stock_qty')
            ? 'stock_qty, stock_min, track_stock'
            : '0 AS stock_qty, 0 AS stock_min, 0 AS track_stock';
        $rows = db()->query(
            "SELECT id, name, category, type, price, price_label, description, image, featured, specs, filament_options, size_options, $cols
             FROM products ORDER BY sort_order ASC, created_at DESC"
        )->fetchAll();
    }

    $rollsById = [];
    if (mm_table_exists('filaments')) {
        foreach (db()->query('SELECT id, material, color, brand, weight_total_g, weight_used_g FROM filaments WHERE weight_total_g > weight_used_g') as $roll) {
            $rollsById[(int)$roll['id']] = [
                'id' => (int)$roll['id'], 'material' => $roll['material'], 'color' => $roll['color'],
                'brand' => $roll['brand'], 'weightLeftG' => round((float)$roll['weight_total_g'] - (float)$roll['weight_used_g'], 1),
            ];
        }
    }

    $products = array_map(function ($r) use ($rollsById) {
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
            'trackStock'  => (bool)($r['track_stock'] ?? 0),
            'stockQty'    => (int)($r['stock_qty'] ?? 0),
            'stockMin'    => (int)($r['stock_min'] ?? 0),
            'sizeOptions' => json_decode((string)($r['size_options'] ?? '[]'), true) ?: [],
            'filamentOptions' => array_values(array_reduce(
                json_decode((string)($r['filament_options'] ?? '[]'), true) ?: [],
                function ($out, $id) use ($rollsById) {
                    $roll = $rollsById[(int)$id] ?? null;
                    if (!$roll) return $out;
                    $key = mb_strtolower(trim($roll['material'] . '|' . $roll['color']));
                    $out[$key] = ['material' => $roll['material'], 'color' => $roll['color']];
                    return $out;
                }, []
            )),
            'specs'       => json_decode((string)$r['specs'], true) ?: new stdClass(),
        ];
    }, $rows);

    $settings = mm_settings_all();

    mm_json([
        'ok'         => true,
        'products'   => $products,
        'categories' => mm_categories(),
        'config'     => $settings['config'] ?? null,
    ]);
} catch (Throwable $e) {
    mm_json([
        'ok'    => false,
        'error' => 'Falha ao ler o catálogo.',
        'dica'  => DEBUG ? $e->getMessage() : 'Verifique api/config.php e rode /api/install.php.',
    ], 500);
}
