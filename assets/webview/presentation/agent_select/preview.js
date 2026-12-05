'use strict';
// Prévia 3D do agente na seleção (preview.html). Só o modelo, girando; toda a
// interface da seleção é do Flutter (lib/presentation/agent_select/).
//
// Flutter → JS (`window.Preview`): `show(kind)` troca o agente (wireName de
// `AgentKind`; valor desconhecido é ignorado).
// JS → Flutter (AppBridge): `ready` (pronto para `show`) e `error`.
// Arrastar o dedo gira o boneco; solto, ele volta a girar sozinho.

const PREVIEW = {
  turnSpeed: 0.7, // rad/s girando sozinho
  dragSpeed: 0.012, // rad por px arrastado
  fov: 26,
  camera: { y: 0.66, z: 3.3, lookY: 0.56 }, // o modelo tem ≈ 1,15 de altura, pés em y = 0
};

let previewScene = null;
let previewCamera = null;
let previewRenderer = null;
let previewPivot = null;
let previewClock = 0;
const previewModels = new Map();
let previewCurrent = null;
let previewDrag = null;

function previewPost(type, extra) {
  if (typeof window === 'undefined' || !window.AppBridge) return;
  window.AppBridge.postMessage(JSON.stringify({ type, ...extra }));
}

function initializePreview() {
  const container = document.getElementById('preview');
  previewScene = new THREE.Scene();
  previewCamera = new THREE.PerspectiveCamera(PREVIEW.fov, 1, 0.1, 50);
  previewCamera.position.set(0, PREVIEW.camera.y, PREVIEW.camera.z);
  previewCamera.lookAt(0, PREVIEW.camera.lookY, 0);
  previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  previewRenderer.setClearColor(0x000000, 0);
  previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.append(previewRenderer.domElement);

  // Mesma luz da partida (mapa Porto): céu frio em cima, sol quente de lado.
  previewScene.add(new THREE.HemisphereLight(0xe4ecff, 0x2f3540, 1.55));
  const sun = new THREE.DirectionalLight(0xfff0da, 1.35);
  sun.position.set(-3, 5, 4);
  previewScene.add(sun);

  previewPivot = new THREE.Group();
  previewScene.add(previewPivot);
  // Sombra e anel no chão (não giram junto com o boneco).
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  previewScene.add(shadow);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.66, 40),
    // Neutro: a cor do agente vem do palco do Flutter, atrás da WebView.
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.004;
  previewScene.add(ring);

  window.addEventListener('resize', resizePreview);
  if (window.ResizeObserver) new ResizeObserver(resizePreview).observe(container);
  container.addEventListener('pointerdown', (e) => {
    previewDrag = { id: e.pointerId, x: e.clientX };
    if (container.setPointerCapture) container.setPointerCapture(e.pointerId);
  });
  container.addEventListener('pointermove', (e) => {
    if (!previewDrag || previewDrag.id !== e.pointerId) return;
    previewPivot.rotation.y += (e.clientX - previewDrag.x) * PREVIEW.dragSpeed;
    previewDrag.x = e.clientX;
  });
  const endDrag = (e) => { if (previewDrag && previewDrag.id === e.pointerId) previewDrag = null; };
  container.addEventListener('pointerup', endDrag);
  container.addEventListener('pointercancel', endDrag);
  resizePreview();
}

function resizePreview() {
  if (!previewRenderer) return;
  const w = Math.max(1, window.innerWidth || 1);
  const h = Math.max(1, window.innerHeight || 1);
  previewRenderer.setSize(w, h);
  previewCamera.aspect = w / h;
  // Tela estreita: afasta a câmera para o boneco inteiro caber na largura.
  previewCamera.position.z = PREVIEW.camera.z * Math.max(1, 0.62 / previewCamera.aspect);
  previewCamera.updateProjectionMatrix();
}

/** Mostra o agente `kind` (cada modelo é montado uma vez só). */
function show(kind) {
  if (!previewScene || typeof kind !== 'string') return;
  if (typeof AgentModels === 'undefined' || typeof AgentModels[kind] !== 'function') return;
  if (!previewModels.has(kind)) {
    const model = AgentModels[kind]();
    model.visible = false;
    previewPivot.add(model);
    previewModels.set(kind, model);
  }
  for (const [k, model] of previewModels) model.visible = k === kind;
  previewCurrent = previewModels.get(kind);
  previewPivot.rotation.y = 0.5; // de frente, um pouco de lado
}

function previewFrame(ms) {
  requestAnimationFrame(previewFrame);
  const dt = Math.min(0.1, Math.max(0, (ms - previewClock) / 1000));
  previewClock = ms;
  if (!previewDrag) previewPivot.rotation.y += dt * PREVIEW.turnSpeed;
  const animate = previewCurrent && previewCurrent.userData.animate;
  if (animate) animate(dt, 0, true); // parado, respirando
  previewRenderer.render(previewScene, previewCamera);
}

try {
  initializePreview();
  window.Preview = Object.freeze({ show });
  requestAnimationFrame(previewFrame);
  previewPost('ready');
} catch (e) {
  previewPost('error', { message: String(e && e.message || e) });
}
