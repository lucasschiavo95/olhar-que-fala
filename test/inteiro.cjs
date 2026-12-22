// Teste do aplicativo inteiro num navegador, com o detector de rosto real.
// Uso: node test/inteiro.cjs olhar|piscar [pasta para as fotos das telas]
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const parte = process.argv[2] ?? 'olhar', fotos = process.argv[3];
const PORTA = parte === 'olhar' ? 8123 : 8124;
const OLHAR = { centro: [0, 0], esquerda: [11, 0], direita: [-11, 0], cima: [0, -8], baixo: [0, 7] }; // imagem não espelhada
(async () => {
  const srv = spawn('node', ['servir.mjs'], { env: { ...process.env, PORT: PORTA }, stdio: 'inherit' });
  await new Promise(r => setTimeout(r, 600));
  const nav = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await nav.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: fotos ? 2 : 1 });
  const erros = [], fora = [];
  p.on('pageerror', e => erros.push(e.message));
  p.on('request', q => { if (!new RegExp(`^(http://localhost:${PORTA}|data:|blob:)`).test(q.url())) fora.push(q.url()); });
  await p.addInitScript({ path: __dirname + '/rosto.js' });
  const foto = async n => fotos && p.screenshot({ path: `${fotos}/${n}.png` });
  const olhar = (d, fecha = 0) => p.evaluate(([x, y, fecha]) => Object.assign(window.__rosto, { x, y, fecha }), [...OLHAR[d], fecha]);
  const ditos = () => p.evaluate(() => window.__ditos.splice(0));
  const texto = () => p.locator('#tela').innerText();
  const ate = async (re, ms = 9000) => { try { await p.waitForFunction(s => new RegExp(s, 'i').test(document.getElementById('tela').innerText), re.source, { timeout: ms }); } catch { throw new Error(`esperava ${re}, tela: ${await texto()}`); } };
  const escolher = async (d, re) => { await olhar('centro'); await p.waitForTimeout(700); await olhar(d); await ate(re); await olhar('centro'); };
  try {
    await p.goto(`http://localhost:${PORTA}/`);
    if (parte === 'olhar') {
    await foto('1-inicio');
    await p.click('#novo'); await foto('2-modo');
    // ----- modo olhar -----
    await p.click('#m-olhar');
    await ate(/Posicione/, 60000); await ate(/Muito bom/, 15000); await foto('3-posicao');
    await p.click('#seguir');
    const passos = { 'para a esquerda': 'esquerda', 'para a direita': 'direita', 'para cima': 'cima', 'para baixo': 'baixo' };
    for (const [t, d] of Object.entries(passos)) { await ate(new RegExp(t), 20000); await olhar(d); if (d === 'esquerda') { await p.waitForTimeout(500); await foto('4-ajuste'); } }
    await ate(/Feche os olhos/, 20000); await olhar('centro', 1);
    await ate(/Deu certo|Ainda não/, 20000); await olhar('centro');
    await foto('5-resultado'); console.log('ajuste:', (await texto()).split('\n').filter(Boolean)[1]);
    const a = await p.evaluate(() => JSON.parse(localStorage.olhar).ajustes.olhar);
    console.log('gestos aceitos:', a.direcoes, 'recusados:', a.rejeitados);
    assert.ok(a.direcoes.includes('esquerda') && a.direcoes.includes('direita'));
    await p.click('#usar'); await ate(/Chamar/); await foto('6-prancha');
    await p.waitForTimeout(4000); await ditos();
    assert.match(await texto(), /Chamar/, 'olhando para o meio, nada muda');
    // piscada natural e olho fechado (sono) não escolhem
    await olhar('centro', 1); await p.waitForTimeout(6000); await olhar('centro'); await p.waitForTimeout(400);
    assert.match(await texto(), /Chamar/); assert.deepEqual(await ditos(), []);
    const mapa = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.bloco')].map(b => [b.dataset.i, b.querySelector('.nome').innerText])));
    const onde = async nome => { for (let k = 0; k < 14; k++) { const m = await mapa(); const d = Object.keys(m).find(x => m[x] === nome); if (d) return d; const mais = Object.keys(m).find(x => / opções$/.test(m[x])); const antes = JSON.stringify(m); await olhar('centro'); await p.waitForTimeout(700); await olhar(mais); await p.waitForFunction(o => JSON.stringify(Object.fromEntries([...document.querySelectorAll('.bloco')].map(b => [b.dataset.i, b.querySelector('.nome').innerText]))) !== o, antes, { timeout: 6000 }); await olhar('centro'); } throw new Error('não achei ' + nome); };
    let d = await onde('Água'); await olhar('centro'); await p.waitForTimeout(700); await olhar(d); await p.waitForTimeout(800); await foto('7-escolhendo');
    await ate(/Estou com sede/); await foto('8-falando'); await olhar('centro');
    assert.ok((await ditos()).includes('Estou com sede.')); await ate(/Chamar/);
    d = await onde('Dor'); await escolher(d, /Cabeça/); 
    d = await onde('Barriga'); await escolher(d, /dor na barriga/); await ate(/Chamar/);
    console.log('olhar: água e dor na barriga ok');
    d = await onde('Chamar alguém'); await escolher(d, /Parar alarme/); await foto('9-alarme');
    assert.equal(await p.evaluate(() => window.__volume), 'max');
    await escolher(a.direcoes.at(-1), /Descansar|Água|Dor/); assert.equal(await p.evaluate(() => window.__volume), 'normal');
    d = await onde('Descansar'); await escolher(d, /Descansando/); await foto('10-descanso');
    for (const x of ['esquerda', 'direita', 'esquerda']) { await olhar(x); await p.waitForTimeout(700); } await ate(/Chamar/); await olhar('centro');
    console.log('olhar: alarme, descanso e volta ok');
    await p.evaluate(() => { window.__rosto.some = true; }); await ate(/Não vejo o rosto/); await foto('11-sem-rosto');
    await p.evaluate(() => { window.__rosto.some = false; });
    await p.click('#fim'); await ate(/Sair mesmo/); await p.click('#fim');
    } else {
    // ----- modo piscada -----
    await p.click('#novo'); await p.click('#m-piscar'); await ate(/Posicione/, 60000); await ate(/Muito bom/, 15000); await p.click('#seguir');
    await ate(/Feche os olhos/, 20000); await olhar('centro', 1); await ate(/Deu certo|Ainda não/, 20000); await olhar('centro');
    await p.click('#usar'); await ate(/Chamar/);
    await p.waitForFunction(() => document.querySelector('.vez')?.innerText.includes('Água'), null, { timeout: 15000 });
    await foto('12-piscada');
    await olhar('centro', 1); await p.waitForTimeout(200); await olhar('centro'); await p.waitForTimeout(300);
    assert.match(await texto(), /Chamar/, 'piscada natural não escolhe');
    await p.waitForFunction(() => document.querySelector('.vez')?.innerText.includes('Água'), null, { timeout: 25000 });
    await olhar('centro', 1); await p.waitForTimeout(1300); await olhar('centro'); await ate(/Estou com sede/);
    await ate(/Chamar/); console.log('piscada: água ok');
    // queda do navegador interno: volta sozinho para a prancha
    await p.goto('about:blank'); await p.goto(`http://localhost:${PORTA}/#retomar`); await ate(/Chamar/, 60000);
    console.log('piscada: volta sozinho depois de uma queda ok');
    await ate(/Descansando/, 70000);
    for (let i = 0; i < 2; i++) { await olhar('centro', 1); await p.waitForTimeout(1300); await olhar('centro'); await p.waitForTimeout(700); } await ate(/Chamar/);
    console.log('piscada: descanso sozinho e volta ok');
    await p.click('#fim'); await ate(/Sair mesmo/); await p.click('#fim');
    }
    await p.click('#opcoes'); await foto('13-ajustes');
    assert.deepEqual(erros, []); assert.deepEqual(fora, []); console.log('sem erros e sem nenhuma conexão para fora');
  } catch (e) { console.error('FALHOU', e.message, erros); await p.screenshot({ path: (fotos ?? '/tmp') + `/falha-${parte}.png` }); process.exitCode = 1; }
  await nav.close(); srv.kill();
})();
