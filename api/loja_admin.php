<?php
/**
 * MAKER MINEIRO — loja de personalizados (painel, com login)
 * Usa a mesma sessão e o mesmo token X-CSRF de api.php.
 */
declare(strict_types=1);
require_once __DIR__ . '/loja_nucleo.php';

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'secure' => $https, 'samesite' => 'Lax']);
session_name('mm_sess');
session_start();

$post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$acao = (string)($_GET['action'] ?? '');
if (empty($_SESSION['mm_admin'])) mm_fail('Entre no painel para continuar.', 401);
if ($post && !hash_equals((string)($_SESSION['csrf'] ?? ''), (string)($_SERVER['HTTP_X_CSRF'] ?? ''))) mm_fail('Token de segurança inválido. Recarregue a página.', 419);
if (!$post && !in_array($acao, ['painel', 'baixar'], true)) mm_fail('Use POST.', 405);
session_write_close();
$in = $post && $acao !== 'arquivo' ? (json_decode((string)file_get_contents('php://input'), true) ?: []) : [];

function la_painel(): array
{
    loja_rolos(true);
    $a = loja_ajustes(true);
    $arq = [];
    foreach (db()->query('SELECT id, order_id, nome, bytes, versao, usos, criado_em FROM loja_arquivos ORDER BY id')->fetchAll() as $f) {
        $arq[(int)$f['order_id']][] = ['id' => (int)$f['id'], 'nome' => $f['nome'], 'bytes' => (int)$f['bytes'], 'versao' => $f['versao'], 'usos' => json_decode((string)$f['usos'], true) ?: [], 'criado' => $f['criado_em']];
    }
    $ped = db()->query('SELECT o.*, l.*, p.nome AS parceiro_nome, p.codigo AS parceiro_codigo FROM orders o LEFT JOIN loja_pedidos l ON l.order_id = o.id LEFT JOIN loja_parceiros p ON p.id = l.parceiro_id ORDER BY o.id DESC LIMIT 1000')->fetchAll();
    $prod = [];
    foreach (db()->query('SELECT id, name, product_configuration FROM products')->fetchAll() as $x) $prod[$x['id']] = ['nome' => mm_lower(trim((string)$x['name'])), 'conf' => json_decode((string)$x['product_configuration'], true) ?: []];
    $pedidos = array_map(fn($r) => [
        'id' => (int)$r['id'], 'manual' => $r['token'] === null, 'canal' => $r['channel'], 'codigo' => $r['code'] ?: 'PED-' . str_pad((string)$r['id'], 3, '0', STR_PAD_LEFT), 'criado' => $r['criado_em'] ?? $r['date'], 'cliente' => $r['customer'], 'telefone' => $r['phone'], 'email' => (string)$r['email'],
        'entrega' => str_replace('_combinar', '', (string)$r['entrega']), 'freteCombinar' => loja_frete_pendente($r), 'endereco' => $r['endereco'], 'observacao' => $r['notes'], 'status' => $r['status'], 'pago' => (bool)$r['paid'], 'teste' => (bool)$r['teste'], 'sugestao' => $r['channel'] === 'Peça teste' || $r['baixa_em'] || $r['filamento_em'] ? [] : la_sugestao($r, $prod), 'meio' => $r['payment'], 'pagoEm' => $r['pago_em'], 'avisadoEm' => $r['avisado_em'],
        'linhas' => json_decode((string)$r['items'], true) ?: [],
        'total' => (float)$r['total'], 'subtotal' => (float)($r['subtotal'] ?? $r['total'] + $r['discount'] - $r['shipping']), 'desconto' => $r['token'] === null ? (float)$r['discount'] : round((float)$r['subtotal'] + (float)$r['shipping'] - (float)$r['total'], 2), 'frete' => (float)$r['shipping'], 'cupom' => (string)$r['cupom'], 'prazo' => (string)$r['prazo'] < '2020' ? null : $r['prazo'],
        'parceiro' => $r['parceiro_id'] ? ['id' => (int)$r['parceiro_id'], 'nome' => $r['parceiro_nome'], 'codigo' => $r['parceiro_codigo'], 'pct' => (float)$r['comissao_pct'], 'comissao' => (float)$r['comissao'], 'pagaEm' => $r['comissao_paga_em']] : null,
        'itens' => la_itens($r, $prod), 'baixaEm' => $r['baixa_em'] ?? $r['filamento_em'], 'anonimo' => (bool)$r['anonimo_em'], 'arquivos' => $arq[(int)$r['order_id']] ?? [], 'token' => $r['token'],
    ], $ped);
    $parc = array_map(fn($p) => ['id' => (int)$p['id'], 'codigo' => $p['codigo'], 'nome' => $p['nome'], 'contato' => $p['contato'], 'pct' => $p['comissao_pct'] === null ? null : (float)$p['comissao_pct'], 'retirada' => (bool)$p['retirada'], 'ativo' => (bool)$p['ativo'],
        'link' => loja_url('volta-as-aulas/?parceiro=' . $p['codigo']), 'relatorio' => loja_url('volta-as-aulas/parceiro.html#' . $p['chave'])], db()->query('SELECT * FROM loja_parceiros ORDER BY nome')->fetchAll());
    $produtos = [];
    $v = loja_vitrine($a);
    foreach (loja_refs() as $id => $r) {
        $c = loja_custo($a, $id, $r['padrao']['material'], (float)$r['gramas'], (int)$r['trocas']);
        $produtos[] = ['id' => $id, 'nome' => $r['nome'], 'argola' => $r['argola'], 'gramas' => $r['gramas'], 'trocas' => $r['trocas'], 'material' => $r['padrao']['material'], 'custo' => $c, 'preco' => $v['aPartir'][$id]];
    }
    return ['ok' => true, 'pedidos' => $pedidos, 'parceiros' => $parc, 'cupons' => db()->query('SELECT * FROM loja_cupons ORDER BY id DESC')->fetchAll(),
        'ajustes' => $a, 'cores' => loja_cores($a), 'semRolos' => !loja_rolos(), 'rolos' => la_rolos(), 'catalogo' => array_map(fn($p) => ['id' => $p['id'], 'nome' => $p['name'], 'chaveiroNoNome' => mm_e_chaveiro(['comArgola' => []] + $a, $p['id'], $p['name']), 'semPreco' => $p['soOrcamento'] && !in_array($p['id'], $a['soOrcamento'], true)], mm_catalogo_publico()), 'produtos' => $produtos, 'kits' => $v['kits'],
        'servicos' => ['mercadoPago' => loja_mp_token() !== '', 'segredoAviso' => defined('MP_WEBHOOK_SECRET') && constant('MP_WEBHOOK_SECRET') !== '', 'siteUrl' => defined('SITE_URL') && constant('SITE_URL') !== '', 'urlAviso' => loja_url('api/loja.php?action=mp_aviso'), 'pasta' => (is_dir(loja_pasta()) || @mkdir(loja_pasta(), 0750, true)) && is_writable(loja_pasta())]];
}

