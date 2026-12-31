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
            ? 'stock_qty, stock_min, track_stock' . (mm_column_exists('products', 'stock_variants') ? ', stock_variants' : '')
            : '0 AS stock_qty, 0 AS stock_min, 0 AS track_stock';
        $rows = db()->query(
            "SELECT id, name, category, type, price, price_label, description, image, featured, specs, filament_options, size_options, product_configuration, $cols
             FROM products WHERE active = 1 ORDER BY sort_order ASC, created_at DESC"
        )->fetchAll();
    } else {
        // banco antigo sem a coluna e sem permissão de ALTER: mostra tudo
        $cols = mm_column_exists('products', 'stock_qty')
            ? 'stock_qty, stock_min, track_stock' . (mm_column_exists('products', 'stock_variants') ? ', stock_variants' : '')
            : '0 AS stock_qty, 0 AS stock_min, 0 AS track_stock';
        $rows = db()->query(
            "SELECT id, name, category, type, price, price_label, description, image, featured, specs, filament_options, size_options, product_configuration, $cols
             FROM products ORDER BY sort_order ASC, created_at DESC"
        )->fetchAll();
    }

    $rollsById = $porCor = [];
    if (mm_table_exists('filaments')) {
        $hasHex = mm_column_exists('filaments', 'color_hex');
        $hexCol = $hasHex ? 'color_hex' : "'' AS color_hex";
        foreach (db()->query("SELECT id, material, color, brand, weight_total_g, weight_used_g, price_total, $hexCol FROM filaments ORDER BY (weight_total_g > weight_used_g) DESC, id DESC") as $roll) {
            $k = mb_strtolower(trim($roll['material'] . '|' . $roll['color']));
            if ((float)$roll['weight_total_g'] <= (float)$roll['weight_used_g']) {
                // rolo acabou: o produto segue com outro rolo do mesmo material e cor
                if (isset($porCor[$k])) $rollsById[(int)$roll['id']] = $porCor[$k];
                continue;
            }
            $rollsById[(int)$roll['id']] = [
                'id' => (int)$roll['id'], 'material' => $roll['material'], 'color' => $roll['color'],
                'colorHex' => (string)($roll['color_hex'] ?? ''),
                'brand' => $roll['brand'], 'weightLeftG' => round((float)$roll['weight_total_g'] - (float)$roll['weight_used_g'], 1),
                'pricePerKg' => mm_price_per_kg((float)$roll['price_total'], (float)$roll['weight_total_g']),
            ];
            $porCor[$k] ??= $rollsById[(int)$roll['id']];
        }
    }

    $settings = mm_settings_all();
    $costs = array_merge([
        'tariff' => 0.95, 'watts' => 120, 'dep' => 0.40, 'labor' => 40,
        'pack' => 2.50, 'fail' => 10, 'mult' => 3,
    ], is_array($settings['costs'] ?? null) ? $settings['costs'] : []);

    return array_map(function ($r) use ($rollsById, $costs, $a) {
        $conf = json_decode((string)($r['product_configuration'] ?? '[]'), true) ?: [];
        $argola = mm_argola($a, $conf, (string)$r['id'], (string)$r['name']);
        $recipes = is_array($conf['recipes'] ?? null) ? $conf['recipes'] : [];
        $prices = [];
        foreach ($recipes as $key => $recipe) {
            $tam = explode('::', (string)$key)[1] ?? 'Único';
            $emb = mm_embalagem_normal($a, mm_tamanho_embalagem($conf, $tam));
            $preco = mm_preco_receita((array)$recipe, $rollsById, $costs, $emb ? (float)$emb['valor'] : (float)$costs['pack']);
            if ($preco !== null) $prices[(string)$key] = round($preco + $argola, 2);
        }
        if (!empty($conf['precoManual'])) $prices = mm_precos_manuais($conf, $r, $argola);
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
            'totalCombos' => count($conf['combos'] ?? []), // com as cores que estão sem filamento
            'prices' => $prices,
            'medidas' => (object)mm_medidas($conf),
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
            'stockVariants' => (object)(!empty($r['track_stock']) ? array_column(json_decode((string)($r['stock_variants'] ?? '[]'), true) ?: [], 'qty', 'key') : []),
            'sizeOptions' => array_map(fn($o) => ['size' => (string)($o['size'] ?? ''), 'price' => round((float)($o['price'] ?? 0) + ((float)($o['price'] ?? 0) > 0 ? $argola : 0), 2)] + (array)$o, json_decode((string)($r['size_options'] ?? '[]'), true) ?: []),
            'productConfiguration' => $publicConf,
            'embalagens'  => mm_presentes_do_produto($a, $conf, $publicConf, json_decode((string)($r['size_options'] ?? '[]'), true) ?: []),
            'totalCores' => count(json_decode((string)($r['filament_options'] ?? '[]'), true) ?: []),
            'filamentOptions' => array_values(array_reduce(
                json_decode((string)($r['filament_options'] ?? '[]'), true) ?: [],
                function ($out, $id) use ($rollsById) {
                    $roll = $rollsById[(int)$id] ?? null;
                    if (!$roll) return $out;
                    $key = mb_strtolower(trim($roll['material'] . '|' . $roll['color']));
                    $out[$key] ??= ['material' => $roll['material'], 'color' => $roll['color'], 'colorHex' => $roll['colorHex'], 'ids' => []];
                    $out[$key]['ids'][] = (int)$id;
                    return $out;
                }, []
            )),
            'specs'       => json_decode((string)$r['specs'], true) ?: new stdClass(),
        ];
    }, $rows);
}

