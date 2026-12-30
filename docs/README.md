# 🖨️ Maker Mineiro — seu site de impressão 3D

Site completo, **sem WordPress**, sem banco de dados e sem mensalidade.
Feito para quem está começando: você cadastra os produtos aos poucos, conforme testa.

**Nome escolhido:** Maker Mineiro · **Materiais:** PLA e PETG · **Modelagem:** sim (a partir de foto, desenho ou descrição)

---

## 📁 O que tem aqui

```
site-3d/
├── index.html              ← a página do site (home, catálogo, contato...) — É ISSO QUE VOCÊ PUBLICA
├── css/styles.css          ← visual (cores, fontes, layout)
├── js/
│   ├── products.js         ← ⭐ SEU CATÁLOGO + nome da loja e contatos
│   └── app.js              ← a "inteligência" do site (filtros, carrinho, orçamento)
├── admin/
│   ├── index.html          ← painel: pedidos, gastos, calculadora, produtos
│   ├── admin.js
│   └── admin.css
├── api/                    ← PHP + MySQL (só no servidor)
│   ├── config.php          ← ⭐ banco e senha do painel
│   ├── config.sample.php   ← modelo para editar
│   ├── db.php · api.php · public.php
├── images/                 ← suas fotos de produtos + favicon.svg
├── marca.html              ← manual da marca (logo, cores, tipografia)
├── tools/
│   ├── build-single-file.py ← gera a versão de arquivo único (abaixo)
│   └── install.php         ← instalador, só para uma instalação nova
└── docs/                   ← este guia, HOSPEDAGEM.md, LOJA.md e outros
```

### Dois jeitos de abrir o site

Os dois arquivos únicos não ficam mais no projeto. Gere quando precisar, com os comandos abaixo, e não os envie ao servidor.

| Arquivo | Para que serve |
|---|---|
| **`index.html`** + pastas `css/`, `js/`, `images/` | O site de verdade. **Publique este.** Funciona quando hospedado ou aberto local com todas as pastas juntas. |
| **`site-completo.html`** | O **site** num único arquivo (CSS, JS e fotos em base64). Não depende de nada — abre em qualquer lugar, dá para mandar por WhatsApp/email ou testar em qualquer computador. |
| **`painel-completo.html`** | O **painel** num único arquivo (aba local, pen drive, envio rápido). Nele o navegador pode bloquear o salvamento — o painel avisa e passa a trabalhar em memória. Para o dia a dia, use sempre `/admin/` no site publicado. |

> ⚠️ Se você editar `products.js` ou `styles.css`, **rode de novo** para o arquivo único refletir as mudanças:
> ```bash
> python3 tools/build-single-file.py
> ```
> Para a versão única do painel:
> ```bash
> python3 tools/build-single-admin.py
> ```

---

## ✏️ 3 coisas para editar ANTES de publicar

Abra `js/products.js` e ajuste o bloco `STORE_CONFIG` (ou use o painel admin → "⚙ Config da loja").
Já está com o nome novo; falta o que é seu de verdade:

```js
const STORE_CONFIG = {
  name: 'Maker Mineiro',
  tagline: 'Do papel à peça: impressão 3D personalizada, protótipos e maquetes sob medida',
  whatsapp: '5511999999999',                              // ← 55 + DDD + número, SEM espaços/símbolos
  email: 'contato@makermineiro.com.br',                   // ← troque pelo seu email real
  instagram: '@makermineiro',                             // ← confirme se está livre e registre
  address: 'Pouso Alegre - MG, Brasil',
  currency: 'R$',
};
```

E revise no `index.html`:
1. **Depoimentos** (seção `#depoimentos`): estão como *exemplo*. Substitua por depoimentos **reais**
   de clientes (com autorização deles). Depoimento inventado queima a confiança de quem compra.
2. **Estatísticas** (faixa abaixo do topo): hoje mostram "24h de resposta", "100% personalizável",
   "prévia em 3D antes de imprimir" e "envio para todo o Brasil" — tudo defensável desde o primeiro dia.
3. **FAQ**: os prazos e formas de pagamento são sugestões. Ajuste para a sua realidade.

---

## 🏷️ Sobre o nome "Maker Mineiro"

