# Histórico de versões

## 1.12.0 — 31/12/2026
- "Gerar arquivos" aparece assim que o pedido chega, antes do pagamento. Não muda a situação, a produção nem o estoque. A ficha avisa que o pedido ainda não foi pago, e os arquivos são gerados de novo na confirmação.
- Identificador de mochila em nuvem: a passagem ficava a até 0,3 mm da beirada, com risco de quebrar. Um gomo novo no alto deixa mais de 5 mm em volta. O teste das peças agora mede o material em volta dos furos.

## 1.11.1 — 31/12/2026
- "A receber" do painel tem "Ver a conta": cada pedido em aberto, com itens, frete, desconto e total.
- Pedidos: a linha "Conta" mostra como o total foi formado, com os preços gravados na compra.

## 1.11.0 — 31/12/2026
- Peça montada: cada parte impressa em separado tem o próprio tempo e os próprios gramas, no cadastro do produto e na calculadora. O custo é a soma das partes.
- Calculadora: vários filamentos na mesma impressão, acabamento começa em zero e arredondamento de R$ 0,50, como nos produtos. Mostra quanto o tempo, o acabamento e a embalagem pesam no preço.
- Preço manual pode ter o material cadastrado, só para a baixa do estoque. O preço digitado é o que vale.
- Baixa do filamento também nos pedidos de produtos do catálogo, com os gramas do cadastro preenchidos.
- "Tamanho único" no cadastro. Aviso visível ao salvar o produto, com o motivo quando não salva.
- Prazo do pedido: o ano digitado não é mais cortado (2027 virava 0027).
- Nova janela "Escolher e comprar", com quantidade e cores em bolinhas.

## 1.10.0 — 31/12/2026
- Pedido já feito, do site ou anotado à mão, pode ser marcado como teste: sai da receita, do "a receber" e da comissão, e vai para a produção sem pagamento. A marca pode ser desfeita.
- Baixa do filamento dentro do pedido de teste, com os gramas previstos do cadastro quando houver.

## 1.9.0 — 31/12/2026
- Venda pelo site baixa o estoque de peças prontas da cor e do tamanho comprados, quando o pagamento é confirmado. Cancelar, desfazer o pagamento ou excluir o pedido devolve.
- O pedido mostra quais peças já estão prontas e quantas faltam imprimir.

## 1.8.0 — 31/12/2026
- Estoque de produtos mostra a foto enviada, e conta as peças prontas por cor, tamanho e modelo.
- Produtos com uma cor por peça: gramas e tempo são informados uma vez só, para todas as cores.
- Cadastro com medida da peça e tamanhos com nome livre, além de Pequeno, Médio e Grande. A medida aparece no site.
- Catálogo: "A partir de" com o menor preço, só quando as opções têm preços diferentes. A janela do produto diz se a opção está pronta ou é feita sob encomenda.
- Peça teste: baixa o filamento e fica registrada em Pedidos, sem valor, sem pagamento e fora da receita. Vale para peças fora do catálogo.
- Peça sob medida: pedido de orçamento pelo WhatsApp, com arquivo do cliente ou com modelagem. Pode ser desligada na Vitrine.

## 1.7.2 — 31/12/2026
- Painel da loja não fica mais preso em "Abrindo…" depois de uma atualização: os arquivos de `admin/` deixam de ficar 7 dias guardados no navegador, e uma falha ao carregar aparece na tela.
- Cadastro do produto aceita gramas com qualquer número de casas (12,34 g) e mostra o motivo quando um campo impede de salvar.

## 1.7.1 — 30/12/2026
- Página principal: menu, contatos e formulário funcionam sem esperar o servidor, e o catálogo avisa quando não consegue abrir.
- Sem produtos de exemplo nem telefone de exemplo no site.
- Formulário de contato: abre o WhatsApp com a mensagem pronta e não apaga o que foi escrito.
- Letras maiores em todo o site, e janela do produto com teclado (Esc fecha).
- Busca sem acento, selo "Em estoque" conforme a quantidade, e só categorias com produto.
- Ajustes: o formulário dos dados da loja abre com o que está no banco. Antes, abria com valores padrão, e salvar os gravava por cima.
- Ajustes com nome, CPF ou CNPJ e endereço de quem vende, mostrados no rodapé do site e da loja.
- Textos de entrega e modelagem conforme a oficina trabalha hoje, mapa do site para o Google e foto ao compartilhar o link.

