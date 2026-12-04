# Seções por etapa (passo Seções)

**O que muda:** no passo **Seções**, a página **Etapa** hoje só tem o seletor **Cidade**. Mostrar/Esconder vale para o evento todo ou para a cidade inteira, ou seja, para todas as etapas dela. Em eventos com etapas diferentes, como o Circuito das Estações 2027, cada etapa (Outono, Inverno, Primavera, Verão) precisa da própria escolha: numa etapa aparecem 4 cartões de versões, noutra a seção do kit some, e assim por diante.

**O motor já faz isso.** `ocultasDaPagina()` (`packages/motor/src/secoes.ts`) aplica, nesta ordem:
1. as escolhas do evento todo (`secoes.ocultas`);
2. a exceção da cidade (`secoes.porLinha[<_id da cidade>]`);
3. a exceção da etapa (`secoes.porLinha[<_id da etapa>]`).

`gerar.ts` já passa as duas linhas (`[ctx.cidade?._id, ctx.etapa?._id]`), e há teste em `packages/motor/test/k-secoes.test.ts` (etapa que mostra o que a cidade escondeu). **Falta só a tela.**

## O que fazer na tela (`apps/web/componentes/passos/PassoSecoes.tsx`)

1. **Seletor "Etapa"** ao lado de "Cidade". Só aparece na página **Etapa** e quando a cidade tem etapas.
   - Opções: **"Todas desta cidade"** (padrão) e cada etapa da cidade (`evento.etapas.filter(e => e._cidade === cidade)`, com o nome de `cad.nomeItem('etapa', e)`).
   - Ao trocar de cidade, volta para "Todas desta cidade".

2. **Onde grava a exceção:**
   - "Todas desta cidade": em `porLinha[<_id da cidade>]`, como hoje.
   - Uma etapa escolhida: em `porLinha[<_id da etapa>]`, com a mesma chave `<tipo>#<id da seção>` (ex.: `etapa#kit`).
   - Vale também para o "Rodapé do HTML" (`etapa#@rodape`).

3. **Texto da escolha:**
   - Com cidade: "Em São Paulo: igual ao evento / mostrar / esconder", como hoje.
   - Com etapa: "Em São Paulo · Inverno: igual à cidade / mostrar / esconder".
   - Sugestão: dizer no "igual" o que ele herda, ex.: "igual à cidade (esconder)".

4. **Item apagado na lista:** mostra o resultado da página escolhida, na ordem evento → cidade → etapa.

5. **Prévia:** mostra a página da etapa escolhida (`p.cidadeId === cidade && p.etapaId === etapa`). Hoje ela sempre mostra a primeira etapa da cidade.

6. **Textos da tela:** "Esconda o que não deve aparecer, no evento todo, só numa cidade ou só numa etapa."

7. **Sem mudança no motor nem no formato salvo.** Eventos antigos continuam iguais. "Tirar cópia" já limpa a seção de todas as linhas de `porLinha`, etapas incluídas.

## Documentação

- `docs/ESPECIFICACAO.md`, passo Seções: Mostrar/Esconder no evento todo, por cidade e, na página da etapa, por etapa (seletor **Etapa**, "igual à cidade / mostrar / esconder", ordem evento → cidade → etapa).
- Não mexer em `.github/workflows`.

## Enquanto a tela não muda (Circuito das Estações 2027)

O `etapa.html` do Circuito tem uma coluna por seção na tabela **Etapas** do Cadastro: `secao_topo`, `secao_resumo`, `secao_quimica`, `secao_etapa`, `secao_provas`, `secao_kit`, `secao_versoes`, `secao_combo`, `secao_valores`, `secao_info`, `secao_treino`, `secao_junto`, `secao_fotos`, `secao_outras` e `secao_assinatura`.
- Escrever **esconder** tira a seção só daquela etapa; vazio = aparece.
- Os links do menu que levavam à seção somem junto.

Quando o seletor de etapa existir, essas colunas podem sair do HTML, para não haver dois lugares com a mesma escolha.

## Como testar

No Circuito das Estações 2027, página Etapa:
1. Cidade São Paulo, Etapa Inverno: esconder "versoes".
2. A prévia de São Paulo · Inverno fica sem a seção.
3. São Paulo · Outono continua com a seção.
4. Com "Todas desta cidade", esconder "kit": some de todas as etapas de São Paulo.
5. Em São Paulo · Primavera, "mostrar" no kit: volta só nela.
