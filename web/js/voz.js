// Fala, bipes e sirene. No aplicativo Android usa a voz do próprio celular
// (window.Nativo); no navegador usa speechSynthesis.
const nativo = window.Nativo;
let pedidos = 0;
const esperando = new Map();
window.__falou = id => { esperando.get(id)?.(); esperando.delete(id); };

// Prefere a voz instalada no aparelho: as outras mandam o texto para a internet.
function melhorVoz() {
  const pt = speechSynthesis.getVoices().filter(v => /^pt/i.test(v.lang));
  const nota = v => (/BR/i.test(v.lang) ? 2 : 0) + (v.localService ? 1 : 0);
  return pt.sort((a, b) => nota(b) - nota(a))[0] ?? null;
}
if (!nativo) window.speechSynthesis?.getVoices(); // a lista chega aos poucos; pedir cedo adianta

export function falar(texto) {
  const id = String(++pedidos);
  // Se o celular não tiver voz instalada, segue mesmo assim depois deste tempo.
  const limite = 1200 + texto.length * 95;
  return new Promise(ok => {
    for (const fim of esperando.values()) fim();
    esperando.clear();
    const relogio = setTimeout(() => window.__falou(id), limite);
    esperando.set(id, () => { clearTimeout(relogio); ok(); });
    if (nativo) return nativo.falar(texto, id);
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const f = new SpeechSynthesisUtterance(texto);
    f.lang = 'pt-BR'; f.rate = 0.95;
    f.voice = melhorVoz();
    f.onend = f.onerror = () => window.__falou(id);
    speechSynthesis.speak(f);
  });
}
export function calar() {
  if (nativo) nativo.calar(); else window.speechSynthesis?.cancel();
}
/** 'ok' | 'sem_portugues' | 'carregando' */
export function situacaoDaVoz() {
  if (nativo) return nativo.situacaoDaVoz();
  const v = window.speechSynthesis?.getVoices() ?? [];
  return !v.length ? 'carregando' : v.some(x => /^pt/i.test(x.lang)) ? 'ok' : 'sem_portugues';
}

let ctx;
function audio() { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }
export function destravarSom() { try { audio(); } catch { /* sem áudio */ } }

function tom(freq, inicio, dur, volume, tipo = 'sine') {
  const c = audio(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + inicio;
  o.type = tipo; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(volume, t + 0.02);
  g.gain.setValueAtTime(volume, t + dur - 0.03);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur);
}
export const bipe = () => tom(880, 0, 0.12, 0.25);
export const confirma = () => { tom(660, 0, 0.1, 0.3); tom(990, 0.1, 0.16, 0.3); };

let sirene;
export function ligarSirene(frase) {
  desligarSirene();
  nativo?.volumeMaximo();
  let vivo = true;
  sirene = () => { vivo = false; nativo?.volumeNormal(); };
  (async () => {
    while (vivo) {
      for (let i = 0; i < 4; i++) { tom(950, i * 0.5, 0.25, 0.9, 'square'); tom(700, i * 0.5 + 0.25, 0.25, 0.9, 'square'); }
      await new Promise(r => setTimeout(r, 2200));
      if (vivo) await falar(frase);
      await new Promise(r => setTimeout(r, 400));
    }
  })();
}
export function desligarSirene() { if (sirene) { sirene(); sirene = null; calar(); } }
