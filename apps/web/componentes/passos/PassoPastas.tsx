'use client';
// Passo Pastas: as pastas do site (a mídia do evento) como num gerenciador de arquivos. Navegar, baixar (um arquivo,
// os selecionados ou a pasta em .zip), criar pasta, arrastar arquivos e pastas entre pastas e soltar arquivos ou
// pastas do computador. Mover troca também as escolhas do evento que apontavam para o caminho antigo.
import { OCULTA, refsDeArquivo } from '@norte/motor';
import { zipSync } from 'fflate';
import { useMemo, useState } from 'react';
import { arquivoAceito, tamanho } from '@/lib/comum/arquivos';
import { aplicarNaLista, arquivosDaPasta, conteudo, nomeDe, nomePastaValido, planoMover, remapearEvento, todasPastas, type Movimento } from '@/lib/comum/pastas';
import type { ArquivoMidia, Evento } from '@/lib/comum/tipos';
import { api, json, urlArquivo } from '../api';
import { lerSoltos, temArquivos } from '../arrastarPasta';
import { Cabecalho, NavPassos, useEditor } from '../Editor';
import { comSha, enviarMidia, juntar, repetidos, type ItemEnvio } from '../enviarMidia';

const TIPO_INTERNO = 'application/x-pub-itens';
const ehImagem = (c: string) => /\.(webp|png|jpe?g|gif|avif|svg)$/i.test(c);
const ehVideo = (c: string) => /\.(mp4|webm)$/i.test(c);

/** todos os textos do evento que são caminho de arquivo escolhido (para mostrar "em uso") */
function caminhosEscolhidos(e: Evento): Set<string> {
  const out = new Set<string>();
  const visitar = (o: unknown) => {
    if (typeof o === 'string') { if (o.includes('/') && !/\s/.test(o)) out.add(o.startsWith(OCULTA) ? o.slice(OCULTA.length) : o); }
    else if (Array.isArray(o)) o.forEach(visitar);
    else if (o && typeof o === 'object') Object.values(o).forEach(visitar);
  };
  const { publicacoes: _p, ...resto } = e;
  visitar(resto);
  return out;
}

function baixarBlob(blob: Blob, nome: string) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}

type Confirmacao =
  | { tipo: 'mover'; movimentos: Movimento[]; noHtml: string[] }
  | { tipo: 'excluir'; caminhos: string[] }
  | { tipo: 'substituir'; itens: (ItemEnvio & { sha: string })[]; repetidos: string[] };

