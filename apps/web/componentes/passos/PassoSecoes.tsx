'use client';
// Seções da página: ordem (arrastar muda a ordem na página gerada), mostrar/esconder (no evento todo, por cidade e, na página da etapa, por etapa)
// e duplicar (a cópia tem textos e imagens próprios, que começam iguais aos da original).
import { colocarCopias, colocarModulos, ehModulo, FORMATOS, lerIdCopia, NOME_PAGINA, ordemFinal, proximaCopia, RODAPE_HTML, secoesDe, temRodapeHtml, type TipoPagina } from '@norte/motor';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { gerarEvento } from '@/lib/comum/montagem';
import type { Evento } from '@/lib/comum/tipos';
import { Cabecalho, NavPassos, useEditor } from '../Editor';
import { Previa } from '../Previa';
import { Alca, mover, useReordenar } from '../Reordenar';
import { EditorRodape } from './EditorRodape';
import { AdicionarModulo, EditorModulo, modulosDe } from './ModuloImagem';

const garantir = (e: Evento) => (e.secoes ??= { ocultas: [], porLinha: {}, ordem: {} });

export function PassoSecoes() {
  const { evento, modelos, hrefPasso } = useEditor();
  const faltam = FORMATOS[evento.formato].paginas.filter((k) => modelos[k] == null);
  if (faltam.length < FORMATOS[evento.formato].paginas.length) return <Secoes />;
  // sem nenhum HTML ainda: não há seção para ordenar
  return (
    <>
      <Cabecalho passo="secoes" titulo="Seções da página">Arraste para mudar a ordem das seções na página. Esconda o que não deve aparecer, no evento todo ou só numa cidade. A prévia mostra o resultado.</Cabecalho>
      {faltam.map((k) => (
        <div key={k} className="w-item bad"><span className="ic">✕</span><div><b>Falta o HTML da página {NOME_PAGINA[k]}</b>As seções aparecem aqui depois do envio. <Link href={hrefPasso('paginas')}>Enviar o HTML →</Link></div></div>
      ))}
      <NavPassos passo="secoes" />
    </>
  );
}

