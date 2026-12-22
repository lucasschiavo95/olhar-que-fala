// O que a pessoa pode dizer. "vai" abre outra prancha; "alarme" toca a sirene.
export const PRANCHAS = {
  inicio: [
    { icone: '🔔', nome: 'Chamar alguém', fala: 'Preciso de ajuda! Venha aqui, por favor!', alarme: true },
    { icone: '😣', nome: 'Dor', vai: 'dor' },
    { icone: '💧', nome: 'Água', fala: 'Estou com sede.' },
    { icone: '🚽', nome: 'Banheiro', vai: 'banheiro' },
    { icone: '😮‍💨', nome: 'Falta de ar', fala: 'Estou com falta de ar! Venha rápido!', alarme: true },
    { icone: '🛏️', nome: 'Posição', vai: 'posicao' },
    { icone: '👍', nome: 'Sim ou não', vai: 'simnao' },
    { icone: '🌡️', nome: 'Incômodo', vai: 'incomodo' },
    { icone: '🍲', nome: 'Fome', fala: 'Estou com fome.' },
    { icone: '💬', nome: 'Conversar', vai: 'conversa' },
    { icone: '⭐', nome: 'Minhas frases', vai: 'minhas' },
    { icone: '😴', nome: 'Descansar', acao: 'descansar' },
  ],
  dor: [
    { icone: '🤕', nome: 'Cabeça', fala: 'Estou com dor de cabeça.' },
    { icone: '🫁', nome: 'Peito', fala: 'Estou com dor no peito! Venha rápido!', alarme: true },
    { icone: '🤰', nome: 'Barriga', fala: 'Estou com dor na barriga.' },
    { icone: '🔙', nome: 'Costas', fala: 'Estou com dor nas costas.' },
    { icone: '💪', nome: 'Braço', fala: 'Estou com dor no braço.' },
    { icone: '🦵', nome: 'Perna', fala: 'Estou com dor na perna.' },
    { icone: '👄', nome: 'Boca ou garganta', fala: 'Estou com dor na boca ou na garganta.' },
    { icone: '💊', nome: 'Remédio', fala: 'Estou com dor. Veja se está na hora do remédio, por favor.' },
  ],
  banheiro: [
    { icone: '🚽', nome: 'Quero ir', fala: 'Preciso ir ao banheiro.' },
    { icone: '🩲', nome: 'Trocar fralda', fala: 'Preciso trocar a fralda.' },
    { icone: '🚿', nome: 'Banho', fala: 'Quero tomar banho.' },
  ],
  posicao: [
    { icone: '🔄', nome: 'Virar de lado', fala: 'Me vire de lado, por favor.' },
    { icone: '⬆️', nome: 'Levantar', fala: 'Levante minha cabeça, por favor.' },
    { icone: '⬇️', nome: 'Abaixar', fala: 'Abaixe minha cabeça, por favor.' },
    { icone: '🛌', nome: 'Travesseiro', fala: 'Arrume meu travesseiro, por favor.' },
    { icone: '🪑', nome: 'Sentar', fala: 'Quero me sentar.' },
  ],
  incomodo: [
    { icone: '🥶', nome: 'Frio', fala: 'Estou com frio.' },
    { icone: '🥵', nome: 'Calor', fala: 'Estou com calor.' },
    { icone: '🫧', nome: 'Secreção', fala: 'Preciso limpar a secreção.' },
    { icone: '🤢', nome: 'Enjoo', fala: 'Estou com enjoo.' },
    { icone: '🖐️', nome: 'Coceira', fala: 'Estou com coceira.' },
    { icone: '💡', nome: 'Luz', fala: 'A luz está me incomodando.' },
    { icone: '🔊', nome: 'Barulho', fala: 'O barulho está me incomodando.' },
  ],
  simnao: [
    { icone: '👍', nome: 'Sim', fala: 'Sim.' , lado: 'esquerda' },
    { icone: '👎', nome: 'Não', fala: 'Não.', lado: 'direita' },
  ],
  conversa: [
    { icone: '🙏', nome: 'Obrigad{o}', fala: 'Obrigad{o}.' },
    { icone: '❤️', nome: 'Eu te amo', fala: 'Eu te amo.' },
    { icone: '🫂', nome: 'Fica comigo', fala: 'Fica aqui comigo.' },
    { icone: '📺', nome: 'Televisão', fala: 'Quero ver televisão.' },
    { icone: '🎵', nome: 'Música', fala: 'Quero ouvir música.' },
    { icone: '🌙', nome: 'Quero dormir', fala: 'Quero dormir.' },
    { icone: '😢', nome: 'Estou triste', fala: 'Estou triste.' },
    { icone: '🙂', nome: 'Estou bem', fala: 'Estou bem.' },
  ],
  alarme: [{ icone: '✋', nome: 'Parar alarme', acao: 'parar_alarme', lado: 'fim' }],
};

/**
 * Divide uma prancha em páginas que cabem nos gestos que a pessoa consegue fazer.
 * O último lugar de cada página fica para "Mais opções" ou "Voltar", sempre
 * na mesma posição, para virar costume.
 */
export function paginar(itens, lugares, temVolta) {
  const VOLTAR = { icone: '↩️', nome: 'Voltar', acao: 'voltar' };
  const MAIS = { icone: '➡️', nome: 'Mais opções', acao: 'mais' };
  const todos = temVolta ? [...itens, VOLTAR] : [...itens];
  if (todos.length <= lugares) return [todos];
  const cabe = Math.max(1, lugares - 1), paginas = [];
  for (let i = 0; i < todos.length; i += cabe) paginas.push([...todos.slice(i, i + cabe), MAIS]);
  return paginas;
}

/** Coloca cada item da página numa direção. */
export function posicionar(pagina, direcoes) {
  const livres = [...direcoes], mapa = {};
  const pegar = (item, d) => { mapa[d] = item; livres.splice(livres.indexOf(d), 1); };
  const resto = [];
  for (const item of pagina) {
    if (item.lado === 'fim' || item.acao === 'mais' || item.acao === 'voltar') {
      const fim = direcoes[direcoes.length - 1];
      if (livres.includes(fim)) { pegar(item, fim); continue; }
    } else if (item.lado && livres.includes(item.lado)) { pegar(item, item.lado); continue; }
    resto.push(item);
  }
  for (const item of resto) pegar(item, livres[0]);
  return mapa;
}
