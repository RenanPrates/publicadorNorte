// AB. Cópia de seção (passo Seções → Duplicar)
import { describe, expect, it } from 'vitest';
import { colocarCopias, comCopias, copiavel, detectar, gerar, lerIdCopia, origemCopia, proximaCopia, secoesDe } from '../src/index';
import { linha } from './ajuda';

const HTML = [
  '<main>',
  '<section id="topo"><h1>@titulo</h1></section>',
  '<section id="compra" aria-label="Escolha seu combo"><h2>@compra_titulo</h2>',
  '<button aria-controls="info">i</button><div id="info"><p>@compra_resumo</p></div><a href="#info">ver</a>',
  '<img src="@img_compra_kit" alt="@compra_alt">',
  '<!-- @se status = aberta --><a href="@link_inscricao_1">@compra_botao R$ @preco_vista_1</a><!-- @fim -->',
  '<!-- @se compra_nota --><small>@compra_nota</small><!-- @fim -->',
  '<p>@{parcelamento_1}x de @valor_parcelado_1 · @data_inicio_1_dia</p>',
  '</section>',
  '<section id="faq"><h2>Dúvidas</h2></section>',
  '</main>',
].join('\n');

describe('AB. Cópia de seção', () => {
  it('AB1: a cópia entra logo depois da original, com id -copiaN, e aparece na lista de seções', () => {
    const h = colocarCopias(HTML, [{ de: 'compra', n: 2 }]);
    expect(secoesDe(h).map((s) => s.id)).toEqual(['topo', 'compra', 'compra-copia2', 'faq']);
    expect(lerIdCopia('compra-copia2')).toEqual({ de: 'compra', n: 2 });
    // duas cópias: em ordem, depois da original
    expect(secoesDe(colocarCopias(HTML, [{ de: 'compra', n: 3 }, { de: 'compra', n: 2 }])).map((s) => s.id)).toEqual(['topo', 'compra', 'compra-copia2', 'compra-copia3', 'faq']);
    // original que sumiu do HTML: nada muda
    expect(colocarCopias(HTML, [{ de: 'kit', n: 2 }])).toBe(HTML);
    expect(proximaCopia([{ de: 'compra', n: 2 }], 'compra')).toBe(3);
    expect(proximaCopia([], 'compra')).toBe(2);
  });

  it('AB2: variáveis de texto e de mídia ganham _copiaN; base, datas e contagens não', () => {
    const c = secoesDe(colocarCopias(HTML, [{ de: 'compra', n: 2 }]));
    expect(c).toHaveLength(4);
    const h = colocarCopias(HTML, [{ de: 'compra', n: 2 }]);
    const copia = h.slice(h.indexOf('id="compra-copia2"'), h.indexOf('id="faq"'));
    for (const v of ['@compra_titulo_copia2', '@compra_resumo_copia2', '@img_compra_kit_copia2', '@compra_alt_copia2', '@compra_botao_copia2', '@compra_nota_copia2', '<!-- @se compra_nota_copia2 -->'])
      expect(copia).toContain(v);
    for (const v of ['@link_inscricao_1', '@preco_vista_1', '@{parcelamento_1}x', '@valor_parcelado_1', '@data_inicio_1_dia', '<!-- @se status = aberta -->']) expect(copia).toContain(v);
    expect(copiavel('preco_vista')).toBe(false);
    expect(copiavel('data_inicio_dia')).toBe(false);
    expect(copiavel('total_aberta')).toBe(false);
    expect(copiavel('compra_titulo')).toBe(true);
    expect(origemCopia('compra_titulo_copia2')).toBe('compra_titulo');
    expect(origemCopia('compra_titulo')).toBeNull();
  });

  it('AB3: ids de dentro da cópia (e o que aponta para eles) ganham -copiaN; a original fica igual', () => {
    const h = colocarCopias(HTML, [{ de: 'compra', n: 2 }]);
    const copia = h.slice(h.indexOf('id="compra-copia2"'), h.indexOf('id="faq"'));
    expect(copia).toContain('id="info-copia2"');
    expect(copia).toContain('aria-controls="info-copia2"');
    expect(copia).toContain('href="#info-copia2"');
    expect(h.slice(0, h.indexOf('id="compra-copia2"'))).toContain('id="info"');
  });

  it('AB4: cópia sem valor usa o da original (texto e mídia); com valor, o dela', () => {
    const sp = linha({ cidade: 'SP', status: 'aberta', link_inscricao: 'https://loja/sp', preco_vista: '100' });
    const base = {
      formato: 'tapume_praca' as const,
      modelos: { tapume: '', praca: HTML },
      cidades: [sp],
      gerais: { titulo: 'T', compra_titulo: 'Comprar junto', compra_resumo: 'Resumo', compra_botao: 'Quero', compra_alt: 'Kit' },
      arquivos: ['_media/praca/compra/kit.webp', '_media/praca/compra/kit-cyber.webp'],
      secoes: { copias: { praca: [{ de: 'compra', n: 2 }] } },
    };
    let p = gerar(base).paginas.find((x) => x.tipo === 'praca')!.html;
    let copia = p.slice(p.indexOf('id="compra-copia2"'), p.indexOf('id="faq"'));
    expect(copia).toContain('Comprar junto');
    expect(copia).toContain('_media/praca/compra/kit.webp');
    expect(copia).toContain('https://loja/sp');
    p = gerar({ ...base, gerais: { ...base.gerais, compra_titulo_copia2: 'Cyber Monday' }, imagens: { img_compra_kit_copia2: '_media/praca/compra/kit-cyber.webp' } }).paginas.find((x) => x.tipo === 'praca')!.html;
    copia = p.slice(p.indexOf('id="compra-copia2"'), p.indexOf('id="faq"'));
    const original = p.slice(p.indexOf('id="compra"'), p.indexOf('id="compra-copia2"'));
    expect(copia).toContain('Cyber Monday');
    expect(copia).toContain('kit-cyber.webp');
    expect(original).toContain('Comprar junto');
    expect(original).not.toContain('kit-cyber');
    // @se da cópia segue o valor herdado: sem compra_nota nas duas, o bloco some nas duas
    expect(p).not.toContain('<small>');
  });

  it('AB5: esconder/ordenar valem para a cópia como para as seções; sem cópias o HTML não muda', () => {
    const sp = linha({ cidade: 'SP' });
    const rj = linha({ cidade: 'RJ' });
    const r = gerar({
      formato: 'tapume_praca',
      modelos: { tapume: '', praca: HTML },
      cidades: [sp, rj],
      secoes: {
        copias: { praca: [{ de: 'compra', n: 2 }] },
        ocultas: ['praca#compra-copia2'],
        porLinha: { [rj._id]: { 'praca#compra': false, 'praca#compra-copia2': true } },
      },
    });
    const [pSP, pRJ] = r.paginas.filter((x) => x.tipo === 'praca');
    expect(pSP.html).toContain('id="compra"');
    expect(pSP.html).not.toContain('compra-copia2');
    expect(pRJ.html).not.toContain('id="compra"');
    expect(pRJ.html).toContain('id="compra-copia2"');
    expect(comCopias({ praca: HTML }, undefined).praca).toBe(HTML);
    // as variáveis da cópia aparecem na detecção (viram campos no cadastro e na mídia)
    const det = detectar(comCopias({ tapume: '', praca: HTML }, { praca: [{ de: 'compra', n: 2 }] }), 'tapume_praca');
    expect(det.variaveis.has('compra_titulo_copia2')).toBe(true);
    expect(det.variaveis.has('img_compra_kit_copia2')).toBe(true);
    expect(det.variaveis.has('preco_vista_copia2')).toBe(false);
  });
});