function Secoes() {
  const { evento, modelos, arquivos, cad, alterar, banco } = useEditor();
  const paginas = FORMATOS[evento.formato].paginas.filter((k) => modelos[k] != null);
  const [pag, setPag] = useState<TipoPagina>(paginas.includes('praca') ? 'praca' : paginas[0]);
  const [linhaId, setLinhaId] = useState<string>(evento.cidades[0]?._id || '');
  // página da etapa: "" = todas as etapas da cidade (exceção da cidade); senão a exceção vale só nessa etapa
  const [etapaEscolhida, setEtapaId] = useState('');
  const html = modelos[pag];
  // seções do HTML + módulos de imagem (entram como seções no fim; a ordem salva põe cada um no lugar)
  const mods = modulosDe(evento, pag);
  const copias = evento.secoes?.copias?.[pag];
  const detectadas = useMemo(() => (html == null ? [] : secoesDe(colocarModulos(colocarCopias(html, copias), mods))), [html, mods, copias]);
  const [aviso, setAviso] = useState('');
  const [tirando, setTirando] = useState<string | null>(null);
  // na ordem escolhida (as novas entram depois da que vinha antes delas no HTML)
  const secoes = useMemo(() => {
    const porId = new Map(detectadas.map((s) => [s.id, s]));
    return ordemFinal(detectadas.map((s) => s.id), evento.secoes?.ordem?.[pag]).map((id) => porId.get(id)!);
  }, [detectadas, evento.secoes?.ordem, pag]);

  const porCidade = pag !== 'tapume' && pag !== 'unica' && !!linhaId;
  const cidade = evento.cidades.find((c) => c._id === linhaId);
  const etapasDaCidade = pag === 'etapa' ? evento.etapas.filter((x) => x._cidade === linhaId) : [];
  const etapa = etapasDaCidade.find((x) => x._id === etapaEscolhida);
  /** linha que recebe a exceção: a etapa escolhida ou a cidade */
  const alvoId = etapa ? etapa._id : linhaId;
  const ondeNome = cidade ? cad.nomeItem('cidade', cidade) + (etapa ? ' · ' + cad.nomeItem('etapa', etapa) : '') : '';
  const chave = (id: string) => `${pag}#${id}`;
  const ocultaGeral = (id: string) => (evento.secoes?.ocultas || []).includes(chave(id));
  const excecaoDe = (l: string, id: string): boolean | undefined => evento.secoes?.porLinha?.[l]?.[chave(id)];
  const excecao = (id: string): boolean | undefined => excecaoDe(alvoId, id);
  /** como fica na página escolhida: evento todo → cidade → etapa */
  const visivelAqui = (id: string): boolean => {
    let v = !ocultaGeral(id);
    if (!porCidade || !cidade) return v;
    v = excecaoDe(linhaId, id) ?? v;
    return etapa ? excecaoDe(etapa._id, id) ?? v : v;
  };
  /** o que "igual" herda: o evento (cidade) ou a cidade (etapa) */
  const herdado = (id: string): boolean => (etapa ? excecaoDe(linhaId, id) ?? !ocultaGeral(id) : !ocultaGeral(id));
  const nomeIgual = (id: string) => `Em ${ondeNome}: igual ${etapa ? 'à cidade' : 'ao evento'} (${herdado(id) ? 'mostrar' : 'esconder'})`;

  function setGeral(id: string, mostrar: boolean) {
    alterar((e) => {
      const s = garantir(e);
      const k = chave(id);
      s.ocultas = (s.ocultas || []).filter((x) => x !== k);
      if (!mostrar) s.ocultas.push(k);
    });
  }
  function setCidade(id: string, valor: 'igual' | 'mostrar' | 'esconder') {
    alterar((e) => {
      const s = garantir(e);
      const k = chave(id);
      const mapa = { ...(s.porLinha?.[alvoId] || {}) };
      if (valor === 'igual') delete mapa[k];
      else mapa[k] = valor === 'mostrar';
      s.porLinha = { ...(s.porLinha || {}), [alvoId]: mapa };
      if (!Object.keys(mapa).length) delete s.porLinha[alvoId];
    });
  }
  /** cópia nova logo depois da original: textos e imagens começam iguais e mudam nos campos _copiaN */
  function duplicar(id: string, nome: string) {
    const n = proximaCopia(copias, id);
    alterar((e) => {
      const s = garantir(e);
      s.copias = { ...(s.copias || {}), [pag]: [...(s.copias?.[pag] || []), { de: id, n }] };
    });
    setAviso(`"${nome}" duplicada (cópia ${n}). Ela começa igual à original; para mudar textos e imagens só nela, use os campos terminados em _copia${n} no Cadastro e na Mídia.`);
  }
  /** tira a cópia da página; os textos e imagens preenchidos para ela ficam guardados (voltam se duplicar de novo com o mesmo número) */
  function tirarCopia(id: string) {
    const c = lerIdCopia(id);
    if (!c) return;
    alterar((e) => {
      const s = garantir(e);
      s.copias = { ...(s.copias || {}), [pag]: (s.copias?.[pag] || []).filter((x) => !(x.de === c.de && x.n === c.n)) };
      const k = chave(id);
      s.ocultas = (s.ocultas || []).filter((x) => x !== k);
      for (const l of Object.keys(s.porLinha || {})) { delete s.porLinha![l][k]; if (!Object.keys(s.porLinha![l]).length) delete s.porLinha![l]; }
      if (s.ordem?.[pag]) s.ordem = { ...s.ordem, [pag]: s.ordem[pag]!.filter((x) => x !== id) };
    });
    setTirando(null);
    setAviso('');
  }
  const reordenar = (de: number, para: number) =>
    alterar((e) => {
      const s = garantir(e);
      s.ordem = { ...(s.ordem || {}), [pag]: mover(secoes.map((x) => x.id), de, para) };
    });
  const { alca, alvo } = useReordenar(reordenar);
  const mudouOrdem = secoes.some((s, i) => s.id !== detectadas[i]?.id);
  const temRodape = useMemo(() => html != null && temRodapeHtml(html), [html]);

  const ev = useDeferredValue(evento);
  const resultado = useMemo(() => gerarEvento(ev, modelos, arquivos, banco), [ev, modelos, arquivos, banco]);
  const pagina = resultado.paginas.find((p) => p.tipo === pag && (pag === 'tapume' || (p.cidadeId === linhaId && (!etapa || p.etapaId === etapa._id)))) || resultado.paginas.find((p) => p.tipo === pag);

  return (
    <>
      <Cabecalho passo="secoes" titulo="Seções da página">Arraste para mudar a ordem das seções na página. Esconda o que não deve aparecer, no evento todo, só numa cidade ou só numa etapa. Duplique uma seção para ter uma versão com textos e imagens próprios. Dá para pôr módulos de imagem entre as seções. A prévia mostra o resultado.</Cabecalho>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <div className="seg" role="group" aria-label="Página">
          {paginas.map((k) => <button key={k} type="button" aria-pressed={pag === k} onClick={() => setPag(k)}>{NOME_PAGINA[k]}</button>)}
        </div>
        {evento.cidades.length > 0 && pag !== 'tapume' && (
          <label className="row small" style={{ gap: 6 }}>Cidade:
            <select className="inp" style={{ width: 'auto', padding: '6px 10px' }} value={linhaId} onChange={(e) => { setLinhaId(e.target.value); setEtapaId(''); }}>
              {evento.cidades.map((c) => <option key={c._id} value={c._id}>{cad.nomeItem('cidade', c)}</option>)}
            </select>
          </label>
        )}
        {etapasDaCidade.length > 0 && (
          <label className="row small" style={{ gap: 6 }}>Etapa:
            <select className="inp" style={{ width: 'auto', padding: '6px 10px' }} value={etapa ? etapa._id : ''} onChange={(e) => setEtapaId(e.target.value)}>
              <option value="">Todas desta cidade</option>
              {etapasDaCidade.map((x) => <option key={x._id} value={x._id}>{cad.nomeItem('etapa', x)}</option>)}
            </select>
          </label>
        )}
        <AdicionarModulo pag={pag} />
        {mudouOrdem && (
          <button className="btn sm ghost" type="button" onClick={() => alterar((e) => { const s = garantir(e); const o = { ...(s.ordem || {}) }; delete o[pag]; s.ordem = o; })}>Voltar à ordem do HTML</button>
        )}
      </div>
      {aviso && <div className="w-item ok"><span className="ic">✓</span><div>{aviso}</div></div>}
      <div className="split">
        <div className="stack" style={{ minWidth: 0 }}>
          {!secoes.length ? (
            <div className="card empty">Esta página não tem seções que dá para mover ou esconder. Cada parte precisa estar numa &lt;section id="…"&gt; de primeiro nível (ver o guia do HTML).</div>
          ) : (
            <div className="lista-secoes">
              {secoes.map((s, i) => {
                const geralVisivel = !ocultaGeral(s.id);
                const exc = excecao(s.id);
                const aqui = visivelAqui(s.id);
                const copia = lerIdCopia(s.id);
                return (
                  <div key={s.id} id={'secao-' + s.id} className={'secao-item' + (aqui ? '' : ' escondida')} {...alvo(i)}>
                    <Alca i={i} total={secoes.length} alca={alca} mover={reordenar} rotulo={s.nome} />
                    <div className="secao-nome">
                      <b>{s.nome}{copia && ` · cópia ${copia.n}`}</b>
                      {ehModulo(s.id) ? <span className="small muted">módulo de imagem</span> : <span className="mono small muted">#{s.id}{copia && ` · campos com _copia${copia.n}`}</span>}
                    </div>
                    <div className="secao-controles">
                      <span className="small muted">Evento todo</span>
                      <span className="seg" role="group" aria-label={`${s.nome} no evento todo`}>
                        <button type="button" aria-pressed={geralVisivel} onClick={() => setGeral(s.id, true)}>Mostrar</button>
                        <button type="button" aria-pressed={!geralVisivel} onClick={() => setGeral(s.id, false)}>Esconder</button>
                      </span>
                      {porCidade && cidade && (
                        <select className="inp" style={{ width: 'auto', padding: '6px 10px' }} aria-label={`${s.nome} em ${ondeNome}`}
                          value={exc === undefined ? 'igual' : exc ? 'mostrar' : 'esconder'}
                          onChange={(e) => setCidade(s.id, e.target.value as 'igual' | 'mostrar' | 'esconder')}>
                          <option value="igual">{nomeIgual(s.id)}</option>
                          <option value="mostrar">Em {ondeNome}: mostrar</option>
                          <option value="esconder">Em {ondeNome}: esconder</option>
                        </select>
                      )}
                    </div>
                    {!ehModulo(s.id) && (
                      <div className="secao-acoes">
                        {copia
                          ? <button className="btn sm ghost" type="button" onClick={() => setTirando(s.id)}>Tirar cópia</button>
                          : <button className="btn sm ghost" type="button" onClick={() => duplicar(s.id, s.nome)} title="Cria uma cópia logo abaixo, com textos e imagens próprios (começam iguais)">Duplicar</button>}
                      </div>
                    )}
                    {tirando === s.id && (
                      <div className="w-item warn" style={{ gridColumn: '1 / -1' }}><span className="ic">!</span><div>
                        <b>Tirar a cópia {copia?.n} de "{s.nome}"?</b>Ela sai da página em todas as cidades. Os textos e imagens preenchidos para ela ficam guardados.{' '}
                        <button className="btn sm danger-fill" type="button" onClick={() => tirarCopia(s.id)}>Tirar</button>{' '}
                        <button className="btn sm ghost" type="button" onClick={() => setTirando(null)}>Não</button>
                      </div></div>
                    )}
                    {ehModulo(s.id) && <EditorModulo pag={pag} id={s.id} />}
                  </div>
                );
              })}
            </div>
          )}
          {temRodape && (() => {
            const geralVisivel = !ocultaGeral(RODAPE_HTML);
            const exc = excecao(RODAPE_HTML);
            const aqui = visivelAqui(RODAPE_HTML);
            return (
              <div className={'secao-item' + (aqui ? '' : ' escondida')}>
                <span className="alca-w" aria-hidden="true" style={{ width: 66 }} />
                <div className="secao-nome"><b>Rodapé do HTML</b><span className="small muted">o &lt;footer&gt; que veio no HTML (fica sempre no fim)</span></div>
                <div className="secao-controles">
                  <span className="small muted">Evento todo</span>
                  <span className="seg" role="group" aria-label="Rodapé do HTML no evento todo">
                    <button type="button" aria-pressed={geralVisivel} onClick={() => setGeral(RODAPE_HTML, true)}>Mostrar</button>
                    <button type="button" aria-pressed={!geralVisivel} onClick={() => setGeral(RODAPE_HTML, false)}>Esconder</button>
                  </span>
                  {porCidade && cidade && (
                    <select className="inp" style={{ width: 'auto', padding: '6px 10px' }} aria-label={`Rodapé do HTML em ${ondeNome}`}
                      value={exc === undefined ? 'igual' : exc ? 'mostrar' : 'esconder'}
                      onChange={(e) => setCidade(RODAPE_HTML, e.target.value as 'igual' | 'mostrar' | 'esconder')}>
                      <option value="igual">{nomeIgual(RODAPE_HTML)}</option>
                      <option value="mostrar">Em {ondeNome}: mostrar</option>
                      <option value="esconder">Em {ondeNome}: esconder</option>
                    </select>
                  )}
                </div>
              </div>
            );
          })()}
          <EditorRodape linhaId={linhaId} porCidade={porCidade} />
          <p className="small muted">A ordem vale para todas as páginas deste tipo ({NOME_PAGINA[pag].toLowerCase()}). Os links do menu não mudam de ordem.</p>
        </div>
        <div className="lado"><Previa html={pagina?.html ?? null} titulo={pagina ? `${pagina.titulo} · ${pagina.arquivo}` : 'Prévia'} altura={560} /></div>
      </div>
      <NavPassos passo="secoes" />
    </>
  );
}
