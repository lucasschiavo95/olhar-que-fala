import { medir, calibrar, Classificador, Permanencia, Piscada, Sequencia } from './olhar.js';
import { PRANCHAS, TITULOS, paginar, posicionar } from './pranchas.js';
import { falar, calar, situacaoDaVoz, destravarSom, bipe, confirma, ligarSirene, desligarSirene } from './voz.js';
import { Camera } from './camera.js';

const tela = document.getElementById('tela');
const video = document.getElementById('video');
const camera = new Camera(video);
const espera = ms => new Promise(r => setTimeout(r, ms));

/* ---------- memória do aparelho ---------- */
const PADRAO = {
  modo: 'olhar', olho: 'dois', tempo: 1200, entrada: 0.6, varredura: 2500, piscada: 700,
  lerOlhar: false, lerPiscar: true, escuro: false, genero: 'o', frases: '', ajustes: {}, emUso: false,
};
let cfg = { ...PADRAO };
try { cfg = { ...PADRAO, ...JSON.parse(localStorage.getItem('olhar') ?? '{}') }; } catch { /* começa do zero */ }
const guardar = () => { try { localStorage.setItem('olhar', JSON.stringify(cfg)); } catch { /* segue sem guardar */ } };
const aplicarTema = () => document.documentElement.classList.toggle('escuro', cfg.escuro);

/* ---------- utilidades de tela ---------- */
// Cada tela tem um número; tarefas demoradas param quando a tela muda.
let geracao = 0;
let naLeitura = null; // recebe cada leitura da câmera
let aoVoltar = null;  // botão voltar do Android
camera.aoLer = (r, t) => naLeitura?.(r, t);

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const g = s => s.replaceAll('{o}', cfg.genero);

function mostrar(html, { voltar = null, leitura = null, cameraVisivel = false } = {}) {
  geracao++;
  naLeitura = leitura; aoVoltar = voltar;
  video.classList.toggle('visivel', cameraVisivel);
  tela.innerHTML = html;
  scrollTo(0, 0);
  // Leva o teclado e o leitor de tela para o título da tela nova.
  const titulo = tela.querySelector('h1');
  if (titulo && geracao > 1) { titulo.tabIndex = -1; titulo.focus({ preventScroll: true }); }
  document.title = titulo && !tela.querySelector('.casa') ? `${titulo.textContent} · Olhar que Fala` : 'Olhar que Fala';
  return geracao;
}
const ao = (id, fn) => document.getElementById(id)?.addEventListener('click', fn);

/** Topo igual em todas as telas do cuidador: voltar sempre no mesmo lugar. */
const cabeca = (titulo, passo) => `<header class="cabeca"><button id="sair"><span aria-hidden="true">‹</span> Voltar</button>${passo
  ? `<span class="passo">Passo ${passo} de 3<span class="pontos" aria-hidden="true">${[1, 2, 3].map(n => `<i class="${n <= passo ? 'feito' : ''}"></i>`).join('')}</span></span>` : ''}</header><h1>${titulo}</h1>`;

const RUMO = { centro: [0, 0], cima: [0, -20], baixo: [0, 18], esquerda: [-30, 0], direita: [30, 0] };
function olhos(para = 'centro') {
  const [x, y] = RUMO[para] ?? [0, 0];
  const um = (cx, n) => para === 'fechado'
    ? `<path d="M${cx - 62} 70q62 46 124 0" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>`
    : `<clipPath id="o${n}"><path d="M${cx - 66} 70q66-78 132 0q-66 78-132 0"/></clipPath>
       <g clip-path="url(#o${n})"><rect x="${cx - 70}" width="140" height="140" fill="#fff"/>
       <g class="iris" style="transform:translate(${x}px,${y}px)"><circle cx="${cx}" cy="70" r="30" fill="#1559d6"/><circle cx="${cx}" cy="70" r="14" fill="#17172f"/><circle cx="${cx + 9}" cy="60" r="6" fill="#fff"/></g></g>
       <path d="M${cx - 66} 70q66-78 132 0q-66 78-132 0" fill="none" stroke="currentColor" stroke-width="7" stroke-linejoin="round"/>`;
  return `<svg class="olhos" viewBox="0 0 340 140" aria-hidden="true">${um(85, 1)}${um(255, 2)}</svg>`;
}

/* ---------- telas do cuidador ---------- */
const MODOS = {
  olhar: ['👀', 'Mexe os olhos', 'Escolhe olhando para cima, para baixo ou para os lados.'],
  piscar: ['😌', 'Só pisca', 'As opções acendem uma por uma. A pessoa fecha os olhos um instante para escolher.'],
  toque: ['👆', 'Consegue tocar', 'Escolhe tocando na tela. Não usa a câmera.'],
};

