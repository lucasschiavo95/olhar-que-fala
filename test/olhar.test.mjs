import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrar, Classificador, Permanencia, Piscada, Sequencia, medir } from '../web/js/olhar.js';
import { PRANCHAS, paginar, posicionar } from '../web/js/pranchas.js';

let semente = 7;
const acaso = () => ((semente = (semente * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
const BASE = {
  centro: [0, 0, 0, 0, 0.1], cima: [0, -0.08, 0.5, 0, 0.05], baixo: [0, 0.07, -0.5, 0, 0.45],
  esquerda: [0.15, 0, 0, 0.6, 0.1], direita: [-0.15, 0, 0, -0.6, 0.1], fechado: [0, 0.03, -0.3, 0, 0.85],
};
const amostra = (g, { forca = 1, ruido = 1, desvio = [0, 0, 0, 0] } = {}) => ({
  v: BASE[g].slice(0, 4).map((x, i) => x * forca + desvio[i] + acaso() * ruido * [0.01, 0.01, 0.04, 0.04][i]),
  piscada: Math.max(0, BASE[g][4] + acaso() * 0.03),
});
const gravar = (op, gestos = Object.keys(BASE)) =>
  Object.fromEntries(gestos.map(g => [g, Array.from({ length: 18 }, () => amostra(g, op))]));

test('pessoa com bom movimento: quatro direções e piscada', () => {
  const a = calibrar(gravar());
  assert.deepEqual(a.direcoes, ['cima', 'esquerda', 'direita', 'baixo']);
  assert.ok(a.olharServe && a.piscadaServe);
  const c = new Classificador(a);
  for (const d of [...a.direcoes, 'centro', 'fechado']) for (let i = 0; i < 50; i++)
    assert.equal(c.ler(amostra(d), i * 80).dir, a.direcoes.includes(d) ? d : null, d);
});

test('movimento fraco (30%) ainda serve', () => {
  const a = calibrar(gravar({ forca: 0.3, ruido: 0.6 }));
  assert.ok(a.olharServe, JSON.stringify(a.rejeitados));
});

test('sem movimento nenhum: olhar é recusado', () => {
  const g = gravar({ forca: 0 });
  const a = calibrar(g);
  assert.equal(a.olharServe, false);
});

test('só movimento vertical (síndrome do encarceramento) funciona', () => {
  const g = gravar();
  g.esquerda = g.centro; g.direita = g.centro;
  const a = calibrar(g);
  assert.deepEqual(a.direcoes, ['cima', 'baixo']);
  assert.ok(a.olharServe);
});

test('olhar para baixo que parece olho fechado é descartado', () => {
  const g = gravar();
  g.baixo = g.baixo.map(x => ({ ...x, piscada: 0.8 }));
  const a = calibrar(g);
  assert.equal(a.rejeitados.baixo, 'parece_fechado');
});

test('ler a tela (olhar pequeno) não escolhe nada', () => {
  const c = new Classificador(calibrar(gravar()));
  for (let i = 0; i < 100; i++) for (const d of ['esquerda', 'direita', 'cima'])
    assert.equal(c.ler(amostra(d, { forca: 0.35 }), i * 80).dir, null);
});

test('celular escorregando devagar é compensado', () => {
  const c = new Classificador(calibrar(gravar()));
  let t = 0;
  for (; t < 60000; t += 80) c.ler(amostra('centro', { desvio: [0.045 * t / 60000, 0, 0, 0.15 * t / 60000] }), t);
  const desvio = [0.045, 0, 0, 0.15];
  assert.equal(c.ler(amostra('centro', { desvio }), t).dir, null);
  assert.equal(c.ler(amostra('direita', { desvio }), t).dir, 'direita');
});

const rodar = (p, passos) => { // passos: [leitura, ms][]
  let t = 0; const saiu = [];
  for (const [l, ms] of passos) for (const fim = t + ms; t < fim; t += 80) {
    const r = p.atualizar(l, t); if (r.escolheu) saiu.push(r.escolheu);
  }
  return saiu;
};
const N = { dir: null, fechado: false }, F = { dir: null, fechado: true }, E = { dir: 'esquerda', fechado: false };

test('permanência: uma escolha por olhada, e só depois de voltar ao centro', () => {
  assert.deepEqual(rodar(new Permanencia(1200), [[N, 500], [E, 6000]]), ['esquerda']);
  assert.deepEqual(rodar(new Permanencia(1200), [[N, 500], [E, 1600], [N, 500], [E, 1600]]), ['esquerda', 'esquerda']);
  assert.deepEqual(rodar(new Permanencia(1200), [[N, 500], [E, 900], [N, 600], [E, 900]]), []);
});
test('permanência: piscada natural não zera; começar já olhando de lado não escolhe', () => {
  assert.deepEqual(rodar(new Permanencia(1200), [[N, 500], [E, 700], [F, 240], [E, 700]]), ['esquerda']);
  assert.deepEqual(rodar(new Permanencia(1200), [[E, 5000]]), []);
});
test('permanência: sem rosto não escolhe', () => {
  assert.deepEqual(rodar(new Permanencia(1200), [[N, 500], [E, 800], [null, 5000]]), []);
});

test('piscada: natural, de propósito e sono', () => {
  const p = new Piscada(calibrar(gravar()));
  let t = 0; const ev = [];
  const por = (g, ms) => { for (const f = t + ms; t < f; t += 80) { const e = p.atualizar(g && amostra(g), t); if (e) ev.push(e); } };
  por('centro', 500); por('fechado', 240); por('centro', 500);
  por('fechado', 1000); por('centro', 500); por('fechado', 9000); por('centro', 300);
  assert.deepEqual(ev, ['fechou', 'curta', 'fechou', 'pode_abrir', 'escolheu', 'fechou', 'pode_abrir', 'longa_demais']);
  ev.length = 0; por('fechado', 1000); por(null, 500); por('centro', 500);
  assert.ok(!ev.includes('escolheu'));
});

test('sequência para acordar', () => {
  const s = new Sequencia(['esquerda', 'direita', 'esquerda']);
  assert.equal(s.atualizar('esquerda', 0), false);
  assert.equal(s.atualizar('esquerda', 100), false);
  assert.equal(s.atualizar('direita', 900), false);
  assert.equal(s.atualizar('esquerda', 1800), true);
  const l = new Sequencia(['esquerda', 'direita', 'esquerda']);
  l.atualizar('esquerda', 0); l.atualizar('direita', 5000);
  assert.equal(l.atualizar('esquerda', 9000), false);
});

test('pranchas: todo item é alcançável com 2, 3 ou 4 gestos', () => {
  for (const [nome, itens] of Object.entries(PRANCHAS)) for (const dirs of [['cima', 'baixo'], ['esquerda', 'direita'], ['cima', 'esquerda', 'direita'], ['cima', 'esquerda', 'direita', 'baixo']]) {
    const vistos = new Set();
    for (const pg of paginar(itens, dirs.length, nome !== 'inicio' && nome !== 'alarme')) {
      const m = posicionar(pg, dirs);
      assert.equal(Object.keys(m).length, pg.length);
      for (const [d, i] of Object.entries(m)) { assert.ok(dirs.includes(d)); vistos.add(i.nome); }
    }
    for (const i of itens) assert.ok(vistos.has(i.nome), `${nome}/${i.nome}`);
    for (const i of itens) if (i.vai && i.vai !== 'minhas') assert.ok(PRANCHAS[i.vai], i.vai);
  }
});

test('medida não muda com cabeça inclinada nem com distância', () => {
  const olho = (iris, ang, esc) => {
    const g = (x, y) => ({ x: 0.5 + esc * (x * Math.cos(ang) - y * Math.sin(ang)), y: 0.5 + esc * (x * Math.sin(ang) + y * Math.cos(ang)) });
    const p = []; p[33] = g(-3, 0); p[133] = g(-1, 0); p[468] = g(-2 + iris, 0.1); p[362] = g(1, 0); p[263] = g(3, 0); p[473] = g(2 + iris, 0.1);
    return p;
  };
  const a = medir(olho(0.3, 0, 0.1), {}, 480, 480), b = medir(olho(0.3, 0.6, 0.05), {}, 480, 480);
  a.v.forEach((x, i) => assert.ok(Math.abs(x - b.v[i]) < 1e-9));
  assert.ok(a.v[0] > 0.1);
});