/** Cores com saldo, por material, para dar baixa em pedidos de teste. */
function la_rolos(): array
{
    $l = [];
    foreach (loja_rolos() as $f) {
        $x = ['material' => $f['material'], 'cor' => loja_cor_nome((string)$f['color'])];
        if (mm_filament_left($f) > 0) $l[implode('|', $x)] ??= $x;
    }
    return array_values($l);
}

/** Filamento previsto dos produtos do catálogo de um pedido, pelos dados de impressão do cadastro. */
function la_sugestao(array $r, array $prod): array
{
    $rolos = array_column(loja_rolos(), null, 'id');
    $out = [];
    foreach (la_itens($r, $prod) as $i) {
        if (empty($i['catalogo'])) continue;
        $c = $prod[$i['catalogo']]['conf'] ?? null;
        if ($i['catalogo'] === 'manual') foreach ($prod as $p) if ($p['nome'] === mm_lower(trim($i['nome']))) $c = $p['conf'];
        $rec = (array)($c['recipes'] ?? []);
        // pedido anotado à mão não diz a cor: só dá para prever se o produto tem uma receita
        $x = $rec[$i['chaves'][0] ?? ''] ?? (count($rec) === 1 ? reset($rec) : null);
        foreach ((array)($x['grams'] ?? []) as $id => $g) {
            if (!($f = $rolos[$id] ?? null)) continue;
            $k = $f['material'] . '|' . loja_cor_nome((string)$f['color']);
            $out[$k] ??= ['material' => $f['material'], 'cor' => loja_cor_nome((string)$f['color']), 'gramas' => 0];
            $out[$k]['gramas'] = round($out[$k]['gramas'] + (float)$g / max(1, (int)($x['pieces'] ?? 1)) * max(0, $i['qtd'] - (int)($i['prontas'] ?? 0)), 1);
        }
    }
    return array_values($out);
}

