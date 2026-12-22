// Prepara em saida/ a versão que roda como página de teste no Claude: node montar-claude.mjs
// Lá não há arquivos .task nem service worker, e a página tem regras de segurança próprias.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
rmSync('saida', { recursive: true, force: true });
cpSync('web', 'saida', { recursive: true });
for (const f of ['sw.js', 'site.webmanifest', 'icones/olho-512.png', 'vendor/face_landmarker.task']) rmSync(`saida/${f}`);
writeFileSync('saida/vendor/face_landmarker.json', JSON.stringify({ base64: readFileSync('web/vendor/face_landmarker.task', 'base64') }));
const busca = 'Aplicativo de comunicação alternativa em português: quem não consegue falar escolhe pedidos como dor, água e banheiro movendo os olhos, piscando ou tocando na tela, e o aparelho fala em voz alta. Usa a câmera, com botões grandes e coloridos. Também: prancha de comunicação, rastreamento ocular.';
writeFileSync('saida/index.html', readFileSync('web/index.html', 'utf8')
  .replace(/<!-- Nada pode sair[^]*?-->\n<meta http-equiv[^]*?>\n/, '')
  .replace(/<link rel="(manifest|apple-touch-icon)".*\n/g, '')
  .replace('</title>\n', `</title>\n<meta name="claude:search" content="${busca}">\n`));
