# Atualização Maker Mineiro — versão 1.4.1

O pacote `Maker-Mineiro-atualizacao.zip` reúne as mudanças recentes. Envie o conteúdo extraído mantendo a estrutura de pastas.

## O que esta versão inclui

- **Tempo em horas, minutos e segundos:** a calculadora e as receitas dos produtos aceitam `h`, `min` e `seg` separados — não precisa converter para decimal.
- **Tela do produto mais clara:** o tamanho virou cartões com o preço de cada opção e as cores/combinações mostram o preço de cada escolha, atualizando conforme o modelo.
- **Ícones de cor com a cor real:** cada rolo pode guardar uma cor própria (seletor de cor no formulário do rolo). Sem escolher, a cor é deduzida pelo nome. A coluna `color_hex` entra na migração do banco (schema 9).
- **Arquivo para reimprimir:** campo por modelo/tamanho no cadastro avançado do produto. Aparece na lista de produtos e na baixa por teste.
- **Preço automático também para uma cor por peça:** novo modo “Cliente escolhe a cor”. Cada cor é um rolo do estoque e o preço usa o custo daquele rolo. Produtos antigos com cores marcadas já abrem nesse modo ao ativar a configuração avançada.
- **Calculadora Mercado Livre:** na aba Calculadora, calcula o preço sugerido com comissão (Clássico/Premium ou personalizada), taxa fixa por faixa (ou sem/valor informado), frete pago por você, impostos e margem líquida desejada; permite conferir um preço e abrir um pedido com canal Mercado Livre.
- **Embalagem para presente** agora aparece também nos produtos sem configuração avançada.
- **Categorias de produtos**, rolo de **1000 g**, **baixa por produto/teste** e histórico de filamento seguem como na 1.4.0.
- Versão do painel: **v1.4.1** (`version.json`). Banco em **schema 9**. A migração é automática.

## Envio para a Hostinger

1. Faça um backup dos arquivos e do banco.
2. Extraia o ZIP no computador.
3. Envie os arquivos e pastas para a raiz do site, substituindo os arquivos do pacote.
4. **Preserve o `api/config.php` existente no servidor** — ele guarda as credenciais reais e não está no pacote.
5. Abra o painel e o site; pressione **Ctrl + Shift + R**.
6. Confirme o painel mostrando **v1.4.1**. A migração do banco para schema 9 é automática.

## Como usar o preço automático

No formulário do produto, ative **Configurar modelos, combinações e preço automático**:

- **Combinação fixa** — o cliente não escolhe a cor.
- **Cliente escolhe uma combinação pronta** — cada opção pode ter vários rolos (ex.: preto + dourado).
- **Cliente escolhe a cor (uma por peça)** — cada opção é um rolo só; o preço de cada cor sai do custo daquele rolo.

Em seguida, para cada modelo/tamanho/opção, informe os gramas de cada rolo, o tempo do fatiador (h/min/seg) e o acabamento em minutos. No cabeçalho de cada modelo/tamanho fica o campo **Arquivo para reimprimir** (ex.: `suporte_v2.3mf`). O preço aplica custo de filamento pelo preço/kg atual, energia, desgaste, falhas, acabamento, embalagem normal e o multiplicador configurado.

## Segurança

Não envie nem substitua `api/config.php`. O pacote não contém esse arquivo. Nunca publique credenciais, dados de clientes ou backups SQL no GitHub.