function inicio() {
  desligarSirene(); calar(); camera.desligar(); window.Nativo?.travarGiro(false);
  cfg.emUso = false; guardar(); manterAcesa(false);
  const tem = cfg.modo === 'toque' || cfg.ajustes[cfg.modo];
  const recado = pediuCamera() ? '<p class="recado">Acabou de permitir a câmera? A página recarrega nessa hora. É só começar de novo.</p>' : '';
  const meu = mostrar(`<div class="casa">
    <div class="capa"><nav aria-label="Menu"><button id="frases">Minhas frases</button><button id="opcoes">Ajustes</button><button id="ajuda">Como usar</button>${window.claude ? '<claude-share></claude-share>' : ''}</nav>
      <div class="chamada"><h1>Olhar que Fala</h1>
      <p>Quem não consegue falar pede o que precisa movendo os olhos ou piscando. Usa a câmera do aparelho e é gratuito.</p>
      <div class="acoes">${tem ? `<button class="claro" id="usar">Usar agora<small>${MODOS[cfg.modo][1]}</small></button><button class="vazado" id="novo">Preparar de novo</button>`
            : '<button class="claro" id="novo">Começar</button><button class="vazado" id="toque">Experimentar com toque</button>'}</div>
      ${recado}<p class="recado" id="sem-voz" hidden>Este aparelho está sem voz em português, então as frases não serão faladas. <button id="resolver">Ver como resolver</button></p></div>${olhos()}</div>
    <section><h2>O que a pessoa consegue fazer?</h2><div class="jeitos">${Object.entries(MODOS).map(([k, [i, n, d]]) => `<button class="opcao" id="j-${k}"><i aria-hidden="true">${i}</i><span><b>${n}</b>${d}</span></button>`).join('')}</div></section>
    <section class="faixa"><h2>Antes de usar</h2><div class="avisos">
      <p><b>Não é para emergência.</b> Esta é uma versão de teste e pode falhar. Nunca deixe como o único jeito de a pessoa pedir socorro.</p>
      <p><b>O vídeo fica no aparelho.</b> As imagens da câmera não são gravadas nem enviadas. ${window.Nativo ? '' : 'Em alguns navegadores, a voz que lê as frases usa a internet.'}</p>
      <p><b>Cada pessoa é uma.</b> Se puder, defina o melhor jeito de usar com um fonoaudiólogo ou terapeuta ocupacional.</p></div></section>
  </div>`);
  ao('usar', () => { destravarSom(); cfg.modo === 'toque' ? usar() : posicionarCelular(true); });
  ao('novo', () => { destravarSom(); escolherModo(); });
  ao('toque', () => comecarCom('toque'));
  for (const k of Object.keys(MODOS)) ao(`j-${k}`, () => comecarCom(k));
  ao('frases', editarFrases); ao('opcoes', opcoes); ao('resolver', opcoes); ao('ajuda', ajuda);
  seguirPonteiro();
  // A lista de vozes chega aos poucos; só avisa depois de dar tempo.
  setTimeout(() => { if (meu === geracao) document.getElementById('sem-voz').hidden = situacaoDaVoz() === 'ok'; }, 2500);
}
function comecarCom(modo) {
  destravarSom(); cfg.modo = modo; guardar();
  modo === 'toque' ? usar() : posicionarCelular(false);
}

/** Os olhos da capa acompanham o mouse: mostra a ideia sem explicar. */
function seguirPonteiro() {
  const svg = tela.querySelector('.capa .olhos'), iris = svg.querySelectorAll('.iris');
  tela.querySelector('.casa').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const c = svg.getBoundingClientRect(), x = e.clientX - c.left - c.width / 2, y = e.clientY - c.top - c.height / 2, d = Math.hypot(x, y) || 1, f = Math.min(1, d / 260);
    iris.forEach(o => { o.style.transform = `translate(${x / d * f * 30}px,${y / d * f * 18}px)`; });
  });
}
// Alguns lugares recarregam a página quando a câmera é permitida.
const pediuCamera = valor => {
  try { if (valor === undefined) return sessionStorage.getItem('pediuCamera') === '1'; sessionStorage.setItem('pediuCamera', valor); } catch { return false; }
};

function escolherModo() {
  mostrar(`<div class="folha">${cabeca('O que a pessoa consegue fazer?', 1)}
    ${Object.entries(MODOS).map(([k, [i, n, d]]) => `<button class="opcao" id="m-${k}"><i aria-hidden="true">${i}</i><span><b>${n}</b>${d}</span></button>`).join('')}
    <p class="nota">Na dúvida, comece por “Mexe os olhos”. Se não der certo, o aplicativo avisa e sugere outro jeito.</p></div>`, { voltar: inicio });
  falar('O que a pessoa consegue fazer? Mexer os olhos, só piscar, ou tocar na tela?');
  for (const k of Object.keys(MODOS)) ao(`m-${k}`, () => comecarCom(k));
  ao('sair', inicio);
}

const lerFrases = () => cfg.frases.split('\n').map(x => x.trim()).filter(Boolean);
const EXEMPLOS = ['Chama a minha filha', 'Quero ouvir o jogo', 'Abre a janela', 'Quero ver as fotos'];

