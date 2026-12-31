# Loja de personalizados

Guia para instalar, usar e manter a loja com geradores 3D (`/volta-as-aulas`) e o painel dela (`/admin/loja.html`).

## Instalar no site atual

1. **Faça backup**: no painel da oficina, "Baixar backup"; no hPanel, exporte o banco e copie `public_html`.
2. Envie estes itens para `public_html`, por cima dos atuais: `index.html`, `css/`, `admin/`, `api/`, `js/`, `geradores/`, `loja/`, `volta-as-aulas/` e `c/`. **Não apague `api/config.php`**: ele não vem no pacote, e é ele que guarda suas senhas. Envie também os arquivos `.htaccess`, que o gerenciador pode esconder.
3. Abra `/volta-as-aulas/` uma vez. As tabelas novas são criadas sozinhas; as antigas não mudam.
4. Confira a proteção: `/api/privado/pedidos/` precisa responder "Forbidden" (403).
5. Entre em `/admin/` e abra **Loja de personalizados**. Preencha os Ajustes: chave Pix, e-mail de aviso, entrega, prazo e medidas da etiqueta NFC.
6. Em **Preços e kits**, revise as premissas. Os valores iniciais são sugestões.
7. Faça um pedido de teste até baixar o ZIP, e depois exclua-o em Pedidos, no painel da oficina.

Requisitos: PHP 8.1 ou superior com `curl` e `mbstring`, MySQL e HTTPS. Não precisa de Node no servidor.

**Atualizações**: se a Hostinger estiver ligada a este repositório, aceitar (merge) um pull request já atualiza o site. Sem essa ligação, repita o passo 2 com o pacote novo.

## Cores e estoque

As cores vêm do **Estoque de filamento** do painel da oficina. Enquanto não há nenhum rolo de PLA ou PETG cadastrado, a loja usa a lista inicial de `api/loja_padrao.json`. **Depois do primeiro rolo, só aparecem as cores com saldo**: cadastre todos os rolos no mesmo dia. O custo por quilo usado no preço é o maior entre os rolos com saldo daquele material.

**Cor na tela**: vale a cor escolhida no rolo. Sem ela, a loja usa as cores citadas no nome ("Vermelho velvet", "Azul e vermelho matte"). Se a tela não parecer com o filamento, edite o rolo e escolha a cor exata. Em Ajustes, "sem cor definida" marca os nomes que a loja não reconheceu.

Os identificadores de lancheira e garrafinha são vendidos só em PETG. PETG suporta mais calor que PLA, mas também deforma, por exemplo dentro de um carro ao sol. Nada aqui foi avaliado para contato com alimentos.

## Vitrine e campanhas

Na aba **Vitrine** do painel da loja:

- **À venda agora**: desmarque o que não dá para produzir no momento. Um kit sai da loja se uma peça dele estiver desmarcada.
- **Outros produtos**: os do painel da oficina entram no mesmo carrinho. O preço é o do cadastro. Os que só têm "a partir de", sem tamanhos, e os que você desmarcar ficam para orçamento pelo WhatsApp. O estoque de peças prontas baixa sozinho quando o pagamento é confirmado.
- **Produtos com argola**: o valor, definido em **Ajustes** do painel da oficina, é somado a cada chaveiro. Vale para as peças com argola da loja, para produtos com "chaveiro" no nome e para os que você marcar. No cadastro do produto dá para usar outro valor ou tirar a argola.
- **Campanhas**: as ligadas, dentro das datas, aparecem em destaque na página principal. `/volta-as-aulas/` continua no ar mesmo com a campanha desligada, por causa dos QR Codes das papelarias.

A comissão da papelaria vale só para personalizados e kits.

## Preço automático e embalagens

No cadastro do produto (painel da oficina), o preço **Automático** pede os dados do fatiador para cada tamanho: gramas de cada filamento, com a purga, tempo e quantas peças saem na mesa. O formulário mostra a conta e o preço que vai para o site. Produtos já cadastrados continuam com preço manual até você mudar.

Conta por peça: (filamento + energia + desgaste) + falhas + acabamento + outros materiais + embalagem comum. O resultado é multiplicado pelo **Multiplicador** de Ajustes, sobe para o próximo múltiplo de R$ 0,50 e só então recebe a argola. Se um rolo acaba, o preço passa a usar outro do mesmo material e cor; sem outro, o produto fica sem preço no site até você escolher.

Em **Ajustes > Embalagens de entrega**, cadastre nome, tamanho e valor. A **comum** entra no custo. A **de presente** aparece para o cliente escolher e soma o valor cheio, por unidade, sem desconto de kit nem comissão. O tamanho usado por produto fica no cadastro dele; o dos personalizados e kits, em **Preços e kits** do painel da loja.

