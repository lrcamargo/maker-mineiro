<?php
/**
 * MAKER MINEIRO — produtos cadastrados no painel da oficina, como o site os mostra.
 * Usado por public.php (vitrine) e por loja_nucleo.php (preço cobrado no carrinho),
 * para que o valor exibido e o cobrado saiam da mesma conta.
 */
declare(strict_types=1);

/** O preço já inclui a argola nos produtos que são chaveiro. */
function mm_catalogo_publico(): array
{
    // garante que a coluna `active` exista (bancos criados antes desta versão)
    mm_migrate();
    $a = loja_ajustes();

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

    return array_map(function ($r) use ($rollsById, $costs, $a) {
        $argola = mm_e_chaveiro($a, (string)$r['id'], (string)$r['name']) ? (float)$a['precos']['argolaPreco'] : 0.0;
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
            $prices[(string)$key] = round($unitCost * max(1, (float)$costs['mult']) + $argola, 2);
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
            'price'       => (float)$r['price'] > 0 ? round((float)$r['price'] + $argola, 2) : 0.0,
            'argola'      => $argola > 0,
            'soOrcamento' => in_array((string)$r['id'], $a['soOrcamento'], true) || !mm_tem_preco($r, $publicConf),
            'priceLabel'  => $r['price_label'],
            'description' => $r['description'],
            'image'       => $r['image'],
            'featured'    => (bool)$r['featured'],
            'trackStock'  => (bool)($r['track_stock'] ?? 0),
            'stockQty'    => (int)($r['stock_qty'] ?? 0),
            'stockMin'    => (int)($r['stock_min'] ?? 0),
            'sizeOptions' => array_map(fn($o) => ['size' => (string)($o['size'] ?? ''), 'price' => round((float)($o['price'] ?? 0) + ((float)($o['price'] ?? 0) > 0 ? $argola : 0), 2)] + (array)$o, json_decode((string)($r['size_options'] ?? '[]'), true) ?: []),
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
}

/** "A partir de R$ 120" não é preço fechado: sem tamanhos ou receita, o produto fica só para orçamento. */
function mm_tem_preco(array $r, array $conf): bool
{
    if ($conf['enabled']) return count($conf['prices']) > 0;
    $tam = array_filter(json_decode((string)($r['size_options'] ?? '[]'), true) ?: [], fn($o) => (float)($o['price'] ?? 0) > 0);
    return $tam || ((float)$r['price'] > 0 && trim((string)$r['price_label']) === '');
}

/** Confere a escolha do cliente e devolve o preço que o servidor cobra. */
function mm_catalogo_item(array $produtos, array $in): array
{
    $p = null;
    foreach ($produtos as $x) if ($x['id'] === (string)($in['catalogo'] ?? '')) $p = $x;
    if (!$p) throw new LojaErro('Um dos produtos não está mais à venda. Tire-o do carrinho.');
    if ($p['soOrcamento']) throw new LojaErro($p['name'] . ' é feito sob orçamento. Fale com a gente pelo WhatsApp.');
    $o = is_array($in['opcoes'] ?? null) ? $in['opcoes'] : [];
    $v = fn(string $k) => is_scalar($o[$k] ?? null) ? (string)$o[$k] : '';
    $c = $p['productConfiguration'];
    $mudou = new LojaErro('As opções de ' . $p['name'] . ' mudaram. Tire-o do carrinho e escolha de novo.');
    $partes = [];
    if ($c['enabled']) {
        $modelos = $c['models'] ?: [['id' => 'main', 'name' => 'Modelo principal', 'image' => '']];
        $m = null; $cb = null;
        foreach ($modelos as $x) if ((string)$x['id'] === $v('modelo')) $m = $x;
        foreach ($c['combos'] as $x) if ((string)$x['id'] === $v('combo')) $cb = $x;
        $tam = in_array($v('tamanho'), $c['sizes'] ?: ['Único'], true) ? $v('tamanho') : null;
        $preco = $m && $tam !== null ? ($c['prices'][$m['id'] . '::' . $tam . '::' . ($cb['id'] ?? '')] ?? null) : null;
        if ($preco === null) throw $mudou;
        if (count($modelos) > 1 || $m['name'] !== 'Modelo principal') $partes[] = $m['name'];
        if ($tam !== 'Único') $partes[] = $tam;
        if ($cb && $cb['label'] !== '') $partes[] = $cb['label'];
    } else {
        $preco = $p['price'];
        if ($p['sizeOptions']) {
            $t = null;
            foreach ($p['sizeOptions'] as $x) if ($x['size'] === $v('tamanho')) $t = $x;
            if (!$t || $t['price'] <= 0) throw $mudou;
            $preco = $t['price']; $partes[] = $t['size'];
        }
        if ($p['filamentOptions']) {
            $f = null;
            foreach ($p['filamentOptions'] as $x) if ($x['color'] === $v('cor') && $x['material'] === $v('material')) $f = $x;
            if (!$f) throw new LojaErro('A cor escolhida para ' . $p['name'] . ' acabou. Tire-o do carrinho e escolha outra.');
            $partes[] = $f['color'] . ' ' . $f['material'];
        }
    }
    if ($v('presente') === '1' && $c['giftEnabled']) { $preco += $c['giftExtra']; $partes[] = 'para presente'; }
    return ['catalogo' => $p['id'], 'nome' => $p['name'], 'opcoes' => implode(', ', $partes), 'unitario' => round((float)$preco, 2)];
}

function mm_e_chaveiro(array $a, string $id, string $nome): bool
{
    return in_array($id, $a['comArgola'], true) || str_contains(mm_category_slug($nome), 'chaveiro');
}