## 1.7.0 — 30/12/2026
- Produtos com preço automático pelos dados da impressão: vários filamentos, peças por mesa, outros materiais e uma receita por tamanho, com a conta na tela.
- Embalagens cadastráveis por tamanho, com as de presente à escolha do cliente.
- Argola com valor editável em Ajustes, e valor próprio ou sem argola em cada produto.
- Uma tela só para os pedidos do site e os anotados à mão.
- Campo interno com o nome do arquivo de impressão de cada produto.
- Entrega em Pouso Alegre, grátis nos bairros cadastrados, e envio para todo o Brasil com frete por região ou a combinar.
- Página do pedido com atalho para combinar a entrega pelo WhatsApp.

## 1.6.0 — 30/12/2026
- Corrige a palavra "false" que aparecia no resumo do pedido.
- Um carrinho só para o site: os produtos do painel da oficina também têm pedido e pagamento, em `/loja/`. Sem preço fechado, continuam por orçamento.
- Painel da loja, aba Vitrine: liga e desliga produtos e kits, escolhe os que levam argola e cuida das campanhas da página principal, com datas opcionais.
- Página principal: kits e personalizados junto dos outros produtos, e área de destaque para a campanha no ar.
- Argola somada ao preço dos chaveiros (R$ 1,00, ajustável).
- Identificador de lápis com duas garras flexíveis por dentro, em dois tamanhos (6,5 a 8,6 mm e 8,6 a 11,5 mm).
- Mochilinha com NFC começa desligada, até as etiquetas chegarem.
- E-mail de aviso também quando chega um pedido novo, ainda não pago.
- Mercado Pago: tocar de novo em pagar reabre a mesma cobrança, e o pagamento de uma cobrança anterior também confirma o pedido.
- O aparelho do cliente lembra dos pedidos por 60 dias, para voltar ao Pix depois de fechar a página.
- Os botões de comprar só liberam com o preço atualizado na tela.

## 1.5.2 — 29/12/2026
- Seis desenhos novos: óculos com raio (no lugar dos óculos sozinhos), avião, carro, planeta, tulipa e rosa.

## 1.5.1 — 29/12/2026
- Corrige as cores da loja: rolos sem cor exata usam as cores do nome, e filamentos de duas cores aparecem com as duas.
- Seis desenhos novos de magia: óculos redondos, raio, coruja, poção, livro de feitiços e varinha.
- NFC com nome e telefone de até dois responsáveis, em uma página própria (`/c/`).

## 1.5.0 — 29/12/2026
- Loja de personalizados em `/volta-as-aulas`: 9 geradores 3D, 16 desenhos, kits, carrinho, orçamento no servidor, Pix e Mercado Pago.
- Painel da loja em `/admin/loja.html`: fila de produção, arquivos STL e 3MF por pedido, papelarias e comissões, cupons, preços e ajustes.
- Página principal com a seção Volta às aulas e o botão "Personalizar e comprar".
- Instalação e uso em `LOJA.md`.

## 1.4.1 — 26/12/2026
- Painel para cadastrar, editar, ativar/desativar e excluir opiniões reais de clientes.
- Opiniões públicas desativadas por padrão; seção e links aparecem somente quando habilitados e há avaliações ativas.

- Calculadora e receitas com tempo em horas, minutos e segundos (sem converter para decimal).
- Tela do produto: tamanho vira cartão com preço por opção; cores mostram a cor real do rolo (coluna `color_hex`, schema 9).
- Campo “Arquivo para reimprimir” por modelo/tamanho, visível na lista de produtos e na baixa por teste.
- Novo modo “Cliente escolhe a cor”: preço automático também para produtos de uma cor, usando o custo de cada rolo.
- Calculadora Mercado Livre com comissão, taxa fixa por faixa, frete, impostos e margem desejada.
- Embalagem para presente passa a aparecer também nos produtos sem configuração avançada.

## 1.4.0 — 15/10/2026

- Mostra a versão do site/painel no login e no rodapé do admin via `version.json`.
- Migração do banco para schema 8, com histórico de baixa de filamento.
- Baixa de filamento por produto e quantidade de impressões; aceita receita salva ou consumo informado para aquela baixa.
- Corrige a validação do peso de rolo para aceitar 1000 g.
- Permite escolher embalagem para presente no pedido também em produtos sem configuração avançada.
- Mantém categorias de produto cadastráveis no painel.
- Produtos configurados usam receitas por modelo, tamanho e combinação de filamentos para preço automático pela calculadora.