/** Preço digitado vale sobre o calculado: os dados da impressão ficam só para a baixa do filamento. */
function mm_precos_manuais(array $conf, array $r, float $argola): array
{
    $tam = array_column(json_decode((string)($r['size_options'] ?? '[]'), true) ?: [], 'price', 'size') ?: ['Único' => (float)$r['price']];
    $modelos = array_column((array)($conf['models'] ?? []), 'id') ?: ['main'];
    $cores = array_column((array)($conf['combos'] ?? []), 'id');
    // cor fixa: o preço vale mesmo quando o rolo cadastrado acaba
    if (!in_array($conf['mode'] ?? 'fixed', ['choices', 'color'], true)) $cores[] = '';
    $out = [];
    foreach ($modelos as $m) foreach ($tam as $t => $v) if ((float)$v > 0) foreach ($cores as $c) $out["{$m}::{$t}::{$c}"] = round((float)$v + $argola, 2);
    return $out;
}

/** Medida escrita no cadastro para cada tamanho: ["Médio" => "12 × 8 cm"]. */
function mm_medidas(array $conf): array
{
    $out = [];
    foreach ((array)($conf['medidas'] ?? []) as $t => $m) if (is_scalar($m) && trim((string)$m) !== '') $out[(string)$t] = mb_substr(trim((string)$m), 0, 60);
    return $out;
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
        $chaves = [$m['id'] . '::' . $tam . '::' . ($cb['id'] ?? '')];
        $versoes = count($modelos) * max(1, count($c['sizes'])) * ($c['mode'] === 'fixed' ? 1 : max(1, $c['totalCombos']));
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
        $t = $p['sizeOptions'] ? $v('tamanho') : 'Único';
        $chaves = $p['filamentOptions'] ? array_map(fn($id) => "::{$t}::f{$id}", $f['ids']) : ["::{$t}::"];
        $versoes = max(1, count($p['sizeOptions'])) * max(1, $p['totalCores']);
    }
    $tamanho = $v('tamanho') !== '' ? $v('tamanho') : 'Único';
    return ['catalogo' => $p['id'], 'nome' => $p['name'], 'opcoes' => implode(', ', $partes), 'unitario' => round((float)$preco, 2), 'grupo' => ($c['enabled'] ? $m['id'] : '') . '::' . $tamanho, 'chaves' => $chaves, 'unica' => $versoes === 1, 'embalagens' => $p['embalagens'][$tamanho] ?? []];
}

function mm_e_chaveiro(array $a, string $id, string $nome): bool
{
    return in_array($id, $a['comArgola'], true) || str_contains(mm_category_slug($nome), 'chaveiro');
}

