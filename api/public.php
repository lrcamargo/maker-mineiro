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
            "SELECT id, name, category, type, price, price_label, description, image, featured, specs, filament_options, size_options, product_configuration, $cols
             FROM products WHERE active = 1 ORDER BY sort_order ASC, created_at DESC"
        )->fetchAll();
    } else {
        // banco antigo sem a coluna e sem permissão de ALTER: mostra tudo
        $cols = mm_column_exists('products', 'stock_qty')
            ? 'stock_qty, stock_min, track_stock'
            : '0 AS stock_qty, 0 AS stock_min, 0 AS track_stock';
        $rows = db()->query(
            "SELECT id, name, category, type, price, price_label, description, image, featured, specs, filament_options, size_options, product_configuration, $cols
             FROM products ORDER BY sort_order ASC, created_at DESC"
        )->fetchAll();
    }

    $rollsById = [];
    if (mm_table_exists('filaments')) {
        $hasHex = mm_column_exists('filaments', 'color_hex');
        $hexCol = $hasHex ? 'color_hex' : "'' AS color_hex";
        foreach (db()->query("SELECT id, material, color, brand, weight_total_g, weight_used_g, price_total, $hexCol FROM filaments WHERE weight_total_g > weight_used_g") as $roll) {
            $rollsById[(int)$roll['id']] = [
                'id' => (int)$roll['id'], 'material' => $roll['material'], 'color' => $roll['color'],
                'colorHex' => (string)($roll['color_hex'] ?? ''),
                'brand' => $roll['brand'], 'weightLeftG' => round((float)$roll['weight_total_g'] - (float)$roll['weight_used_g'], 1),
                'pricePerKg' => mm_price_per_kg((float)$roll['price_total'], (float)$roll['weight_total_g']),
            ];
        }
    }

    $settings = mm_settings_all();
    $costs = array_merge([
        'tariff' => 0.95, 'watts' => 120, 'dep' => 0.40, 'labor' => 40,
        'pack' => 2.50, 'fail' => 10, 'mult' => 3,
    ], is_array($settings['costs'] ?? null) ? $settings['costs'] : []);

    $products = array_map(function ($r) use ($rollsById, $costs) {
        $conf = json_decode((string)($r['product_configuration'] ?? '[]'), true) ?: [];
        $recipes = is_array($conf['recipes'] ?? null) ? $conf['recipes'] : [];
        $prices = [];
        foreach ($recipes as $key => $recipe) {
            $materialCost = 0.0;
            $gramsByFilament = $recipe['grams'] ?? [];
            $recipeValid = is_array($gramsByFilament) && count($gramsByFilament) > 0;
            foreach ($gramsByFilament as $filamentId => $grams) {
                $roll = $rollsById[(int)$filamentId] ?? null;
                if (!$roll || (float)$grams <= 0) { $recipeValid = false; break; }
                $materialCost += (float)$grams / 1000 * (float)$roll['pricePerKg'];
            }
            if (!$recipeValid) continue;
            $hours = max(0, (float)($recipe['hours'] ?? 0));
            $laborMinutes = max(0, (float)($recipe['laborMinutes'] ?? 0));
            $energyCost = ((float)$costs['watts'] / 1000) * (float)$costs['tariff'] * $hours;
            $wearCost = (float)$costs['dep'] * $hours;
            $failureCost = ($materialCost + $energyCost + $wearCost) * ((float)$costs['fail'] / 100);
            $laborCost = ($laborMinutes / 60) * (float)$costs['labor'];
            $unitCost = $materialCost + $energyCost + $wearCost + $failureCost + $laborCost + (float)$costs['pack'];
            $prices[(string)$key] = round($unitCost * max(1, (float)$costs['mult']), 2);
        }
        $comboOut = [];
        foreach (($conf['combos'] ?? []) as $combo) {
            $rolls = [];
            $sourceIds = array_map('intval', $combo['filamentIds'] ?? []);
            foreach ($sourceIds as $filamentId) {
                if (!isset($rollsById[$filamentId])) { $rolls = []; break; }
                $fr = $rollsById[$filamentId];
                $rolls[] = ['id' => $fr['id'], 'material' => $fr['material'], 'color' => $fr['color'], 'colorHex' => $fr['colorHex']];
            }
            if (!$rolls || count($rolls) !== count($sourceIds)) continue;
            $comboOut[] = ['id' => $combo['id'] ?? '', 'label' => $combo['label'] ?? '', 'filamentIds' => array_column($rolls, 'id'), 'filaments' => $rolls];
        }
        $mode = in_array($conf['mode'] ?? 'fixed', ['choices', 'color'], true) ? $conf['mode'] : 'fixed';
        $publicConf = [
            'enabled' => !empty($conf['enabled']),
            'mode' => $mode,
            'models' => array_map(fn($m) => ['id' => $m['id'] ?? '', 'name' => $m['name'] ?? '', 'image' => $m['image'] ?? ''], $conf['models'] ?? []),
            'sizes' => array_values($conf['sizes'] ?? []),
            'combos' => $comboOut,
            'giftEnabled' => !empty($conf['giftEnabled']),
            'giftExtra' => max(0, (float)($conf['giftExtra'] ?? 0)),
            'prices' => $prices,
        ];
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
            'productConfiguration' => $publicConf,
            'filamentOptions' => array_values(array_reduce(
                json_decode((string)($r['filament_options'] ?? '[]'), true) ?: [],
                function ($out, $id) use ($rollsById) {
                    $roll = $rollsById[(int)$id] ?? null;
                    if (!$roll) return $out;
                    $key = mb_strtolower(trim($roll['material'] . '|' . $roll['color']));
                    $out[$key] = ['material' => $roll['material'], 'color' => $roll['color'], 'colorHex' => $roll['colorHex']];
                    return $out;
                }, []
            )),
            'specs'       => json_decode((string)$r['specs'], true) ?: new stdClass(),
        ];
    }, $rows);


    $testimonialsEnabled = (bool)mm_setting_get('testimonials_enabled', false);
    $testimonials = $testimonialsEnabled ? (mm_setting_get('testimonials', []) ?: []) : [];
    $testimonials = array_values(array_filter($testimonials, fn($review) => is_array($review) && !empty($review['active']) && trim((string)($review['name'] ?? '')) !== '' && trim((string)($review['text'] ?? '')) !== ''));

    mm_json([
        'ok'         => true,
        'products'   => $products,
        'testimonials' => $testimonials,
        'testimonialsEnabled' => $testimonialsEnabled && count($testimonials) > 0,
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
