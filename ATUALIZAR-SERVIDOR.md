# Atualização Maker Mineiro — versão 1.4.0

O pacote `Maker-Mineiro-atualizacao.zip` reúne as mudanças recentes. Envie o conteúdo extraído mantendo a estrutura de pastas.

## O que esta versão inclui

- **Categorias de produtos:** crie, renomeie e remova categorias no botão Categorias da aba Produtos.
- **Filamentos de 1000 g:** corrigido o passo do campo de peso para aceitar 1000 corretamente.
- **Baixa por produto/teste:** em Estoque de filamento, selecione produto, modelo, tamanho, combinação e número de impressões. O painel usa a receita salva; se não houver, permite informar gramas por peça. O saldo não pode ficar negativo e os consumos ficam registrados no histórico.
- **Preço automático:** produtos com configuração avançada usam gramas por rolo, tempo do fatiador e minutos de acabamento, aplicando os custos e o multiplicador padrão da calculadora.
- **Embalagem:** pessoa pode marcar embalagem normal ou para presente nos produtos em que isso estiver habilitado; normal incluída, presente com adicional por produto.
- **Cores em estoque:** combinações são feitas com rolos cadastrados; só combinações com saldo aparecem no site.
- **Versão visível no admin:** `version.json` mostra a versão do site/painel; versão 1.4.0. Banco em schema 8.
- Login do admin sem a indicação de onde a senha é configurada.

## Envio para a Hostinger

1. Faça um backup dos arquivos e do banco.
2. Extraia o ZIP no computador.
3. Envie os arquivos e pastas para a raiz do site, substituindo os arquivos do pacote.
4. **Preserve o `api/config.php` existente no servidor** — ele guarda as credenciais reais e não está no pacote.
5. Abra o painel e o site; pressione **Ctrl + Shift + R**.
6. Confirme o painel mostrando **v1.4.0**. A migração do banco para schema 8 é automática.

## Preço automático e receitas

No formulário do produto, ative **Configurar modelos, combinações e preço automático**. Adicione modelos, tamanhos e combinação(ões) de rolos. Depois informe os gramas por rolo, horas do fatiador e minutos de acabamento para cada opção. A calculadora aplica custo de filamento pelo preço/kg atual, energia, desgaste, falhas, acabamento, embalagem normal e multiplicador.

Para uma combinação fixa, deixe o modo **Combinação fixa**. Para permitir que o cliente escolha uma opção fechada (como preto+dourado ou branco+vermelho), selecione **Cliente escolhe uma combinação pronta** e cadastre cada combinação. Embalagem de presente é configurada separadamente por produto.

## Segurança

Não envie nem substitua `api/config.php`. O pacote não contém esse arquivo. Nunca publique credenciais, dados de clientes ou backups SQL no GitHub.
