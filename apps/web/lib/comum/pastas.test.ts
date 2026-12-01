// AC. Passo Pastas (apps/web)
import { describe, expect, it } from 'vitest';
import type { ArquivoMidia, Evento } from './tipos';
import { aplicarNaLista, conteudo, nomePastaValido, planoMover, remapearEvento, todasPastas } from './pastas';

const a = (caminho: string, sha = 'a'.repeat(40)): ArquivoMidia => ({ caminho, sha, bytes: 10 });
const ARQS = [a('_media/praca/kit/foto.webp'), a('_media/praca/kit/selo.svg'), a('_media/praca/hero/desktop.webp'), a('_media/tapume/logo.png'), a('LEIA.pdf')];

describe('AC. Passo Pastas', () => {
  it('AC1: pastas e conteúdo de cada uma (com as pastas criadas na tela, vazias)', () => {
    expect(todasPastas(ARQS.map((x) => x.caminho))).toEqual(['_media/', '_media/praca/', '_media/praca/hero/', '_media/praca/kit/', '_media/tapume/']);
    const raiz = conteudo('', ARQS);
    expect(raiz.pastas).toEqual(['_media/']);
    expect(raiz.arquivos.map((x) => x.caminho)).toEqual(['LEIA.pdf']);
    const praca = conteudo('_media/praca/', ARQS, ['_media/praca/nova/']);
    expect(praca.pastas).toEqual(['_media/praca/hero/', '_media/praca/kit/', '_media/praca/nova/']);
    expect(praca.arquivos).toEqual([]);
  });

  it('AC2: mover arquivo e pasta inteira; pasta para dentro dela mesma não; conflito com arquivo que já existe', () => {
    const p = planoMover(['_media/praca/kit/selo.svg', '_media/praca/hero/'], '_media/tapume/', ARQS);
    expect(p.movimentos).toEqual([
      { de: '_media/praca/kit/selo.svg', para: '_media/tapume/selo.svg' },
      { de: '_media/praca/hero/desktop.webp', para: '_media/tapume/hero/desktop.webp' },
    ]);
    expect(p.conflitos).toEqual([]);
    expect(planoMover(['_media/praca/'], '_media/praca/kit/', ARQS).erro).toMatch(/dentro dela mesma/);
    expect(planoMover(['_media/praca/kit/foto.webp'], '_media/praca/kit/', ARQS).movimentos).toEqual([]);
    const arqs = [...ARQS, a('_media/tapume/selo.svg', 'b'.repeat(40))];
    expect(planoMover(['_media/praca/kit/selo.svg'], '_media/tapume/', arqs).conflitos).toEqual(['_media/tapume/selo.svg']);
    // trocar dois de lugar não é conflito
    expect(planoMover(['_media/praca/kit/foto.webp'], '_media/', [a('_media/foto.webp'), a('_media/praca/kit/foto.webp')]).conflitos).toEqual(['_media/foto.webp']);
  });

  it('AC3: a lista e as escolhas do evento acompanham (gerais, por cidade, escondidas, galeria); histórico não', () => {
    const mov = [{ de: '_media/praca/kit/foto.webp', para: '_media/praca/fotos/foto.webp' }];
    expect(aplicarNaLista(ARQS, mov).map((x) => x.caminho)).toContain('_media/praca/fotos/foto.webp');
    expect(aplicarNaLista(ARQS, mov).map((x) => x.caminho)).not.toContain('_media/praca/kit/foto.webp');
    const e = {
      imagens: { img_kit_foto: '_media/praca/kit/foto.webp', img_outra: '_media/praca/kit/fotox.webp' },
      cidades: [{ _id: 'c1', cidade: 'SP', img_kit_foto: '!oculta:_media/praca/kit/foto.webp' }],
      galerias: { geral: [{ arquivo: '_media/praca/kit/foto.webp', cidade: '' }] },
      gerais: { texto: 'veja _media/praca/kit/foto.webp' },
      publicacoes: [{ versao: 1, arquivos: ['_media/praca/kit/foto.webp'] }],
    } as unknown as Evento;
    expect(remapearEvento(e, mov)).toBe(3);
    expect(e.imagens.img_kit_foto).toBe('_media/praca/fotos/foto.webp');
    expect(e.imagens.img_outra).toBe('_media/praca/kit/fotox.webp');
    expect(e.cidades[0].img_kit_foto).toBe('!oculta:_media/praca/fotos/foto.webp');
    expect((e as unknown as { galerias: { geral: { arquivo: string }[] } }).galerias.geral[0].arquivo).toBe('_media/praca/fotos/foto.webp');
    expect(e.gerais.texto).toBe('veja _media/praca/kit/foto.webp');
    expect((e.publicacoes[0] as unknown as { arquivos: string[] }).arquivos[0]).toBe('_media/praca/kit/foto.webp');
  });

  it('AC4: nome de pasta nova', () => {
    expect(nomePastaValido(' fotos ')).toBe('fotos');
    expect(nomePastaValido('a/b')).toBeNull();
    expect(nomePastaValido('.oculta')).toBeNull();
    expect(nomePastaValido('')).toBeNull();
  });
});