function editarFrases() {
  let excluida = null;
  mostrar(`<div class="folha">${cabeca('Minhas frases')}
    <p>Nomes da família, gostos e pedidos do dia a dia. Aparecem para a pessoa em “Minhas frases”.</p>
    <form id="nova"><label for="frase">Nova frase</label><div class="linha"><input id="frase" maxlength="80" autocomplete="off"><button class="forte">Adicionar</button></div></form>
    <div id="aviso" role="status"></div><ul class="frases" id="lista"></ul>
    <div id="exemplos"></div></div>`, { voltar: inicio });
  const campo = document.getElementById('frase'), aviso = document.getElementById('aviso');
  const gravar = l => { cfg.frases = l.join('\n'); guardar(); desenhar(); };
  const adicionar = texto => {
    const x = texto.trim().replace(/\s+/g, ' '), l = lerFrases();
    if (!x) return;
    excluida = null;
    if (l.some(y => y.toLowerCase() === x.toLowerCase())) { aviso.textContent = 'Essa frase já está na lista.'; return; }
    aviso.textContent = '';
    gravar([...l, x]);
  };
  function desenhar() {
    const l = lerFrases(), faltam = EXEMPLOS.filter(x => !l.includes(x));
    document.getElementById('lista').innerHTML = l.map((x, i) => `<li><span>${esc(x)}</span><button data-ouvir="${i}" aria-label="Ouvir: ${esc(x)}">Ouvir</button><button data-excluir="${i}" aria-label="Excluir: ${esc(x)}">Excluir</button></li>`).join('');
    document.getElementById('exemplos').innerHTML = l.length < 3 && faltam.length ? `<p class="nota">Ideias para começar. Aperte para adicionar:</p><div class="ideias">${faltam.map(x => `<button data-ideia="${x}">+ ${x}</button>`).join('')}</div>` : '';
  }
  desenhar();
  document.getElementById('nova').addEventListener('submit', e => { e.preventDefault(); adicionar(campo.value); campo.value = ''; campo.focus(); });
  tela.querySelector('.folha').addEventListener('click', e => {
    const b = e.target.closest('button'), l = lerFrases();
    if (!b) return;
    if (b.dataset.ideia) adicionar(b.dataset.ideia);
    if (b.dataset.ouvir) falar(l[b.dataset.ouvir]);
    if (b.dataset.excluir) {
      const i = +b.dataset.excluir;
      excluida = [i, l[i]];
      gravar(l.filter((_, k) => k !== i));
      aviso.innerHTML = `Frase excluída. <button id="desfazer">Desfazer</button>`;
      document.getElementById('desfazer').focus();
    }
    if (b.id === 'desfazer' && excluida) { l.splice(excluida[0], 0, excluida[1]); excluida = null; aviso.textContent = 'Frase de volta à lista.'; gravar(l); }
  });
  ao('sair', inicio);
}

const SIM_NAO = [[true, 'Sim'], [false, 'Não']];
const GRUPOS = [
  ['Para quem mexe os olhos', [
    ['tempo', 'Tempo olhando para escolher', 'Aumente se a pessoa escolhe sem querer.', [[800, '0,8 s'], [1200, '1,2 s'], [2000, '2 s'], [3000, '3 s']]],
    ['entrada', 'Força do movimento', 'Use “Pequeno” se a pessoa move pouco os olhos.', [[0.5, 'Pequeno'], [0.6, 'Normal'], [0.75, 'Forte']]],
    ['lerOlhar', 'Ler as opções em voz alta', '', SIM_NAO]]],
  ['Para quem só pisca', [
    ['varredura', 'Tempo em cada opção', 'Aumente se a vez passa antes de a pessoa conseguir.', [[1800, '1,8 s'], [2500, '2,5 s'], [4000, '4 s'], [6000, '6 s']]],
    ['piscada', 'Tempo de olhos fechados para escolher', '', [[500, '0,5 s'], [700, '0,7 s'], [1200, '1,2 s']]],
    ['lerPiscar', 'Ler as opções em voz alta', '', SIM_NAO]]],
  ['Câmera, voz e tela', [
    ['olho', 'Olho que a câmera segue', 'Para pálpebra caída ou curativo. Se mudar, prepare de novo.', [['dois', 'Os dois'], ['esquerdo', 'Esquerdo'], ['direito', 'Direito']]],
    ['genero', 'Ao agradecer, dizer', '', [['o', 'Obrigado'], ['a', 'Obrigada']]],
    ['escuro', 'Cor da tela', 'A clara ajuda a iluminar o rosto. A escura incomoda menos à noite.', [[false, 'Clara'], [true, 'Escura']]]]],
];
const SEM_VOZ = window.Nativo
  ? 'Este celular está sem voz em português. Abra as configurações do Android, procure “Conversão de texto em voz” e baixe Português do Brasil. Precisa de internet só nessa hora.'
  : 'Este navegador está sem voz em português. No computador, tente o Chrome ou o Edge. No celular Android, procure “Conversão de texto em voz” nas configurações e baixe Português do Brasil.';
function opcoes() {
  const voz = situacaoDaVoz();
  mostrar(`<div class="folha">${cabeca('Ajustes')}<p class="nota">Cada mudança é salva na hora, só neste aparelho.</p>
    ${GRUPOS.map(([titulo, itens]) => `<section class="grupo"><h2>${titulo}</h2>${itens.map(([k, n, dica, v]) => `<div class="ajuste" role="group" aria-label="${n}"><span><b>${n}</b>${dica}</span><div>${v.map(([x, r], i) =>
      `<button data-k="${k}" data-i="${i}" aria-pressed="${cfg[k] === x}">${r}</button>`).join('')}</div></div>`).join('')}</section>`).join('')}
    ${voz === 'ok' ? '' : `<p class="recado">${SEM_VOZ}</p>`}
    <div class="linha"><button id="voz">Testar a voz</button><button id="padrao">Voltar ao padrão</button></div></div>`, { voltar: inicio });
  const todos = GRUPOS.flatMap(x => x[1]);
  const mudar = (k, x) => {
    // Trocar o olho muda as medidas: o que foi gravado deixa de valer.
    if (k === 'olho' && cfg.olho !== x) cfg.ajustes = {};
    cfg[k] = x;
  };
  const pintar = () => {
    guardar(); aplicarTema();
    tela.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', todos.find(a => a[0] === b.dataset.k)[3][b.dataset.i][0] === cfg[b.dataset.k]));
  };
  tela.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { mudar(b.dataset.k, todos.find(a => a[0] === b.dataset.k)[3][b.dataset.i][0]); pintar(); }));
  ao('padrao', () => { todos.forEach(([k]) => mudar(k, PADRAO[k])); pintar(); });
  ao('voz', () => falar(`Estou com sede. Obrigad${cfg.genero}.`));
  ao('sair', inicio);
}

