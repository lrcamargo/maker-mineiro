<?php
/**
 * ============================================================================
 *  MAKER MINEIRO — configuração do banco de dados
 * ============================================================================
 *
 *  >>> ESTE É O ÚNICO ARQUIVO QUE VOCÊ PRECISA EDITAR <<<
 *
 *  No hPanel da Hostinger:
 *    Sites → Gerenciar → Bancos de dados → Criar novo banco
 *  A Hostinger mostra algo assim:
 *    Banco:     u123456789_maker
 *    Usuário:   u123456789_maker
 *    Senha:     a_senha_que_voce_definiu
 *    Servidor:  localhost
 *
 *  Preencha os três campos abaixo com esses valores e pronto.
 *  (Este arquivo é PHP: ninguém consegue ler o conteúdo pelo navegador.)
 */

// ---------------------------------------------------------------------------
// 1) Conexão com o MySQL
// ---------------------------------------------------------------------------
const DB_HOST = 'localhost';
const DB_PORT = 3306;
const DB_NAME = 'u123456789_maker';   // <<< TROQUE pelo nome do seu banco
const DB_USER = 'u123456789_maker';   // <<< TROQUE pelo usuário do banco
const DB_PASS = 'coloque-a-senha-aqui';  // <<< TROQUE pela senha

// ---------------------------------------------------------------------------
// 2) Acesso ao painel
// ---------------------------------------------------------------------------
// Usuário e senha que você vai digitar em /admin/
const ADMIN_USER = 'admin';
const ADMIN_PASSWORD = 'troque-esta-senha';   // <<< TROQUE ANTES DE PUBLICAR

// Opcional, mais seguro: gere um hash e deixe aqui. Se preenchido, ele
// substitui a senha acima. Para gerar, rode no servidor:
//   php -r "echo password_hash('SUA_SENHA', PASSWORD_DEFAULT);"
const ADMIN_PASSWORD_HASH = '';

// ---------------------------------------------------------------------------
// 3) Ajustes gerais
// ---------------------------------------------------------------------------
// Fuso horário usado nas datas do painel
date_default_timezone_set('America/Sao_Paulo');

// Chave do instalador, só para uma instalação nova (veja tools/install.php).
// Use 8 caracteres ou mais. Vazia, o instalador fica bloqueado.
const INSTALL_KEY = '';

// Mostrar erros do PHP na tela? Deixe false em produção.
const DEBUG = false;

// Loja de personalizados (opcional, veja docs/LOJA.md). Tire as barras para ligar.
// const SITE_URL = 'https://makermineiro.com.br';
// const MP_ACCESS_TOKEN = '';     // Mercado Pago: access token
// const MP_WEBHOOK_SECRET = '';   // Mercado Pago: assinatura secreta do webhook
