<?php
/**
 * ============================================================================
 *  MAKER MINEIRO — loja de personalizados: regras
 * ============================================================================
 *  Tabelas, estoque, preço, pedidos, comissão e pagamento.
 *  Usado por loja.php (público), loja_admin.php (painel) e api.php.
 *  Ajustes ficam no painel (settings.loja); os valores iniciais, em
 *  loja_padrao.json. Credenciais ficam só em config.php.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/catalogo.php';

class LojaErro extends RuntimeException {}

// ------------------------------------------------------------------ tabelas
function loja_schema(): array
{
    return [
        "CREATE TABLE IF NOT EXISTS loja_pedidos (
            order_id INT UNSIGNED NOT NULL PRIMARY KEY,
            token CHAR(40) NOT NULL,
            itens LONGTEXT NOT NULL,
            email VARCHAR(128) NOT NULL DEFAULT '',
            entrega VARCHAR(20) NOT NULL DEFAULT 'retirada',
            endereco VARCHAR(255) NOT NULL DEFAULT '',
            subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
            cupom VARCHAR(30) NOT NULL DEFAULT '',
            parceiro_id INT UNSIGNED NULL,
            comissao_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
            comissao DECIMAL(10,2) NOT NULL DEFAULT 0,
            comissao_paga_em DATETIME NULL,
            mp_id VARCHAR(64) NOT NULL DEFAULT '',
            mp_url VARCHAR(500) NOT NULL DEFAULT '',
            pago_em DATETIME NULL,
            avisado_em DATETIME NULL,
            baixa_em DATETIME NULL,
            prazo DATE NULL,
            aceite_em DATETIME NULL,
            anonimo_em DATETIME NULL,
            ip_hash CHAR(64) NOT NULL DEFAULT '',
            criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_token (token), KEY idx_parceiro (parceiro_id), KEY idx_ip (ip_hash, criado_em)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS loja_arquivos (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            order_id INT UNSIGNED NOT NULL,
            nome VARCHAR(160) NOT NULL,
            arquivo VARCHAR(80) NOT NULL,
            bytes INT UNSIGNED NOT NULL DEFAULT 0,
            versao VARCHAR(20) NOT NULL DEFAULT '',
            usos TEXT NULL,
            criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_pedido (order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS loja_parceiros (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            codigo VARCHAR(40) NOT NULL,
            nome VARCHAR(120) NOT NULL,
            contato VARCHAR(160) NOT NULL DEFAULT '',
            comissao_pct DECIMAL(5,2) NULL,
            retirada TINYINT(1) NOT NULL DEFAULT 0,
            chave CHAR(40) NOT NULL,
            ativo TINYINT(1) NOT NULL DEFAULT 1,
            criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_codigo (codigo), UNIQUE KEY uk_chave (chave)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS loja_cupons (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            codigo VARCHAR(30) NOT NULL,
            tipo VARCHAR(5) NOT NULL DEFAULT 'pct',
            valor DECIMAL(10,2) NOT NULL DEFAULT 0,
            validade DATE NULL,
            limite INT UNSIGNED NOT NULL DEFAULT 0,
            ativo TINYINT(1) NOT NULL DEFAULT 1,
            UNIQUE KEY uk_codigo (codigo)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];
}

function loja_preparar(): void
{
    if (!mm_is_installed()) {
        throw new LojaErro('A loja ainda não foi instalada.');
    }
    mm_migrate();
    if ((int)mm_setting_get('loja_schema', 0) < 1) {
        foreach (loja_schema() as $sql) {
            db()->exec($sql);
        }
        mm_setting('loja_schema', 1);
    }
    if ((int)mm_setting_get('loja_schema', 0) < 2) {
        // 1.6.0: a mochilinha com NFC começa desligada, até as etiquetas chegarem. Religa-se em Vitrine.
        $s = (array)mm_setting_get('loja', []);
        if (isset($s['desligados'])) {
            $s['desligados'] = array_values(array_unique([...(array)$s['desligados'], 'mochilinha-nfc']));
            mm_setting('loja', $s);
        }
        mm_setting('loja_schema', 2);
    }
    if ((int)mm_setting_get('loja_schema', 0) < 3) {
        // 1.9.0: peças prontas que cada pedido levou. Vazio (NULL) = ainda não passou pelo estoque.
        if (!mm_column_exists('loja_pedidos', 'prontas')) db()->exec('ALTER TABLE loja_pedidos ADD COLUMN prontas TEXT NULL');
        // os pedidos pagos antes desta versão já foram acertados à mão
        db()->exec("UPDATE loja_pedidos SET prontas = '[]' WHERE prontas IS NULL AND pago_em IS NOT NULL");
        mm_setting('loja_schema', 3);
    }
}

// ------------------------------------------------------------------ ajustes
/** Junta os ajustes do painel aos valores iniciais, chave por chave. */
function loja_mesclar(array $padrao, array $novo): array
{
    foreach ($novo as $k => $v) {
        $mapa = is_array($v) && isset($padrao[$k]) && is_array($padrao[$k]) && !array_is_list($padrao[$k]);
        $padrao[$k] = $mapa ? loja_mesclar($padrao[$k], $v) : $v;
    }
    return $padrao;
}

function loja_ajustes(bool $reler = false): array
{
    static $a = null;
    if ($a === null || $reler) {
        $padrao = json_decode((string)file_get_contents(__DIR__ . '/loja_padrao.json'), true);
        $a = loja_mesclar($padrao, (array)mm_setting_get('loja', []));
        $a['precos']['filamentoKg'] = loja_kg($a);
    }
    return $a;
}

function loja_refs(): array
{
    static $r = null;
    return $r ??= json_decode((string)file_get_contents(dirname(__DIR__) . '/geradores/referencias.json'), true)['produtos'];
}

// ------------------------------------------------------------------ estoque
function loja_cor_nome(string $s): string
{
    $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
    return mb_strtoupper(mb_substr($s, 0, 1)) . mb_strtolower(mb_substr($s, 1));
}