const AJUDA = [
  ['Prepare', [['Tela firme na frente do rosto.', 'Celular a uns 40 cm; notebook ou tablet a uns 50 cm.'],
    ['Luz no rosto.', 'À noite, um abajur ajuda. Evite janela clara atrás da pessoa.'],
    ['Mesma inclinação da cabeça.', 'Se a cabeça fica de lado, incline a tela para o mesmo lado.'],
    ['Tomada e volume alto.', window.Nativo ? 'O alarme sobe sozinho para o volume máximo; as frases usam o volume do celular.' : 'O alarme toca no volume em que o aparelho estiver.']]],
  ['Use', [['Olhar:', 'a pessoa olha bem para o lado da opção, até passar da borda da tela, sem virar a cabeça. O botão enche e está escolhido. Depois ela volta a olhar para o meio.'],
    ['Piscar:', 'quando a opção certa acender, a pessoa fecha os olhos até ouvir o bipe e abre.'],
    ['Perguntas:', 'faça a pergunta e aperte “Sim ou não?” no alto da tela.'],
    ['Cores:', 'vermelho toca o alarme, azul fala na hora e verde abre mais opções.']]],
  ['Se algo der errado', [['Não reconhece o olhar:', 'chegue mais perto, melhore a luz e prepare de novo. Em Ajustes, tente movimento “Pequeno”.'],
    ['Escolhe sem querer:', 'aumente o tempo em Ajustes.'],
    ['A tela saiu do lugar:', 'volte ao início e use “Preparar de novo”.']]],
];
function ajuda() {
  mostrar(`<div class="folha">${cabeca('Como usar')}${AJUDA.map(([n, l]) => `<section class="grupo"><h2>${n}</h2><ul class="dicas">${l.map(([a, b]) => `<li><b>${a}</b> ${b}</li>`).join('')}</ul></section>`).join('')}</div>`, { voltar: inicio });
  ao('sair', inicio);
}

function erroDaCamera(e) {
  const texto = {
    NotAllowedError: window.Nativo ? 'O aplicativo precisa de permissão para usar a câmera. Toque em tentar de novo e escolha “Permitir”.'
      : window.claude ? 'Permita a câmera quando a página perguntar. Se já permitiu, clique em tentar de novo. No aplicativo do Claude a câmera não funciona: abra este endereço no Chrome ou no Edge.'
      : 'Permita a câmera quando o navegador perguntar. Se já recusou, clique no ícone ao lado do endereço do site, libere a câmera e tente de novo.',
    NotFoundError: 'Não encontrei nenhuma câmera neste aparelho.',
    NotReadableError: 'Outro programa está usando a câmera. Feche chamadas de vídeo e tente de novo.',
    SemCamera: 'Este navegador não libera a câmera para esta página. Abra no Chrome, Edge, Firefox ou Safari atualizado, em um endereço que comece com https.',
    SemArquivos: 'Não consegui baixar o leitor dos olhos. Confira a internet e tente de novo. Ela só é necessária na primeira vez.',
  }[e?.name] ?? 'Não consegui ligar o leitor dos olhos neste aparelho.';
  mostrar(`<div class="folha">${cabeca('A câmera não ligou')}<p>${texto}</p>
    <p class="nota">${esc(e?.name ?? '')} ${esc(e?.message ?? '')}</p>
    <button class="forte" id="de-novo">Tentar de novo</button><button id="toque">Usar pelo toque</button></div>`, { voltar: inicio });
  ao('de-novo', () => posicionarCelular(false));
  ao('toque', () => { cfg.modo = 'toque'; guardar(); usar(); });
  ao('sair', inicio);
}

/* ---------- posicionar o celular ---------- */
function conselho({ rosto, claridade }) {
  if (!rosto) return claridade < 40 ? 'Está escuro. Acenda uma luz.' : 'Coloque o rosto na frente da câmera.';
  const { caixa, largura: L, altura: A, pontos: p } = rosto;
  const tamanho = caixa.l * L / Math.min(L, A);
  const inclina = Math.abs(Math.atan2((p[263].y - p[33].y) * A, (p[263].x - p[33].x) * L)) * 180 / Math.PI;
  if (claridade < 40) return 'Está escuro. Acenda uma luz.';
  if (inclina > 30) return 'Deixe a tela na mesma inclinação da cabeça.';
  if (tamanho < 0.28) return 'Chegue a tela mais perto.';
  if (tamanho > 0.9) return 'Afaste um pouco a tela.';
  if (caixa.x < 0.25 || caixa.x > 0.75 || caixa.y < 0.2 || caixa.y > 0.8) return 'Deixe o rosto no meio da tela.';
  return null;
}

