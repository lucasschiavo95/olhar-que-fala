// Testa como site: tela de computador, sem as funções do Android, e sem internet na segunda visita.
// Uso: node test/site.cjs [pasta para as fotos]
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fotos = process.argv[2];
(async () => {
  const srv = spawn('node', ['servir.mjs'], { env: { ...process.env, PORT: 8125 }, stdio: 'inherit' });
  await new Promise(r => setTimeout(r, 600));
  const nav = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await nav.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(() => { window.__site = true; });
  await ctx.addInitScript({ path: __dirname + '/rosto.js' });
  const p = await ctx.newPage(), erros = [], fora = [];
  p.on('pageerror', e => erros.push(e.message));
  p.on('request', q => { if (!/^(http:\/\/localhost:8125|data:|blob:)/.test(q.url())) fora.push(q.url()); });
  const foto = async n => fotos && p.screenshot({ path: `${fotos}/s-${n}.png` });
  const ate = async (re, ms = 15000) => { try { await p.waitForFunction(s => new RegExp(s, 'i').test(document.getElementById('tela').innerText), re.source, { timeout: ms }); } catch { throw new Error(`esperava ${re}, tela: ${await p.locator('#tela').innerText()}`); } };
  const olhar = (x, y, fecha = 0) => p.evaluate(a => Object.assign(window.__rosto, a), { x, y, fecha });
  try {
    await p.goto('http://localhost:8125/'); await foto('inicio');
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.click('#novo'); await p.click('#m-piscar'); await ate(/Posicione/, 60000); await ate(/Muito bom/); await foto('posicao');
    await p.click('#seguir'); await ate(/Feche os olhos/, 25000); await olhar(0, 0, 1); await ate(/Deu certo/, 20000); await olhar(0, 0);
    console.log('site: câmera e ajuste ok');
    // Segunda visita com o servidor desligado: tudo tem que vir do aparelho.
    srv.kill(); await new Promise(r => setTimeout(r, 500));
    await p.reload(); await ate(/Usar agora/); await p.click('#usar'); await ate(/Chamar/, 60000); await foto('piscar');
    console.log('site: abre e lê os olhos sem internet ok');
    await p.click('#fim'); await p.click('#fim'); await p.click('#ajuda'); await foto('ajuda');
    // Sem câmera e com permissão negada, a tela explica e oferece o toque.
    await p.reload(); await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('negada', 'NotAllowedError'); }; });
    await p.click('#novo'); await p.click('#m-olhar'); await ate(/Permita a câmera/); await foto('negada');
    await p.click('#toque'); await ate(/Chamar/); await foto('toque');
    await p.click('.bloco:has-text("Água")'); await ate(/Estou com sede/);
    console.log('site: câmera negada e toque ok');
    assert.deepEqual(erros, []); assert.deepEqual(fora, []); console.log('site: sem erros e sem conexão para fora');
  } catch (e) { console.error('FALHOU', e.message, erros); if (fotos) await foto('falha'); process.exitCode = 1; }
  await nav.close(); srv.kill();
})();