/** Cores conhecidas pelo nome, para rolos cadastrados sem a cor exata. */
const LOJA_NOMES_COR = [
    'preto' => '#1F1D1B', 'branco' => '#F4F1EA', 'branco gelo' => '#F1EEE5', 'gelo' => '#F1EEE5', 'cinza' => '#8A8A8A', 'cinza claro' => '#BAB8B4', 'cinza escuro' => '#55524C', 'grafite' => '#46484B', 'prata' => '#B9BCC0',
    'vermelho' => '#B8261D', 'vinho' => '#6E1B2A', 'bordo' => '#641D2C', 'laranja' => '#D9631F', 'salmao' => '#EE9A83', 'pessego' => '#F3BC98', 'coral' => '#E8705A', 'amarelo' => '#E7B92B', 'mostarda' => '#C9982B',
    'dourado' => '#C79A2E', 'ouro' => '#C79A2E', 'gold' => '#C79A2E', 'cobre' => '#A8623A', 'bronze' => '#8C6A3F', 'champagne' => '#DCC9A0',
    'verde' => '#2F8A57', 'verde claro' => '#7CC08F', 'verde escuro' => '#1F4D36', 'verde agua' => '#6FC3B5', 'verde limao' => '#A5CF3A', 'verde militar' => '#59623B', 'oliva' => '#79846A', 'menta' => '#A6DCC3',
    'azul' => '#2B62A8', 'azul claro' => '#7FAFD4', 'azul escuro' => '#173F63', 'azul marinho' => '#1B2F55', 'azul royal' => '#2447B0', 'azul bebe' => '#A9CDE8', 'turquesa' => '#2AA6A0', 'ciano' => '#22A8C4',
    'roxo' => '#5B3E7A', 'lilas' => '#B49BD1', 'lavanda' => '#BBA9DA', 'violeta' => '#6C4FA1', 'magenta' => '#C2267E', 'fucsia' => '#D12A83', 'pink' => '#E4368F', 'rosa' => '#E58BB0', 'rosa claro' => '#EFB8CB', 'rosa choque' => '#E4368F', 'rosa bebe' => '#F3CAD6',
    'marrom' => '#6B4A2F', 'chocolate' => '#4E3324', 'cafe' => '#4B3527', 'caramelo' => '#B0713A', 'bege' => '#D8C6A5', 'pele' => '#E5BE9C', 'areia' => '#D6C4A1', 'creme' => '#EFE6D2', 'marfim' => '#EFE8D6', 'perola' => '#EAE4D8', 'natural' => '#E8DFC9', 'transparente' => '#DCE3E1',
    'marmore' => '#DAD8D2', 'madeira' => '#C09A6B', 'carvalho' => '#AD8150', 'nogueira' => '#6A4A32', 'mogno' => '#6E3524', 'pinho' => '#D6B27C', 'terracota' => '#AA4F35', 'pedra' => '#A9A59D', 'cimento' => '#9A9A96',
];
const LOJA_COR_PADRAO = '#C9BFA9';

/**
 * Cor de um rolo: "#RRGGBB", ou "#RRGGBB/#RRGGBB" quando o filamento tem duas cores.
 * Vale a cor escolhida no estoque; sem ela, as cores citadas no nome ("Vermelho velvet").
 */
function loja_hex(string $nome, string $hex): string
{
    // o painel grava esta cor neutra quando não reconhece o nome: não é uma escolha
    if (preg_match_all('/#[0-9a-fA-F]{6}(?![0-9a-fA-F])/', $hex, $m) && strtoupper($m[0][0]) !== LOJA_COR_PADRAO) {
        return implode('/', array_slice(array_values(array_unique($m[0])), 0, 2));
    }
    $resto = ' ' . str_replace('-', ' ', mm_category_slug($nome)) . ' ';
    $nomes = LOJA_NOMES_COR;
    uksort($nomes, fn($a, $b) => strlen($b) <=> strlen($a));
    $achou = [];
    foreach ($nomes as $k => $v) {
        $p = strpos($resto, " {$k} ");
        if ($p !== false) {
            $achou[$p] = $v;
            $resto = substr_replace($resto, str_repeat('.', strlen($k)), $p + 1, strlen($k));
        }
    }
    ksort($achou);
    $duas = count($achou) > 1 && preg_match('/\se\s|[\/+&]|bicolor|dual/iu', $nome);
    return $achou ? implode('/', array_slice(array_values($achou), 0, $duas ? 2 : 1)) : LOJA_COR_PADRAO;
}

/** Rolos com saldo. Um rolo de cada cor basta; saldos da mesma cor se somam. */
function loja_rolos(bool $reler = false): array
{
    static $r = null;
    if ($r === null || $reler) {
        $r = db()->query("SELECT * FROM filaments WHERE material IN ('PLA','PETG') AND color <> ''")->fetchAll();
    }
    return $r;
}

/**
 * Cores à venda por material: ['PETG' => [['nome','hex','saldo'], ...]].
 * Enquanto nenhum rolo estiver cadastrado, vale a lista de loja_padrao.json.
 */
function loja_cores(array $a): array
{
    $out = ['PETG' => [], 'PLA' => []];
    if (!loja_rolos()) {
        foreach ($a['cores'] as $m => $l) {
            foreach ($l as [$n, $h]) $out[$m][] = ['nome' => $n, 'hex' => $h, 'saldo' => null];
        }
        return $out;
    }
    $soma = [];
    foreach (loja_rolos() as $f) {
        $n = loja_cor_nome((string)$f['color']);
        $c = &$soma[$f['material']][$n];
        $c ??= ['nome' => $n, 'hex' => loja_hex($n, (string)($f['color_hex'] ?? '')), 'saldo' => 0.0];
        if ($c['hex'] === LOJA_COR_PADRAO) $c['hex'] = loja_hex($n, (string)($f['color_hex'] ?? ''));
        $c['saldo'] += mm_filament_left($f);
        unset($c);
    }
    foreach ($soma as $m => $l) {
        $out[$m] = array_values(array_filter($l, fn($c) => $c['saldo'] >= (float)$a['estoqueMinimoG']));
    }
    return $out;
}

/** Custo por quilo: o maior entre os rolos com saldo, para nunca vender abaixo do custo. */
function loja_kg(array $a): array
{
    $kg = $a['precos']['filamentoKg'];
    foreach (['PLA', 'PETG'] as $m) {
        $v = [];
        foreach (loja_rolos() as $f) {
            if ($f['material'] === $m && mm_filament_left($f) > 0 && (float)$f['price_total'] > 0) $v[] = mm_price_per_kg((float)$f['price_total'], (float)$f['weight_total_g']);
        }
        if ($v) $kg[$m] = max($v);
    }
    return $kg;
}