async function posicionarCelular(usarSalvo) {
  const meu = mostrar(`<div class="folha">${cabeca('Ligando a câmera…', 2)}${olhos()}<div class="barra"><div id="barra"></div></div><p class="nota">Na primeira vez são 13 MB. Depois abre rápido.</p></div>`, { voltar: inicio });
  ao('sair', inicio);
  pediuCamera('1');
  try {
    await camera.ligar(parte => {
      if (meu !== geracao) return;
      tela.querySelector('h1').textContent = 'Preparando o leitor dos olhos…';
      document.getElementById('barra').style.transform = `scaleX(${parte})`;
    });
    pediuCamera('0');
  } catch (e) { camera.desligar(); if (meu === geracao) erroDaCamera(e); return; }
  if (meu !== geracao) { if (!naLeitura) camera.desligar(); return; }

  let ultimaDica, desde = 0, ultimaFala = -1e9, bomDesde = null, n = 0;
  mostrar(`<div class="folha">${cabeca('Posicione a tela', 2)}<div class="janela" id="janela"><span class="guia"></span></div>
    <p class="dica" id="dica" aria-live="polite">Procurando o rosto…</p>
    <p class="nota" id="lento" hidden>Este aparelho está lendo devagar. Feche outros programas.</p>
    <button class="forte empurra" id="seguir" disabled>Continuar</button></div>`, {
    voltar: inicio, cameraVisivel: true,
    leitura: (r, t) => {
      const d = conselho(r), dica = document.getElementById('dica');
      if (d !== ultimaDica) { ultimaDica = d; desde = t; }
      // Só troca o aviso quando ele se mantém, para não ficar piscando.
      if (t - desde > 500) {
        dica.textContent = d ?? 'Muito bom! Deixe assim.';
        dica.classList.toggle('boa', !d);
        if (d && t - desde > 1500 && t - ultimaFala > 7000) { ultimaFala = t; falar(d); }
      }
      bomDesde = d ? null : bomDesde ?? t;
      const seguir = document.getElementById('seguir');
      seguir.disabled = !r.rosto;
      seguir.textContent = d && r.rosto ? 'Continuar mesmo assim' : 'Continuar';
      tela.querySelector('.guia').classList.toggle('boa', !d);
      document.getElementById('lento').hidden = !(++n > 20 && camera.ms > 220);
      if (usarSalvo && bomDesde !== null && t - bomDesde > 1500) usar();
    },
  });
  encaixarVideo();
  ao('seguir', () => usarSalvo ? usar() : ajustar());
  ao('sair', inicio);
}

function encaixarVideo() {
  const j = document.getElementById('janela')?.getBoundingClientRect();
  if (j) Object.assign(video.style, { left: `${j.left + scrollX}px`, top: `${j.top + scrollY}px`, width: `${j.width}px`, height: `${j.height}px` });
}
addEventListener('resize', encaixarVideo);

/* ---------- ajuste da pessoa ---------- */
const PASSOS = {
  centro: ['Olhe para o meio da tela', 'Olhe para o meio da tela, e fique assim.'],
  esquerda: ['Olhe bem para a esquerda', 'Agora olhe bem para a esquerda, passando da borda da tela. Fique olhando até o bipe.'],
  direita: ['Olhe bem para a direita', 'Agora olhe bem para a direita. Fique olhando até o bipe.'],
  cima: ['Olhe bem para cima', 'Agora olhe bem para cima. Fique olhando até o bipe.'],
  baixo: ['Olhe bem para baixo', 'Agora olhe para baixo, sem fechar os olhos. Fique olhando até o bipe.'],
  fechado: ['Feche os olhos', 'Agora feche os olhos. Pode abrir quando ouvir o bipe.'],
};

async function ajustar() {
  const passos = cfg.modo === 'olhar' ? ['centro', 'esquerda', 'direita', 'cima', 'baixo', 'fechado'] : ['centro', 'fechado'];
  const gravacoes = {};
  let destino = null;
  const meu = mostrar(`<div class="folha">${cabeca('Vamos conhecer o seu olhar', 3)}<div class="seta" id="seta" aria-hidden="true"></div>
    <div class="calibra"><div id="desenho">${olhos()}</div><p id="estado">Ouça a voz e siga com os olhos.</p>
    <div class="barra"><div id="barra"></div></div><p class="nota" id="conta"></p></div></div>`, {
    voltar: inicio,
    leitura: r => { if (destino && r.rosto && destino.length < 20) destino.push(lerMedida(r.rosto)); },
  });
  ao('sair', inicio);
  const vivo = () => meu === geracao;
  await falar('Vou pedir para você olhar para alguns lados. Se não conseguir algum, não tem problema.');
  for (const [i, k] of passos.entries()) {
    if (!vivo()) return;
    const [titulo, frase] = PASSOS[k];
    document.getElementById('desenho').innerHTML = olhos(k);
    tela.querySelector('h1').textContent = titulo;
    const seta = document.getElementById('seta'), estado = document.getElementById('estado');
    seta.className = `seta s-${k}`;
    seta.textContent = { esquerda: '←', direita: '→', cima: '↑', baixo: '↓' }[k] ?? '';
    estado.textContent = 'Prepare-se…';
    document.getElementById('conta').textContent = `${i + 1} de ${passos.length}`;
    await falar(frase);
    await espera(1500); // tempo para o corpo responder
    if (!vivo()) return;
    destino = gravacoes[k] = [];
    estado.textContent = 'Continue assim…';
    const fim = performance.now() + 6000;
    while (destino.length < 20 && performance.now() < fim) { await espera(60); if (!vivo()) return; }
    destino = null;
    bipe();
    estado.textContent = 'Muito bem!';
    seta.className = 'seta';
    document.getElementById('barra').style.transform = `scaleX(${(i + 1) / passos.length})`;
    await espera(900);
  }
  if (vivo()) resultado(calibrar(gravacoes));
}
const lerMedida = r => medir(r.pontos, r.expressoes, r.largura, r.altura, cfg.olho);