**Uma cor por peça**: escolha "Cliente escolhe a cor". Gramas e tempo são pedidos uma vez por tamanho e valem para todas as cores. O preço só muda de uma cor para outra se o quilo dos rolos tiver custado valores diferentes.

**Tamanhos**: marque Pequeno, Médio ou Grande, ou crie outros em "+ Outro tamanho". A medida de cada um aparece para o cliente.

## Peças prontas e peças teste

**Estoque de produtos**: em peças com cores, tamanhos ou modelos, toque em "Ajustar" e marque o que você tem pronto, com a quantidade. Peças contadas antes da 1.8.0 aparecem como "Sem cor definida": passe a quantidade para a cor certa e desmarque essa linha. Quando um pedido do site é pago, a peça pronta daquela cor e tamanho sai do estoque, e o pedido mostra o que já está pronto e o que falta imprimir. Cancelar, desfazer o pagamento ou excluir devolve a peça, menos em pedidos entregues. Peças "Sem cor definida" não saem sozinhas em produtos com cores. Pedidos anotados à mão não mexem no estoque: ajuste você.

**Peça teste**: em Pedidos, "Registrar peça teste" baixa o filamento e guarda o registro, sem valor e fora da receita. Serve para testes, amostras, uso próprio e impressões que falharam, do catálogo ou não. Excluir o registro não devolve o filamento ao rolo.

**Pedido de teste**: qualquer pedido, do site ou anotado à mão, tem o botão "Marcar como teste". Ele sai da receita, do "a receber", da comissão e do limite de uso do cupom, e vai para a produção sem pagamento. Peças que ele tinha tirado do estoque de prontas voltam, se ainda não foi entregue. O filamento sai em "Dar baixa no filamento", dentro do pedido. "Não é teste" desfaz a marca, mas não devolve filamento.

## Preço do produto

- **Multicor, impressa de uma vez**: uma impressão, com um tempo e os gramas de cada cor.
- **Montada com partes**: "+ Parte impressa em separado". Cada parte tem gramas, tempo e para quantas peças prontas a impressão dá. O custo soma as partes. No banco, a receita guarda `parts` e também a soma por peça em `grams` e `hours`, que é o que o preço e a baixa usam.
- **Manual**: o preço digitado vale. Com "Cadastrar o material gasto" marcado, os gramas aparecem preenchidos em "Dar baixa no filamento", dentro do pedido (`precoManual` na configuração do produto).

## Peça sob medida

`/loja/#sob-medida` monta a mensagem e abre o WhatsApp dos Ajustes. O cliente anexa o arquivo ou as fotos na conversa: o site não recebe arquivos. Para tirar do site, desmarque em **Vitrine > À venda agora**.

## Entrega

Em **Ajustes** do painel da loja. A retirada na oficina é sempre grátis.

- **Pouso Alegre**: grátis nos bairros cadastrados; nos outros, a combinar.
- **Outras cidades**: valor por região, descoberta pelo CEP. Região em branco usa o valor geral; sem ele, fica a combinar. O valor vale por pedido e não considera o peso.

**A combinar**: o pedido entra sem Pix nem Mercado Pago. Em Pedidos, escreva o frete em "Definir frete" (0 para grátis) e toque em "Mandar o total no WhatsApp". O pagamento aparece na página do pedido do cliente. Cotação automática dos Correios ou de transportadora ainda não existe: depende de conta e chave em um serviço de frete.

## Dia a dia

1. Todos os pedidos ficam em **Pedidos**: os do site e os que você anotar à mão. O nome do arquivo de impressão, preenchido no cadastro do produto, aparece no pedido e nunca para o cliente.
2. **Pagamento**: com Mercado Pago ligado, a confirmação é automática. No Pix com a sua chave, confira o extrato e toque em "Confirmar pagamento".
3. **Arquivos**: com o painel da loja aberto, os arquivos dos pedidos pagos são gerados sozinhos, no seu navegador. Antes do pagamento, "Gerar arquivos" no pedido faz o mesmo ZIP para conversar com o cliente: o pedido continua aguardando pagamento, fora da produção e sem mexer no estoque, e os arquivos saem de novo quando ele for pago. Se ele estiver fechado, são gerados quando você abrir. Saem dois e-mails de aviso: quando o pedido chega e quando ele é pago.
4. Baixe o ZIP: `ficha.html` (imprima), `pedido.json` e uma pasta por peça com 3MF, STL e imagem.
5. No fatiador, abra o **3MF** e associe os filamentos na ordem da ficha. O STL é a peça inteira em uma cor só.
6. **NFC**: crie a pausa na altura da ficha, coloque a etiqueta na cavidade e continue. Depois grave o endereço que está na ficha. No Chrome do Android, o pedido mostra o botão "Gravar etiqueta"; nos outros celulares, leia o QR Code da ficha e use um aplicativo de NFC. Teste em um iPhone e em um Android.
   Um telefone sem nome abre a ligação direto, sem internet. Com nome ou dois telefones, a etiqueta abre a página `/c/`, com os botões de ligar e WhatsApp: os contatos ficam no endereço, não no servidor. **Não apague a pasta `c/`**, porque as etiquetas já vendidas dependem dela. Etiquetas NTAG213 (144 bytes) bastam.