// -------------------------------------------------------------------- itens
/** Valida uma peça vinda do navegador. Nada do que chega é aceito sem conferir. */
function loja_peca(array $p, array $a): array
{
    $id = (string)($p['produto'] ?? '');
    $ref = loja_refs()[$id] ?? null;
    if (!$ref || in_array($id, $a['desligados'], true)) throw new LojaErro('Um dos produtos não está mais à venda. Tire-o do carrinho.');
    $c = is_array($p['cfg'] ?? null) ? $p['cfg'] : [];
    $txt = fn($k, $n) => mb_substr(trim(preg_replace('/[\p{C}<>]+/u', '', (string)(is_scalar($c[$k] ?? '') ? ($c[$k] ?? '') : '')) ?? ''), 0, $n);
    $slug = fn($k) => mb_substr(preg_replace('/[^a-z0-9-]/', '', (string)(is_scalar($c[$k] ?? '') ? ($c[$k] ?? '') : '')) ?? '', 0, 30);
    $cfg = ['nome' => $txt('nome', (int)$ref['maxNome']), 'fonte' => $slug('fonte'), 'desenho' => $slug('desenho') ?: 'nenhum', 'modoDesenho' => ($c['modoDesenho'] ?? '') === 'duas' ? 'duas' : 'uma', 'material' => (string)($c['material'] ?? '')];
    if ($cfg['nome'] === '') throw new LojaErro('Falta o nome em ' . $ref['nome'] . '.');
    if (isset($c['formato'])) $cfg['formato'] = $slug('formato');
    if (!empty($c['turma'])) $cfg['turma'] = $txt('turma', 16);
    foreach (['tamanho', 'gargalo', 'diametro'] as $k) {
        if (isset($c[$k]) && is_numeric($c[$k])) $cfg[$k] = round(min(200, max(1, (float)$c[$k])), 2);
    }
    if ($ref['nfc']) {
        $lista = is_array($c['nfcContatos'] ?? null) ? $c['nfcContatos'] : [['telefone' => $c['nfcTelefone'] ?? '']];
        foreach (array_slice(array_values($lista), 0, 2) as $x) {
            $x = is_array($x) ? $x : [];
            $quem = mb_substr(trim(preg_replace('/[\p{C}<>|]+/u', '', is_scalar($x['nome'] ?? '') ? (string)($x['nome'] ?? '') : '') ?? ''), 0, 20);
            $tel = preg_replace('/\D/', '', is_scalar($x['telefone'] ?? '') ? (string)($x['telefone'] ?? '') : '') ?? '';
            if ($quem === '' && $tel === '') continue;
            if (strlen($tel) < 10 || strlen($tel) > 13) throw new LojaErro('Confira os telefones gravados no NFC, com DDD.');
            $cfg['nfcContatos'][] = ['nome' => $quem, 'telefone' => $tel];
        }
    }
    if ($ref['nfc']) {
        $cfg['nfcDiametro'] = (float)$a['nfc']['diametro'];
        $cfg['nfcEspessura'] = (float)$a['nfc']['espessura'];
    }
    $limpo = mb_strtolower($cfg['nome'] . ' ' . ($cfg['turma'] ?? ''));
    foreach ($a['nomesBloqueados'] as $b) {
        if ($b !== '' && str_contains($limpo, mb_strtolower((string)$b))) throw new LojaErro('Não produzimos peças com nomes de marcas ou personagens protegidos. Use o nome da criança.');
    }
    if (!in_array($cfg['material'], $ref['materiais'], true)) throw new LojaErro($ref['nome'] . ' não é feito nesse material.');
    $tem = array_column(loja_cores($a)[$cfg['material']] ?? [], 'nome');
    $papeis = ['base', 'nome'];
    if ($cfg['desenho'] !== 'nenhum') {
        $papeis[] = 'desenho';
        if ($cfg['modoDesenho'] === 'duas' && (int)$ref['papeis'] === 4) $papeis[] = 'borda';
    }
    $usadas = [];
    foreach (['base', 'nome', 'desenho', 'borda'] as $k) {
        $cor = is_scalar($c['cores'][$k] ?? null) ? (string)$c['cores'][$k] : '';
        if (in_array($k, $papeis, true)) {
            if (!in_array($cor, $tem, true)) throw new LojaErro("A cor {$cor} em {$cfg['material']} acabou. Escolha outra cor para {$ref['nome']}.");
            $usadas[$cor] = true;
        } elseif (!in_array($cor, $tem, true)) {
            $cor = (string)($c['cores']['base'] ?? '');
        }
        $cfg['cores'][$k] = $cor;
    }
    $g = (float)($p['metricas']['gramas'] ?? 0);
    $t = (int)($p['metricas']['trocasPorPlaca'] ?? -1);
    if ($g < (float)$ref['min'] || $g > (float)$ref['max'] || $t < 0 || $t > (int)$ref['maxTrocas']) throw new LojaErro('Abra ' . $ref['nome'] . ' de novo para atualizar o preço.');
    return ['produto' => $id, 'nome' => $ref['nome'], 'cfg' => $cfg, 'metricas' => ['gramas' => round($g, 2), 'trocasPorPlaca' => $t], 'cores' => count($usadas)];
}

// -------------------------------------------------------------------- preço
// A mesma conta existe em ferramentas-loja/demo/preco.js; testar.mjs compara as duas.
function loja_custo(array $a, string $id, string $material, float $g, int $trocas): array
{
    $P = $a['precos'];
    $ref = loja_refs()[$id];
    $mesa = max(1, (float)$P['pecasPorMesa']);
    $seg = $P['segFixo'] / $mesa + $P['segPorGrama'] * $g + ($trocas * $P['segTroca']) / $mesa;
    $h = $seg / 3600;
    $c = [
        'filamento' => (($g + ($trocas * $P['purgaG']) / $mesa) / 1000) * $P['filamentoKg'][$material] * (1 + $P['perdaPct'] / 100),
        'maquina' => $h * (($P['watts'] / 1000) * $P['tarifa'] + $P['desgasteHora']),
        'maoDeObra' => (($P['minutos'][$id] ?? 2) / 60) * $P['maoDeObraHora'],
        'acessorios' => ($ref['argola'] ? $P['argolaPreco'] : 0) + ($ref['nfc'] ? $P['nfc'] : 0),
        'embalagem' => (float)(mm_embalagem_normal($a, loja_tam_emb($a, $id))['valor'] ?? $P['embalagem']),
    ];
    return $c + ['total' => array_sum($c), 'segundos' => $seg];
}

function loja_unitario(array $a, string $id, string $material, float $g, int $trocas, int $cores, int $qtd = 1): float
{
    $P = $a['precos'];
    $ref = loja_refs()[$id];
    $resto = max(0.1, 1 - ($P['taxaPagamentoPct'] + $P['impostoPct'] + $P['comissaoPct'] + $P['margemPct']) / 100);
    // a argola entra por fora, com o valor definido no painel, e não some no preço mínimo
    $v = max((loja_custo($a, $id, $material, $g, $trocas)['total'] - ($ref['argola'] ? $P['argolaPreco'] : 0)) / $resto, ($P['piso'][$id] ?? 0) + $P['corExtra'] * max(0, $cores - 2) + $P['gramaExtra'] * max(0, $g - $ref['gramas']));
    if ($ref['argola']) $v += $P['argolaPreco'];
    $melhor = null;
    foreach ($a['atacado'] as $x) {
        if ($x['produto'] === $id && $qtd >= $x['min'] && (!$melhor || $x['min'] > $melhor['min'])) $melhor = $x;
    }
    if ($melhor) $v *= 1 - $melhor['desconto'] / 100;
    return ceil($v * 2 - 1e-6) / 2;
}

/** Lista de embalagens vinda do painel, conferida. */
function loja_embalagens_limpar(array $l): array
{
    $out = []; $ids = [];
    foreach (array_slice(array_values($l), 0, 40) as $e) {
        $nome = mb_substr(trim((string)($e['nome'] ?? '')), 0, 40);
        $v = $e['valor'] ?? null;
        if ($nome === '') throw new LojaErro('Dê um nome a cada embalagem.');
        if (!is_numeric($v) || $v < 0 || $v > 10000) throw new LojaErro('Confira o valor da embalagem ' . $nome . '.');
        $id = preg_replace('/[^a-z0-9-]/', '', (string)($e['id'] ?? '')) ?: bin2hex(random_bytes(4));
        if (isset($ids[$id])) throw new LojaErro('Há embalagens repetidas na lista.');
        $ids[$id] = true;
        $out[] = ['id' => $id, 'nome' => $nome, 'tamanho' => in_array($e['tamanho'] ?? '', MM_TAMANHOS_EMB, true) ? $e['tamanho'] : 'P', 'valor' => round((float)$v, 2), 'presente' => !empty($e['presente']), 'ativa' => !empty($e['ativa'])];
    }
    return $out;
}