function resultado(a) {
  const olhar = cfg.modo === 'olhar';
  const serve = a.ok && (olhar ? a.olharServe : a.piscadaServe);
  if (serve) { cfg.ajustes[cfg.modo] = a; guardar(); }
  const nomes = { cima: 'para cima', baixo: 'para baixo', esquerda: 'para a esquerda', direita: 'para a direita' };
  const lista = a.ok && olhar ? a.direcoes.map(d => nomes[d]).join(', ').replace(/, ([^,]*)$/, ' e $1') : '';
  const outro = olhar ? a.ok && a.piscadaServe : true;
  const titulo = serve ? 'Deu certo!' : 'Ainda não deu';
  const texto = serve
    ? (olhar ? `Reconheci o olhar ${lista}.` : 'Reconheci quando os olhos fecham.')
    : !a.ok ? 'Não consegui ver o rosto o tempo todo. Confira a luz e a posição e tente de novo.'
    : olhar ? 'O movimento dos olhos ficou pequeno demais para eu separar. Tente de novo com mais luz e a tela mais perto.'
            : 'Não consegui separar olho aberto de olho fechado. Tente com mais luz ou outro ângulo.';
  mostrar(`<div class="folha">${cabeca(titulo, 3)}${olhos(serve ? 'centro' : 'fechado')}<p>${texto}</p>
    ${a.ok && olhar ? `<ul class="direcoes">${Object.entries({ cima: '↑ Cima', baixo: '↓ Baixo', esquerda: '← Esquerda', direita: '→ Direita' }).map(([d, n]) => `<li class="${a.direcoes.includes(d) ? 'sim' : ''}">${n}<b>${a.direcoes.includes(d) ? 'funcionou' : 'não deu'}</b></li>`).join('')}</ul>` : ''}
    ${serve ? '<button class="forte empurra" id="usar">Usar agora</button>' : ''}
    <button id="repetir" class="${serve ? '' : 'forte'}">Repetir</button>
    ${!serve && outro ? `<button id="trocar">Tentar ${olhar ? 'só com piscada' : 'com o movimento dos olhos'}</button>` : ''}</div>`, { voltar: inicio });
  falar(`${titulo} ${texto}`);
  ao('usar', usar);
  ao('repetir', () => posicionarCelular(false));
  ao('trocar', () => { cfg.modo = olhar ? 'piscar' : 'olhar'; guardar(); posicionarCelular(false); });
  ao('sair', inicio);
}

/* ---------- uso: a pessoa falando ---------- */
let trava = null; // no aplicativo Android quem mantém a tela acesa é o próprio aplicativo
async function manterAcesa(sim) {
  try {
    if (sim) trava = await navigator.wakeLock?.request('screen');
    else { await trava?.release(); trava = null; }
  } catch { /* sem suporte: vale o tempo de tela do aparelho */ }
}
let sessao = null;

function usar() {
  const a = cfg.ajustes[cfg.modo];
  cfg.emUso = true; guardar();
  sessao = { modo: cfg.modo, ultima: null, semRosto: 0, avisou: false };
  if (sessao.modo === 'olhar') {
    sessao.classificador = new Classificador(a, cfg.entrada);
    sessao.direcoes = a.direcoes;
    sessao.permanencia = new Permanencia(cfg.tempo);
  } else if (sessao.modo === 'piscar') sessao.piscada = new Piscada(a, cfg.piscada);
  if (sessao.modo === 'toque') camera.desligar();
  manterAcesa(true);
  window.Nativo?.travarGiro(true); // deitado, o sensor do celular gira a tela à toa
  prancha('inicio');
}
const sair = () => { sessao = null; if (document.fullscreenElement) encher(); inicio(); };

/** Um toque sem querer não pode deixar a pessoa sem voz: sair pede confirmação. */
function pedirSaida() {
  const b = document.getElementById('fim');
  if (!b || b.dataset.certo) return sair();
  b.dataset.certo = '1'; b.textContent = 'Sair mesmo?';
  setTimeout(() => { delete b.dataset.certo; b.textContent = 'Sair'; }, 3500);
}

function itensDe(nome) {
  if (nome === 'minhas') return lerFrases().map(x => ({ icone: '⭐', nome: x, fala: x }));
  // Sem frases escritas, a opção só gastaria o esforço da pessoa.
  return nome === 'inicio' && !lerFrases().length ? PRANCHAS.inicio.filter(x => x.vai !== 'minhas') : PRANCHAS[nome];
}

// A cor diz o que acontece: vermelho toca o alarme, azul fala, verde abre opções, cinza navega.
const tipo = x => x.alarme ? 'alarme' : x.acao ? 'navega' : x.vai ? 'abre' : 'fala';
const SETAS = { cima: '↑', baixo: '↓', esquerda: '←', direita: '→' };
const htmlBloco = (item, classe, i) => `<button class="bloco ${tipo(item)} ${classe}" data-i="${i}"><span class="enche"></span>${SETAS[i] ? `<span class="rumo" aria-hidden="true">${SETAS[i]}</span>` : ''}<i aria-hidden="true">${item.icone}</i><span class="nome${item.nome.length > 22 ? ' comprido' : ''}">${esc(g(item.nome))}</span>${item.detalhe ? `<small>${item.detalhe}</small>` : ''}</button>`;
const podeEncher = !window.Nativo && document.fullscreenEnabled;
const encher = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
function topo(nome) {
  const u = sessao.ultima;
  const meio = nome !== 'inicio' ? `<h1>${TITULOS[nome]}</h1>`
    : `<h1 class="oculto">Prancha</h1>${u ? `<button class="ultima" id="ouvir" aria-label="Ouvir de novo: ${esc(u.frase)}"><span>🔊 ${esc(u.frase)}</span><small>${u.hora}</small></button>` : ''}`;
  return `<div class="topo"><button id="fim">Sair</button><div class="sinal" id="sinal">${meio}</div><p class="alerta" id="alerta" role="status" hidden>Não vejo o rosto</p>${podeEncher ? '<button class="so-grande" id="cheia">Tela cheia</button>' : ''}<button id="simnao">Sim ou não?</button></div>`;
}

