// Fotografa as peças reais para a vitrine. Uso: node fotos.mjs http://127.0.0.1:8099 /caminho/playwright-core
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const [, , url, pw] = process.argv, { chromium } = await import(pw + '/index.mjs'), dest = fileURLToPath(new URL('../volta-as-aulas/fotos/', import.meta.url)); fs.mkdirSync(dest, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] }), p = await b.newPage(); p.on('pageerror', (e) => console.log('ERRO', e.message));
await p.goto(url + '/geradores/package.json');
const r = await p.evaluate(async () => {
  const { gerar } = await import('/geradores/motor/cliente.js'), { fotografar } = await import('/geradores/motor/visualizador.js'), { PRODUTOS } = await import('/geradores/produtos/indice.js');
  const L = await (await fetch('/api/loja_padrao.json')).json(), hex = (m, n) => L.cores[m].find((c) => c[0] === n)[1], out = {}, cap = [];
  const foto = async (id, c, w, dir) => { const g = await gerar(id, c); return { u: fotografar(g.malhas, (n) => hex(g.cfg.material, g.cfg.cores[n]), w, w, dir), g }; };
  for (const x of PRODUTOS) out[x.id] = (await foto(x.id, x.padrao, 480)).u;
  // capa: composição com peças reais
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1000; const q = cv.getContext('2d');
  const C = (base, nome, desenho, borda) => ({ base, nome, desenho, borda });
  const cena = [['mochilinha', { nome: 'Helena', desenho: 'capivara', material: 'PETG', cores: C('Rosa', 'Branco', 'Branco', 'Azul') }, 620, -30, 40, -5], ['mochilinha', { nome: 'Theo', desenho: 'foguete', fonte: 'lilita', material: 'PLA', cores: C('Amarelo', 'Azul', 'Branco', 'Azul') }, 560, 480, -30, 6], ['tag-lancheira', { nome: 'Miguel', desenho: 'dinossauro', material: 'PETG', cores: C('Ciano', 'Branco', 'Branco', 'Azul') }, 520, 40, 490, 5], ['chaveiro', { nome: 'João', desenho: 'futebol', material: 'PLA', cores: C('Vermelho', 'Branco', 'Branco', 'Amarelo') }, 560, 520, 420, -7]];
  for (const [id, c, w, x, y, a] of cena) { const { u } = await foto(id, c, w, [0.2, -0.3, 1]), i = new Image(); i.src = u; await i.decode(); q.save(); q.translate(x + w / 2, y + w / 2); q.rotate((a * Math.PI) / 180); q.shadowColor = 'rgba(0,0,0,.35)'; q.shadowBlur = 24; q.shadowOffsetY = 16; q.drawImage(i, -w / 2, -w / 2); q.restore(); }
  out.capa = cv.toDataURL('image/webp', 0.88); return out;
});
for (const [n, u] of Object.entries(r)) fs.writeFileSync(path.join(dest, n + '.webp'), Buffer.from(u.split(',')[1], 'base64'));
console.log(Object.keys(r).length, 'fotos'); await b.close();