export function PassoPastas() {
  const { evento, modelos, arquivos, setArquivos, alterar } = useEditor();
  const [pasta, setPasta] = useState('');
  const [extras, setExtras] = useState<string[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [sobre, setSobre] = useState<string | null>(null);
  const [status, setStatus] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [conf, setConf] = useState<Confirmacao | null>(null);
  const [novaPasta, setNovaPasta] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const pastas = useMemo(() => todasPastas(arquivos.map((a) => a.caminho), extras), [arquivos, extras]);
  const aqui = useMemo(() => conteudo(pasta, arquivos, extras), [pasta, arquivos, extras]);
  // caminhos escritos direto no HTML (mover tira da página até o HTML mudar) e escolhidos no evento
  const noHtml = useMemo(() => new Set(Object.values(modelos).flatMap((h) => (h ? refsDeArquivo(h) : [])).map((r) => r.replace(/^\.\//, '').split(/[?#]/)[0])), [modelos]);
  const escolhidos = useMemo(() => caminhosEscolhidos(evento), [evento]);

  const trilha = ['', ...pastas.filter((p) => pasta.startsWith(p) && p !== '')];
  const arquivosDe = (itens: string[]) => itens.flatMap((i) => (i.endsWith('/') ? arquivosDaPasta(i, arquivos) : arquivos.filter((a) => a.caminho === i)));

  // ---- mover (arrastar entre pastas) ----
  function pedirMover(itens: string[], destino: string) {
    const p = planoMover(itens, destino, arquivos);
    if (p.erro) return setStatus({ texto: p.erro, erro: true });
    if (!p.movimentos.length) return;
    if (p.conflitos.length) return setStatus({ texto: `Já existe arquivo com o mesmo nome em ${destino || 'raiz'}: ${p.conflitos.map(nomeDe).join(', ')}. Renomeie ou exclua antes de mover.`, erro: true });
    const html = p.movimentos.filter((m) => noHtml.has(m.de)).map((m) => m.de);
    if (html.length) return setConf({ tipo: 'mover', movimentos: p.movimentos, noHtml: html });
    mover(p.movimentos);
  }
  async function mover(movimentos: Movimento[]) {
    setConf(null); setOcupado(true); setStatus({ texto: 'Movendo…' });
    try {
      await api(`/api/hotsites/${evento.slug}/midia`, json('PATCH', { movimentos }));
      setArquivos(aplicarNaLista(arquivos, movimentos));
      let trocas = 0;
      alterar((e) => { trocas = remapearEvento(e, movimentos); });
      setSel(new Set());
      setStatus({ texto: `${movimentos.length} arquivo(s) movido(s)` + (trocas ? ` · ${trocas} escolha(s) do evento acompanharam` : '') + '.' });
    } catch (e) {
      setStatus({ texto: (e as Error).message, erro: true });
    } finally { setOcupado(false); }
  }

  // ---- enviar (soltar do computador) ----
  async function receber(dt: DataTransfer | FileList, destino: string) {
    setOcupado(true);
    try {
      const soltos = dt instanceof DataTransfer ? await lerSoltos(dt) : [...dt].map((file) => ({ file, rel: file.name }));
      const todos = soltos.map((x) => ({ file: x.file, caminho: destino + x.rel.replace(/\\/g, '/').replace(/^\/+/, '') }));
      const bons = todos.filter((x) => arquivoAceito(x.caminho));
      const ignorados = todos.length - bons.length;
      if (!bons.length) { setStatus({ texto: 'Nenhum arquivo aceito (imagens, vídeos, fontes, PDF, CSS, JS e JSON).', erro: true }); return; }
      const itens = await comSha(bons, (t) => setStatus({ texto: t }));
      const rep = repetidos(itens, arquivos);
      if (rep.length) { setStatus(ignorados ? { texto: `${ignorados} arquivo(s) de tipo não aceito ficaram de fora.` } : null); setConf({ tipo: 'substituir', itens, repetidos: rep }); return; }
      await enviar(itens, ignorados);
    } catch (e) {
      setStatus({ texto: 'Não deu para enviar: ' + (e as Error).message, erro: true });
    } finally { setOcupado(false); }
  }
  async function enviar(itens: ItemEnvio[], ignorados = 0) {
    setConf(null); setOcupado(true);
    try {
      const r = await enviarMidia(evento.slug, itens, arquivos, (t) => setStatus({ texto: t }));
      if (r.novos.length) setArquivos(juntar(arquivos, r.novos));
      setStatus({
        texto: `${r.novos.length} arquivo(s) enviado(s)` + (r.pulados ? ` · ${r.pulados} já estavam iguais` : '') + (ignorados ? ` · ${ignorados} de tipo não aceito ficaram de fora` : '') + (r.grandes.length ? ` · acima de 100 MB não entra: ${r.grandes.map(nomeDe).join(', ')}` : '') + '.',
        erro: r.grandes.length > 0,
      });
    } catch (e) {
      setStatus({ texto: (e as Error).message, erro: true });
    } finally { setOcupado(false); }
  }

  // ---- excluir ----
  async function excluir(caminhos: string[]) {
    setConf(null); setOcupado(true);
    try {
      await api(`/api/hotsites/${evento.slug}/midia`, json('DELETE', { caminhos }));
      const fora = new Set(caminhos);
      setArquivos(arquivos.filter((a) => !fora.has(a.caminho)));
      // escolhas que apontavam para os arquivos voltam ao padrão (como no passo Mídia)
      alterar((e) => {
        const aponta = (v: unknown) => typeof v === 'string' && (fora.has(v) || (v.startsWith(OCULTA) && fora.has(v.slice(OCULTA.length))));
        for (const [k, v] of Object.entries(e.imagens)) if (aponta(v)) delete e.imagens[k];
        for (const l of [...e.cidades, ...e.etapas]) for (const [k, v] of Object.entries(l)) if (aponta(v) && !k.startsWith('_')) delete l[k];
      });
      setSel(new Set());
      setStatus({ texto: `${caminhos.length} arquivo(s) excluído(s).` });
    } catch (e) {
      setStatus({ texto: (e as Error).message, erro: true });
    } finally { setOcupado(false); }
  }

  // ---- baixar ----
  async function baixarZip(lista: ArquivoMidia[], base: string, nome: string) {
    if (!lista.length) return;
    setOcupado(true);
    try {
      const pasta: Record<string, Uint8Array> = {};
      let i = 0;
      for (const a of lista) {
        setStatus({ texto: `Preparando ${++i} de ${lista.length}…` });
        const r = await fetch(urlArquivo(a.sha, a.caminho));
        if (!r.ok) throw new Error(`não consegui baixar ${a.caminho}`);
        pasta[a.caminho.startsWith(base) ? a.caminho.slice(base.length) : a.caminho] = new Uint8Array(await r.arrayBuffer());
      }
      baixarBlob(new Blob([zipSync(pasta, { level: 6 }) as BlobPart], { type: 'application/zip' }), nome);
      setStatus({ texto: `${lista.length} arquivo(s) no ${nome}.` });
    } catch (e) {
      setStatus({ texto: 'Não deu para baixar: ' + (e as Error).message, erro: true });
    } finally { setOcupado(false); }
  }

  // ---- arrastar ----
  const arrastavel = (item: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      const itens = sel.has(item) ? [...sel] : [item];
      e.dataTransfer.setData(TIPO_INTERNO, JSON.stringify(itens));
      e.dataTransfer.effectAllowed = 'move';
    },
  });
  const alvo = (destino: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(TIPO_INTERNO) && !temArquivos(e)) return;
      e.preventDefault(); e.stopPropagation(); setSobre(destino);
    },
    onDragLeave: (e: React.DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setSobre((s) => (s === destino ? null : s)); },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); e.stopPropagation(); setSobre(null);
      if (ocupado) return;
      const interno = e.dataTransfer.getData(TIPO_INTERNO);
      if (interno) pedirMover(JSON.parse(interno) as string[], destino);
      else if (temArquivos(e)) receber(e.dataTransfer, destino);
    },
  });

  const marcar = (item: string) => setSel((s) => { const n = new Set(s); if (n.has(item)) n.delete(item); else n.add(item); return n; });
  const criarPasta = () => {
    const n = novaPasta == null ? null : nomePastaValido(novaPasta);
    if (!n) return setStatus({ texto: 'Nome de pasta inválido (sem / \\ : * ? " < > | e sem ponto no começo).', erro: true });
    const p = pasta + n + '/';
    if (!pastas.includes(p)) setExtras((x) => [...x, p]);
    setNovaPasta(null);
    setPasta(p);
    setStatus({ texto: `Pasta ${n}/ criada. Ela fica guardada quando receber o primeiro arquivo.` });
  };
  const selArquivos = arquivosDe([...sel]);

  return (
    <>
      <Cabecalho passo="pastas" titulo="Pastas">As pastas do site, como no computador. Arraste arquivos e pastas para outra pasta, solte arquivos ou pastas do computador numa pasta e baixe as imagens (uma, as marcadas ou a pasta inteira em .zip).</Cabecalho>
      {!arquivos.length && !extras.length && <div className="card empty">Ainda não há arquivos. Solte aqui a pasta _media do site (ou envie no passo Páginas).</div>}
      <div className="pastas">
        <nav className="pastas-arvore" aria-label="Pastas do site">
          <button type="button" className={'pasta-no' + (pasta === '' ? ' on' : '') + (sobre === '' ? ' drop-on' : '')} onClick={() => setPasta('')} {...alvo('')}>Site (raiz)</button>
          {pastas.map((p) => (
            <button key={p} type="button" style={{ paddingLeft: 10 + 14 * (p.split('/').length - 2) }} className={'pasta-no' + (pasta === p ? ' on' : '') + (sobre === p ? ' drop-on' : '')}
              onClick={() => setPasta(p)} {...alvo(p)} {...arrastavel(p)} title={p}>
              <IconePasta /> {nomeDe(p)}
            </button>
          ))}
        </nav>
        <section className={'pastas-main' + (sobre === pasta ? ' drop-on' : '')} {...alvo(pasta)}>
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div className="trilha" aria-label="Você está em">
              {trilha.map((p, i) => (
                <span key={p || 'raiz'}>{i > 0 && <span className="muted"> / </span>}
                  <button type="button" className="link" onClick={() => setPasta(p)} {...alvo(p)}>{p ? nomeDe(p) : 'Site'}</button>
                </span>
              ))}
            </div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {novaPasta == null
                ? <button className="btn sm ghost" type="button" onClick={() => setNovaPasta('')}>+ Nova pasta</button>
                : <span className="row" style={{ gap: 4 }}><input className="inp" style={{ width: 160, padding: '5px 8px' }} autoFocus placeholder="nome da pasta" value={novaPasta} onChange={(e) => setNovaPasta(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') criarPasta(); if (e.key === 'Escape') setNovaPasta(null); }} /><button className="btn sm" type="button" onClick={criarPasta}>Criar</button></span>}
              <label className="btn sm ghost">Enviar arquivos<input type="file" multiple className="sr" onChange={(e) => { if (e.target.files) receber(e.target.files, pasta); e.target.value = ''; }} /></label>
              <button className="btn sm ghost" type="button" disabled={ocupado || !arquivosDaPasta(pasta, arquivos).length} onClick={() => baixarZip(arquivosDaPasta(pasta, arquivos), pasta, (nomeDe(pasta) || evento.slug) + '.zip')}>Baixar pasta (.zip)</button>
            </div>
          </div>
          {sel.size > 0 && (
            <div className="row pastas-sel" style={{ gap: 8, flexWrap: 'wrap' }}>
              <b className="small">{sel.size} marcado(s) · {selArquivos.length} arquivo(s)</b>
              <button className="btn sm" type="button" disabled={ocupado} onClick={() => baixarZip(selArquivos, pasta, 'arquivos.zip')}>Baixar (.zip)</button>
              <button className="btn sm danger" type="button" disabled={ocupado} onClick={() => setConf({ tipo: 'excluir', caminhos: selArquivos.map((a) => a.caminho) })}>Excluir</button>
              <button className="btn sm ghost" type="button" onClick={() => setSel(new Set())}>Desmarcar</button>
              <span className="small muted">Arraste os marcados para uma pasta para mover todos.</span>
            </div>
          )}
          {status && <p className="small" role="status" style={{ color: status.erro ? 'var(--bad)' : 'var(--mute)' }}>{status.texto}</p>}
          {conf?.tipo === 'mover' && (
            <div className="w-item warn"><span className="ic">!</span><div>
              <b>{conf.noHtml.length} arquivo(s) estão escritos direto no HTML</b>
              {conf.noHtml.slice(0, 5).map(nomeDe).join(', ')}{conf.noHtml.length > 5 ? '…' : ''}. Movidos, eles somem da página até o HTML ser atualizado com o caminho novo. As escolhas do passo Mídia acompanham sozinhas.{' '}
              <button className="btn sm" type="button" onClick={() => mover(conf.movimentos)}>Mover mesmo assim</button>{' '}
              <button className="btn sm ghost" type="button" onClick={() => setConf(null)}>Cancelar</button>
            </div></div>
          )}
          {conf?.tipo === 'excluir' && (
            <div className="w-item bad"><span className="ic">!</span><div>
              <b>Excluir {conf.caminhos.length} arquivo(s)?</b>
              Saem do site e das escolhas de mídia. Não dá para desfazer pelo publicador (as versões já publicadas continuam no histórico).{' '}
              <button className="btn sm danger-fill" type="button" onClick={() => excluir(conf.caminhos)}>Excluir</button>{' '}
              <button className="btn sm ghost" type="button" onClick={() => setConf(null)}>Cancelar</button>
            </div></div>
          )}
          {conf?.tipo === 'substituir' && (
            <div className="w-item warn"><span className="ic">!</span><div>
              <b>{conf.repetidos.length} arquivo(s) já existem com outro conteúdo</b>
              {conf.repetidos.slice(0, 5).map(nomeDe).join(', ')}{conf.repetidos.length > 5 ? '…' : ''}.{' '}
              <button className="btn sm" type="button" onClick={() => enviar(conf.itens)}>Substituir</button>{' '}
              <button className="btn sm ghost" type="button" onClick={() => enviar(conf.itens.filter((x) => !conf.repetidos.includes(x.caminho)))}>Manter os que já estão</button>{' '}
              <button className="btn sm ghost" type="button" onClick={() => setConf(null)}>Cancelar</button>
            </div></div>
          )}
          <div className="pastas-grade">
            {aqui.pastas.map((p) => (
              <div key={p} className={'pasta-item' + (sobre === p ? ' drop-on' : '') + (sel.has(p) ? ' sel' : '')} {...alvo(p)} {...arrastavel(p)}>
                <input type="checkbox" aria-label={`Marcar a pasta ${nomeDe(p)}`} checked={sel.has(p)} onChange={() => marcar(p)} />
                <button type="button" className="pasta-abrir" onDoubleClick={() => setPasta(p)} onClick={() => setPasta(p)} title="Abrir">
                  <span className="pasta-ico"><IconePasta grande /></span>
                  <span className="pasta-nome">{nomeDe(p)}</span>
                  <span className="small muted">{arquivosDaPasta(p, arquivos).length} arquivo(s)</span>
                </button>
              </div>
            ))}
            {aqui.arquivos.map((a) => {
              const nome = nomeDe(a.caminho);
              const src = urlArquivo(a.sha, a.caminho);
              return (
                <div key={a.caminho} className={'pasta-item arq' + (sel.has(a.caminho) ? ' sel' : '')} {...arrastavel(a.caminho)} title={a.caminho}>
                  <input type="checkbox" aria-label={`Marcar ${nome}`} checked={sel.has(a.caminho)} onChange={() => marcar(a.caminho)} />
                  <span className="pasta-thumb">
                    {ehImagem(a.caminho) ? <img src={src} alt="" loading="lazy" draggable={false} /> : ehVideo(a.caminho) ? <video src={src} preload="metadata" muted /> : <span className="thumb-arquivo">{(a.caminho.split('.').pop() || '').toUpperCase()}</span>}
                  </span>
                  <span className="pasta-nome">{nome}</span>
                  <span className="small muted">{tamanho(a.bytes)}{noHtml.has(a.caminho) ? ' · no HTML' : escolhidos.has(a.caminho) ? ' · em uso' : ''}</span>
                  <a className="btn sm ghost pasta-baixar" href={src} download={nome}>Baixar</a>
                </div>
              );
            })}
            {!aqui.pastas.length && !aqui.arquivos.length && <p className="small muted">Pasta vazia. Solte arquivos ou pastas do computador aqui.</p>}
          </div>
          <p className="small muted">Para baixar a imagem como está no site, use Baixar (o arquivo original). Arquivos marcados “no HTML” têm o caminho escrito direto no HTML: movê-los tira da página até o HTML mudar.</p>
        </section>
      </div>
      <NavPassos passo="pastas" />
    </>
  );
}

function IconePasta({ grande }: { grande?: boolean }) {
  const t = grande ? 34 : 14;
  return <svg width={t} height={t} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" /></svg>;
}
