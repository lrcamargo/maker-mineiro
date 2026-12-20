# Atualização do Maker Mineiro — identidade visual, cores e tamanhos

O pacote `Maker-Mineiro-atualizacao.zip` contém o site, painel, API, identidade visual e documentação atualizados. Extraia-o e envie os arquivos mantendo a estrutura de pastas.

## Importante: preserve as credenciais

- **Não envie nem substitua `api/config.php`.** O pacote deliberadamente não contém esse arquivo.
- Mantenha no servidor o `api/config.php` que já está configurado com o banco e a senha reais.
- O pacote inclui apenas `api/config.sample.php`, um modelo com dados fictícios.
- Nunca envie senhas ou backups do banco ao GitHub.

## O que esta atualização acrescenta

- Identidade visual Serra em Camadas e aplicações no site/painel.
- No cadastro/edição de produto, a opção **“Cliente pode escolher a cor da impressão”**.
- Seleção dos rolos/cor-material permitidos usando os filamentos cadastrados em Estoque de filamento.
- No site, seletor para o cliente; a cor escolhida aparece no carrinho e na mensagem de orçamento do WhatsApp.
- Opções de tamanho **Pequeno, Médio e Grande** marcadas individualmente por produto, cada uma com seu preço.
- Seletor de cores redesenhado com amostras visuais em botões, em vez do menu suspenso padrão.
- Envio de foto pelo formulário do produto; em celular, o seletor solicita câmera traseira ou galeria. Fotos aceitas: JPG, PNG e WebP, até 8 MB. O painel precisa estar publicado e conectado para salvar a imagem no servidor.
- O visitante escolhe o tamanho e vê o preço correspondente; o catálogo informa o menor preço como “A partir de”.
- Opções de cor públicas ficam disponíveis enquanto o rolo marcado tiver saldo.
- Migração automática do banco para a versão 6, sem apagar os produtos e movimentos existentes.

## Envio para a Hostinger

1. Faça um backup dos arquivos e do banco antes de atualizar.
2. Extraia o ZIP no computador.
3. Envie os arquivos/pastas extraídos para a raiz do site, aceitando substituir os arquivos do pacote.
4. **Preserve `api/config.php`** já existente no servidor.
5. Abra o site e `/admin/`; faça login e pressione **Ctrl + Shift + R**.
6. No painel, entre em **Estoque de filamento** e confira se os rolos aparecem. Edite um produto, marque a escolha de cor e assinale os filamentos que pode usar. Salve e teste o seletor no site.

## Notas sobre as opções de filamento

As opções usam os rolos cadastrados no estoque. Um rolo sem saldo não é oferecido ao cliente; marque o novo rolo cadastrado também nos produtos correspondentes. Se ainda não houver filamentos cadastrados, crie os rolos primeiro em Estoque de filamento.

Para orientação do repositório GitHub, consulte `GITHUB.md`. Para a hospedagem, consulte `HOSPEDAGEM.md`.