function prancha(nome, pagina = 0) {
  desligarSirene();
  const s = sessao, olhar = s.modo === 'olhar';
  const lugares = olhar ? s.direcoes.length : 6;
  // Com só dois gestos, "Sim" e "Não" precisam dos dois lugares.
  const temVolta = nome !== 'inicio' && !(nome === 'simnao' && lugares === 2);
  const paginas = paginar(itensDe(nome), lugares, temVolta);
  const itens = paginas[pagina % paginas.length];
  let corpo, mapa;
  if (olhar) {
    mapa = posicionar(itens, s.direcoes);
    const faixa = d => mapa[d] ? 'minmax(0,1fr)' : '0';
    const lados = mapa.esquerda || mapa.direita;
    corpo = `<div class="prancha cruz" style="grid-template-areas:'cima cima cima' 'esquerda meio direita' 'baixo baixo baixo';grid-template-rows:${faixa('cima')} ${lados ? 'minmax(0,1.3fr)' : '60px'} ${faixa('baixo')}">
      <div class="meio" aria-hidden="true"><span></span>descanse aqui</div>${Object.entries(mapa).map(([d, x]) => htmlBloco(x, `d-${d}`, d)).join('')}</div>`;
  } else corpo = `<div class="prancha lista ${s.modo}">${itens.map((x, i) => htmlBloco(x, '', i)).join('')}</div>`;

  const opcoesDeTela = { voltar: nome === 'inicio' ? pedirSaida : () => prancha('inicio') };
  const escolher = item => {
    if (!item) return;
    confirma();
    if (item.acao === 'mais') return prancha(nome, pagina + 1);
    if (item.acao === 'voltar') return prancha('inicio');
    if (item.acao === 'descansar') return descansar();
    if (item.vai) return prancha(item.vai);
    dizer(item);
  };
  if (olhar) opcoesDeTela.leitura = leituraDoOlhar(d => escolher(mapa[d]));
  const meu = mostrar(`<div class="uso">${topo(nome)}${corpo}</div>`, opcoesDeTela);
  tela.querySelectorAll('.bloco').forEach(b => b.addEventListener('click', () => escolher(olhar ? mapa[b.dataset.i] : itens[b.dataset.i])));
  ao('fim', pedirSaida); ao('ouvir', () => falar(s.ultima.frase)); ao('simnao', () => prancha('simnao')); ao('cheia', encher);
  if (s.modo === 'piscar') varrer(meu, itens, escolher);
  else if (olhar && cfg.lerOlhar) {
    const lado = { cima: 'Em cima', baixo: 'Embaixo', esquerda: 'Esquerda', direita: 'Direita' };
    falar(s.direcoes.filter(d => mapa[d]).map(d => `${lado[d]}: ${g(mapa[d].nome)}.`).join(' '));
  }
}

/** Avisa o cuidador quando a câmera perde o rosto. */
function vigiarRosto(r, t) {
  const s = sessao, alerta = document.getElementById('alerta'), sinal = document.getElementById('sinal');
  const avisar = sim => { if (alerta && alerta.hidden === sim) { alerta.hidden = !sim; sinal.hidden = sim; } };
  if (r.rosto) { avisar(false); s.semRosto = 0; s.avisou = false; return true; }
  s.semRosto ||= t;
  if (t - s.semRosto > 3000) avisar(true);
  if (t - s.semRosto > 20000 && !s.avisou) { s.avisou = true; falar('Não estou vendo o rosto. Ajuste a tela, por favor.'); }
  return false;
}

function leituraDoOlhar(escolheu) {
  const s = sessao;
  s.permanencia.zerar();
  return (r, t) => {
    const l = vigiarRosto(r, t) ? s.classificador.ler(lerMedida(r.rosto), t) : null;
    const p = s.permanencia.atualizar(l, t);
    tela.querySelectorAll('.bloco').forEach(b => {
      const meu = b.dataset.i === p.dir;
      b.classList.toggle('olhando', meu);
      b.querySelector('.enche').style.transform = `scaleX(${meu ? p.progresso : 0})`;
    });
    if (p.escolheu) escolheu(p.escolheu);
  };
}