/** Itens de um pedido, da loja ou anotado à mão, com o nome do arquivo de impressão guardado no produto. */
function la_itens(array $r, array $prod): array
{
    if ($r['token'] === null) {
        $l = array_map(fn($i) => ['catalogo' => 'manual', 'nome' => (string)($i['name'] ?? ''), 'opcoes' => '', 'qtd' => (int)($i['qty'] ?? 1), 'unitario' => (float)($i['price'] ?? 0)], json_decode((string)$r['items'], true) ?: []);
    } else {
        $l = json_decode((string)$r['itens'], true) ?: [];
        foreach (json_decode((string)($r['prontas'] ?? ''), true) ?: [] as $x) if (isset($l[$x['item']])) $l[$x['item']]['prontas'] = ($l[$x['item']]['prontas'] ?? 0) + $x['qtd'];
    }
    return array_map(function ($i) use ($prod) {
        if (empty($i['catalogo'])) return $i;
        $c = $prod[$i['catalogo']]['conf'] ?? null;
        if ($i['catalogo'] === 'manual') foreach ($prod as $p) if ($p['nome'] === mm_lower(trim($i['nome']))) $c = $p['conf'];
        $f = trim((string)($c['files'][$i['grupo'] ?? ''] ?? '')) ?: trim((string)($c['arquivo'] ?? ''));
        return $f === '' ? $i : $i + ['arquivo' => $f];
    }, $l);
}

function la_pedido(int $id): array
{
    $st = db()->prepare('SELECT o.*, l.*, o.id AS order_id FROM orders o LEFT JOIN loja_pedidos l ON l.order_id = o.id WHERE o.id = :id');
    $st->execute([':id' => $id]);
    return $st->fetch() ?: throw new LojaErro('Pedido não encontrado.');
}

/** Consumo estimado por cor, calculado junto com os arquivos. */
function la_usos(string $json): array
{
    $l = json_decode($json, true);
    return array_map(fn($u) => ['material' => ($u['material'] ?? '') === 'PLA' ? 'PLA' : 'PETG', 'cor' => mb_substr((string)($u['cor'] ?? ''), 0, 40), 'gramas' => round(max(0, (float)($u['gramas'] ?? 0)), 1)], is_array($l) ? array_slice($l, 0, 20) : []);
}

/** Só aceita ajustes conhecidos, com o mesmo tipo do valor inicial. */
function la_filtrar(array $padrao, array $novo, string $onde = ''): array
{
    $out = [];
    foreach ($novo as $k => $v) {
        if (!array_key_exists($k, $padrao)) throw new LojaErro('Ajuste desconhecido: ' . $onde . $k);
        $p = $padrao[$k];
        if (is_array($p) && !array_is_list($p)) {
            if (!is_array($v)) throw new LojaErro('Valor inválido em ' . $onde . $k);
            $out[$k] = la_filtrar($p, $v, $onde . $k . '.');
        } elseif (is_int($p) || is_float($p)) {
            if (!is_numeric($v) || $v < 0 || $v > 100000) throw new LojaErro('Confira o número em ' . $onde . $k);
            $out[$k] = (float)$v;
        } elseif (is_string($p)) {
            $out[$k] = mb_substr(trim((string)$v), 0, 200);
        } else {
            $out[$k] = $v;
        }
    }
    return $out;
}

