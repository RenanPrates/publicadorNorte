// Passo Pastas: as pastas do site montadas a partir dos caminhos da mídia, o plano para mover arquivos e pastas
// e a atualização das escolhas do evento que apontam para os caminhos movidos.
import { OCULTA } from '@norte/motor';
import type { ArquivoMidia, Evento } from './tipos';

/** "a/b/c.png" → "a/b/" ("" na raiz) */
export const pastaDe = (caminho: string) => caminho.slice(0, caminho.lastIndexOf('/') + 1);
export const nomeDe = (caminho: string) => caminho.replace(/\/$/, '').split('/').pop() || '';

/** todas as pastas (com barra no fim), inclusive as intermediárias e as `extras` (criadas na tela, ainda vazias) */
export function todasPastas(caminhos: string[], extras: string[] = []): string[] {
  const out = new Set<string>();
  for (const c of [...caminhos, ...extras.map((p) => p + 'x')]) {
    const partes = c.split('/');
    for (let i = 1; i < partes.length; i++) out.add(partes.slice(0, i).join('/') + '/');
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

/** o que fica direto dentro de `pasta` ("" = raiz): subpastas e arquivos */
export function conteudo(pasta: string, arquivos: ArquivoMidia[], extras: string[] = []): { pastas: string[]; arquivos: ArquivoMidia[] } {
  const pastas = todasPastas(arquivos.map((a) => a.caminho), extras).filter((p) => p.startsWith(pasta) && p !== pasta && !p.slice(pasta.length, -1).includes('/'));
  return { pastas, arquivos: arquivos.filter((a) => pastaDe(a.caminho) === pasta).sort((a, b) => a.caminho.localeCompare(b.caminho)) };
}

/** arquivos dentro de uma pasta (em qualquer nível) */
export const arquivosDaPasta = (pasta: string, arquivos: ArquivoMidia[]) => arquivos.filter((a) => a.caminho.startsWith(pasta));

export interface Movimento { de: string; para: string }

/**
 * Plano para soltar arquivos e pastas (`itens`; pasta termina com "/") dentro de `destino`.
 * Pasta vai inteira (destino/<nome da pasta>/…). Não move uma pasta para dentro dela mesma.
 * `conflitos`: caminhos de destino que já existem com outro arquivo (e que não estão saindo).
 */
export function planoMover(itens: string[], destino: string, arquivos: ArquivoMidia[]): { movimentos: Movimento[]; conflitos: string[]; erro?: string } {
  const movimentos: Movimento[] = [];
  for (const it of itens) {
    if (it.endsWith('/')) {
      if (destino.startsWith(it)) return { movimentos: [], conflitos: [], erro: 'Não dá para pôr uma pasta dentro dela mesma.' };
      const novo = destino + nomeDe(it) + '/';
      for (const a of arquivosDaPasta(it, arquivos)) movimentos.push({ de: a.caminho, para: novo + a.caminho.slice(it.length) });
    } else movimentos.push({ de: it, para: destino + nomeDe(it) });
  }
  const validos = movimentos.filter((m) => m.de !== m.para);
  const saindo = new Set(validos.map((m) => m.de));
  const existe = new Set(arquivos.map((a) => a.caminho));
  const conflitos = [...new Set(validos.filter((m) => existe.has(m.para) && !saindo.has(m.para)).map((m) => m.para))];
  return { movimentos: validos, conflitos };
}

/** a lista de arquivos depois de mover (o conteúdo, o sha, não muda) */
export function aplicarNaLista(arquivos: ArquivoMidia[], movimentos: Movimento[]): ArquivoMidia[] {
  const para = new Map(movimentos.map((m) => [m.de, m.para]));
  const destinos = new Set(movimentos.map((m) => m.para));
  const out = arquivos.filter((a) => para.has(a.caminho) || !destinos.has(a.caminho)).map((a) => (para.has(a.caminho) ? { ...a, caminho: para.get(a.caminho)! } : a));
  return out.sort((a, b) => (a.caminho < b.caminho ? -1 : 1));
}

/**
 * Troca no evento todo caminho movido (escolhas de mídia gerais e por cidade/etapa, escondidas "!oculta:", galerias,
 * SEO, módulos de imagem, rodapé…): percorre o evento e troca o texto que for exatamente o caminho antigo.
 * Devolve quantas trocas fez.
 */
export function remapearEvento(e: Evento, movimentos: Movimento[]): number {
  const mapa = new Map<string, string>();
  for (const m of movimentos) {
    mapa.set(m.de, m.para);
    mapa.set(OCULTA + m.de, OCULTA + m.para);
  }
  let n = 0;
  const visitar = (o: unknown): unknown => {
    if (typeof o === 'string') {
      const t = mapa.get(o);
      if (t != null) { n++; return t; }
      return o;
    }
    if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) o[i] = visitar(o[i]); return o; }
    if (o && typeof o === 'object') { for (const k of Object.keys(o)) (o as Record<string, unknown>)[k] = visitar((o as Record<string, unknown>)[k]); return o; }
    return o;
  };
  // histórico de publicações não muda (é o que foi publicado)
  const { publicacoes, ...resto } = e;
  visitar(resto);
  Object.assign(e, resto, { publicacoes });
  return n;
}

/** nome de pasta nova válido (sem barra, ponto no começo nem caracteres estranhos) */
export function nomePastaValido(nome: string): string | null {
  const n = nome.trim();
  if (!n || n.startsWith('.') || /[\\/:*?"<>|]/.test(n) || n === '..') return null;
  return n;
}
