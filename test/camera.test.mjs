// O leitor precisa achar o rosto de quem está deitado de lado em relação à câmera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from '../web/js/camera.js';

const nova = () => { const c = new Camera({ videoWidth: 640, videoHeight: 480 }); c.claridade = () => 100; return c; };
// Olhos na horizontal, girados "graus" no sentido do relógio em torno do meio da imagem.
const rosto = (graus, L, A) => {
  const r = graus * Math.PI / 180, p = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  p[33] = { x: 0.5 - 60 * Math.cos(r) / L, y: 0.5 - 60 * Math.sin(r) / A };
  p[263] = { x: 0.5 + 60 * Math.cos(r) / L, y: 0.5 + 60 * Math.sin(r) / A };
  return p;
};

test('sem rosto, tenta as quatro posições', () => {
  const c = nova(), vistos = new Set();
  for (let t = 0; t < 4000; t += 80) { c.acertarGiro(null, t); vistos.add(c.giro); }
  assert.deepEqual([...vistos].sort(), [0, 1, 2, 3]);
});

test('rosto deitado fica em pé e não muda mais', () => {
  for (const graus of [0, 45, 90, 180, 270]) {
    const c = nova();
    for (let t = 0; t < 2000; t += 80) {
      const [L, A] = c.giro % 2 ? [480, 640] : [640, 480];
      c.acertarGiro(rosto(graus + 90 * c.giro, L, A), t);
    }
    assert.equal((graus / 90 + c.giro) % 4 < 1 ? 0 : 1, 0, `${graus} graus`);
  }
});

test('os pontos voltam para a posição da imagem original', () => {
  for (const giro of [0, 1, 2, 3]) {
    const c = nova(); c.giroUsado = giro;
    // Ponto (0,2; 0,1) da câmera, visto na imagem girada.
    const visto = [{ x: 0.2, y: 0.1 }, { x: 0.9, y: 0.2 }, { x: 0.8, y: 0.9 }, { x: 0.1, y: 0.8 }][giro];
    const p = c.resumir({ faceLandmarks: [[visto]], faceBlendshapes: [{ categories: [] }] }).rosto.pontos[0];
    assert.ok(Math.abs(p.x - 0.2) < 1e-9 && Math.abs(p.y - 0.1) < 1e-9, `giro ${giro}`);
  }
});