/** Tamanho da embalagem de um personalizado (P) ou de um kit (M), ajustável no painel. */
function loja_tam_emb(array $a, string $id): string
{
    $t = $a['embalagemTam'][$id] ?? '';
    return in_array($t, MM_TAMANHOS_EMB, true) ? $t : (str_starts_with($id, 'kit:') ? 'M' : 'P');
}

/** Confere a embalagem escolhida; sem escolha, vai a comum, já incluída no preço. */
function loja_emb_escolhida(array $i, array $opcoes, string $nome): ?array
{
    $id = is_scalar($i['embalagem'] ?? '') ? (string)($i['embalagem'] ?? '') : '';
    if ($id === '') return null;
    foreach ($opcoes as $e) if ($e['id'] === $id) return $e;
    throw new LojaErro('A embalagem escolhida para ' . $nome . ' não está mais disponível. Escolha outra.');
}

function loja_preco_kit(float $soma, float $desconto): float
{
    return round(floor($soma * (1 - $desconto / 100) + 1e-9 + 0.5) - 0.1, 2);
}

function loja_cupom(string $codigo): ?array
{
    if ($codigo === '') return null;
    $st = db()->prepare('SELECT * FROM loja_cupons WHERE codigo = :c AND ativo = 1 AND (validade IS NULL OR validade >= CURDATE())');
    $st->execute([':c' => mb_strtoupper($codigo)]);
    $c = $st->fetch();
    if (!$c) return null;
    if ((int)$c['limite'] > 0) {
        $u = db()->prepare("SELECT COUNT(*) FROM loja_pedidos l JOIN orders o ON o.id = l.order_id WHERE l.cupom = :c AND o.teste = 0 AND o.status <> 'cancelado'");
        $u->execute([':c' => $c['codigo']]);
        if ((int)$u->fetchColumn() >= (int)$c['limite']) return null;
    }
    return $c;
}

/** Orçamento completo, sempre calculado no servidor. */
/** Região de frete pelos três primeiros números do CEP (faixas dos Correios). */
function loja_regiao(string $cep): ?string
{
    if (strlen($cep) !== 8) return null;
    $n = (int)substr($cep, 0, 3);
    return match (true) {
        $n < 10 => null, $n < 300 => 'SE', $n < 400 => 'MG', $n < 660 => 'NE', $n < 700 => 'N', $n < 768 => 'CO',
        $n < 780 => 'N', $n < 800 => 'CO', default => 'S',
    };
}

/** Frete do pedido, ou null quando a oficina ainda precisa definir o valor. */
function loja_frete(array $e, string $entrega, string $cep, string $bairro): ?float
{
    if ($entrega === 'local') {
        if (empty($e['local'])) throw new LojaErro('A entrega em Pouso Alegre não está disponível.');
        return in_array(mm_lower(trim($bairro)), array_map(fn($b) => mm_lower($b), $e['bairrosGratis']), true) ? 0.0 : null;
    }
    if ($entrega === 'envio') {
        if (empty($e['nacional'])) throw new LojaErro('O envio não está disponível.');
        $r = loja_regiao($cep);
        if ($r === null) return null;
        $v = $e['regioes'][$r] ?? $e['envio'];
        return $v === null ? null : (float)$v;
    }
    return 0.0;
}

function loja_orcar(array $itens, string $cupom = '', string $entrega = 'retirada', string $cep = '', string $bairro = ''): array
{
    $a = loja_ajustes();
    if (!$itens) throw new LojaErro('O carrinho está vazio.');
    if (count($itens) > 60) throw new LojaErro('Para pedidos grandes, fale com a gente pelo WhatsApp.');
    $linhas = []; $limpos = []; $sub = 0.0; $desc = 0.0; $av = 0; $somaAv = 0.0; $subCat = 0.0; $catalogo = null;
    foreach ($itens as $i) {
        if (!is_array($i)) throw new LojaErro('Carrinho inválido.');
        $q = max(1, min(99, (int)($i['qtd'] ?? 1)));
        if (!empty($i['catalogo'])) {
            $catalogo ??= mm_catalogo_publico();
            $p = mm_catalogo_item($catalogo, $i);
            $ops = $p['embalagens']; unset($p['embalagens']);
            $linhas[] = ['nome' => $p['nome'] . ($p['opcoes'] !== '' ? ' (' . $p['opcoes'] . ')' : ''), 'unitario' => $p['unitario'], 'qtd' => $q, 'total' => round($p['unitario'] * $q, 2), 'cores' => 0];
            $limpos[] = $p + ['qtd' => $q];
            $sub += $p['unitario'] * $q; $subCat += $p['unitario'] * $q;
            $nome = $p['nome'];
        } elseif (!empty($i['kit'])) {
            $k = null;
            foreach ($a['kits'] as $x) if ($x['id'] === $i['kit'] && !in_array('kit:' . $x['id'], $a['desligados'], true)) $k = $x;
            $pecas = array_map(fn($p) => loja_peca((array)$p, $a), array_values((array)($i['pecas'] ?? [])));
            $ids = array_column($pecas, 'produto'); $def = $k['pecas'] ?? []; sort($ids); sort($def);
            if (!$k || $ids !== $def) throw new LojaErro('Um dos kits mudou. Monte-o de novo.');
            $s = 0.0;
            foreach ($pecas as $p) $s += loja_unitario($a, $p['produto'], $p['cfg']['material'], $p['metricas']['gramas'], $p['metricas']['trocasPorPlaca'], $p['cores']);
            $u = loja_preco_kit($s, (float)$k['desconto']);
            $linhas[] = ['nome' => $k['nome'], 'unitario' => $u, 'qtd' => $q, 'total' => round($u * $q, 2), 'cores' => 0];
            $limpos[] = ['kit' => $k['id'], 'nome' => $k['nome'], 'qtd' => $q, 'unitario' => $u, 'pecas' => $pecas];
            $sub += $s * $q; $desc += ($s - $u) * $q;
            $ops = mm_presentes($a, loja_tam_emb($a, 'kit:' . $k['id'])); $nome = $k['nome'];
        } else {
            $p = loja_peca($i, $a);
            $u = loja_unitario($a, $p['produto'], $p['cfg']['material'], $p['metricas']['gramas'], $p['metricas']['trocasPorPlaca'], $p['cores'], $q);
            $linhas[] = ['nome' => $p['nome'], 'unitario' => $u, 'qtd' => $q, 'total' => round($u * $q, 2), 'cores' => $p['cores']];
            $limpos[] = $p + ['qtd' => $q, 'unitario' => $u];
            $sub += $u * $q;
            if ($p['produto'] !== 'tag-lapis') { $av += $q; $somaAv += $u * $q; }
            $ops = mm_presentes($a, loja_tam_emb($a, $p['produto'])); $nome = $p['nome'];
        }
        // a embalagem de presente entra por fora: sem desconto de kit nem comissão
        $n = count($linhas) - 1;
        $linhas[$n]['embalagens'] = $ops;
        if ($e = loja_emb_escolhida($i, $ops, $nome)) {
            $linhas[$n]['embalagem'] = $e['id'];
            $linhas[$n]['nome'] .= ', ' . $e['nome'];
            $linhas[$n]['unitario'] = $limpos[$n]['unitario'] = round($linhas[$n]['unitario'] + $e['valor'], 2);
            $linhas[$n]['total'] = round($linhas[$n]['unitario'] * $q, 2);
            $limpos[$n]['embalagem'] = $e;
            $sub += $e['valor'] * $q; $subCat += $e['valor'] * $q;
        }
    }
    $melhor = null;
    foreach ($a['monte'] as $m) if ($av >= $m['pecas'] && (!$melhor || $m['pecas'] > $melhor['pecas'])) $melhor = $m;
    if ($melhor) $desc += $somaAv * $melhor['desconto'] / 100;
    $antes = $sub - $desc;
    $c = loja_cupom($cupom);
    if ($c) $desc += $c['tipo'] === 'pct' ? ($sub - $desc) * min(100, (float)$c['valor']) / 100 : min((float)$c['valor'], $sub - $desc);
    // comissão da papelaria só sobre os personalizados: o preço dos outros produtos não prevê comissão
    $baseComissao = $antes > 0 ? round(($antes - $subCat) * ($sub - $desc) / $antes, 2) : 0.0;
    $frete = loja_frete($a['entrega'], $entrega, preg_replace('/\D/', '', $cep) ?? '', $bairro);
    $combinar = $frete === null;
    $frete ??= 0.0;
    $sub = round($sub + 1e-9, 2); $desc = round($desc + 1e-9, 2);
    return ['linhas' => $linhas, 'subtotal' => $sub, 'desconto' => $desc, 'frete' => $frete, 'freteCombinar' => $combinar, 'total' => round($sub - $desc + $frete, 2), 'cupom' => $c['codigo'] ?? null, 'itens' => $limpos, 'baseComissao' => $baseComissao];
}

