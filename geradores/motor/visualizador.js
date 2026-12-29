/* Visualização 3D: girar, aproximar e mover. Usa exatamente a malha do gerador. */
import * as T from '../vendor/three.bundle.js';

const material = (hex) => new T.MeshStandardMaterial({ color: new T.Color(hex), roughness: 0.52, metalness: 0 });
function cena() {
  const c = new T.Scene();
  const l = new T.DirectionalLight(0xffffff, 1.5); l.position.set(-70, 60, 130); c.add(l);
  const l2 = new T.DirectionalLight(0xfff2df, 0.5); l2.position.set(90, -60, 60); c.add(l2);
  return c;
}
/** Pinta uma parte: "#a", ou "#a/#b" para filamento de duas cores (transição ilustrativa). */
function pintar(x, c) {
  const [a, b] = c.split('/'), m = x.material, g = x.geometry; m.vertexColors = !!b; m.needsUpdate = true;
  if (!b) { m.color.set(a); return; }
  m.color.set('#ffffff'); const p = g.attributes.position, A = new T.Color(a), B = new T.Color(b), q = new T.Color(), v = new Float32Array(p.count * 3), l = x.parent?.userData.tam ? x.parent.userData.tam.x + x.parent.userData.tam.y : 80;
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, 0.5 + ((p.getX(i) + x.position.x - p.getY(i) - x.position.y) / l) * 2)); q.copy(A).lerp(B, t).toArray(v, i * 3); }
  g.setAttribute('color', new T.BufferAttribute(v, 3));
}
export function montarGrupo(malhas, cor) {
  const g = new T.Group();
  for (const [n, m] of Object.entries(malhas)) {
    let q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(m.pos, 3)); q.setIndex(new T.BufferAttribute(m.idx, 1));
    q = T.toCreasedNormals(q, 0.5); const x = new T.Mesh(q, material('#ffffff')); x.name = n; g.add(x);
  }
  const b = new T.Box3().setFromObject(g), c = b.getCenter(new T.Vector3()); g.children.forEach((x) => x.position.sub(c));
  g.userData = { raio: b.getSize(new T.Vector3()).length() / 2, tam: b.getSize(new T.Vector3()) };
  g.children.forEach((x) => pintar(x, cor(x.name)));
  return g;
}
const limpar = (g) => g?.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); });
function renderizador(canvas) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !canvas });
  r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 0.92; return r;
}
const ambiente = (r, c) => { const p = new T.PMREMGenerator(r); c.environment = p.fromScene(new T.RoomEnvironment(), 0.04).texture; c.environmentIntensity = 0.42; p.dispose(); };

export class Visualizador {
  constructor(canvas) {
    this.canvas = canvas; this.r = renderizador(canvas); this.c = cena(); ambiente(this.r, this.c);
    this.cam = new T.PerspectiveCamera(28, 1, 1, 3000); this.cam.up.set(0, 1, 0);
    this.o = new T.OrbitControls(this.cam, canvas);
    Object.assign(this.o, { enableDamping: true, dampingFactor: 0.12, minDistance: 40, maxDistance: 900, zoomSpeed: 0.9 });
    this.o.addEventListener('change', () => this.pedir());
    this.g = null; this.ref = 0; this.vivo = true;
    this.ro = new ResizeObserver(() => this.medir()); this.ro.observe(canvas.parentElement); this.medir();
  }
  medir() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement; if (!w || !h) return;
    this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (this.g && !this.mexeu()) this.enquadrar(); this.pedir();
  }
  mexeu() { return this.tocado; }
  mostrar(malhas, cor) {
    const novo = montarGrupo(malhas, cor), antes = this.g?.userData.tam;
    if (this.g) { this.c.remove(this.g); limpar(this.g); }
    this.g = novo; this.c.add(novo);
    if (!antes || antes.distanceTo(novo.userData.tam) > 12) this.enquadrar();
    this.pedir();
  }
  colorir(cor) { this.g?.children.forEach((m) => pintar(m, cor(m.name))); this.pedir(); }
  distancia() {
    const t = this.g.userData.tam, f = Math.tan((14 * Math.PI) / 180);
    return Math.max((t.y / 2 + t.z / 3) / f, t.x / 2 / f / this.cam.aspect) * 1.2 + t.z / 2;
  }
  enquadrar(dir = [0.32, -0.42, 1]) {
    if (!this.g) return; const v = new T.Vector3(...dir).setLength(this.distancia());
    this.cam.position.copy(v); this.o.target.set(0, 0, 0); this.o.update(); this.pedir();
  }
  aproximar(f) { this.cam.position.sub(this.o.target).multiplyScalar(f).clampLength(this.o.minDistance, this.o.maxDistance).add(this.o.target); this.o.update(); this.pedir(); }
  pedir() { if (this.ref || !this.vivo) return; this.ref = requestAnimationFrame(() => { this.ref = 0; if (!this.vivo) return; this.o.update(); this.r.render(this.c, this.cam); }); }
  fechar() { this.vivo = false; cancelAnimationFrame(this.ref); this.ro.disconnect(); this.o.dispose(); limpar(this.g); this.r.dispose(); this.r.forceContextLoss?.(); }
}

/** Fotografa uma peça (miniaturas do carrinho e imagem de referência da produção). */
let foto = null;
export function fotografar(malhas, cor, w = 320, h = 320, dir = [0.32, -0.42, 1], tipo = 'image/webp') {
  if (!foto) { const r = renderizador(undefined), c = cena(); ambiente(r, c); foto = { r, c, cam: new T.PerspectiveCamera(28, 1, 1, 3000) }; }
  const { r, c, cam } = foto, g = montarGrupo(malhas, cor); c.add(g); r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  const t = g.userData.tam, f = Math.tan((14 * Math.PI) / 180), d = Math.max((t.y / 2 + t.z / 3) / f, t.x / 2 / f / cam.aspect) * 1.14 + t.z;
  cam.position.set(...dir).setLength(d); cam.lookAt(0, 0, 0); r.render(c, cam);
  const url = r.domElement.toDataURL(tipo, 0.86); c.remove(g); limpar(g); return url;
}