/** Valor da argola: o próprio do produto, nenhum, ou o padrão para chaveiros. */
function mm_argola(array $a, array $conf, string $id, string $nome): float
{
    $x = (array)($conf['argola'] ?? []);
    if (($x['modo'] ?? '') === 'sem') return 0.0;
    if (($x['modo'] ?? '') === 'valor') return round(max(0, (float)($x['valor'] ?? 0)), 2);
    return mm_e_chaveiro($a, $id, $nome) ? (float)$a['precos']['argolaPreco'] : 0.0;
}

/**
 * Preço de uma receita de impressão, sem a argola; null se faltar dado.
 * Gramas e horas são da mesa inteira; `pieces` diz quantas peças saem dela.
 * Peça em várias partes: o painel já grava a soma das partes, por peça, com `pieces` = 1.
 * A mesma conta está em admin/admin.js (recipeBreakdown).
 */
function mm_preco_receita(array $rec, array $rolos, array $custos, float $embalagem): ?float
{
    $n = max(1, (int)($rec['pieces'] ?? 1));
    $gramas = $rec['grams'] ?? [];
    $h = max(0, (float)($rec['hours'] ?? 0)) / $n;
    if (!is_array($gramas) || !$gramas || $h <= 0) return null;
    $mat = 0.0;
    foreach ($gramas as $id => $g) {
        $rolo = $rolos[(int)$id] ?? null;
        if (!$rolo || (float)$g <= 0) return null;
        $mat += (float)$g / $n / 1000 * (float)$rolo['pricePerKg'];
    }
    $maquina = ((float)$custos['watts'] / 1000 * (float)$custos['tariff'] + (float)$custos['dep']) * $h;
    $custo = ($mat + $maquina) * (1 + (float)$custos['fail'] / 100) + max(0, (float)($rec['laborMinutes'] ?? 0)) / 60 * (float)$custos['labor'] + max(0, (float)($rec['extra'] ?? 0)) + $embalagem;
    return ceil($custo * max(1, (float)$custos['mult']) * 2 - 1e-6) / 2; // sobe para os próximos R$ 0,50
}

// ---------------------------------------------------------------- embalagens
const MM_TAMANHOS_EMB = ['P', 'M', 'G'];

function mm_tamanho_embalagem(array $conf, string $tamanho): string
{
    $t = $conf['embTam'][$tamanho] ?? '';
    return in_array($t, MM_TAMANHOS_EMB, true) ? $t : (['Médio' => 'M', 'Grande' => 'G'][$tamanho] ?? 'P');
}

/** Embalagens ativas do tamanho pedido; se não houver, as do próximo tamanho maior. */
function mm_embalagens(array $a, string $tam, bool $presente): array
{
    $de = array_search($tam, MM_TAMANHOS_EMB, true);
    foreach (array_slice(MM_TAMANHOS_EMB, (int)$de) as $t) {
        $l = array_values(array_filter($a['embalagens'], fn($e) => !empty($e['ativa']) && $e['tamanho'] === $t && !empty($e['presente']) === $presente));
        if ($l) return $l;
    }
    return [];
}

/** A embalagem comum entra no custo; havendo mais de uma, vale a mais barata. */
function mm_embalagem_normal(array $a, string $tam): ?array
{
    $l = mm_embalagens($a, $tam, false);
    usort($l, fn($x, $y) => $x['valor'] <=> $y['valor']);
    return $l[0] ?? null;
}

/** O que o cliente pode escolher no lugar da embalagem comum, com o acréscimo. */
function mm_presentes(array $a, string $tam): array
{
    return array_map(fn($e) => ['id' => $e['id'], 'nome' => $e['nome'], 'valor' => (float)$e['valor']], mm_embalagens($a, $tam, true));
}

function mm_presentes_do_produto(array $a, array $conf, array $pub, array $tamanhos): array
{
    if (!empty($conf['semPresente'])) return [];
    $l = $pub['enabled'] ? $pub['sizes'] : array_column($tamanhos, 'size');
    $out = [];
    foreach ($l ?: ['Único'] as $t) {
        $p = mm_presentes($a, mm_tamanho_embalagem($conf, (string)$t));
        // cadastro antigo, de antes da lista de embalagens
        if (!$a['embalagens'] && !empty($conf['giftEnabled'])) $p = [['id' => 'presente', 'nome' => 'Para presente', 'valor' => max(0, (float)($conf['giftExtra'] ?? 0))]];
        if ($p) $out[(string)$t] = $p;
    }
    return $out;
}