/** Modo piscada: acende uma opção por vez até a pessoa fechar os olhos um instante. */
async function varrer(meu, itens, escolher) {
  const s = sessao, blocos = [...tela.querySelectorAll('.bloco')];
  let i = 0, alvo = null, voltas = 0;
  s.piscada.zerar();
  naLeitura = (r, t) => {
    const ev = s.piscada.atualizar(vigiarRosto(r, t) ? lerMedida(r.rosto) : null, t);
    if (ev === 'fechou') alvo = i;
    if (ev === 'pode_abrir') { bipe(); blocos[alvo]?.classList.add('valeu'); }
    if (ev === 'curta' || ev === 'longa_demais') { blocos[alvo]?.classList.remove('valeu'); alvo = null; }
    if (ev === 'escolheu') { const item = itens[alvo]; alvo = null; escolher(item); }
  };
  const vivo = () => meu === geracao;
  while (vivo()) {
    blocos.forEach((b, k) => b.classList.toggle('vez', k === i));
    const inicioVez = performance.now();
    if (cfg.lerPiscar) await falar(g(itens[i].nome));
    // Enquanto os olhos estão fechados a vez não passa.
    while (vivo() && (performance.now() - inicioVez < cfg.varredura || s.piscada.fechado)) await espera(50);
    if (!vivo()) return;
    if (++i >= itens.length) { i = 0; voltas++; }
    // Ninguém escolheu nada em três voltas: silencia e espera ser chamado.
    if (voltas >= 3) return descansar();
  }
}

function dizer(item) {
  const frase = g(item.fala);
  sessao.ultima = { frase, hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) };
  if (item.alarme) return alarme(item, frase);
  const meu = mostrar(`<div class="uso"><div class="falando" id="cartao" role="status"><i aria-hidden="true">${item.icone}</i><h1>${esc(frase)}</h1></div></div>`, { voltar: () => prancha('inicio') });
  Promise.all([falar(frase), espera(3000)]).then(() => { if (meu === geracao) prancha('inicio'); });
  ao('cartao', () => prancha('inicio'));
}

function alarme(item, frase) {
  const s = sessao, parar = PRANCHAS.alarme[0];
  const fim = s.modo === 'olhar' ? s.direcoes.at(-1) : null;
  const como = { cima: 'olhe para cima', baixo: 'olhe para baixo', esquerda: 'olhe para a esquerda', direita: 'olhe para a direita' };
  const dica = fim ? `Para parar, toque ou ${como[fim]}` : s.modo === 'piscar' ? 'Para parar, toque ou feche os olhos um instante' : 'Toque para parar';
  const volta = () => prancha('inicio');
  mostrar(`<div class="uso"><div class="falando socorro" role="alert"><i aria-hidden="true">${item.icone}</i><h1>${esc(frase)}</h1>${htmlBloco(parar, '', fim ?? 0)}<p class="dica-alarme">${dica}</p></div></div>`, { voltar: volta });
  tela.querySelector('.bloco').addEventListener('click', volta);
  if (fim) naLeitura = leituraDoOlhar(d => { if (d === fim) volta(); });
  if (s.modo === 'piscar') {
    s.piscada.zerar();
    naLeitura = (r, t) => { if (s.piscada.atualizar(r.rosto ? lerMedida(r.rosto) : null, t) === 'escolheu') volta(); };
  }
  ligarSirene(frase);
}

/** Descanso: a pessoa pode ver TV ou dormir sem escolher nada sem querer. */
function descansar() {
  calar();
  const s = sessao, volta = () => { confirma(); prancha('inicio'); };
  let dica = 'Toque para voltar.', leitura = null;
  if (s.modo === 'olhar') {
    const lados = s.direcoes.includes('esquerda') && s.direcoes.includes('direita') ? ['esquerda', 'direita'] : s.direcoes.slice(0, 2);
    const seq = new Sequencia([lados[0], lados[1], lados[0]]);
    const n = { cima: 'cima', baixo: 'baixo', esquerda: 'esquerda', direita: 'direita' };
    dica = `Para voltar, olhe: ${n[lados[0]]}, ${n[lados[1]]}, ${n[lados[0]]}. Ou toque na tela.`;
    leitura = (r, t) => { if (r.rosto && seq.atualizar(s.classificador.ler(lerMedida(r.rosto), t).dir, t)) volta(); };
  } else if (s.modo === 'piscar') {
    const seq = new Sequencia(['pisca', 'pisca'], 7000);
    s.piscada.zerar();
    dica = 'Para voltar, feche os olhos um instante duas vezes. Ou toque na tela.';
    leitura = (r, t) => {
      const ev = s.piscada.atualizar(r.rosto ? lerMedida(r.rosto) : null, t);
      if (ev === 'pode_abrir') bipe();
      if (ev === 'escolheu' && seq.registrar('pisca', t)) volta();
    };
  }
  mostrar(`<div class="uso"><div class="falando descanso" id="cartao"><i>😴</i><span>Descansando</span><p>${dica}</p></div></div>`, { voltar: volta, leitura });
  ao('cartao', volta);
}

/* ---------- vida do aplicativo ---------- */
window.__voltar = () => { if (!aoVoltar) return false; aoVoltar(); return true; };
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { if (camera.ligada) { camera.desligar(); camera.religar = true; } return; }
  if (sessao) manterAcesa(true);
  if (camera.religar) { camera.religar = false; try { await camera.ligar(); } catch (e) { erroDaCamera(e); } }
});
/** Depois de uma queda, volta direto para a prancha, sem depender do cuidador. */
async function retomar() {
  const meu = mostrar(`<div class="folha centro">${olhos()}<h1>Voltando…</h1></div>`, { voltar: inicio });
  try { if (cfg.modo !== 'toque') await camera.ligar(); } catch (e) { return erroDaCamera(e); }
  if (meu === geracao) usar(); else if (!naLeitura) camera.desligar();
}
aplicarTema();
if (location.hash === '#retomar' && cfg.emUso) retomar(); else inicio();
// Site: guarda os arquivos para abrir sem internet. O aplicativo Android já os traz dentro.
if (!window.Nativo && !window.claude) navigator.serviceWorker?.register('sw.js').catch(() => {});