- Checado: não encontrei empresa de impressão 3D usando esse nome (só aparece como termo genérico em blogs).
- **Confirme antes de investir:** se o `@makermineiro` está livre no Instagram e se o domínio
  `makermineiro.com.br` está disponível no [registro.br](https://registro.br) (~R$ 40/ano).
  Se o @ estiver ocupado, variações boas: `@makermineiro3d`, `@maker.mineiro`, `@makermg`.
- Dica de posicionamento: como o nome tem "Mineiro", use isso a seu favor — feiras, comércio local,
  grupos de MG. Seu diferencial é ser "de perto, feito à mão, por alguém daqui".

⚠️ **Importante:** nome de empresa/marca não se protege só por usar. Se o negócio crescer, dá para
registrar a marca no INPI (~R$ 355) e garantir o nome nacionalmente.

---

## 📦 Cadastrar produtos — 2 formas

### Forma A — Painel visual (mais fácil)
1. Abra `admin/` no navegador do site publicado e entre com a senha configurada para o painel.
2. Clique em **“+ Novo produto”**, preencha as informações e salve.
3. Em **Modelos, combinações e preço automático**, você pode registrar modelos, receitas de filamentos, tamanhos e embalagem para presente.

> Com o banco conectado, produtos e ajustes são salvos no MySQL e aparecem no site sem exportar `products.js`. O arquivo `products.js` é apenas catálogo de reserva para quando a API não está disponível.

### Forma B — Direto no arquivo
Abra `js/products.js` e copie/cole um bloco dentro de `PRODUCTS`:

```js
{
  id: 'p011',                        // qualquer id único
  name: 'Nome do produto',
  category: 'maker',                 // personalizado | generico | prototipo | maquete | maker
  type: 'stock',                     // custom (personalizado) | stock (estoque) | order (sob encomenda)
  price: 39.90,
  priceLabel: 'a partir de',         // ou '' se o preço for fixo
  description: 'Descrição curta e vendedora.',
  image: 'images/minha-foto.jpg',    // ou '' para placeholder
  specs: { Material: 'PLA', Prazo: '3-5 dias' },
  featured: false,
}
```

**Regra de ouro:** um produto por vez, testado e fotografado. Catálogo pequeno e bom vende mais que 50 peças duvidosas.

---

## 🧵 Materiais (PLA e PETG) — como falar disso com o cliente

O site já foi ajustado para citar **apenas PLA e PETG**. Use esta lógica nas conversas e nas descrições:

| | **PLA** | **PETG** |
|---|---|---|
| Melhor para | decoração, presentes, maquetes, chaveiros, topo de bolo | peças funcionais, suportes, uso diário, contato com calor/umidade |
| Acabamento | ótimo, muitas cores | bom, levemente brilhante |
| Resistência | boa, porém frágil a calor (>60°C) e sol | alta a impacto e intempérie |
| Evite | deixar no carro no sol | peças que precisam de detalhe finíssimo |

Sempre que puder, ofereça **as duas opções** no orçamento e explique o porquê — isso passa autoridade
e evita cliente frustrado voltando com peça derretida.

---

## 🎨 Serviço de modelagem (seu diferencial)

Você modela a partir de foto/desenho/descrição, então **venda isso como parte do produto**, não como favor:

1. Cliente manda foto, rabisco no papel ou só explica.
2. Você modela → envia **prévia em 3D** (print de tela ou render) para aprovação.
3. Só depois de aprovado, imprime.
4. Cobre a modelagem à parte (ou embuta no preço e diga que "o projeto está incluso").
   Referência de mercado para modelagem simples: a partir de R$ 50–150, dependendo da complexidade.

Esse fluxo já está descrito nas seções "Como funciona" e no FAQ do site.

---

## 🎨 Identidade visual (Serra em Camadas)

A marca adota a identidade oficial **Serra em Camadas**: uma homenagem às montanhas de Minas Gerais combinada com a técnica da impressão 3D (camada sobre camada de filamento). Slogan oficial: *"Ideias ganham forma."*

| Elemento | Arquivo | O que é |
|---|---|---|
| **Logotipo Horizontal** | `images/logo-horizontal.png` | Aplicado no cabeçalho do site e documentos formais. Fundo transparente. |
| **Logotipo Principal** | `images/logo-principal.png` | Símbolo terracota com tipografia Fraunces verde serra. |
| **Logotipo Vertical** | `images/logo-vertical.png` | Aplicado na tela de login do painel administrativo e etiquetas verticais. |
| **Logotipo Monocromático Claro** | `images/logo-monocromatico-claro.png` | Versão em branco quente aplicada no rodapé escuro. |
| **Selo "Feito em Minas"** | `images/selo-feito-em-minas.png` | Selo carimbado sobre a foto da bancada da oficina e na seção de diferenciais. |
| **Símbolo isolado** | `images/simbolo.png` | Serra em camadas terracota, usado no menu lateral do painel e rodapé. |
| **Favicon & Ícone de perfil** | `images/favicon.png`, `images/icone-perfil.png` | Ícone para navegador e redes sociais (WhatsApp/Instagram). |
| **Padrão de camadas** | `images/padrao-camadas.png` | Textura de montanhas contínuas para embalagens e fundos decorativos. |
| **Manual de marca** | `marca.html` | Manual visual completo com paleta HEX, fontes, regras e download dos arquivos. |
| **Cores oficiais** | `css/styles.css` (`:root`) | Terracota `#AA4F35`, Verde serra `#354839`, Papel creme `#F6F0E5`, Oliva `#79846A`, Ocre `#D9BB85`, Preto carvão `#272A25`. |
| **Tipografia oficial** | Google Fonts + fallback | Fraunces Bold para títulos e DM Sans para textos e tabelas. |

> **Para usar o selo fora do site** (etiqueta, caixa, perfil): abra `marca.html`, clique com o botão direito no selo e escolha "salvar imagem" — ou me peça um PNG/PDF em alta resolução para impressão.

## 🗄️ Banco de dados (PHP + MySQL na Hostinger)

O painel agora pode salvar **no banco de dados do servidor**, não mais só no navegador.

| Modo | Quando acontece | Onde ficam os dados |
|---|---|---|
| **Servidor** (produção) | site publicado com PHP | **MySQL da Hostinger** — acessa de qualquer aparelho |
| **Local** (reserva) | arquivo aberto direto, prévia, servidor fora do ar | navegador (`localStorage`) |

O painel mostra no topo qual está ativo: **“MySQL conectado”** (verde) ou **“Modo local”** (amarelo).

### Arquivos da API (`api/`)

| Arquivo | Função |
|---|---|
| `config.php` | **único que você edita**: banco, senha do painel |
| `db.php` | conexão e estrutura das tabelas |
| `api.php` | ações do painel (login, pedidos, gastos, produtos) |
| `public.php` | catálogo público que o site consome |
| `tools/install.php` | só para instalação nova: cria as tabelas e cadastra produtos de exemplo (veja `HOSPEDAGEM.md`) |

### Tabelas criadas

```
products   → catálogo (o site lê daqui)
orders     → pedidos + itens (JSON) + total
expenses   → gastos, com marcação de investimento
settings   → dados da loja e custos padrão da calculadora
```

### Segurança

- Senha do painel em `config.php` (nunca vai para o navegador)
- Sessão PHP com cookie `HttpOnly` + `SameSite`
- **Token CSRF** em toda gravação
- `password_hash()` / `password_verify()` disponíveis (basta preencher `ADMIN_PASSWORD_HASH`)
- Consultas com **prepared statements** (sem risco de SQL injection)
- `htmlspecialchars`/escape em tudo que volta para a tela

### Publicar

Passo a passo completo em **`HOSPEDAGEM.md`**.

---

## 🧾 Painel: pedidos, gastos e calculadora

O painel (`admin/`) agora é o "sistema" da oficina, com seis abas:

| Aba | Para que serve |
|---|---|
| **Painel** | Visão geral: receita recebida, despesas, resultado, lucro do mês, **quanto falta para pagar o investimento** e gráfico dos últimos 6 meses. |
| **Pedidos** | Registre o pedido que fechou no WhatsApp. Itens (com seletor do seu catálogo ou linha livre), quantidade, frete, desconto, status e pago/a receber. |
| **Gastos** | Todo dinheiro que sai: filamento, energia, embalagem, equipamento… Marque **investimento** só no que é compra grande e dura anos. Ao escolher **Filamento**, aparecem os campos de **cor, material e peso do rolo**. |
| **Estoque** | Rolos de filamento com saldo em gramas, cor, preço por quilo e botão **Dar baixa** conforme você imprime. |
| **Calculadora** | Custo real da peça + preço de venda sugerido. |
| **Produtos** | O catálogo que aparece no site. Cada produto tem um **interruptor Ativo/Inativo** — desativar não apaga nada, só tira do site até você reativar. |
| **Ajustes** | Dados da loja, custos padrão da calculadora e backup. |

### Como o balanço é calculado

```
Receita recebida   = pedidos marcados como PAGOS (cancelados ficam de fora)
Despesas           = gastos de custeio (filamento, energia, embalagem...)
Resultado          = Receita recebida − Despesas de custeio
Investimento       = gastos marcados como "investimento" (impressora, ferramentas)
Lucro final        = Resultado − Investimento
% do investimento  = Resultado ÷ Investimento   ← quanto você já recuperou
```

- **“A receber”** aparece separado: pedido fechado mas ainda não pago não entra na receita.
- **Mês atual** usa a data de cada pedido/gasto.
- Pedido **cancelado** não soma em nada.

> ⚠️ **Regra de ouro:** marque como *investimento* só o que é compra única (impressora, kit de ferramentas, secadora de filamento). Filamento, energia e embalagem são *custeio* — se você marcar tudo como investimento, o painel nunca mostra lucro.

### Ativar / desativar produto (sem excluir)

Na aba **Produtos**, cada linha tem um interruptor na coluna **Situação**:

| Ação | O que acontece |
|---|---|
| **Desativar** | O produto continua cadastrado (com foto, preço, ficha), mas **desaparece do site** na hora. A linha fica riscada no painel. |
| **Ativar** | Volta a aparecer no site. |

- O contador mostra `10 (9 ativos)` para você saber quantos estão fora do ar
- Filtro: **Todos · Só ativos · Só desativados**
- O formulário do produto também tem a caixa **“Ativo (aparece no site)”**
- **Nada é excluído** — o produto e todo o histórico continuam no banco
- Serve para: acabou o filamento daquela cor, peça em manutenção, item sazonal, ou algo que você não quer vender agora

> Em bancos antigos, a coluna `active` é criada sozinha na primeira visita ao painel ou ao site.

### Estoque de produtos prontos

Aba **Estoque de produtos**. É o que já está impresso e pode sair na hora —
diferente do filamento, que é a matéria-prima.

**Como ligar em um produto:** Produtos → Editar → marque
**Controlar estoque desta peça** → informe a quantidade e o mínimo.

| No painel | No site |
|---|---|
| +1 / −1 / Ajustar / Histórico | selo muda sozinho |
| aviso no topo quando acaba | `Em estoque` → `Últimas unidades` → `Sob encomenda` |

- **+1** registra produção · **−1** registra venda
- **Ajustar** permite entrada, saída ou definir a quantidade, com motivo
- Todo movimento fica no **Histórico** (data, motivo, saldo depois)
- A quantidade **não** muda ao editar o produto: só por movimento, para o
  histórico nunca mentir
- O painel mostra quantas peças existem e **quanto dinheiro está parado** nelas
- Produto sem estoque controlado continua no site como *sob encomenda*

### Categorias do catálogo (personalizadas)

Painel → **Produtos → Categorias**. Você começa com 5 (Personalizados,
Genéricos, Protótipos, Maquetes / Plantas, Maker / Utilidades) e cria as suas
conforme a produção pede: **Natal**, **Maternidade**, **Dia dos Pais**,
**Volta às Aulas** — o que fizer sentido.

- **Adicionar**: digite o nome. O apelido é gerado sozinho
  (`Dia dos Pais` → `dia-dos-pais`) e é o que fica gravado no produto.
- **Renomear**: muda o nome exibido, sem mexer nos produtos.
- **Excluir**: só quando **nenhum produto** usa a categoria — o painel mostra
  quantos estão usando e bloqueia.
- Cada categoria vira **filtro no site** (na ordem de criação) e **opção no
  formulário de produto**.

Ficam guardadas em `settings.categories` (JSON), então não há tabela nova nem
migração para rodar.

### Modelos, tamanhos, filamentos e embalagem

No formulário do produto, ative **Configurar modelos, combinações e preço automático** para cadastrar:

- Um ou mais modelos, com nome e foto própria.
- Tamanhos Pequeno, Médio e Grande (ou tamanho único).
- Três jeitos de tratar a cor:
  - **Combinação fixa**: o cliente não escolhe; a peça sai com os rolos definidos.
  - **Cliente escolhe uma combinação pronta**: cada opção pode usar vários rolos ao mesmo tempo (ex.: preto + dourado).
  - **Cliente escolhe a cor**: uma cor por peça. Cada cor é um rolo cadastrado no estoque, e o preço usa o custo daquele rolo — então preto e vermelho podem ter preços diferentes.
- Para cada modelo/tamanho/opção, os gramas de cada rolo e o tempo de impressão do fatiador em **horas, minutos e segundos** (não precisa converter para decimal); o acabamento em minutos pode variar.
- Um campo **Arquivo para reimprimir** por modelo/tamanho (ex.: `suporte_v2.3mf`). Ele aparece na lista de produtos e na baixa por teste, para você saber qual arquivo abrir.
- Opcionalmente, embalagem para presente com adicional de venda específico daquele produto. A embalagem normal fica incluída.

O preço automático segue a calculadora atual: soma o custo/kg dos rolos escolhidos com energia, desgaste, falhas, acabamento e embalagem normal, e aplica o multiplicador configurado. O site mostra o menor preço como “A partir de” e recalcula quando a pessoa escolhe modelo, tamanho, cor/combinação ou embalagem. A escolha completa vai no carrinho e na mensagem do WhatsApp. Opções com rolos sem saldo não são oferecidas ao cliente.

Na tela do produto, o **tamanho** e a **cor/combinação** aparecem como cartões com o preço de cada opção (atualiza conforme o modelo escolhido). O ícone de cada cor usa a **cor real do rolo**: ela é calculada pelo nome (inclui combinações como “preto e dourado”) ou escolhida no seletor de cor do formulário do rolo. Se um rolo foi cadastrado com nome que o sistema não reconhece, basta abrir o rolo e escolher a cor no seletor.

Sem configuração avançada, o produto continua usando preço e opções manuais antigos; nessa tela o tamanho também virou cartões com o preço de cada um e a embalagem para presente aparece do mesmo jeito.

No formulário do produto, use **Enviar foto do produto** para carregar uma imagem. Em celulares, o seletor solicita câmera traseira ou galeria. São aceitos JPG, PNG e WebP de até 8 MB; o painel precisa estar publicado e conectado para gravar a imagem no servidor. As fotos de modelos também podem ser enviadas pelo cadastro avançado.

A atualização de estrutura do banco é a versão 9 e é aplicada automaticamente ao abrir o painel/site atualizado; não apaga seus produtos nem movimentos existentes.

### Baixa de filamento em impressões de teste

Em **Estoque de filamento**, use **Baixar por produto/teste**. Escolha o produto, modelo, tamanho, cor/combinação e número de impressões. Quando houver receita salva, o painel baixa os gramas de cada rolo multiplicados pela quantidade e mostra o **arquivo para reimprimir**. Para um produto sem receita, informe os gramas usados por peça na hora. A baixa é registrada no histórico; ela não altera o estoque de peças prontas.

### Versão do site

O painel mostra a versão de release lida de `version.json` (atualmente `1.4.1`). A versão do banco é independente: `MM_SCHEMA_VERSION` em `api/db.php` (atualmente `9`). Para cada release, atualize `version.json`, registre o resumo em `CHANGELOG.md` e crie uma tag Git `vMAJOR.MINOR.PATCH`.

### Estoque de filamento

> **Corrigido em 20/10:** a versão anterior não listava os rolos mesmo com eles
> gravados no banco (a checagem de "a tabela existe?" falhava sempre por causa de
> um parâmetro não suportado em `SHOW TABLES LIKE`). Já está resolvido em
> `api/db.php`. Se a aba Estoque continuar vazia, envie o `api/db.php` novo.

Cada gasto na categoria **Filamento** cria (ou atualiza) um rolo no **Estoque**:

```
Gasto: R$ 138 — Rolo PLA preto, 1000 g
        ↓
Estoque: Preto · PLA · 1000 g · R$ 138,00/kg
        ↓ (dar baixa de 250 g ao imprimir)
Estoque: Preto · PLA · 750 g restantes
```

- **Cor, material e peso** aparecem no formulário do gasto — só quando a categoria é Filamento
- O preço por quilo é calculado sozinho (valor pago ÷ peso) e aparece embaixo do campo
- **Dar baixa**: registra quantos gramas você consumiu
- A barra fica **verde** (>20%), **amarela** (abaixo de 20%) ou **vermelha** (esgotado)
- O painel mostra o total em kg e **quanto dinheiro está parado na prateleira**
- Rolo criado à mão (sem gasto) também vale — botão `+ Rolo de filamento`
- Editou o valor do gasto? O preço por quilo do rolo se atualiza, sem zerar o consumo

### Puxar rolos das compras antigas

No **Estoque de filamento**, o botão **Puxar das compras** lista as compras de
filamento que ainda não têm rolo — inclusive as anteriores ao módulo de estoque.
Basta informar cor e peso; o valor vem do gasto registrado.

### Calculadora: puxar filamento do estoque

No topo dos campos, o seletor **“Puxar do estoque”** lista só os rolos **com saldo**:

```
Preto · PLA — 700 g — R$ 126,00/kg
```

Ao escolher, a calculadora:

1. preenche o **preço por quilo** com o valor real pago naquele rolo
2. troca o material para PLA/PETG automaticamente
3. mostra **quanto vai sobrar** do rolo depois da peça —
   ex.: *“Rolo Preto: 700 g em estoque → sobram 580 g depois desta peça.”*
4. se a peça pesar mais que o saldo, avisa em amarelo:
   *“⚠ Este pedido usa 900 g e o rolo tem 750 g. Faltam 150 g.”*

### Calculadora de preço — o que ela soma

```
Filamento      = (peso em g ÷ 1000) × preço do kg
Energia        = (watts ÷ 1000) × R$/kWh × horas
Desgaste       = R$/hora × horas        (reserva p/ manutenção e peças)
Falhas         = (filamento + energia + desgaste) × % de falha
Acabamento     = (minutos ÷ 60) × valor da sua hora
Embalagem      = R$/peça
─────────────────────────────────────
CUSTO          = soma × quantidade + modelagem + outros
PREÇO          = custo por peça × multiplicador   (arredondado se quiser)
LUCRO/MARGEM   = preço − custo
```

O multiplicador vai de **3× a 5×** no mercado. Ele existe para cobrir o que a conta não vê: tempo de atendimento, retrabalho, peças que encalham, taxas.

**“Usar este preço em um pedido”** já abre o pedido com o item e o valor calculados, com um resumo nas anotações.

O tempo de impressão é digitado em **horas, minutos e segundos**, como aparece no fatiador (2h 35min 20s) — o painel converte sozinho. O tempo das receitas dos produtos usa os mesmos campos.

### Calculadora Mercado Livre

No fim da aba **Calculadora**, a **Calculadora Mercado Livre** ajuda a definir o preço de anúncio:

- **Custo da peça**: digitado ou puxado de um produto do catálogo (usa o custo da receita — filamento, energia, desgaste, falha, acabamento e embalagem — sem o multiplicador).
- **Tipo de anúncio**: Clássico (~12%) ou Premium (~19%), ou comissão personalizada.
- **Taxa fixa do ML**: automática pelas faixas de referência para vendas abaixo de R$ 79 (R$ 6,25 até R$ 29; R$ 6,50 até R$ 50; R$ 6,75 até R$ 79; e 50% do valor abaixo de R$ 12,50), sem taxa ou valor informado.
- **Frete pago por você**, **impostos/outros (%)** e a **margem líquida desejada (%)**.

O painel mostra o **preço sugerido**, o detalhamento (comissão, taxa fixa, frete, custo, impostos, lucro e margem) e permite **conferir um preço** específico. As taxas mudam por categoria e campanha: confira no simulador do vendedor antes de publicar. O botão **Usar o preço sugerido em um pedido** abre um pedido com o canal Mercado Livre. Os valores padrão ficam salvos junto com os custos padrão.

### Onde ficam os dados

- **No servidor (recomendado):** tudo vai para o **MySQL da Hostinger**. Abre de qualquer computador ou celular, e não se perde ao limpar o navegador.
- **Modo local (reserva):** se o PHP não responder, o painel salva no `localStorage` e avisa com o selo “Modo local”.

👉 Mesmo com banco, use o **“Baixar backup”** de vez em quando. E faça o **export do MySQL** (`.sql`) uma vez por mês pelo hPanel — veja `HOSPEDAGEM.md`.

---

## 📸 Fotos dos produtos (o que mais vende)

- Luz natural perto da janela, fundo neutro (cartolina branca/cinza), celular na altura do objeto.
- Tire **3 fotos por produto**: peça inteira, detalhe de acabamento e "em uso" (na mão, na mesa).
- Salve em `images/`, de preferência `.jpg` com no máximo ~1200px de largura (site rápido).
- A pasta já vem com imagens de exemplo (geradas por IA) só para ilustrar o layout — troque pelas suas.

---

## 🌐 Publicar de graça (escolha 1)

| Opção | Custo | Como |
|---|---|---|
| **Netlify Drop** | grátis | Arraste a pasta `site-3d` em [app.netlify.com/drop](https://app.netlify.com/drop). Sai o link na hora. |
| **Vercel** | grátis | Importe um repositório do GitHub. |
| **GitHub Pages** | grátis | Suba os arquivos no repositório → Settings → Pages → branch `main`. |
| Domínio próprio | ~R$ 40/ano | `.com.br` no Registro.br ou `.com` no Namecheap. Aponta para o Netlify/Vercel. |

> Hospedagem grátis + domínio próprio é o combo mais barato que existe: você paga só o domínio.

---

## ✉️ Formulário de contato

Como está, o formulário monta a mensagem e **abre o WhatsApp** (melhor canal no Brasil).
Se quiser também receber por **email sem abrir o cliente de email**, use um serviço grátis:

1. Crie uma conta em [formspree.io](https://formspree.io) ou [web3forms.com](https://web3forms.com) (planos grátis).
2. Pegue seu endpoint/access key.
3. No `index.html`, troque `<form class="contact-form" id="contactForm">` por
   `<form class="contact-form" id="contactForm" action="SEU_ENDPOINT" method="POST">`
   e remova o `preventDefault` no `initContactForm()` do `app.js`.

---

## 🛒 Como o cliente encomenda hoje

1. Vê o catálogo → clica em **"Encomendar"** → o item entra no **carrinho de orçamento**.
2. No carrinho, clica em **"Enviar via WhatsApp"** → abre seu WhatsApp com a lista pronta:

```
Olá! Gostaria de solicitar um orçamento:
• Chaveiro Personalizado 3D — 2x — R$ 50,00
• Maquete Arquitetônica 3D — 1x — R$ 350,00
Total estimado: R$ 400,00
```

3. Você responde, combina prazo e pagamento (Pix, cartão via link).

**Por que assim:** sem taxa de gateway, sem burocracia, e você cria relacionamento direto com o cliente.
Quando o volume crescer, dá para plugar Mercado Pago / PagSeguro (Pix + cartão).

---

## 🧭 Próximos passos sugeridos

1. **Agora:** trocar WhatsApp/email/fotos + publicar (Netlify Drop, 10 min). Confirmar @ e domínio.
2. **Semana 1:** Instagram `@makermineiro` + link do site na bio, com 3-5 fotos dos seus primeiros testes.
3. **Mês 1:** pedir depoimento (e foto) de cada venda → alimentar a seção de depoimentos.
4. **Depois:** calculadora pública de orçamento (tamanho/peso/material), página de cada produto com
   URL própria (bom para Google e Instagram) e pagamento online.

---

## 🧰 Detalhes técnicos (para você ou seu dev)

- **Stack:** HTML + CSS + JS puro. Zero dependências, zero build, carrega instantâneo.
- **Catálogo:** array `PRODUCTS` em `js/products.js`, com override opcional por `localStorage` (painel admin).
- **Carrinho:** "carrinho de orçamento" — guarda no `localStorage` (`pf_cart`) e envia via `wa.me` / `mailto`.
- **Segurança do admin:** senha no front-end serve só para afastar curiosos. Para publicar o painel,
  proteja a pasta `/admin` no servidor (`.htpasswd`) **ou** simplesmente não suba a pasta `admin/`
  para o site público e use-a só localmente. ← mais simples e mais seguro.
- **Acessibilidade/SEO:** já tem `lang="pt-BR"`, meta description com localização, Open Graph
  (com `og:image`) e navegação por teclado. Depois, cadastre o site no Google Search Console.

---

Feito para quem faz. Bom trabalho! 🧡

## Loja de personalizados

Geradores 3D, pedidos e papelarias parceiras: veja [LOJA.md](LOJA.md).
