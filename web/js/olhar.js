// Lógica pura do olhar: sem câmera, sem tela. Testada em test/olhar.test.mjs.
//
// Em vez de tentar descobrir o ponto exato da tela (câmera barata erra por
// centímetros), o app reconhece GESTOS: olhar bem para cima, baixo, esquerda
// ou direita, e fechar os olhos por um instante. Cada pessoa grava os próprios
// gestos no ajuste, então vale para quem está deitado, de lado ou com pouco
// movimento.

export const DIRECOES = ['cima', 'esquerda', 'direita', 'baixo'];

// Ruído mínimo assumido por medida; evita confiar demais em gravações curtas.
const PISO = [0.012, 0.012, 0.04, 0.04];

const mediana = v => {
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
// Desvio robusto: ignora piscadas e tremidas no meio da gravação.
const espalhamento = v => {
  const m = mediana(v);
  return 1.4826 * mediana(v.map(x => Math.abs(x - m)));
};
const ponto = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const norma = a => Math.sqrt(ponto(a, a));

/**
 * Transforma os pontos do rosto em medidas que não dependem da distância nem
 * da inclinação da cabeça na imagem.
 * olho: 'dois' | 'esquerdo' | 'direito' (da pessoa), para quem tem um olho
 * com pálpebra caída, curativo ou desvio.
 */
export function medir(pontos, expressoes, largura, altura, olho = 'dois') {
  const p = i => [pontos[i].x * largura, pontos[i].y * altura];
  const umOlho = (a, b, iris) => {
    const [ax, ay] = p(a), [bx, by] = p(b), [ix, iy] = p(iris);
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    const mx = ix - (ax + bx) / 2, my = iy - (ay + by) / 2;
    return [(mx * dx + my * dy) / L2, (my * dx - mx * dy) / L2];
  };
  const e = n => expressoes[n] ?? 0;
  const lados = {
    direito: () => [...umOlho(33, 133, 468),
      e('eyeLookUpRight') - e('eyeLookDownRight'),
      e('eyeLookInRight') - e('eyeLookOutRight'), e('eyeBlinkRight')],
    esquerdo: () => [...umOlho(362, 263, 473),
      e('eyeLookUpLeft') - e('eyeLookDownLeft'),
      e('eyeLookOutLeft') - e('eyeLookInLeft'), e('eyeBlinkLeft')],
  };
  const usados = olho === 'dois' ? ['direito', 'esquerdo'] : [olho];
  const m = usados.map(l => lados[l]());
  const media = m[0].map((_, i) => m.reduce((s, x) => s + x[i], 0) / m.length);
  return { v: media.slice(0, 4), piscada: media[4] };
}

/**
 * gravacoes: { centro:[{v,piscada}], cima:[...], ..., fechado:[...] }
 * Devolve o ajuste da pessoa, já dizendo quais gestos são confiáveis.
 */
export function calibrar(gravacoes) {
  const resumo = a => ({
    v: [0, 1, 2, 3].map(i => mediana(a.map(x => x.v[i]))),
    piscada: mediana(a.map(x => x.piscada)),
  });
  const vale = a => a && a.length >= 5;
  if (!vale(gravacoes.centro)) return { ok: false, motivo: 'sem_centro' };

  const centro = resumo(gravacoes.centro);
  const fechado = vale(gravacoes.fechado) ? resumo(gravacoes.fechado) : null;
  const sigma = PISO.map((piso, i) => Math.max(piso, espalhamento(gravacoes.centro.map(x => x.v[i]))));

  const rejeitados = {};
  const candidatos = [];
  for (const d of DIRECOES) {
    if (!vale(gravacoes[d])) continue;
    const r = resumo(gravacoes[d]);
    const z = r.v.map((x, i) => (x - centro.v[i]) / sigma[i]);
    const forca = norma(z);
    if (forca < 3) { rejeitados[d] = 'fraco'; continue; }
    // Olhar para baixo quase fecha a pálpebra. Se não der para separar de
    // olho fechado, dormir viraria uma escolha. Melhor não usar o gesto.
    if (fechado && fechado.piscada - r.piscada < 0.15) { rejeitados[d] = 'parece_fechado'; continue; }
    candidatos.push({ d, z, forca, piscada: r.piscada });
  }
  candidatos.sort((a, b) => b.forca - a.forca);
  const gestos = {};
  const maxPiscada = [centro.piscada];
  for (const c of candidatos) {
    const parecido = Object.values(gestos).some(z => ponto(z, c.z) / (norma(z) * c.forca) > 0.75);
    if (parecido) { rejeitados[c.d] = 'parecido'; continue; }
    gestos[c.d] = c.z;
    maxPiscada.push(c.piscada);
  }
  const aberto = Math.max(...maxPiscada);
  const direcoes = DIRECOES.filter(d => gestos[d]);
  const diferenca = fechado ? fechado.piscada - centro.piscada : 0;
  return {
    ok: true,
    centro: centro.v, sigma, gestos, direcoes, rejeitados,
    // Acima deste valor o olho conta como fechado e o olhar é ignorado.
    limiteOlhar: fechado ? (aberto + fechado.piscada) / 2 : Math.min(0.9, aberto + 0.25),
    piscaAberto: centro.piscada,
    piscaFechado: fechado ? fechado.piscada : null,
    olharServe: direcoes.length >= 2,
    piscadaServe: diferenca >= 0.2,
  };
}

/** Diz para onde a pessoa está olhando agora. */
export class Classificador {
  constructor(ajuste, entrada = 0.6) {
    this.a = ajuste;
    this.entrada = entrada;
    this.desvio = [0, 0, 0, 0]; // correção lenta quando o celular ou a cabeça escorrega
    this.maxDesvio = 0.35 * Math.min(...Object.values(ajuste.gestos).map(norma));
    this.ultimo = null;
  }
  ler(medida, t) {
    const { a } = this;
    if (medida.piscada > a.limiteOlhar) return { dir: null, fechado: true, notas: {} };
    const bruto = medida.v.map((x, i) => (x - a.centro[i]) / a.sigma[i]);
    const z = bruto.map((x, i) => x - this.desvio[i]);
    const notas = {};
    let melhor = null, segundo = -Infinity;
    for (const d of a.direcoes) {
      const g = a.gestos[d];
      notas[d] = ponto(z, g) / ponto(g, g);
      if (melhor === null || notas[d] > notas[melhor]) {
        if (melhor !== null) segundo = Math.max(segundo, notas[melhor]);
        melhor = d;
      } else segundo = Math.max(segundo, notas[d]);
    }
    const dt = this.ultimo === null ? 0 : Math.min(500, t - this.ultimo);
    this.ultimo = t;
    if (notas[melhor] < 0.35) {
      const k = dt / 20000;
      const novo = this.desvio.map((x, i) => x + k * (bruto[i] - x));
      const n = norma(novo);
      this.desvio = n > this.maxDesvio ? novo.map(x => x * this.maxDesvio / n) : novo;
    }
    const claro = notas[melhor] >= this.entrada && notas[melhor] - segundo >= 0.15;
    return { dir: claro ? melhor : null, fechado: false, notas };
  }
}

/** Escolhe quando o olhar fica parado numa direção; exige voltar ao centro antes da próxima. */
export class Permanencia {
  constructor(tempo = 1200) { this.tempo = tempo; this.zerar(); }
  zerar() { this.dir = null; this.acumulado = 0; this.sumiu = 0; this.ultimo = null; this.travado = true; this.neutro = 0; }
  atualizar(leitura, t) {
    const dt = this.ultimo === null ? 0 : Math.min(300, t - this.ultimo);
    this.ultimo = t;
    if (this.travado) {
      this.neutro = leitura && !leitura.dir && !leitura.fechado ? this.neutro + dt : 0;
      if (this.neutro >= 300) this.travado = false;
      return { dir: null, progresso: 0, escolheu: null };
    }
    const dir = leitura ? leitura.dir : null;
    if (dir && dir === this.dir) { this.acumulado += dt; this.sumiu = 0; }
    else if (dir) { this.dir = dir; this.acumulado = 0; this.sumiu = 0; }
    else if (this.dir) {
      // Uma piscada natural no meio não deve zerar a escolha.
      this.sumiu += dt;
      if (this.sumiu > 400) { this.dir = null; this.acumulado = 0; }
    }
    if (this.dir && dir && this.acumulado >= this.tempo) {
      const escolheu = this.dir;
      this.zerar();
      return { dir: escolheu, progresso: 1, escolheu };
    }
    return { dir: this.dir, progresso: Math.min(1, this.acumulado / this.tempo), escolheu: null };
  }
}

/**
 * Separa a piscada de propósito (longa) da natural (curta) e do sono (muito longa).
 * Eventos: 'fechou', 'pode_abrir' (já valeu), 'escolheu', 'curta', 'longa_demais'.
 */
export class Piscada {
  constructor(ajuste, minimo = 700, maximo = 4000) {
    const vao = ajuste.piscaFechado - ajuste.piscaAberto;
    this.fecha = ajuste.piscaAberto + 0.6 * vao;
    this.abre = ajuste.piscaAberto + 0.4 * vao;
    this.minimo = minimo; this.maximo = maximo;
    this.zerar();
  }
  zerar() { this.desde = null; this.avisou = false; }
  get fechado() { return this.desde !== null; }
  // Sem rosto não há como saber se abriu: descarta em vez de escolher errado.
  atualizar(medida, t) {
    if (!medida) { this.zerar(); return null; }
    if (this.desde === null) {
      if (medida.piscada >= this.fecha) { this.desde = t; this.avisou = false; return 'fechou'; }
      return null;
    }
    const dur = t - this.desde;
    if (medida.piscada <= this.abre) {
      this.zerar();
      return dur < this.minimo ? 'curta' : dur <= this.maximo ? 'escolheu' : 'longa_demais';
    }
    if (!this.avisou && dur >= this.minimo) { this.avisou = true; return 'pode_abrir'; }
    return null;
  }
}

/** Reconhece uma sequência curta (ex.: esquerda, direita, esquerda) para sair do descanso. */
export class Sequencia {
  constructor(passos, janela = 6000) { this.passos = passos; this.janela = janela; this.feitos = []; this.anterior = null; }
  atualizar(sinal, t) {
    if (!sinal || sinal === this.anterior) return false;
    this.anterior = sinal;
    return this.registrar(sinal, t);
  }
  registrar(sinal, t) {
    this.feitos.push({ sinal, t });
    if (this.feitos.length > this.passos.length) this.feitos.shift();
    const certo = this.feitos.length === this.passos.length
      && this.feitos.every((f, i) => f.sinal === this.passos[i])
      && t - this.feitos[0].t <= this.janela;
    if (certo) { this.feitos = []; this.anterior = null; }
    return certo;
  }
}
