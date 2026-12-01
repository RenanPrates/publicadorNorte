// Cópias de seção (passo Seções → "Duplicar"): a seção aparece de novo logo depois da original, com id próprio
// e variáveis próprias (compra_titulo → compra_titulo_copia2). Variável da cópia sem valor usa o da original,
// então a cópia nasce igual e só muda o que for preenchido. Os nomes da base (preço, status, link…) e os
// automáticos (datas, contagens, url) não ganham cópia: continuam os da cidade.
import { ehPeriodo, formatoDeData } from './datas';
import { NOMES_BASE, TEXTOS_PADRAO, VARS_GALERIA } from './detectar';
import { blocos } from './secoes';
import { escRx } from './texto';
import type { Modelos } from './tipos';
import { trocarVars } from './variaveis';

/** uma cópia da seção `de`; `n` = número da cópia (2, 3…), que entra no id e nas variáveis */
export interface CopiaSecao { de: string; n: number }
/** cópias por tipo de página */
export type CopiasSecoes = Partial<Record<string, CopiaSecao[]>>;

export const idCopia = (de: string, n: number): string => `${de}-copia${n}`;
/** "kit-copia2" → { de: "kit", n: 2 } */
export function lerIdCopia(id: string): CopiaSecao | null {
  const m = /^(.+)-copia(\d+)$/.exec(id);
  return m ? { de: m[1], n: +m[2] } : null;
}

const RX_COPIA = /^(.+)_copia(\d+)$/;
/** variável de cópia → a original (compra_titulo_copia2 → compra_titulo) */
export function origemCopia(base: string): string | null {
  return RX_COPIA.exec(base)?.[1] || null;
}

/** a variável ganha versão própria na cópia? (nomes da base e automáticos, não) */
export function copiavel(base: string): boolean {
  if (base === 'url' || base in TEXTOS_PADRAO || VARS_GALERIA.has(base) || /^total_/.test(base)) return false;
  if (formatoDeData(base) || ehPeriodo(base)) return false;
  // nome da base ou derivado dele (preco_vista_abrev, data_inicio_dia…)
  const p = base.split('_');
  for (let i = 1; i <= p.length; i++) if (NOMES_BASE.has(p.slice(0, i).join('_'))) return false;
  return true;
}

const nomeCopia = (base: string, n: number) => `${base}_copia${n}`;

/** HTML de uma cópia da seção: id da seção e ids internos com -copiaN, variáveis com _copiaN */
export function htmlCopia(secao: string, de: string, n: number): string {
  let h = secao;
  // ids de dentro (e o que aponta para eles: href="#…", for, aria-*)
  const ids = [...h.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]).filter((x) => x !== de);
  for (const id of new Set(ids)) {
    const novo = `${id}-copia${n}`;
    const e = escRx(id);
    h = h
      .replace(new RegExp(`(\\s(?:id|for)\\s*=\\s*["'])${e}(["'])`, 'g'), `$1${novo}$2`)
      .replace(new RegExp(`(\\shref\\s*=\\s*["']#)${e}(["'])`, 'g'), `$1${novo}$2`)
      .replace(new RegExp(`(\\saria-(?:controls|labelledby|describedby|owns)\\s*=\\s*["'][^"']*?)(?<![\\w-])${e}(?![\\w-])`, 'g'), `$1${novo}`);
  }
  // o id da própria seção
  h = h.replace(new RegExp(`^(<section\\b[^>]*\\sid\\s*=\\s*["'])${escRx(de)}(["'])`, 'i'), `$1${idCopia(de, n)}$2`);
  // variáveis do texto, de atributos e de style=""
  h = trocarVars(h, (base, num, tok) => {
    if (!copiavel(base)) return null;
    const suf = num != null ? `_${num}` : '';
    return tok.startsWith('@{') ? `@{${nomeCopia(base, n)}${suf}}` : `@${nomeCopia(base, n)}${suf}`;
  });
  // colunas dos blocos (<!-- @se compra_resumo -->, @agrupar não muda)
  h = h.replace(/(<!--\s*@se\s+)([a-z][a-z0-9_]*)/gi, (m, a: string, col: string) => {
    const c = col.toLowerCase();
    const num = /_(\d+)$/.exec(c);
    const base = num ? c.slice(0, -num[0].length) : c;
    return copiavel(base) ? a + nomeCopia(base, n) + (num ? num[0] : '') : m;
  });
  return h;
}

/** Põe as cópias no HTML: cada uma logo depois da original (ou da cópia anterior). Original que sumiu do HTML: ignora. */
export function colocarCopias(html: string, copias: CopiaSecao[] | undefined): string {
  if (!copias?.length) return html;
  const porDe = new Map<string, number[]>();
  for (const c of copias) if (c && c.de && c.n > 1) porDe.set(c.de, [...(porDe.get(c.de) || []), c.n]);
  for (const [de, ns] of porDe) {
    const b = blocos(html).find((x) => x.id === de);
    if (!b) continue;
    const original = html.slice(b.ini, b.fim);
    const extra = [...new Set(ns)].sort((a, z) => a - z).map((n) => '\n\n' + htmlCopia(original, de, n)).join('');
    html = html.slice(0, b.fim) + extra + html.slice(b.fim);
  }
  return html;
}

/** os HTMLs do evento com as cópias de seção de cada tipo de página */
export function comCopias(modelos: Modelos, copias: CopiasSecoes | undefined): Modelos {
  if (!copias || !Object.values(copias).some((l) => l?.length)) return modelos;
  const out: Modelos = { ...modelos };
  for (const [tipo, html] of Object.entries(modelos) as [keyof Modelos, string | undefined][]) {
    if (html != null && copias[tipo]?.length) out[tipo] = colocarCopias(html, copias[tipo]);
  }
  return out;
}

/** próximo número livre de cópia de uma seção */
export function proximaCopia(copias: CopiaSecao[] | undefined, de: string): number {
  return Math.max(1, ...(copias || []).filter((c) => c.de === de).map((c) => c.n)) + 1;
}
