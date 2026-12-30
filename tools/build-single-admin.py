#!/usr/bin/env python3
"""
Gerador do painel em arquivo único (painel-completo.html)

Junta o painel inteiro em UM arquivo HTML auto-contido:
  - CSS do site + CSS do painel, inline
  - catálogo (products.js) + lógica (admin.js), inline
  - sem nenhuma dependência externa

Uso:
    python3 tools/build-single-admin.py

Resultado: painel-completo.html na raiz do projeto.

Serve para abrir o painel em qualquer lugar (prévia do workspace, celular,
pen drive, envio por WhatsApp) sem depender das pastas css/, js/ e admin/.

OBS: nesse modo o armazenamento pode ser bloqueado pelo navegador; o painel
detecta e avisa. Para uso real do dia a dia, publique o site e use /admin/.
"""

import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def build():
    html = read("admin/index.html")
    site_css = read("css/styles.css")
    admin_css = read("admin/admin.css")
    products_js = read("js/products.js") + "\n" + read("admin/produtos-exemplo.js")
    admin_js = read("admin/admin.js")

    # 1. favicon (não existe dentro de um arquivo único) sai fora
    html = re.sub(r'\s*<link[^>]*rel="icon"[^>]*>', "", html)

    # 2. CSS inline na ordem certa: site, depois painel
    html = re.sub(
        r'<link[^>]*rel="stylesheet"[^>]*href="\.\./css/styles\.css(?:\?[^"]*)?"[^>]*>',
        lambda m: "<style>\n/* ===== css/styles.css ===== */\n" + site_css + "\n</style>",
        html,
    )
    html = re.sub(
        r'<link[^>]*rel="stylesheet"[^>]*href="admin\.css(?:\?[^"]*)?"[^>]*>',
        lambda m: "<style>\n/* ===== admin/admin.css ===== */\n" + admin_css + "\n</style>",
        html,
    )

    # 3. JS inline
    html = re.sub(r'\s*<script[^>]*src="produtos-exemplo\.js[^"]*"[^>]*></script>', "", html)  # já vai junto do products.js
    html = re.sub(
        r'<script[^>]*src="\.\./js/products\.js(?:\?[^"]*)?"[^>]*></script>',
        lambda m: "<script>\n" + products_js + "\n</script>",
        html,
    )
    html = re.sub(
        r'<script[^>]*src="admin\.js(?:\?[^"]*)?"[^>]*></script>',
        lambda m: "<script>\n" + admin_js + "\n</script>",
        html,
    )

    # 4. links relativos que não existem dentro de um arquivo solto
    html = html.replace('href="../index.html"', 'href="index.html"')

    # 4b. imagens em base64 (para o painel em arquivo único não quebrar sem a pasta images)
    import base64
    def repl_img(m):
        quote, rel = m.group(1), m.group(2)
        clean = rel.replace('../', '')
        full = os.path.join(ROOT, clean)
        if os.path.isfile(full):
            mime = "image/png" if full.lower().endswith(".png") else "image/jpeg"
            with open(full, "rb") as f:
                b64 = base64.b64encode(f.read()).decode()
            return f'{quote}data:{mime};base64,{b64}{quote}'
        return m.group(0)
    html = re.sub(r'(["\'])(\.\./images/[^"\']+)\1', repl_img, html)

    # 5. aviso no topo
    aviso = (
        "<!-- PAINEL EM ARQUIVO ÚNICO — gerado automaticamente.\n"
        "     Para o uso do dia a dia, publique o site e acesse /admin/.\n"
        "     Regenere com: python3 tools/build-single-admin.py -->\n"
    )
    html = html.replace("<!DOCTYPE html>", "<!DOCTYPE html>\n" + aviso, 1)

    # 6. modo demonstração: já entra logado, para conferir o painel na hora
    demo = """
  <script>
  /* MODO DEMONSTRACAO (somente neste arquivo unico) */
  (function () {
    window.__demoMode = true;
    var pass = document.getElementById('loginPass');
    if (pass) pass.value = 'admin123';
    try { if (typeof doLogin === 'function') doLogin(); } catch (e) { console.error(e); }
    window.addEventListener('load', function () {
      var topbar = document.querySelector('.topbar');
      if (!topbar || document.getElementById('demoNote')) return;
      var note = document.createElement('div');
      note.id = 'demoNote';
      note.style.cssText = 'border:1.5px solid var(--verde);background:rgba(42,74,56,.08);color:#2A4A38;padding:10px 14px;font-size:.84rem;line-height:1.5;margin-bottom:18px;';
      note.innerHTML = '<b>Demonstração:</b> você já está dentro do painel. Neste arquivo único os dados vivem só na memória. '
        + 'Para usar de verdade (salvando pedidos e gastos), publique o site e acesse <b>/admin/</b>.';
      topbar.parentNode.insertBefore(note, topbar.nextSibling);
    });
  })();
  </script>
"""
    html = html.replace("</body>", demo + "</body>")

    out = os.path.join(ROOT, "painel-completo.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)

    size = os.path.getsize(out) / 1024
    print(f"✔ Gerado: painel-completo.html ({size:.0f} KB)")
    print(f"  - um único arquivo, sem dependências")
    faltando = re.findall(r'(?:href|src)="(\.\./[^"]+)"', html)
    if faltando:
        print("  ⚠️  referências externas restantes:", set(faltando))
    for ext in ("styles.css", "admin.css", "products.js", "admin.js"):
        if f'="{ext}"' in html or f'../{ext}' in html:
            print(f"  ⚠️  ainda referencia {ext}")


if __name__ == "__main__":
    build()