7. Mude a situação e dê baixa no filamento com os pesos do fatiador.

"Imprimir juntas" reúne peças com as mesmas cores, para diminuir trocas e purga.

## Papelarias

Cadastre o nome e o código. O painel cria o link, o QR Code, um cartaz A5 e o link do relatório. A indicação fica guardada por 30 dias no aparelho do cliente, e um código digitado na compra vale mais que o do link. A comissão incide sobre as peças, já com descontos e sem frete; fica "a pagar" quando o pedido é entregue. O relatório não mostra nomes nem contatos.

## Mercado Pago

1. No painel de desenvolvedor do Mercado Pago, crie uma aplicação para pagamentos online.
2. Em `api/config.php`, acrescente:

```php
const SITE_URL = 'https://makermineiro.com.br';
const MP_ACCESS_TOKEN = 'seu access token';
const MP_WEBHOOK_SECRET = 'assinatura secreta do webhook';
```

3. Cadastre o webhook do tópico **Order** com o endereço mostrado em Ajustes.
4. Teste primeiro com as credenciais de teste. Esta integração foi verificada com um servidor simulado, **ainda não com uma conta real**.

Cada pedido usa uma cobrança só: tocar de novo em pagar reabre a mesma, enquanto ela estiver válida.

O pedido só é liberado depois que o servidor consulta o Mercado Pago e confere valor e número. Nunca coloque essas chaves no GitHub.

## Dados pessoais

- A loja pede só o primeiro nome da criança e os contatos do responsável.
- "Apagar dados pessoais" (por pedido) e "Apagar dados antigos" (90 dias) removem nomes, contatos e arquivos, e mantêm valores e datas.
- Os arquivos ficam em `api/privado/pedidos`, com nome aleatório, e só saem com login. Backups baixados do painel também têm dados pessoais.
- A prévia 3D é montada no aparelho do cliente. Não há botão de baixar, mas quem entende de programação consegue ler a malha da própria prévia.

## Como está organizado

| Pasta | O que tem |
|---|---|
| `geradores/motor` | geometria, texto, desenhos, STL, 3MF, ZIP e visualização |
| `geradores/produtos` | um arquivo por família de produtos |
| `volta-as-aulas` | vitrine, personalizador, kits, carrinho e relatório da papelaria |
| `api/loja*.php` | regras, loja pública e painel |
| `admin/loja.*`, `admin/producao.js` | painel e geração dos arquivos |
| `ferramentas-loja` | testes e utilitários; não precisa ir para o servidor |

A tela e o arquivo usam a mesma malha. O preço é calculado sempre no servidor, a partir do peso geométrico enviado pelo navegador e conferido dentro dos limites de cada produto.

**Novo produto**: crie o arquivo em `geradores/produtos`, seguindo `papelaria.js`; inclua-o em `indice.js`; acrescente preço e minutos em `api/loja_padrao.json`; rode, em `ferramentas-loja`, `node referencias.mjs`, `node fotos.mjs` e `npm test`.
**Novo desenho**: acrescente em `geradores/motor/desenhos.js` e rode `node miniaturas.mjs` e `npm test`.
Em mudanças de JS ou CSS, troque o número `?v=` nos arquivos HTML.

Testes: `npm test` confere a geometria; `LOJA_URL=... LOJA_SENHA=... node testar-api.mjs` confere preços, pedidos e comissões em um **servidor de teste**, porque cria pedidos.

## O que ainda depende de teste real

- Impressão na Kobra X: tempo, peso, purga, encaixe da garrafinha e do lápis, resistência das alças.
- Abertura do 3MF por cores no Anycubic Slicer Next. Foi verificado com PrusaSlicer e com a biblioteca oficial lib3mf.
- Cavidade NFC com a etiqueta comprada, e o botão "Gravar etiqueta" em um Android.
- Mercado Pago com conta real e envio de e-mail pela hospedagem.
- Peças pequenas podem se soltar: o uso por crianças menores de 3 anos não é indicado, e as exigências de segurança aplicáveis precisam ser confirmadas antes de vender em escala.