function loja_vitrine(array $a): array
{
    $v = [];
    foreach (loja_refs() as $id => $r) $v[$id] = loja_unitario($a, $id, $r['padrao']['material'], (float)$r['gramas'], (int)$r['trocas'], 2);
    $kits = [];
    foreach ($a['kits'] as $k) {
        $s = array_sum(array_map(fn($p) => $v[$p] ?? 0, $k['pecas']));
        $kits[] = ['id' => $k['id'], 'nome' => $k['nome'], 'frase' => $k['frase'], 'pecas' => $k['pecas'], 'avulso' => $s, 'aPartir' => loja_preco_kit($s, (float)$k['desconto'])];
    }
    return ['aPartir' => $v, 'kits' => $kits];
}

/** Kits que dá para comprar: ligados e com todas as peças ligadas. */
function loja_kit_ligado(array $a, array $k): bool
{
    return !in_array('kit:' . $k['id'], $a['desligados'], true) && !array_intersect($k['pecas'], $a['desligados']);
}

/** Campanhas no ar hoje, só com itens que estão à venda. */
function loja_campanhas(array $a, array $catalogo): array
{
    $hoje = date('Y-m-d');
    $ok = array_merge(array_diff(array_keys(loja_refs()), $a['desligados']), array_map(fn($k) => 'kit:' . $k['id'], array_filter($a['kits'], fn($k) => loja_kit_ligado($a, $k))), array_map(fn($p) => 'cat:' . $p['id'], $catalogo));
    $out = [];
    foreach ($a['campanhas'] as $c) {
        if (empty($c['ativa']) || ($c['inicio'] !== '' && $hoje < $c['inicio']) || ($c['fim'] !== '' && $hoje > $c['fim'])) continue;
        $itens = array_values(array_intersect($c['itens'], $ok));
        if ($itens) $out[] = ['id' => $c['id'], 'nome' => $c['nome'], 'titulo' => $c['titulo'], 'texto' => $c['texto'], 'itens' => $itens];
    }
    return $out;
}

// ---------------------------------------------------------------- parceiros
function loja_parceiro(string $codigo): ?array
{
    $codigo = preg_replace('/[^a-z0-9_-]/', '', mb_strtolower($codigo)) ?? '';
    if ($codigo === '') return null;
    $st = db()->prepare('SELECT * FROM loja_parceiros WHERE codigo = :c AND ativo = 1');
    $st->execute([':c' => $codigo]);
    return $st->fetch() ?: null;
}

// ---------------------------------------------------------------- pagamento
/** Pix "copia e cola" com valor (BR Code estático, padrão EMV do Banco Central). */
function loja_pix(array $a, float $valor, string $txid): ?string
{
    $x = $a['pix'];
    if (trim((string)$x['chave']) === '') return null;
    $t = fn(string $id, string $v) => $id . str_pad((string)strlen($v), 2, '0', STR_PAD_LEFT) . $v;
    $ascii = fn(string $s, int $n) => substr(strtoupper(trim(preg_replace('/[^A-Za-z0-9 ]/', '', str_replace('-', ' ', mm_category_slug($s))) ?? '')), 0, $n);
    $p = $t('00', '01') . $t('26', $t('00', 'br.gov.bcb.pix') . $t('01', trim((string)$x['chave']))) . $t('52', '0000') . $t('53', '986') . $t('54', number_format($valor, 2, '.', '')) . $t('58', 'BR')
        . $t('59', $ascii((string)$x['nome'], 25) ?: 'LOJA') . $t('60', $ascii((string)$x['cidade'], 15) ?: 'BRASIL') . $t('62', $t('05', substr(preg_replace('/[^A-Za-z0-9]/', '', $txid) ?: '***', 0, 25))) . '6304';
    $crc = 0xFFFF;
    foreach (str_split($p) as $ch) {
        $crc ^= ord($ch) << 8;
        for ($i = 0; $i < 8; $i++) $crc = ($crc & 0x8000) ? (($crc << 1) ^ 0x1021) & 0xFFFF : ($crc << 1) & 0xFFFF;
    }
    return $p . strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
}

function loja_mp_token(): string
{
    return defined('MP_ACCESS_TOKEN') ? (string)constant('MP_ACCESS_TOKEN') : '';
}

