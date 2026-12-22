# Olhar que Fala

Site e aplicativo Android gratuitos para quem não consegue falar pedir o que precisa
movendo os olhos ou piscando. Depois da primeira visita, o site também abre sem internet.

**Versão de teste.** Pode falhar. Nunca deixe como o único jeito de a pessoa pedir socorro.

## Colocar o site no ar

A pasta `web/` é o site inteiro: não precisa montar nada nem ter servidor próprio.
Serve em qualquer hospedagem de arquivos com **https** (GitHub Pages, Netlify, Cloudflare Pages).
Sem https o navegador não libera a câmera. Para ver no computador: `node servir.mjs`.

No GitHub, `.github/workflows/site.yml` testa e publica sozinho a cada mudança na `main`.
Só na primeira vez: **Settings → Pages → Source → GitHub Actions**.

`montar-claude.mjs` gera em `saida/` a versão da página de teste no Claude.

## Instalar no celular Android

1. Passe o arquivo `olhar-que-fala.apk` para o celular e toque nele.
2. O Android vai avisar que o app não veio da Play Store. Permita a instalação.
3. Abra, toque em **Começar** e permita a câmera.

Precisa de Android 7 ou mais novo, câmera frontal e o "Android System WebView" atualizado.

## Como funciona

- **Mexe os olhos:** a pessoa olha bem para cima, para baixo, para a esquerda ou para a direita.
  O app aprende o movimento de cada pessoa e usa só os que reconhece bem (mínimo de dois).
- **Só pisca:** as opções acendem uma a uma, em voz alta. Fechar os olhos por um instante escolhe.
- **Consegue tocar:** prancha comum, sem câmera.

"Chamar alguém", "Falta de ar" e "Dor no peito" tocam uma sirene no volume máximo até alguém parar.

## Privacidade

O vídeo é lido na memória e descartado. No site, uma regra de segurança (CSP) impede a página
de falar com outros endereços; só a voz do navegador pode usar a internet, se não houver voz
em português instalada. O aplicativo Android não tem permissão de internet, então o
próprio Android impede qualquer envio. As frases e o ajuste ficam só no aparelho.
A biblioteca MediaPipe está fixa na versão 0.10.21: as mais novas enviam métricas de uso ao Google.

## Para quem for mexer no código

| Onde | O quê |
|---|---|
| `web/js/pranchas.js` | frases e figuras (o lugar mais fácil de mudar) |
| `web/js/olhar.js` | reconhecimento do olhar e da piscada |
| `web/js/app.js` | telas |
| `android/` | parte Android e `montar.sh`, que gera o APK |

- `npm test`: testes da lógica.
- `node test/inteiro.cjs olhar` e `node test/inteiro.cjs piscar`: app inteiro com um rosto desenhado (precisa do Playwright).
- `node test/site.cjs`: como site, em tela de computador e sem internet.
- `node servir.mjs`: abre no computador em http://localhost:8080.
- `android/teste.keystore` é a chave de teste do APK e fica fora do repositório de propósito: quem a tem
  pode se passar pelo aplicativo. Sem ela, `montar.sh` cria outra, e a versão nova não instala por cima da antiga.
