# Atualização Maker Mineiro — configurações avançadas de produto

O pacote `Maker-Mineiro-atualizacao.zip` reúne as mudanças recentes. Envie o conteúdo extraído mantendo a estrutura de pastas.

## Novidades

- Produtos com modelos selecionáveis e foto por modelo.
- Produtos com combinação fixa de filamentos ou combinações prontas escolhidas pelo cliente; cada combinação pode usar vários rolos.
- Receita por modelo, tamanho e combinação, com gramas de cada filamento, horas de impressão e minutos de acabamento.
- Cálculo automático do preço usando o custo/kg dos rolos e os parâmetros de energia, desgaste, falhas, acabamento, embalagem normal e multiplicador da calculadora.
- Embalagem de presente opcional, com adicional configurado por produto.
- Escolhas e preços seguem no carrinho e no orçamento via WhatsApp.
- Envio de imagem de produto e de modelo pelo painel. No celular, o seletor pode abrir câmera traseira ou galeria. Aceita JPG, PNG e WebP de até 8 MB.
- A tela de login do painel não exibe mais a indicação de onde a senha está configurada.
- Migração automática do banco para schema 7, sem apagar produtos, pedidos ou movimentos.

## Envio para a Hostinger

1. Faça um backup dos arquivos e do banco.
2. Extraia o ZIP no computador.
3. Envie os arquivos e pastas para a raiz do site, substituindo os arquivos do pacote.
4. **Preserve o `api/config.php` existente no servidor** — ele guarda as credenciais reais e não está no pacote.
5. Abra o painel e o site; pressione **Ctrl + Shift + R**.
6. Confira que os filamentos aparecem no painel. Edite um produto e ative **Configurar modelos, combinações e preço automático**.

## Como configurar um produto avançado

1. Cadastre os rolos de filamento em **Estoque de filamento**.
2. No produto, adicione modelo(s), selecione os tamanhos e adicione combinação(ões). Para combinação fixa, deixe o modo fixo e configure uma combinação; para permitir escolha no site, selecione o modo de combinações prontas.
3. Marque um ou mais rolos por combinação.
4. Preencha, para cada modelo/tamanho/combinação, os gramas por rolo, horas do fatiador e minutos de acabamento.
5. Se oferecer embalagem de presente, marque a opção e informe o adicional daquele produto. A embalagem normal fica incluída.
6. Salve e confira o preço inicial e o seletor no site.

Combinações com um ou mais rolos sem saldo não são exibidas no catálogo público até haver saldo disponível. O envio de fotos requer painel conectado ao servidor. Não publique `api/config.php`, senhas nem backups SQL no GitHub.
