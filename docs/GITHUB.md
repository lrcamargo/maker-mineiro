# Maker Mineiro no GitHub

## O que colocar no repositório

Use este projeto como repositório **privado** enquanto ele contiver informações internas. Inclua o código do site, `README.md`, `HOSPEDAGEM.md`, `ATUALIZAR-SERVIDOR.md`, `GITHUB.md`, imagens e os modelos de configuração.

**Nunca publique** `api/config.php`, senhas, chaves, backups `.sql` ou dados reais de clientes. O `.gitignore` já exclui `api/config.php` e arquivos SQL; confira a aba **Changes** antes de cada envio. O arquivo de exemplo é `api/config.sample.php` e contém valores fictícios.

> Se uma senha real já foi enviada ao GitHub, mesmo que o repositório seja privado, troque-a no hPanel e no `config.php` do servidor. Apagar o arquivo em um commit posterior não remove a cópia do histórico.

## Criar o repositório

1. Entre no GitHub e clique em **New repository**.
2. Nome sugerido: `maker-mineiro-site`.
3. Escolha **Private**. Não marque para criar README, `.gitignore` ou licença se já vai enviar esta pasta, para evitar conflito.
4. Envie os arquivos da pasta do projeto, ou use GitHub Desktop: **Add an Existing Repository** → selecione a pasta → **Publish repository**.
5. Faça um primeiro commit com uma mensagem clara, por exemplo: `Atualiza identidade visual e estoque de produtos`.

## Versionamento de releases

- A versão do site fica em `version.json`; o painel lê esse arquivo e mostra a versão instalada.
- A versão do banco é separada e controlada por `MM_SCHEMA_VERSION` em `api/db.php`.
- A cada pacote publicado, atualize `version.json` e registre as mudanças em `CHANGELOG.md`.
- No GitHub, crie uma tag correspondente, por exemplo `v1.4.1`, apontando para o commit da release. A tag identifica aquele conjunto exato de arquivos.
- Use SemVer: `MAJOR.MINOR.PATCH` — novos recursos aumentam MINOR; correções isoladas aumentam PATCH; mudanças incompatíveis aumentam MAJOR.

## Fluxo simples de atualização

- Faça mudanças pequenas e teste antes de enviar.
- Confira a aba **Changes**; não inclua `api/config.php`, exports de banco, senhas ou dados de clientes.
- Escreva uma mensagem de commit que diga o que mudou: `Corrige exibição dos rolos de filamento`.
- Use **Push origin** para salvar no GitHub.
- GitHub é cópia e histórico de código, não substitui backup do banco de dados e não publica PHP/MySQL por si só.

## Issues (tarefas e problemas)

Use **Issues → New issue** para anotar problemas ou melhorias. Não coloque senha, dados pessoais de clientes, endereço privado, prints com dados sensíveis nem credenciais. Para um defeito, informe: o que esperava, o que aconteceu, passos para reproduzir e navegador/dispositivo. Para uma ideia, explique o benefício e como você imagina o funcionamento.

Os modelos em `.github/ISSUE_TEMPLATE/` ajudam a preencher esses detalhes. Issues são para organizar o trabalho; não alteram o site automaticamente.

## Publicação

Para a versão atual com painel PHP e banco MySQL, continue usando uma hospedagem compatível como a Hostinger. GitHub Pages, Netlify e Vercel para site estático não executam diretamente esta API PHP nem conectam ao MySQL da Hostinger.

Para atualizar a Hostinger, envie os arquivos do pacote de atualização por FTP/Gerenciador de Arquivos, preservando o `api/config.php` já configurado no servidor. Consulte `ATUALIZAR-SERVIDOR.md`.
