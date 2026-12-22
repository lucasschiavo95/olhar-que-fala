// Câmera + detector de rosto (MediaPipe). Tudo roda dentro do aparelho:
// nenhuma imagem é gravada nem enviada.
import { FaceLandmarker, FilesetResolver } from '../vendor/vision_bundle.mjs';

const INTERVALO = 75; // ~13 leituras por segundo: basta para o olhar e poupa bateria

const MODELO = 'face_landmarker.task';
const TAMANHO = 9574032 + 3758596; // o servidor nem sempre informa

/**
 * Baixa antes para mostrar o andamento. Devolve o modelo; o programa (.wasm)
 * o detector lê depois do cache do navegador.
 */
async function baixar(base, aoBaixar) {
  let chegou = 0;
  const um = async nome => {
    const r = await fetch(`${base}/${nome}`);
    if (!r.ok) throw new Error(`${r.status} ${nome}`);
    const partes = [];
    for (const leitor = r.body.getReader(); ;) {
      const { done, value } = await leitor.read();
      if (done) return new Blob(partes);
      partes.push(value);
      chegou += value.length;
      aoBaixar(Math.min(1, chegou / TAMANHO));
    }
  };
  // A página de teste no Claude não entrega arquivos .task; lá o modelo vai como texto (ver montar-claude.mjs).
  const modelo = async () => {
    if (!window.claude) return new Uint8Array(await (await um(MODELO)).arrayBuffer());
    const { base64 } = JSON.parse(await (await um('face_landmarker.json')).text());
    return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  };
  try { return (await Promise.all([modelo(), um('vision_wasm_internal.wasm')]))[0]; }
  catch (e) { throw Object.assign(new Error(e.message), { name: 'SemArquivos' }); }
}

export class Camera {
  constructor(video) { this.video = video; this.aoLer = () => {}; this.ligada = false; this.ms = 0; this.giro = 0; this.semRosto = 0; }

  /** aoBaixar recebe de 0 a 1 enquanto os arquivos do leitor chegam. */
  async ligar(aoBaixar = () => {}) {
    if (this.ligada) return;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(''), { name: 'SemCamera' });
    this.fluxo = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } },
      audio: false,
    });
    this.video.srcObject = this.fluxo;
    await this.video.play();
    if (!this.detector) {
      const base = new URL('../vendor', import.meta.url).href;
      const modelo = window.Nativo ? { modelAssetPath: `${base}/${MODELO}` } : { modelAssetBuffer: await baixar(base, aoBaixar) };
      const arquivos = await FilesetResolver.forVisionTasks(base);
      this.detector = await FaceLandmarker.createFromOptions(arquivos, {
        baseOptions: { ...modelo, delegate: 'CPU' },
        runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
      });
    }
    this.luz = document.createElement('canvas');
    this.luz.width = this.luz.height = 16;
    this.ctx = this.luz.getContext('2d', { willReadFrequently: true });
    this.ligada = true;
    this.ciclo();
  }

  desligar() {
    this.ligada = false;
    clearTimeout(this.relogio);
    this.fluxo?.getTracks().forEach(t => t.stop());
    this.video.srcObject = null;
  }

  ciclo() {
    if (!this.ligada) return;
    const inicio = performance.now();
    if (this.video.readyState >= 2 && this.video.currentTime !== this.quadro) {
      this.quadro = this.video.currentTime;
      const r = this.detector.detectForVideo(this.quadroEmPe(), inicio);
      this.acertarGiro(r.faceLandmarks?.[0], inicio);
      const gasto = performance.now() - inicio;
      this.ms = this.ms ? this.ms * 0.9 + gasto * 0.1 : gasto;
      this.aoLer(this.resumir(r), inicio);
    }
    // Num celular lento, sobra sempre um respiro para a tela responder.
    const gasto = performance.now() - inicio;
    this.relogio = setTimeout(() => this.ciclo(), Math.max(20, INTERVALO - gasto));
  }

  /** O detector acha mal um rosto deitado. Entrega a imagem girada em quartos de volta, com o rosto em pé. */
  quadroEmPe() {
    this.giroUsado = this.giro;
    if (!this.giro) return this.video;
    const { videoWidth: L, videoHeight: A } = this.video, c = this.folha ??= document.createElement('canvas');
    const [l, a] = this.giro % 2 ? [A, L] : [L, A];
    if (c.width !== l || c.height !== a) { c.width = l; c.height = a; }
    const x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, l / 2, a / 2);
    x.rotate(this.giro * Math.PI / 2);
    x.drawImage(this.video, -L / 2, -A / 2);
    return c;
  }

  /** Sem rosto por um instante, tenta outra posição; com rosto muito torto, endireita. */
  acertarGiro(pontos, t) {
    // Conta o tempo sem rosto; achar em lampejos não zera, porque pode ser engano.
    const dt = Math.min(300, t - (this.lidoEm ?? t));
    this.lidoEm = t;
    this.semRosto = Math.max(0, this.semRosto + (pontos ? -dt / 2 : dt));
    if (this.semRosto > 700) { this.semRosto = 0; this.giro = { 0: 1, 1: 3, 3: 2, 2: 0 }[this.giro]; return; }
    if (!pontos) return;
    const [L, A] = this.giro % 2 ? [this.video.videoHeight, this.video.videoWidth] : [this.video.videoWidth, this.video.videoHeight];
    const graus = Math.atan2((pontos[263].y - pontos[33].y) * A, (pontos[263].x - pontos[33].x) * L) * 180 / Math.PI;
    if (Math.abs(graus) > 60) this.giro = (this.giro - Math.round(graus / 90) + 4) % 4;
  }

  resumir(r) {
    // Devolve os pontos para a posição da imagem original da câmera.
    const desfaz = [p => p, p => ({ x: p.y, y: 1 - p.x }), p => ({ x: 1 - p.x, y: 1 - p.y }), p => ({ x: 1 - p.y, y: p.x })][this.giroUsado];
    const pontos = r.faceLandmarks?.[0]?.map(desfaz);
    if (!pontos) return { rosto: null, claridade: this.claridade(0.25, 0.2, 0.5, 0.6) };
    let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
    for (const p of pontos) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const expressoes = {};
    for (const c of r.faceBlendshapes[0].categories) expressoes[c.categoryName] = c.score;
    return {
      rosto: { pontos, expressoes, largura: this.video.videoWidth, altura: this.video.videoHeight,
        caixa: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, l: x1 - x0, a: y1 - y0 } },
      claridade: this.claridade(x0, y0, x1 - x0, y1 - y0),
    };
  }

  // Média de brilho no rosto, de 0 a 255.
  claridade(x, y, l, a) {
    const { videoWidth: L, videoHeight: A } = this.video;
    x = Math.max(0, x); y = Math.max(0, y);
    this.ctx.drawImage(this.video, x * L, y * A, Math.max(1, Math.min(l, 1 - x) * L), Math.max(1, Math.min(a, 1 - y) * A), 0, 0, 16, 16);
    const d = this.ctx.getImageData(0, 0, 16, 16).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    return s / 256;
  }
}
