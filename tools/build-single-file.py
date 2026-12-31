#!/usr/bin/env python3
"""
Gerador de arquivo único (site-completo.html)

Junta o site inteiro em UM arquivo HTML auto-contido:
  - CSS inline
  - JS inline
  - imagens embutidas em base64 (comprimidas)
  - sem fontes externas

Uso:
    python3 tools/build-single-file.py

Resultado: site-completo.html na raiz do projeto.
Útil para: pré-visualizar sem servidor, testar offline, enviar por email/WhatsApp.
O site para publicar continua sendo o index.html + pastas css/js/images.
"""

import base64
import io
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_WIDTH = 900      # px — imagens são recomprimidas até este limite
JPEG_QUALITY = 72


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


_cache = {}


def img_to_data_uri(rel):
    """Converte images/xxx.jpg em data URI base64 (comprimida e memoizada)."""
    if rel in _cache:
        return _cache[rel]
    full = os.path.join(ROOT, rel)
    if not os.path.isfile(full):
        _cache[rel] = None
        return None
    if rel.lower().endswith(".svg"):
        with open(full, "rb") as f:
            uri = "data:image/svg+xml;base64," + base64.b64encode(f.read()).decode()
        _cache[rel] = uri
        return uri
    if rel.lower().endswith(".png"):
        from PIL import Image
        img = Image.open(full)
        if img.width > MAX_WIDTH:
            h = int(img.height * MAX_WIDTH / img.width)
            img = img.resize((MAX_WIDTH, h), Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, "PNG", optimize=True)
        uri = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
        _cache[rel] = uri
        return uri
    from PIL import Image
    img = Image.open(full).convert("RGB")
    if img.width > MAX_WIDTH:
        h = int(img.height * MAX_WIDTH / img.width)
        img = img.resize((MAX_WIDTH, h), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=JPEG_QUALITY, optimize=True)
    uri = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    _cache[rel] = uri
    return uri


def inline_images(text):
    """Troca qualquer referência a images/... (em HTML ou JS) por data URI."""
    def repl(match):
        quote, rel = match.group(1), match.group(2)
        uri = img_to_data_uri(rel)
        return f"{quote}{uri}{quote}" if uri else match.group(0)

    # cobre src="images/x.jpg" (HTML) e 'images/x.jpg' (dentro do JS)
    return re.sub(r'(["\'])(images/[^"\']+)\1', repl, text)


def build():
    html = read("index.html")
    css = read("css/styles.css")
    products_js = read("js/products.js") + "\n" + read("admin/produtos-exemplo.js")
    app_js = read("js/rodape.js") + "\n" + read("js/app.js")

    html = re.sub(r'\s*<script[^>]*src="js/rodape\.js[^"]*"[^>]*></script>', "", html)  # já vai junto do app.js

    # 1. CSS inline (remove o <link> do stylesheet e da fonte externa)
    html = re.sub(r'\s*<link[^>]*fonts\.googleapis[^>]*>\s*', "\n  ", html)
    html = re.sub(r'\s*<link[^>]*fonts\.gstatic[^>]*>\s*', "\n  ", html)
    html = re.sub(r'\s*<link[^>]*rel="preconnect"[^>]*>\s*', "\n  ", html)
    html = re.sub(
        r'<link[^>]*rel="stylesheet"[^>]*href="(?:\./)?css/styles\.css(?:\?[^"]*)?"[^>]*>',
        lambda m: "<style>\n" + css + "\n  </style>",
        html,
    )

    # 2. Imagens em base64 — no HTML e também dentro do JS do catálogo
    products_js = inline_images(products_js)
    html = inline_images(html)

    # 3. JS inline
    html = re.sub(
        r'<script[^>]*src="(?:\./)?js/products\.js(?:\?[^"]*)?"[^>]*></script>',
        lambda m: "<script>\n" + products_js + "\n  </script>",
        html,
    )
    html = re.sub(
        r'<script[^>]*src="(?:\./)?js/app\.js(?:\?[^"]*)?"[^>]*></script>',
        lambda m: "<script>\n" + app_js + "\n  </script>",
        html,
    )

    # 4. Aviso no topo + link para o painel admin (que só funciona no site multi-arquivo)
    aviso = (
        "<!-- ARQUIVO ÚNICO GERADO AUTOMATICAMENTE — versão de pré-visualização/teste.\n"
        "     Para publicar, use index.html + css/ + js/ + images/.\n"
        "     Regenere com: python3 tools/build-single-file.py -->\n"
    )
    html = html.replace("<!DOCTYPE html>", "<!DOCTYPE html>\n" + aviso, 1)

    out = os.path.join(ROOT, "site-completo.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)

    size = os.path.getsize(out) / 1024
    n_imgs = html.count("data:image/jpeg;base64") + html.count("data:image/svg+xml;base64")
    print(f"✔ Gerado: site-completo.html ({size:.0f} KB)")
    print(f"  - CSS inline: {len(css)//1024} KB")
    print(f"  - JS inline: {(len(products_js)+len(app_js))//1024} KB")
    print(f"  - imagens embutidas em base64: {n_imgs} (máx. {MAX_WIDTH}px, qualidade {JPEG_QUALITY})")
    faltando = re.findall(r'["\'](images/[^"\']+)["\']', html)
    if faltando:
        print("  ⚠️  imagens NÃO embutidas:", set(faltando))
    for ext in ("fonts.googleapis", 'href="css/', 'src="js/'):
        if ext in html:
            print(f"  ⚠️  dependência externa restante: {ext}")


if __name__ == "__main__":
    build()
