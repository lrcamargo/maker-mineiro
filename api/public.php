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

require_once __DIR__ . '/loja_nucleo.php';

// cache curto: 60 segundos deixa o site rápido sem segurar produto novo
header('Cache-Control: public, max-age=60');

try {
    if (!mm_is_installed()) {
        mm_json(['ok' => false, 'error' => 'Banco ainda não instalado. Rode /api/install.php.']);
    }

    $settings = mm_settings_all();
    $products = mm_catalogo_publico();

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
