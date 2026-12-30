# 🚀 Publicar na Hostinger (PHP + MySQL)

Guia passo a passo. Leva ~15 minutos.

---

## 1. Criar o banco de dados

No **hPanel** da Hostinger:

**Sites → Gerenciar → Bancos de dados → Criar novo banco**

Anote o que aparecer na tela:

```
Banco:     u123456789_maker
Usuário:   u123456789_maker
Senha:     (a que você definiu)
Servidor:  localhost
```

> 💡 Anote a senha. A Hostinger mostra uma vez só.

---

## 2. Editar o `config.php`

Abra `api/config.php` e troque **4 linhas**:

```php
const DB_NAME = 'u123456789_maker';      // nome do banco
const DB_USER = 'u123456789_maker';      // usuário
const DB_PASS = 'sua-senha-aqui';        // senha
const ADMIN_PASSWORD = 'outra-senha';    // senha do PAINEL (você escolhe)
```

> ⚠️ São **duas senhas diferentes**: a do banco (`DB_PASS`) e a do painel (`ADMIN_PASSWORD`).

---

## 3. Enviar os arquivos

**Opção A — Gerenciador de arquivos (mais fácil)**

1. hPanel → **Arquivos → Gerenciador de arquivos**
2. Entre na pasta **`public_html`**
3. Apague o `default.php` que vem de fábrica
4. Clique em **Enviar** e mande o `.zip` do site
5. Clique com o botão direito no `.zip` → **Extrair**

**Opção B — FTP**

Use o FileZilla com os dados de FTP do hPanel e envie o conteúdo para `public_html`.

### O que deve ficar em `public_html`

```
public_html/
├── index.html
├── css/styles.css
├── js/app.js · js/products.js
├── images/
├── admin/index.html · admin.js · admin.css
└── api/
    ├── config.php     ← com seus dados
    ├── api.php
    ├── public.php
    └── db.php
```

> ❌ **Não precisa enviar** `tools/`, `docs/`, `capturas/` nem `marca.html`: são de uso local. Se forem junto, as três pastas ficam bloqueadas para visitantes.

---

## 4. Instalar o banco (uma vez só)

1. Em `api/config.php`, escreva uma chave só sua em `INSTALL_KEY` (8 caracteres ou mais).
2. Copie `tools/install.php` para a pasta `api/` do servidor.
3. Abra no navegador, com a sua chave no fim:

```
https://seudominio.com.br/api/install.php?key=SUA_CHAVE
```

4. **Apague `api/install.php` do servidor** assim que terminar.

Você deve ver:

```
✔ Conectado ao banco
✔ Tabelas criadas
✔ 10 produtos cadastrados
✔ Dados da loja gravados
✔ Custos padrão gravados
INSTALAÇÃO CONCLUÍDA
```

Se aparecer **erro de conexão**, os dados do passo 2 estão errados (nome do banco, usuário ou senha).

> 🔁 **Já tinha instalado antes?** Não precisa do instalador. Se um dia usar, ele cria as tabelas
> que faltam (`filaments`) **e aplica as migrações** (ex.: coluna `products.active`) —
> sem duplicar produto e sem apagar pedidos, gastos ou configurações.
>
> Desde a versão 3 do schema, **o banco se conserta sozinho**: ao abrir o painel
> ou o site, o sistema cria a tabela/coluna que estiver faltando. Se algum erro
> escapar, o painel mostra uma faixa vermelha com a mensagem do MySQL — nunca
> mais uma tela vazia sem explicação.

> 🔒 O instalador nunca deve ficar na pasta `api/`: ele mostra dados do sistema.


---

## 5. Entrar no painel

```
https://seudominio.com.br/admin/
```

- **Usuário:** `admin`
- **Senha:** a que você colocou em `ADMIN_PASSWORD`

No topo deve aparecer **“MySQL conectado”** em verde. Se aparecer “Modo local” em amarelo, o PHP não está encontrando a API — confira se a pasta `api/` subiu.

---

## 6. Testar

1. Cadastre um **gasto de investimento** (ex.: impressora) na aba Gastos
2. Registre um **pedido** na aba Pedidos e marque como pago
3. Volte ao Painel → os números e o payback devem aparecer
4. Abra o site em outro aparelho e veja se o catálogo está igual

---

## 7. Ligar HTTPS (grátis)

hPanel → **Segurança → SSL** → instalar o certificado gratuito (Let's Encrypt).

Depois, force o HTTPS: **Avançado → Redirecionar HTTP para HTTPS**.

---

## Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| “Não foi possível conectar ao banco” | dados errados no `config.php` | confira nome, usuário e senha (sem espaços) |
| “Banco não instalado” | falta rodar o instalador | abra a URL do passo 4 |
| Painel em “Modo local” | pasta `api/` não subiu, ou PHP inativo | confirme que `api/api.php` abre no navegador |
| Erro 500 ao abrir a API | versão de PHP antiga | hPanel → Avançado → PHP: escolha **8.1 ou superior** |
| Produto novo não aparece no site | cache de 60 s do catálogo | aguarde 1 minuto ou recarregue com Ctrl+Shift+R |
| “Muitas senhas erradas” | 5 erros em 15 minutos | espere 15 minutos |
| Esqueci a senha do painel | — | edite `ADMIN_PASSWORD` em `api/config.php` |
| Site mostra catálogo antigo | banco fora do ar | o site usa o `js/products.js` como reserva |

---

## Backup (agora é fácil)

Com banco de dados, há **duas** proteções:

1. **Backup do banco** — hPanel → Bancos de dados → **Exportar** → baixa um `.sql`.
2. **Backup do painel** — botão “Baixar backup” dentro do painel → `.json` com pedidos e gastos.

Faça o `.sql` uma vez por mês e guarde no Drive. É o que realmente importa.

---

## Atualizar o site depois

Editou algo em casa? Envie **só os arquivos alterados**:

| O que mudou | Enviar |
|---|---|
| Produto, pedido, gasto | nada — está no banco |
| Visual/CSS | `css/styles.css` |
| Texto da página | `index.html` |
| Lógica | `js/app.js` |
| Painel | `admin/*` |
| Configuração do servidor | `api/config.php` |