function loja_mp(string $metodo, string $caminho, ?array $corpo = null, string $chave = ''): array
{
    $h = curl_init((defined('MP_API_URL') ? constant('MP_API_URL') : 'https://api.mercadopago.com') . $caminho);
    $cab = ['Authorization: Bearer ' . loja_mp_token(), 'Content-Type: application/json', 'Accept: application/json'];
    if ($chave !== '') $cab[] = 'X-Idempotency-Key: ' . $chave;
    curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_HTTPHEADER => $cab]);
    if ($corpo !== null) curl_setopt($h, CURLOPT_POSTFIELDS, json_encode($corpo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    $r = curl_exec($h);
    $http = (int)curl_getinfo($h, CURLINFO_HTTP_CODE);
    curl_close($h);
    $d = json_decode((string)$r, true);
    if ($http < 200 || $http >= 300 || !is_array($d)) {
        error_log('[loja] Mercado Pago HTTP ' . $http . ' em ' . $caminho . ': ' . substr((string)$r, 0, 400));
        throw new LojaErro('O Mercado Pago não respondeu. Tente de novo ou use outra forma de pagamento.', $http);
    }
    return $d;
}

/** Endereço público do site. SITE_URL em config.php evita depender do cabeçalho Host. */
function loja_url(string $caminho = ''): string
{
    $base = defined('SITE_URL') ? rtrim((string)constant('SITE_URL'), '/') : '';
    if ($base === '') {
        $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
        $base = ($https ? 'https://' : 'http://') . preg_replace('/[^A-Za-z0-9.:-]/', '', (string)($_SERVER['HTTP_HOST'] ?? 'localhost')) . rtrim(str_replace('\\', '/', dirname(dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/api/x')))), '/');
    }
    return $base . '/' . ltrim($caminho, '/');
}

function loja_mp_criar(array $p): string
{
    $url = loja_url('loja/#pedido-' . $p['token']);
    $total = number_format((float)$p['total'], 2, '.', '');
    // Um pedido, uma cobrança: a que já existe é reaproveitada enquanto puder ser paga.
    if ($p['mp_id'] !== '' && $p['mp_url'] !== '') {
        if (loja_mp_conferir($p['mp_id'])) return $url;
        try {
            $r = loja_mp('GET', '/v1/orders/' . rawurlencode($p['mp_id']));
            if (in_array($r['status'] ?? '', ['created', 'action_required', 'processing'], true) && abs((float)($r['total_amount'] ?? 0) - (float)$p['total']) < 0.005) return $p['mp_url'];
        } catch (LojaErro $e) { if ($e->getCode() !== 404) throw $e; }
    }
    $r = loja_mp('POST', '/v1/orders', [
        'type' => 'online', 'processing_mode' => 'manual', 'capture_mode' => 'automatic_async', 'total_amount' => $total,
        'external_reference' => (string)$p['code'], 'payer' => ['email' => $p['email']],
        'config' => ['online' => ['success_url' => $url, 'failure_url' => $url, 'pending_url' => $url, 'auto_return' => 'approved']],
        'items' => [['title' => 'Pedido ' . $p['code'] . ' Maker Mineiro', 'quantity' => 1, 'unit_price' => $total]],
    ], bin2hex(random_bytes(16)));
    $destino = (string)($r['checkout_url'] ?? '');
    $host = (string)parse_url($destino, PHP_URL_HOST);
    if (empty($r['id']) || !preg_match('/(^|\.)mercadopago\.com(\.br)?$/', $host)) throw new LojaErro('O Mercado Pago devolveu uma resposta inesperada.');
    db()->prepare('UPDATE loja_pedidos SET mp_id = :m, mp_url = :u WHERE order_id = :id')->execute([':m' => $r['id'], ':u' => $destino, ':id' => $p['id']]);
    return $destino;
}

/** Consulta o Mercado Pago e confirma o pedido só se estiver pago pelo valor certo. */
function loja_mp_conferir(string $mpId): bool
{
    if (!preg_match('/^[A-Za-z0-9_-]{4,64}$/', $mpId)) return false;
    $st = db()->prepare('SELECT o.id, o.code, o.total, o.paid FROM loja_pedidos l JOIN orders o ON o.id = l.order_id WHERE l.mp_id = :m');
    $st->execute([':m' => $mpId]);
    $p = $st->fetch();
    if ($p && (int)$p['paid']) return true;
    try { $r = loja_mp('GET', '/v1/orders/' . rawurlencode($mpId)); } catch (LojaErro $e) { if (in_array($e->getCode(), [400, 404], true)) return false; throw $e; }
    if (!$p) {
        // cobrança anterior do mesmo pedido: a referência vem do próprio Mercado Pago, não de quem mandou o aviso
        $st = db()->prepare('SELECT o.id, o.code, o.total, o.paid FROM loja_pedidos l JOIN orders o ON o.id = l.order_id WHERE o.code = :c');
        $st->execute([':c' => (string)($r['external_reference'] ?? '')]);
        $p = $st->fetch();
        if (!$p) return false;
        if ((int)$p['paid']) return true;
    }
    $pago = (float)($r['total_paid_amount'] ?? 0);
    if (($r['status'] ?? '') !== 'processed' || ($r['external_reference'] ?? '') !== $p['code'] || $pago + 0.005 < (float)$p['total']) return false;
    loja_confirmar((int)$p['id'], 'Mercado Pago');
    return true;
}

/** Marca como pago uma única vez e avisa a oficina. */
function loja_confirmar(int $id, string $meio = ''): void
{
    db()->prepare("UPDATE orders SET paid = 1, payment = IF(:m1 = '', payment, :m2) WHERE id = :id")->execute([':m1' => $meio, ':m2' => $meio, ':id' => $id]);
    $dias = 5;
    if (preg_match('/(\d+)/', (string)loja_ajustes()['prazo'], $m)) $dias = (int)$m[1];
    $prazo = new DateTime('today');
    while ($dias > 0) { $prazo->modify('+1 day'); if ((int)$prazo->format('N') < 6) $dias--; }
    $st = db()->prepare('UPDATE loja_pedidos SET pago_em = NOW(), prazo = COALESCE(prazo, :z) WHERE order_id = :id AND pago_em IS NULL');
    $st->execute([':z' => $prazo->format('Y-m-d'), ':id' => $id]);
    loja_estoque($id);
    if ($st->rowCount() === 1) loja_avisar($id);
}

/** Se o pagamento foi desmarcado no painel, o pedido volta a esperar. */
function loja_desfazer_pago(int $id): void
{
    db()->prepare('UPDATE loja_pedidos SET pago_em = NULL, avisado_em = NULL WHERE order_id = :id')->execute([':id' => $id]);
    loja_estoque($id);
}

/**
 * Deixa o estoque de peças prontas de acordo com a situação do pedido. Pode ser chamada quantas vezes for preciso:
 * pago tira do estoque o que houver; cancelado, sem pagamento, marcado como teste ou excluído devolve; entregue não muda mais.
 */
function loja_estoque(int $id, bool $excluir = false): void
{
    $pdo = db();
    if ($pdo->inTransaction()) return;
    try {
        loja_preparar();
        $pdo->beginTransaction();
        $st = $pdo->prepare('SELECT l.itens, l.prontas, o.code, o.paid, o.teste, o.status FROM loja_pedidos l JOIN orders o ON o.id = l.order_id WHERE l.order_id = :id FOR UPDATE');
        $st->execute([':id' => $id]);
        $p = $st->fetch();
        $leva = $p && !$excluir && (int)$p['paid'] === 1 && !(int)$p['teste'] && $p['status'] !== 'cancelado';
        if ($p && $leva && $p['prontas'] === null) {
            $l = [];
            foreach (json_decode((string)$p['itens'], true) ?: [] as $n => $i) {
                if (empty($i['catalogo']) || !isset($i['chaves'])) continue;
                foreach (loja_estoque_mover((string)$i['catalogo'], (array)$i['chaves'], !empty($i['unica']), (int)$i['qtd'], (string)$p['code']) as $x) $l[] = $x + ['item' => $n];
            }
            $pdo->prepare('UPDATE loja_pedidos SET prontas = :p WHERE order_id = :id')->execute([':p' => json_encode($l, JSON_UNESCAPED_UNICODE), ':id' => $id]);
        } elseif ($p && !$leva && $p['prontas'] !== null && $p['status'] !== 'entregue') {
            foreach (json_decode((string)$p['prontas'], true) ?: [] as $x) loja_estoque_devolver($x, (string)$p['code']);
            $pdo->prepare('UPDATE loja_pedidos SET prontas = NULL WHERE order_id = :id')->execute([':id' => $id]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        // o pagamento vale mesmo se o estoque falhar
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('[maker-mineiro] estoque do pedido ' . $id . ': ' . $e->getMessage());
    }
}

function loja_estoque_ler(string $produto): ?array
{
    $st = db()->prepare('SELECT stock_qty, stock_variants, track_stock FROM products WHERE id = :id FOR UPDATE');
    $st->execute([':id' => $produto]);
    $r = $st->fetch();
    if (!$r || !(int)$r['track_stock']) return null;
    return ['total' => (int)$r['stock_qty'], 'v' => array_column(mm_stock_variants(json_decode((string)$r['stock_variants'], true) ?: []), null, 'key')];
}

function loja_estoque_gravar(string $produto, array $e, int $delta, string $motivo, string $nota): void
{
    db()->prepare('UPDATE products SET stock_qty = :q, stock_variants = :v WHERE id = :id')
        ->execute([':q' => $e['total'], ':v' => json_encode(array_values(array_filter($e['v'], fn($x) => $x['qty'] > 0)), JSON_UNESCAPED_UNICODE), ':id' => $produto]);
    db()->prepare('INSERT INTO product_moves (product_id, delta, qty_after, reason, note) VALUES (:id, :d, :q, :r, :n)')
        ->execute([':id' => $produto, ':d' => $delta, ':q' => $e['total'], ':r' => $motivo, ':n' => mb_substr($nota, 0, 255)]);
}

/** Tira até $qtd peças da opção vendida. Peça sem cor definida só sai quando o produto tem uma versão só. */
function loja_estoque_mover(string $produto, array $chaves, bool $unica, int $qtd, string $codigo): array
{
    $out = [];
    if (!($e = loja_estoque_ler($produto))) return $out;
    foreach ($chaves as $k) {
        $n = min($qtd, $e['v'][$k]['qty'] ?? 0);
        if ($n <= 0) continue;
        $rotulo = $e['v'][$k]['label'];
        $e['v'][$k]['qty'] -= $n; $e['total'] -= $n; $qtd -= $n;
        $out[] = ['produto' => $produto, 'chave' => $k, 'rotulo' => $rotulo, 'qtd' => $n];
        loja_estoque_gravar($produto, $e, -$n, 'Venda no site', implode(' · ', array_filter([$rotulo, $codigo])));
    }
    $n = $unica ? min($qtd, $e['total'] - array_sum(array_column($e['v'], 'qty'))) : 0;
    if ($n > 0) {
        $e['total'] -= $n;
        $out[] = ['produto' => $produto, 'chave' => '', 'rotulo' => '', 'qtd' => $n];
        loja_estoque_gravar($produto, $e, -$n, 'Venda no site', $codigo);
    }
    return $out;
}

function loja_estoque_devolver(array $x, string $codigo): void
{
    if (!($e = loja_estoque_ler($x['produto']))) return;
    $e['total'] += $x['qtd'];
    if ($x['chave'] !== '') {
        $e['v'][$x['chave']] ??= ['key' => $x['chave'], 'label' => $x['rotulo'], 'qty' => 0];
        $e['v'][$x['chave']]['qty'] += $x['qtd'];
    }
    loja_estoque_gravar($x['produto'], $e, $x['qtd'], 'Venda desfeita', implode(' · ', array_filter([$x['rotulo'], $codigo])));
}

/** E-mail à oficina: pedido novo (esperando pagamento) ou pago (liberado para produção). */
function loja_avisar(int $id, bool $novo = false): bool
{
    $para = trim((string)loja_ajustes()['emailAviso']);
    if (!filter_var($para, FILTER_VALIDATE_EMAIL)) return false;
    $st = db()->prepare('SELECT o.code, o.total, l.entrega FROM orders o LEFT JOIN loja_pedidos l ON l.order_id = o.id WHERE o.id = :id');
    $st->execute([':id' => $id]);
    $o = $st->fetch();
    if (!$o) return false;
    // sem nomes nem contatos no e-mail: os dados ficam só no painel
    $titulo = $novo ? "Pedido novo {$o['code']}, esperando pagamento" : "Pedido {$o['code']} liberado para produção";
    $txt = ($novo ? "Chegou o pedido {$o['code']}. Ele ainda não foi pago.\n" : "O pedido {$o['code']} foi pago e está liberado para produção.\n") . 'Valor: R$ ' . number_format((float)$o['total'], 2, ',', '.')
        . ($novo ? "\n\nSe o cliente pagar com o Pix da sua chave, confira o valor no banco e confirme o pagamento no painel:\n" : "\n\nAbra o painel para gerar e baixar os arquivos:\n") . loja_url('admin/loja.html') . "\n";
    if ($novo && loja_frete_pendente($o)) $txt = "Chegou o pedido {$o['code']}. O cliente só consegue pagar depois que você definir o frete no painel:\n" . loja_url('admin/loja.html') . "\n\nValor sem o frete: R$ " . number_format((float)$o['total'], 2, ',', '.') . "\n";
    $ok = @mail($para, '=?UTF-8?B?' . base64_encode($titulo) . '?=', $txt, "From: {$para}\r\nContent-Type: text/plain; charset=utf-8\r\n");
    if ($ok && !$novo) db()->prepare('UPDATE loja_pedidos SET avisado_em = NOW() WHERE order_id = :id')->execute([':id' => $id]);
    return $ok;
}

// ----------------------------------------------------------------- pedidos
/** O frete ainda depende da oficina? Até ela definir, o pedido não pode ser pago. */
function loja_frete_pendente(array $p): bool
{
    return str_ends_with((string)($p['entrega'] ?? ''), '_combinar');
}

/** Define o frete de um pedido a combinar e soma ao total. */
function loja_definir_frete(array $p, float $valor): void
{
    if (!loja_frete_pendente($p) || (int)$p['paid']) throw new LojaErro('Este pedido não está esperando o valor do frete.');
    if ($valor < 0 || $valor > 5000) throw new LojaErro('Confira o valor do frete.');
    db()->beginTransaction();
    try {
        // a troca de situação serve de trava: dois cliques não somam o frete duas vezes
        $st = db()->prepare("UPDATE loja_pedidos SET entrega = REPLACE(entrega, '_combinar', '') WHERE order_id = :id AND entrega LIKE '%\\_combinar'");
        $st->execute([':id' => $p['order_id']]);
        if ($st->rowCount() === 1) db()->prepare('UPDATE orders SET total = total + :a, shipping = :b WHERE id = :id')->execute([':a' => round($valor, 2), ':b' => round($valor, 2), ':id' => $p['order_id']]);
        db()->commit();
    } catch (Throwable $e) { db()->rollBack(); throw $e; }
}

function loja_por_token(string $t): ?array
{
    if (!preg_match('/^[a-f0-9]{40}$/', $t)) return null;
    $st = db()->prepare('SELECT o.id, o.code, o.status, o.paid, o.teste, o.total, o.discount, o.shipping, l.* FROM loja_pedidos l JOIN orders o ON o.id = l.order_id WHERE l.token = :t');
    $st->execute([':t' => $t]);
    return $st->fetch() ?: null;
}

function loja_criar_pedido(array $in): array
{
    $c = (array)($in['cliente'] ?? []);
    $v = fn($k, $n) => mb_substr(trim(preg_replace('/\p{C}+/u', ' ', (string)(is_scalar($c[$k] ?? '') ? ($c[$k] ?? '') : '')) ?? ''), 0, $n);
    if (!empty($in['site'])) throw new LojaErro('Não foi possível enviar o pedido.');      // campo-isca contra robôs
    if (empty($in['aceite'])) throw new LojaErro('Falta o aceite do responsável.');
    $nome = $v('nome', 120); $tel = $v('telefone', 40); $email = $v('email', 128); $entrega = (string)($in['entrega'] ?? 'retirada');
    if (mb_strlen($nome) < 2) throw new LojaErro('Escreva seu nome.');
    if (strlen(preg_replace('/\D/', '', $tel) ?? '') < 10) throw new LojaErro('Confira o WhatsApp com DDD.');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new LojaErro('Confira o e-mail.');
    $parc = loja_parceiro((string)($in['parceiro'] ?? ''));
    if (!in_array($entrega, ['retirada', 'local', 'envio', 'parceiro'], true) || ($entrega === 'parceiro' && (!$parc || !(int)$parc['retirada']))) throw new LojaErro('Escolha outra forma de entrega.');
    $end = $cep = $bairro = '';
    if ($entrega === 'local') {
        $bairro = $v('bairro', 60);
        if (mb_strlen($bairro) < 2 || mb_strlen($v('endereco', 200)) < 5) throw new LojaErro('Preencha a rua, o número e o bairro.');
        $end = $v('endereco', 200) . ' · ' . $bairro . ', Pouso Alegre';
    }
    if ($entrega === 'envio') {
        $cep = preg_replace('/\D/', '', $v('cep', 12)) ?? '';
        if (loja_regiao($cep) === null || mb_strlen($v('endereco', 200)) < 10) throw new LojaErro('Preencha o CEP e o endereço completo.');
        $end = $cep . ' · ' . $v('endereco', 200);
    }
    $ip = hash_hmac('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? ''), DB_PASS . 'loja');
    $st = db()->prepare('SELECT COUNT(*) FROM loja_pedidos WHERE ip_hash = :h AND criado_em > NOW() - INTERVAL 1 HOUR');
    $st->execute([':h' => $ip]);
    if ((int)$st->fetchColumn() >= 15) throw new LojaErro('Muitos pedidos em pouco tempo. Aguarde um pouco ou fale com a gente pelo WhatsApp.');

    $a = loja_ajustes();
    $o = loja_orcar(array_values((array)($in['itens'] ?? [])), trim((string)($in['cupom'] ?? '')), $entrega, $cep, $bairro);
    $pct = $parc ? (float)($parc['comissao_pct'] ?? $a['precos']['comissaoPct']) : 0.0;
    $token = bin2hex(random_bytes(20));
    $itens = array_map(fn($l) => ['name' => $l['nome'], 'qty' => $l['qtd'], 'price' => $l['unitario']], $o['linhas']);
    // o painel soma itens + frete − desconto; o desconto do kit já está no preço da linha
    $bruto = array_sum(array_map(fn($i) => $i['qty'] * $i['price'], $itens));
    $desc = round($bruto + $o['frete'] - $o['total'], 2);
    db()->beginTransaction();
    try {
        db()->prepare("INSERT INTO orders (date, customer, phone, channel, status, payment, paid, shipping, discount, items, total, notes) VALUES (CURDATE(), :c, :p, 'Loja online', 'novo', '', 0, :s, :d, :i, :t, :n)")
            ->execute([':c' => $nome, ':p' => $tel, ':s' => $o['frete'], ':d' => $desc, ':i' => json_encode($itens, JSON_UNESCAPED_UNICODE), ':t' => $o['total'], ':n' => mb_substr(trim((string)($in['observacao'] ?? '')), 0, 300)]);
        $id = (int)db()->lastInsertId();
        $code = 'PED-' . str_pad((string)$id, 3, '0', STR_PAD_LEFT);
        db()->prepare('UPDATE orders SET code = :c WHERE id = :id')->execute([':c' => $code, ':id' => $id]);
        db()->prepare('INSERT INTO loja_pedidos (order_id, token, itens, email, entrega, endereco, subtotal, cupom, parceiro_id, comissao_pct, comissao, aceite_em, ip_hash) VALUES (:id, :t, :i, :e, :en, :ed, :s, :cu, :pa, :pc, :co, NOW(), :ip)')
            ->execute([':id' => $id, ':t' => $token, ':i' => json_encode($o['itens'], JSON_UNESCAPED_UNICODE), ':e' => $email, ':en' => $entrega . ($o['freteCombinar'] ? '_combinar' : ''), ':ed' => $end, ':s' => $o['subtotal'], ':cu' => (string)$o['cupom'], ':pa' => $parc['id'] ?? null, ':pc' => $pct, ':co' => round($o['baseComissao'] * $pct / 100, 2), ':ip' => $ip]);
        db()->commit();
    } catch (Throwable $e) {
        db()->rollBack();
        throw $e;
    }
    // o pedido já está gravado: uma falha no e-mail não pode virar erro para o cliente
    try { loja_avisar($id, true); } catch (Throwable $e) { error_log('[loja] aviso de pedido novo: ' . $e->getMessage()); }
    return ['token' => $token, 'codigo' => $code, 'total' => $o['total']];
}

/** Apaga um pedido da loja e os arquivos dele (chamado também pelo painel antigo). */
function loja_apagar(int $id): void
{
    if (!mm_table_exists('loja_pedidos')) return;
    loja_estoque($id, true);
    loja_apagar_arquivos($id);
    db()->prepare('DELETE FROM loja_pedidos WHERE order_id = :id')->execute([':id' => $id]);
}

function loja_pasta(): string
{
    return __DIR__ . '/privado/pedidos';
}

function loja_apagar_arquivos(int $id): void
{
    $st = db()->prepare('SELECT arquivo FROM loja_arquivos WHERE order_id = :id');
    $st->execute([':id' => $id]);
    foreach ($st->fetchAll() as $f) {
        $c = loja_pasta() . '/' . basename((string)$f['arquivo']);
        if (is_file($c)) unlink($c);
    }
    db()->prepare('DELETE FROM loja_arquivos WHERE order_id = :id')->execute([':id' => $id]);
}
