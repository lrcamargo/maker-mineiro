<?php
/**
 * MAKER MINEIRO — loja de personalizados (público, sem login)
 * catalogo · orcar · parceiro · pedido · acompanhar · pagar · mp_aviso · relatorio
 * Nunca devolve custos, margens, arquivos de produção nem dados de outros pedidos.
 */
declare(strict_types=1);
require_once __DIR__ . '/loja_nucleo.php';

$acao = (string)($_GET['action'] ?? '');
$post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$bruto = $post ? (string)file_get_contents('php://input', false, null, 0, 400001) : '';
if (strlen($bruto) > 400000) mm_fail('Pedido grande demais.', 413);
$in = $post ? (json_decode($bruto, true) ?: []) : [];
if (!is_array($in)) $in = [];
if (in_array($acao, ['orcar', 'parceiro', 'pedido', 'acompanhar', 'pagar', 'relatorio'], true) && !$post) mm_fail('Use POST.', 405);

try {
    loja_preparar();
    $a = loja_ajustes();
    switch ($acao) {
        case 'catalogo':
            $cores = array_map(fn($l) => array_map(fn($c) => ['nome' => $c['nome'], 'hex' => $c['hex']], $l), loja_cores($a));
            $cat = mm_catalogo_publico();
            $v = loja_vitrine($a);
            $v['kits'] = array_values(array_filter($v['kits'], fn($k) => loja_kit_ligado($a, $k)));
            $precos = fn(array $p): array => array_values(array_filter($p['productConfiguration']['enabled'] ? $p['productConfiguration']['prices'] : ($p['sizeOptions'] ? array_column($p['sizeOptions'], 'price') : [$p['price']]), fn($x) => $x > 0));
            $lista = array_map(fn($p) => ['id' => $p['id'], 'nome' => $p['name'], 'descricao' => $p['description'], 'imagem' => $p['image'], 'aPartir' => (float)min($precos($p) ?: [0]), 'variaPreco' => count(array_unique($precos($p))) > 1, 'soOrcamento' => $p['soOrcamento']], $cat);
            $perso = [];
            foreach (loja_refs() as $id => $r) if (!in_array($id, $a['desligados'], true) && array_filter($r['materiais'], fn($m) => loja_cores($a)[$m] ?? [])) $perso[] = ['id' => $id, 'nome' => $r['nome'], 'resumo' => $r['resumo'], 'aPartir' => $v['aPartir'][$id]];
            $argolas = array_keys(array_filter(loja_refs(), fn($r) => $r['argola']));
            mm_json(['ok' => true, 'personalizaveis' => $perso, 'catalogo' => $lista, 'campanhas' => loja_campanhas($a, $cat), 'comArgola' => $a['precos']['argolaPreco'] > 0 ? $argolas : [], 'materiais' => $cores, 'monte' => $a['monte'], 'desligados' => $a['desligados'], 'whatsapp' => preg_replace('/\D/', '', (string)(((array)mm_setting_get('config', []))['whatsapp'] ?? '')), 'entrega' => ['local' => !empty($a['entrega']['local']), 'bairrosGratis' => $a['entrega']['bairrosGratis'], 'nacional' => !empty($a['entrega']['nacional'])], 'prazo' => $a['prazo'], 'nfc' => $a['nfc']] + $v);

        case 'orcar':
            $o = loja_orcar(array_values((array)($in['itens'] ?? [])), trim((string)($in['cupom'] ?? '')), (string)($in['entrega'] ?? 'retirada'), is_string($in['cep'] ?? null) ? $in['cep'] : '', is_string($in['bairro'] ?? null) ? $in['bairro'] : '');
            unset($o['itens'], $o['baseComissao']);
            mm_json(['ok' => true] + $o);

        case 'parceiro':
            $p = loja_parceiro((string)($in['codigo'] ?? ''));
            if (!$p) throw new LojaErro('Código de papelaria não encontrado.');
            mm_json(['ok' => true, 'codigo' => $p['codigo'], 'nome' => $p['nome'], 'retirada' => (bool)$p['retirada']]);

        case 'pedido':
            mm_json(['ok' => true] + loja_criar_pedido($in));

        case 'acompanhar':
            $p = loja_por_token((string)($in['token'] ?? ''));
            if (!$p) throw new LojaErro('Confira o endereço da página.');
            if (!(int)$p['paid'] && $p['mp_id'] !== '' && loja_mp_token() !== '') {
                try { if (loja_mp_conferir($p['mp_id'])) $p = loja_por_token($p['token']); } catch (LojaErro $e) { /* mostra como pendente */ }
            }
            $itens = array_map(fn($i) => ['nome' => $i['nome'] . (!empty($i['opcoes']) ? ' (' . $i['opcoes'] . ')' : '') . (!empty($i['embalagem']) ? ', ' . $i['embalagem']['nome'] : ''), 'qtd' => $i['qtd'], 'total' => round($i['qtd'] * $i['unitario'], 2)], json_decode((string)$p['itens'], true) ?: []);
            mm_json(['ok' => true, 'pedido' => ['codigo' => $p['code'], 'situacao' => $p['status'], 'pago' => (bool)$p['paid'], 'teste' => (bool)$p['teste'], 'total' => (float)$p['total'], 'desconto' => (float)$p['discount'], 'frete' => (float)$p['shipping'], 'freteCombinar' => loja_frete_pendente($p), 'itens' => $itens,
                'mercadoPago' => loja_mp_token() !== '', 'pix' => (int)$p['paid'] || (int)$p['teste'] || loja_frete_pendente($p) ? null : loja_pix($a, (float)$p['total'], (string)$p['code']), 'pixNome' => $a['pix']['nome'], 'whatsapp' => preg_replace('/\D/', '', (string)(((array)mm_setting_get('config', []))['whatsapp'] ?? ''))]]);

        case 'pagar':
            $p = loja_por_token((string)($in['token'] ?? ''));
            if (!$p || (int)$p['paid'] || (int)$p['teste'] || $p['status'] === 'cancelado') throw new LojaErro('Este pedido não está esperando pagamento.');
            if (loja_frete_pendente($p)) throw new LojaErro('Falta a oficina definir o frete deste pedido.');
            if (loja_mp_token() === '') throw new LojaErro('O pagamento pelo Mercado Pago ainda não está ligado.');
            mm_json(['ok' => true, 'url' => loja_mp_criar($p)]);

        case 'mp_aviso':
            // O aviso só diz "confira este pedido"; quem decide é a consulta ao Mercado Pago.
            $id = (string)($in['data']['id'] ?? $_GET['data_id'] ?? '');
            $seg = defined('MP_WEBHOOK_SECRET') ? (string)constant('MP_WEBHOOK_SECRET') : '';
            if ($seg !== '') {
                parse_str(str_replace(',', '&', (string)($_SERVER['HTTP_X_SIGNATURE'] ?? '')), $s);
                $idAssinado = strtolower((string)($_GET['data_id'] ?? $id));
                $txt = "id:{$idAssinado};request-id:" . ($_SERVER['HTTP_X_REQUEST_ID'] ?? '') . ';ts:' . trim((string)($s['ts'] ?? '')) . ';';
                if (!hash_equals(hash_hmac('sha256', $txt, $seg), trim((string)($s['v1'] ?? '')))) mm_fail('Assinatura inválida.', 401);
            }
            if ($id !== '' && loja_mp_token() !== '') loja_mp_conferir($id);
            mm_json(['ok' => true]);

        case 'relatorio':
            $k = (string)($in['chave'] ?? '');
            $st = db()->prepare('SELECT * FROM loja_parceiros WHERE chave = :k');
            $st->execute([':k' => $k]);
            $p = preg_match('/^[a-f0-9]{40}$/', $k) ? $st->fetch() : null;
            if (!$p) throw new LojaErro('Relatório não encontrado. Peça um novo endereço à Maker Mineiro.');
            $st = db()->prepare('SELECT o.code, o.date, o.status, o.paid, o.total, o.shipping, l.comissao, l.comissao_paga_em FROM loja_pedidos l JOIN orders o ON o.id = l.order_id WHERE l.parceiro_id = :p AND o.teste = 0 ORDER BY o.id DESC LIMIT 500');
            $st->execute([':p' => $p['id']]);
            mm_json(['ok' => true, 'nome' => $p['nome'], 'codigo' => $p['codigo'], 'link' => loja_url('volta-as-aulas/?parceiro=' . $p['codigo']), 'pedidos' => array_map(fn($r) => ['codigo' => $r['code'], 'data' => $r['date'], 'situacao' => $r['status'], 'pago' => (bool)$r['paid'], 'valor' => round((float)$r['total'] - (float)$r['shipping'], 2), 'comissao' => (int)$r['paid'] && $r['status'] !== 'cancelado' ? (float)$r['comissao'] : 0, 'repassada' => (bool)$r['comissao_paga_em']], $st->fetchAll())]);
    }
    mm_fail('Ação desconhecida.', 404);
} catch (LojaErro $e) {
    mm_fail($e->getMessage(), 422);
} catch (Throwable $e) {
    error_log('[loja] ' . $e->getMessage() . ' em ' . $e->getFile() . ':' . $e->getLine());
    mm_fail('A loja teve um problema. Tente de novo em instantes.', 500);
}