function la_ajustes_salvar(array $novo): void
{
    $padrao = json_decode((string)file_get_contents(__DIR__ . '/loja_padrao.json'), true);
    unset($padrao['precos']['filamentoKg']);
    $n = la_filtrar($padrao, $novo);
    if (isset($n['entrega'])) {
        $valor = function ($x) {
            if ($x === null || $x === '') return null;
            if (!is_numeric($x) || $x < 0 || $x > 5000) throw new LojaErro('Confira os valores de frete.');
            return round((float)$x, 2);
        };
        $e = &$n['entrega'];
        if (array_key_exists('envio', $e)) $e['envio'] = $valor($e['envio']);
        foreach ($e['regioes'] ?? [] as $k => $x) $e['regioes'][$k] = $valor($x);
        foreach (['local', 'nacional'] as $k) if (isset($e[$k])) $e[$k] = (bool)$e[$k];
        if (isset($e['bairrosGratis'])) $e['bairrosGratis'] = array_slice(array_values(array_unique(array_filter(array_map(fn($x) => mb_substr(trim(is_scalar($x) ? (string)$x : ''), 0, 60), (array)$e['bairrosGratis'])))), 0, 200);
        unset($e);
    }
    $ids = array_keys(loja_refs());
    $idsKit = array_map(fn($k) => 'kit:' . mm_category_slug((string)($k['id'] ?? '')), (array)($n['kits'] ?? loja_ajustes()['kits']));
    if (isset($n['embalagens'])) $n['embalagens'] = loja_embalagens_limpar((array)$n['embalagens']);
    if (isset($n['embalagemTam'])) $n['embalagemTam'] = array_filter(array_intersect_key((array)$n['embalagemTam'], array_flip(array_merge($ids, $idsKit))), fn($t) => in_array($t, MM_TAMANHOS_EMB, true));
    if (isset($n['desligados'])) $n['desligados'] = array_values(array_intersect(array_merge($ids, $idsKit, ['sob-medida']), (array)$n['desligados']));
    $texto = fn($x, int $m) => mb_substr(trim(is_scalar($x ?? '') ? (string)($x ?? '') : ''), 0, $m);
    foreach (['comArgola', 'soOrcamento'] as $k) if (isset($n[$k])) $n[$k] = array_values(array_unique(array_map(fn($x) => $texto($x, 40), (array)$n[$k])));
    if (isset($n['campanhas'])) {
        $dia = fn($x) => preg_match('/^\d{4}-\d\d-\d\d$/', $texto($x, 10)) ? $texto($x, 10) : '';
        $n['campanhas'] = array_map(function ($c) use ($texto, $dia) {
            $c = (array)$c;
            $r = ['id' => mm_category_slug($texto($c['id'] ?? $c['nome'] ?? '', 40)), 'nome' => $texto($c['nome'] ?? '', 40), 'titulo' => $texto($c['titulo'] ?? '', 90), 'texto' => $texto($c['texto'] ?? '', 240), 'itens' => array_values(array_unique(array_map(fn($x) => $texto($x, 60), (array)($c['itens'] ?? [])))), 'ativa' => !empty($c['ativa']), 'inicio' => $dia($c['inicio'] ?? ''), 'fim' => $dia($c['fim'] ?? '')];
            if ($r['id'] === '' || $r['nome'] === '' || $r['titulo'] === '') throw new LojaErro('Cada campanha precisa de nome e título.');
            if ($r['ativa'] && !$r['itens']) throw new LojaErro('Marque pelo menos um item na campanha ' . $r['nome'] . '.');
            if ($r['inicio'] !== '' && $r['fim'] !== '' && $r['fim'] < $r['inicio']) throw new LojaErro('Na campanha ' . $r['nome'] . ', o fim está antes do início.');
            return $r;
        }, array_slice(array_values((array)$n['campanhas']), 0, 20));
        if (count(array_unique(array_column($n['campanhas'], 'id'))) !== count($n['campanhas'])) throw new LojaErro('Duas campanhas têm o mesmo nome.');
    }
    if (isset($n['nomesBloqueados'])) $n['nomesBloqueados'] = array_values(array_filter(array_map(fn($x) => mb_strtolower(trim((string)$x)), (array)$n['nomesBloqueados'])));
    if (isset($n['nfc']) && (($n['nfc']['diametro'] ?? 25) < 18 || ($n['nfc']['diametro'] ?? 25) > 32 || ($n['nfc']['espessura'] ?? 0.4) < 0.2 || ($n['nfc']['espessura'] ?? 0.4) > 1.6)) throw new LojaErro('A etiqueta NFC precisa ter de 18 a 32 mm de diâmetro e de 0,2 a 1,6 mm de espessura.');
    if (isset($n['emailAviso']) && $n['emailAviso'] !== '' && !filter_var($n['emailAviso'], FILTER_VALIDATE_EMAIL)) throw new LojaErro('Confira o e-mail de aviso.');
    if (isset($n['kits'])) {
        $n['kits'] = array_map(function ($k) use ($ids) {
            $p = array_values(array_intersect((array)($k['pecas'] ?? []), $ids));
            if (count($p) < 2 || trim((string)($k['nome'] ?? '')) === '') throw new LojaErro('Cada kit precisa de nome e pelo menos duas peças.');
            return ['id' => mm_category_slug((string)($k['id'] ?? $k['nome'])), 'nome' => mb_substr(trim((string)$k['nome']), 0, 60), 'frase' => mb_substr(trim((string)($k['frase'] ?? '')), 0, 120), 'pecas' => $p, 'desconto' => min(60, max(0, (float)($k['desconto'] ?? 0)))];
        }, array_values((array)$n['kits']));
        if (count(array_unique(array_column($n['kits'], 'id'))) !== count($n['kits'])) throw new LojaErro('Dois kits têm o mesmo nome.');
    }
    foreach (['atacado', 'monte'] as $k) {
        if (isset($n[$k])) $n[$k] = array_values(array_map(fn($x) => array_map(fn($y) => is_numeric($y) ? (float)$y : (string)$y, (array)$x), (array)$n[$k]));
    }
    unset($n['cores']);
    $junto = loja_mesclar((array)mm_setting_get('loja', []), $n);
    $p = loja_mesclar($padrao, $junto)['precos'];
    if ($p['taxaPagamentoPct'] + $p['impostoPct'] + $p['comissaoPct'] + $p['margemPct'] > 85) throw new LojaErro('Taxas, impostos, comissão e margem somados não podem passar de 85%.');
    mm_setting('loja', $junto);
}

