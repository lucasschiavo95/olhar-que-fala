// Rosto desenhado que substitui a câmera nos testes. window.__rosto controla os olhos.
(() => {
  window.__rosto = { x: 0, y: 0, fecha: 0, some: false, luz: 1 };
  const c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const g = c.getContext('2d');
  const atual = { x: 0, y: 0, fecha: 0 };
  function desenhar() {
    const r = window.__rosto;
    for (const k of ['x', 'y', 'fecha']) atual[k] += (r[k] - atual[k]) * 0.5;
    g.fillStyle = '#8c939c'; g.fillRect(0, 0, 640, 480);
    if (!r.some) {
      const j = () => (Math.random() - 0.5) * 0.6;
      g.save(); g.translate(320 + j(), 240 + j());
      g.fillStyle = '#c08a6c'; g.fillRect(-45, 120, 90, 130);
      g.fillStyle = '#3a4a63'; g.beginPath(); g.ellipse(0, 270, 190, 70, 0, 0, 7); g.fill();
      g.fillStyle = '#2b1d16'; g.beginPath(); g.ellipse(0, -45, 122, 140, 0, 0, 7); g.fill();
      let p = g.createRadialGradient(-25, -10, 20, 0, 0, 170);
      p.addColorStop(0, '#edbf9f'); p.addColorStop(0.7, '#d9a282'); p.addColorStop(1, '#a87355');
      g.fillStyle = p; g.beginPath(); g.moveTo(-104, -40); g.bezierCurveTo(-104, -170, 104, -170, 104, -40); g.bezierCurveTo(104, 70, 60, 150, 0, 152); g.bezierCurveTo(-60, 150, -104, 70, -104, -40); g.fill();
      for (const s of [-1, 1]) {
        g.save(); g.translate(s * 44, -18);
        g.fillStyle = 'rgba(110,65,45,.28)'; g.beginPath(); g.ellipse(0, -4, 33, 21, 0, 0, 7); g.fill();
        const a = 12 * (1 - atual.fecha) + 0.6 - Math.max(0, atual.y) * 0.25, b = 9 * (1 - atual.fecha) + 0.6;
        g.save(); g.beginPath(); g.moveTo(-25, 2); g.quadraticCurveTo(0, -2 * a + 2, 25, 0); g.quadraticCurveTo(0, 2 * b, -25, 2); g.clip();
        g.fillStyle = '#f7f3ef'; g.fillRect(-30, -30, 60, 60);
        g.fillStyle = '#4a2f1c'; g.beginPath(); g.arc(atual.x, atual.y, 10.5, 0, 7); g.fill();
        g.fillStyle = '#0d0806'; g.beginPath(); g.arc(atual.x, atual.y, 5, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(atual.x - 3, atual.y - 3, 1.8, 0, 7); g.fill();
        g.restore();
        g.strokeStyle = '#2a1710'; g.lineWidth = 3; g.beginPath(); g.moveTo(-26, 2); g.quadraticCurveTo(0, -2 * a + 2, 26, 0); g.stroke();
        g.lineWidth = 1.2; g.beginPath(); g.moveTo(-25, 2); g.quadraticCurveTo(0, 2 * b, 25, 0); g.stroke();
        g.restore();
        g.strokeStyle = '#33211a'; g.lineWidth = 8; g.beginPath(); g.moveTo(s * 18, -48); g.quadraticCurveTo(s * 46, -62, s * 74, -46); g.stroke();
      }
      g.strokeStyle = 'rgba(120,70,50,.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-8, -15); g.quadraticCurveTo(-14, 25, -19, 36); g.quadraticCurveTo(0, 54, 19, 36); g.stroke();
      g.fillStyle = 'rgba(70,30,20,.7)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 9, 42, 5, 3, 0, 0, 7); g.fill(); }
      g.fillStyle = '#b1564f'; g.beginPath(); g.moveTo(-36, 86); g.quadraticCurveTo(-10, 72, 0, 78); g.quadraticCurveTo(10, 72, 36, 86); g.quadraticCurveTo(0, 112, -36, 86); g.fill();
      g.strokeStyle = '#6d2a28'; g.lineWidth = 2; g.beginPath(); g.moveTo(-35, 86); g.quadraticCurveTo(0, 90, 35, 86); g.stroke();
      g.restore();
    }
    if (r.luz < 1) { g.fillStyle = `rgba(0,0,0,${1 - r.luz})`; g.fillRect(0, 0, 640, 480); }
  }
  setInterval(desenhar, 33); desenhar();
  window.__canvas = c;
  if (!navigator.mediaDevices) return;
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
  // Voz de mentira: registra o que foi dito e termina logo.
  window.__ditos = [];
  if (window.__site) return; // como site, sem as funções do celular
  window.Nativo = {
    falar(t, id) { window.__ditos.push(t); setTimeout(() => window.__falou(id), 250); }, calar() {},
    situacaoDaVoz: () => 'ok', travarGiro() {}, volumeMaximo() { window.__volume = 'max'; }, volumeNormal() { window.__volume = 'normal'; },
  };
})();