try {
    loja_preparar();
    switch ($acao) {
        case 'painel':
            mm_json(la_painel());

        case 'baixar':
            $st = db()->prepare('SELECT * FROM loja_arquivos WHERE id = :id');
            $st->execute([':id' => (int)($_GET['id'] ?? 0)]);
            $f = $st->fetch();
            $c = $f ? loja_pasta() . '/' . basename((string)$f['arquivo']) : '';
            if (!$f || !is_file($c)) mm_fail('Arquivo não encontrado. Gere de novo pelo painel.', 404);
            header('Content-Type: application/zip');
            header('Content-Length: ' . filesize($c));
            header('Content-Disposition: attachment; filename="' . preg_replace('/[^A-Za-z0-9._-]/', '_', (string)$f['nome']) . '"');
            header('Cache-Control: private, no-store');
            header('X-Content-Type-Options: nosniff');
            readfile($c);
            exit;

        case 'arquivo': // ZIP enviado em partes, para caber no limite de upload da hospedagem
            $id = (int)($_GET['id'] ?? 0);
            $p = la_pedido($id);
            if ($p['status'] === 'cancelado' && !(int)$p['paid'] && !(int)$p['teste']) throw new LojaErro('Este pedido foi cancelado.');
            $env = preg_match('/^[a-f0-9]{16}$/', (string)($_GET['envio'] ?? '')) ? $_GET['envio'] : throw new LojaErro('Envio inválido.');
            if (!is_dir(loja_pasta()) && !mkdir(loja_pasta(), 0750, true)) throw new LojaErro('Não consegui criar a pasta api/privado/pedidos.');
            $tmp = loja_pasta() . "/{$env}.parte";
            $parte = (int)($_GET['parte'] ?? 0);
            $dados = (string)file_get_contents('php://input', false, null, 0, 3000001);
            if ($dados === '' || strlen($dados) > 3000000) throw new LojaErro('Parte do arquivo inválida.');
            if ($parte === 0) foreach (glob(loja_pasta() . '/*.parte') ?: [] as $velho) if (filemtime($velho) < time() - 3600) unlink($velho);
            if (($parte === 0) === is_file($tmp) || ($parte > 0 && filesize($tmp) > 300000000)) throw new LojaErro('Envio fora de ordem.');
            file_put_contents($tmp, $dados, FILE_APPEND | LOCK_EX);
            clearstatcache();
            if (empty($_GET['fim'])) mm_json(['ok' => true]);
            if (file_get_contents($tmp, false, null, 0, 4) !== "PK\x03\x04" || filesize($tmp) !== (int)($_GET['bytes'] ?? -1)) { unlink($tmp); throw new LojaErro('O arquivo chegou incompleto. Gere de novo.'); }
            loja_apagar_arquivos($id);
            $nome = bin2hex(random_bytes(16)) . '.zip';
            rename($tmp, loja_pasta() . '/' . $nome);
            db()->prepare('INSERT INTO loja_arquivos (order_id, nome, arquivo, bytes, versao, usos) VALUES (:o, :n, :a, :b, :v, :u)')->execute([':u' => json_encode(la_usos((string)($_GET['usos'] ?? '')), JSON_UNESCAPED_UNICODE), ':o' => $id, ':n' => $p['code'] . '.zip', ':a' => $nome, ':b' => filesize(loja_pasta() . '/' . $nome), ':v' => mb_substr((string)($_GET['versao'] ?? ''), 0, 20)]);
            mm_json(la_painel());

        case 'pedido':
            $p = la_pedido((int)($in['id'] ?? 0));
            if (isset($in['status'])) {
                if (!in_array($in['status'], ['novo', 'producao', 'pronto', 'entregue', 'cancelado'], true)) throw new LojaErro('Situação inválida.');
                db()->prepare('UPDATE orders SET status = :s WHERE id = :id')->execute([':s' => $in['status'], ':id' => $p['order_id']]);
                loja_estoque((int)$p['order_id']);
            }
            if (array_key_exists('prazo', $in)) {
                $d = (string)$in['prazo'];
                if ($d !== '' && $d < '2020') throw new LojaErro('Escreva o ano do prazo com quatro números.');
                if ($d !== '' && !DateTime::createFromFormat('Y-m-d', $d)) throw new LojaErro('Data inválida.');
                db()->prepare('UPDATE loja_pedidos SET prazo = :d WHERE order_id = :id')->execute([':d' => $d ?: null, ':id' => $p['order_id']]);
            }
            if (isset($in['pago'])) {
                if ($in['pago'] && loja_frete_pendente($p)) throw new LojaErro('Defina o frete antes de confirmar o pagamento.');
                if ($in['pago']) loja_confirmar((int)$p['order_id'], mb_substr((string)($in['meio'] ?? 'Pix'), 0, 30));
                else {
                    db()->prepare('UPDATE orders SET paid = 0 WHERE id = :id')->execute([':id' => $p['order_id']]);
                    loja_desfazer_pago((int)$p['order_id']);
                }
            }
            mm_json(la_painel());

        case 'teste': // fora da receita, do "a receber" e da comissão; a marca pode ser desfeita
            $p = la_pedido((int)($in['id'] ?? 0));
            $liga = !empty($in['teste']);
            if ($liga && !empty($p['comissao_paga_em'])) throw new LojaErro('A comissão deste pedido já foi paga à papelaria. Ele não pode virar teste.');
            db()->prepare('UPDATE orders SET teste = :t WHERE id = :id')->execute([':t' => $liga ? 1 : 0, ':id' => $p['order_id']]);
            loja_estoque((int)$p['order_id']);
            mm_json(la_painel());

        case 'frete':
            $p = la_pedido((int)($in['id'] ?? 0));
            if (!is_numeric($in['valor'] ?? null)) throw new LojaErro('Escreva o valor do frete. Use 0 para entrega grátis.');
            loja_definir_frete($p, (float)$in['valor']);
            mm_json(la_painel() + ['aviso' => 'Frete definido. O cliente já pode pagar pela página do pedido.']);

        case 'excluir':
            $p = la_pedido((int)($in['id'] ?? 0));
            loja_apagar((int)$p['order_id']);
            db()->prepare('DELETE FROM orders WHERE id = :id')->execute([':id' => $p['order_id']]);
            mm_json(la_painel() + ['aviso' => 'Pedido excluído.']);

        case 'conferir_mp':
            $p = la_pedido((int)($in['id'] ?? 0));
            if (empty($p['mp_id'])) throw new LojaErro('Este pedido não foi aberto no Mercado Pago.');
            $ok = loja_mp_conferir($p['mp_id']);
            mm_json(la_painel() + ['aviso' => $ok ? 'Pagamento confirmado pelo Mercado Pago.' : 'O Mercado Pago ainda não confirmou este pagamento.']);

        case 'baixa':
            $p = la_pedido((int)($in['id'] ?? 0));
            if ($p['baixa_em'] || $p['filamento_em']) throw new LojaErro('O filamento deste pedido já teve baixa.');
            if (!array_filter((array)($in['usos'] ?? []), fn($u) => (float)($u['gramas'] ?? 0) > 0)) throw new LojaErro('Escreva os gramas de pelo menos um filamento.');
            db()->beginTransaction();
            try {
                foreach ((array)($in['usos'] ?? []) as $u) {
                    $falta = round((float)($u['gramas'] ?? 0), 1);
                    if ($falta <= 0) continue;
                    foreach (loja_rolos(true) as $f) {
                        if ($falta <= 0) break;
                        if ($f['material'] !== ($u['material'] ?? '') || loja_cor_nome((string)$f['color']) !== ($u['cor'] ?? '')) continue;
                        $tira = min($falta, mm_filament_left($f));
                        if ($tira <= 0) continue;
                        db()->prepare('UPDATE filaments SET weight_used_g = weight_used_g + :g WHERE id = :id')->execute([':g' => $tira, ':id' => $f['id']]);
                        db()->prepare('INSERT INTO filament_moves (filament_id, grams, reason) VALUES (:id, :g, :r)')->execute([':id' => $f['id'], ':g' => $tira, ':r' => mb_substr('Pedido ' . $p['code'], 0, 40)]);
                        $falta = round($falta - $tira, 1);
                    }
                    if ($falta > 0) throw new LojaErro("Faltam {$falta} g de {$u['cor']} em {$u['material']} no estoque. Cadastre o rolo ou corrija o peso.");
                }
                db()->prepare('UPDATE loja_pedidos SET baixa_em = NOW() WHERE order_id = :id')->execute([':id' => $p['order_id']]);
                db()->prepare('UPDATE orders SET filamento_em = NOW() WHERE id = :id')->execute([':id' => $p['order_id']]);
                db()->commit();
            } catch (Throwable $e) { db()->rollBack(); throw $e; }
            mm_json(la_painel());

        case 'anonimizar':
            // Mantém valores e datas para o caixa; apaga nomes, contatos e arquivos.
            $ids = isset($in['id']) ? [(int)$in['id']] : array_column(db()->query("SELECT o.id FROM loja_pedidos l JOIN orders o ON o.id = l.order_id WHERE l.anonimo_em IS NULL AND o.status IN ('entregue','cancelado') AND l.criado_em < NOW() - INTERVAL 90 DAY")->fetchAll(), 'id');
            foreach ($ids as $id) {
                $p = la_pedido((int)$id);
                if ($p['token'] === null) throw new LojaErro('Este pedido foi anotado à mão. Edite ou exclua o pedido.');
                if (!in_array($p['status'], ['entregue', 'cancelado'], true)) throw new LojaErro('Só dá para apagar dados de pedidos entregues ou cancelados.');
                $limpar = function (array $x): array { if (isset($x['cfg'])) { $x['cfg']['nome'] = 'apagado'; unset($x['cfg']['turma'], $x['cfg']['nfcTelefone'], $x['cfg']['nfcContatos']); } return $x; };
                $it = array_map(function ($i) use ($limpar) { if (isset($i['pecas'])) $i['pecas'] = array_map($limpar, $i['pecas']); return $limpar($i); }, json_decode((string)$p['itens'], true) ?: []);
                loja_apagar_arquivos((int)$id);
                db()->prepare("UPDATE orders SET customer = 'Cliente apagado', phone = '', notes = '' WHERE id = :id")->execute([':id' => $id]);
                db()->prepare("UPDATE loja_pedidos SET itens = :i, email = '', endereco = '', ip_hash = '', anonimo_em = NOW() WHERE order_id = :id")->execute([':i' => json_encode($it, JSON_UNESCAPED_UNICODE), ':id' => $id]);
            }
            mm_json(la_painel() + ['aviso' => count($ids) . ' pedido(s) sem dados pessoais agora.']);

        case 'parceiro':
            $cod = preg_replace('/[^a-z0-9_-]/', '', str_replace(' ', '', mm_lower((string)($in['codigo'] ?? '')))) ?? '';
            $nome = mb_substr(trim((string)($in['nome'] ?? '')), 0, 120);
            if (strlen($cod) < 3 || $nome === '') throw new LojaErro('Preencha o nome e um código com 3 letras ou mais.');
            $pct = ($in['pct'] ?? '') === '' || $in['pct'] === null ? null : (float)$in['pct'];
            if ($pct !== null && ($pct < 0 || $pct > 50)) throw new LojaErro('A comissão deve ficar entre 0 e 50%.');
            $d = [':c' => $cod, ':n' => $nome, ':k' => mb_substr(trim((string)($in['contato'] ?? '')), 0, 160), ':p' => $pct, ':r' => empty($in['retirada']) ? 0 : 1, ':a' => empty($in['ativo']) ? 0 : 1];
            $dup = db()->prepare('SELECT id FROM loja_parceiros WHERE codigo = :c AND id <> :id');
            $dup->execute([':c' => $cod, ':id' => (int)($in['id'] ?? 0)]);
            if ($dup->fetch()) throw new LojaErro('Já existe uma papelaria com esse código.');
            if (!empty($in['id'])) db()->prepare('UPDATE loja_parceiros SET codigo=:c, nome=:n, contato=:k, comissao_pct=:p, retirada=:r, ativo=:a WHERE id=:id')->execute($d + [':id' => (int)$in['id']]);
            else db()->prepare('INSERT INTO loja_parceiros (codigo, nome, contato, comissao_pct, retirada, ativo, chave) VALUES (:c,:n,:k,:p,:r,:a,:h)')->execute($d + [':h' => bin2hex(random_bytes(20))]);
            mm_json(la_painel());

        case 'parceiro_chave':
            db()->prepare('UPDATE loja_parceiros SET chave = :h WHERE id = :id')->execute([':h' => bin2hex(random_bytes(20)), ':id' => (int)($in['id'] ?? 0)]);
            mm_json(la_painel());

        case 'comissao_paga':
            $st = db()->prepare("UPDATE loja_pedidos l JOIN orders o ON o.id = l.order_id SET l.comissao_paga_em = NOW() WHERE l.parceiro_id = :p AND l.comissao_paga_em IS NULL AND o.paid = 1 AND o.teste = 0 AND o.status = 'entregue'");
            $st->execute([':p' => (int)($in['id'] ?? 0)]);
            mm_json(la_painel() + ['aviso' => $st->rowCount() . ' comissão(ões) marcada(s) como paga(s).']);

        case 'cupom':
            $cod = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)($in['codigo'] ?? '')) ?? '');
            $v = (float)($in['valor'] ?? 0); $tipo = ($in['tipo'] ?? '') === 'reais' ? 'reais' : 'pct';
            if (strlen($cod) < 3 || strlen($cod) > 30 || $v <= 0 || ($tipo === 'pct' && $v > 90)) throw new LojaErro('Confira o código e o valor do cupom.');
            $val = (string)($in['validade'] ?? '');
            db()->prepare('INSERT INTO loja_cupons (codigo, tipo, valor, validade, limite, ativo) VALUES (:c,:t,:v,:d,:l,:a) ON DUPLICATE KEY UPDATE tipo=VALUES(tipo), valor=VALUES(valor), validade=VALUES(validade), limite=VALUES(limite), ativo=VALUES(ativo)')
                ->execute([':c' => $cod, ':t' => $tipo, ':v' => $v, ':d' => preg_match('/^\d{4}-\d\d-\d\d$/', $val) ? $val : null, ':l' => max(0, (int)($in['limite'] ?? 0)), ':a' => ($in['ativo'] ?? true) ? 1 : 0]);
            mm_json(la_painel());

        case 'ajustes':
            la_ajustes_salvar((array)($in['ajustes'] ?? []));
            mm_json(la_painel());

        case 'testar_aviso':
            $para = trim((string)loja_ajustes()['emailAviso']);
            if ($para === '') throw new LojaErro('Escreva e salve o e-mail de aviso primeiro.');
            $ok = @mail($para, '=?UTF-8?B?' . base64_encode('Teste de aviso da loja') . '?=', "Se você recebeu esta mensagem, os avisos de pedido pago estão funcionando.\n", "From: {$para}\r\nContent-Type: text/plain; charset=utf-8\r\n");
            if (!$ok) throw new LojaErro('A hospedagem recusou o envio. Confira se o e-mail existe no seu domínio.');
            mm_json(la_painel() + ['aviso' => 'Teste entregue à hospedagem. Confira a caixa de entrada e o spam.']);
    }
    mm_fail('Ação desconhecida.', 404);
} catch (LojaErro $e) {
    mm_fail($e->getMessage(), 422);
} catch (Throwable $e) {
    error_log('[loja_admin] ' . $e->getMessage() . ' em ' . $e->getFile() . ':' . $e->getLine());
    mm_fail('Erro no servidor. Detalhe: ' . $e->getMessage(), 500);
}
