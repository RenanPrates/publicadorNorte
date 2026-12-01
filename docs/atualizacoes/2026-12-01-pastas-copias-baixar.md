# Atualização para o admin principal — Pastas, Duplicar seção e Baixar mídia (01/12/2026)

Três funções novas, feitas e testadas no repositório `publicadorNorte` (motor e app). Este documento diz o que cada uma faz, o que mudou em cada arquivo e como conferir, para levar ao admin principal. A referência do comportamento continua sendo `docs/ESPECIFICACAO.md` (itens 2b, 5, 7 e 6.5b) e os casos em `docs/CASOS_DE_TESTE.md` (AB e AC).

Regras do projeto que valem aqui: o motor não muda sem teste; nada de apagar dados sem confirmação; interface em português, sem jargão; não mexer em `.github/workflows`.

---

## 1. Duplicar seção (passo Seções)

**Para quem publica:** cada seção do HTML ganha o botão **Duplicar**. A cópia aparece logo abaixo da original, com textos e imagens próprios que começam iguais aos da original. Ela esconde e reordena como qualquer seção (no evento todo ou por cidade). **Tirar cópia** pede confirmação e não apaga o que foi preenchido para ela. Caso de uso: o Combo Estações, que precisava de uma versão de "Escolha seu combo" com textos e imagens diferentes em algumas cidades.

**Como funciona (motor, `packages/motor/src/copias.ts`, arquivo novo):**
- Dado guardado no evento: `secoes.copias[<tipo de página>] = [{ de: "<id>", n: 2 }, …]` (campo novo em `EscolhaSecoes`, `secoes.ts`). O HTML enviado não muda.
- `comCopias(modelos, copias)` monta a cópia no HTML (`colocarCopias` → `htmlCopia`):
  - Seção nova `<id>-copiaN`, logo depois da original ou da cópia anterior.
  - Variáveis de texto, link e mídia viram `<nome>_copiaN`, inclusive nos `<!-- @se coluna -->`. O sufixo da cidade fica no fim: `@x_1` vira `@x_copia2_1`, e `@{x_1}` vira `@{x_copia2_1}`.
  - Não ganham cópia: nomes da base e derivados (`preco_vista`, `data_inicio_dia`…), datas, períodos, `total_…`, `url` e as variáveis da galeria (`copiavel()`).
  - Ids internos e o que aponta para eles (`for`, `href="#…"`, `aria-controls/labelledby/describedby/owns`) viram `<id>-copiaN`.
- **Onde entra:**
  - No início de `gerar()`: `const e = { ...entrada, modelos: comCopias(entrada.modelos, entrada.secoes?.copias) }`.
  - Na detecção do editor: `detectar(comCopias(modelos, evento.secoes?.copias), formato)` em `Editor.tsx`, no `det` e em `varsSincronizadas`. Assim os campos `_copiaN` aparecem no Cadastro, na Mídia e em Variáveis.
- **Herança, em `cadastro.ts` (`valorDe` e `calculado`):** variável `_copiaN` sem valor (texto sem fórmula, ou mídia sem escolha) usa o valor da original (`origemCopia()`). No Cadastro, o campo vazio mostra o da original como exemplo.
- **Exportados em `index.ts`:** `colocarCopias, comCopias, copiavel, htmlCopia, idCopia, lerIdCopia, origemCopia, proximaCopia` e os tipos `CopiaSecao, CopiasSecoes`.

**Tela (`apps/web/componentes/passos/PassoSecoes.tsx`):**
- A lista usa `secoesDe(colocarModulos(colocarCopias(html, copias), modulos))`.
- Botão "Duplicar" em seção que não é módulo nem cópia. Nome da cópia: "<nome> · cópia N" e "#id · campos com _copiaN".
- "Tirar cópia" com confirmação. Remove `{de,n}` de `secoes.copias` e as entradas da cópia em `ocultas`, `porLinha` e `ordem`. Os valores `_copiaN` ficam no evento.
- Depois de duplicar, uma mensagem explica onde editar. CSS: `.secao-acoes`.

**Testes:** `packages/motor/test/ab-copias.test.ts` (AB1–AB5).

---

## 2. Passo Pastas (novo, entre Páginas e Variáveis)

**Para quem publica:** as pastas do site como num gerenciador de arquivos.
- **Navegação:** árvore à esquerda (raiz "Site") e trilha no topo.
- **Arquivos:** miniatura (imagem, SVG, vídeo), tamanho e as marcas "no HTML" (o caminho está escrito direto no HTML) ou "em uso" (escolhido em algum lugar).
- **Baixar:** um arquivo, os marcados (.zip) ou a pasta inteira (.zip).
- **Excluir** os marcados, com confirmação.
- **Arrastar** arquivo ou pasta para outra pasta: na grade, na árvore ou na trilha.
- **Soltar do computador** arquivos ou pastas inteiras numa pasta.
- **+ Nova pasta.**

**Regras:**
- Mover pasta leva tudo de dentro. Não dá para pôr uma pasta dentro dela mesma.
- Nome já ocupado no destino: recusa e explica (não substitui ao mover).
- Arquivo "no HTML" pede confirmação ("some da página até o HTML ser atualizado").
- **Mover atualiza no evento toda escolha que apontava para o caminho antigo:** mídia geral e por cidade, escondida (`!oculta:`), galerias, SEO e módulos. O histórico de publicações não muda.
- Soltar do computador mantém as subpastas. Tipos não aceitos ficam de fora, com aviso. Arquivo de mesmo nome e outro conteúdo pergunta "Substituir / Manter os que já estão" (`repetidos()`).
- Pasta nova vazia existe só na tela até receber o primeiro arquivo (o armazenamento guarda arquivos, não pastas).
- Excluir limpa as escolhas que apontavam para os arquivos, como já faz o passo Mídia.

**Código:**
- `apps/web/lib/comum/pastas.ts` (novo, sem dependência de tela): `todasPastas`, `conteudo`, `arquivosDaPasta`, `planoMover`, `aplicarNaLista`, `remapearEvento` e `nomePastaValido`. Testes em `pastas.test.ts` (AC1–AC4).
- `apps/web/componentes/passos/PassoPastas.tsx` (novo):
  - Arrasto interno com o tipo `application/x-pub-itens`.
  - Arrasto do computador com `lerSoltos` (de `arrastarPasta.ts`).
  - Envio com `comSha`, `repetidos`, `enviarMidia` e `juntar` (de `enviarMidia.ts`).
  - .zip montado no navegador com `fflate.zipSync`, a partir de `/api/arquivos/<sha>`.
  - Marca "no HTML" com `refsDeArquivo` do motor.
- **Servidor:**
  - `Armazenamento.moverMidia(slug, movimentos)` (interface nova em `lib/servidor/armazenamento.ts`). Implementação GitHub: um commit só, apaga o caminho antigo e grava o novo com o mesmo blob. Arquivo que não existe dá `NaoEncontrado`; destino ocupado (que não está saindo) dá `Conflito`. **Na Cloudflare (D1/R2), implementar o mesmo contrato:** troca de chave/caminho atômica, sem copiar bytes se der.
  - Rota `PATCH /api/hotsites/[slug]/midia` com `{ movimentos: [{ de, para }] }`. Valida caminhos (sem `..`, sem `/` no começo ou no fim, sem pasta oculta), tipo aceito (`arquivoAceito`), `de ≠ para` e destinos sem repetição.
- **Registro do passo:**
  - `PASSOS` em `Editor.tsx`: `['pastas', 'Pastas', 'Arquivos e pastas do site']` depois de Páginas, com "feito" quando há arquivos.
  - `VALIDOS` em `app/(painel)/eventos/[slug]/[passo]/page.tsx` e o `case` em `PassoAtual.tsx`.
  - CSS `.pastas*`, `.pasta-*` e `.trilha` em `globals.css`.

---

## 3. Baixar imagens e SVGs

- **Passo Pastas:** Baixar em cada arquivo; Baixar (.zip) dos marcados e da pasta.
- **Passo Mídia:** cada miniatura ganhou o ícone **Baixar** (`<a download>` para `/api/arquivos/<sha>?n=<nome>`, o arquivo original, SVG incluído).

---

## 4. Como conferir no admin principal

1. `pnpm test` e `pnpm typecheck`: motor com AB1–AB5; app com AC1–AC4.
2. **Duplicar:** num evento de teste, no passo Seções, duplique uma seção.
   - A cópia aparece abaixo, na prévia e na lista.
   - No Cadastro surgem os campos `_copia2`, vazios e mostrando o texto da original.
   - Preencha um título na cópia e confira que só ela muda.
   - Esconda a original numa cidade e mostre a cópia: nessa cidade só aparece a cópia.
   - "Tirar cópia" pede confirmação e não apaga os valores.
3. **Pastas:**
   - Arraste uma imagem escolhida no passo Mídia para outra pasta: a escolha acompanha e a prévia não perde a imagem.
   - Arraste uma pasta do computador para dentro de uma pasta: as subpastas são mantidas.
   - Baixe uma pasta em .zip.
   - Exclua um arquivo, conferindo que pede confirmação.
   - Mova um arquivo escrito no HTML: aparece o aviso.
4. **Mídia:** baixe uma imagem e um SVG pelo ícone da miniatura.

---

## 5. Recomendação: links de percurso (Google My Maps)

Pedido em paralelo: o admin baixar o KML do link e gravar o percurso de cada cidade. **Melhor não criar um passo novo.**
- **Onde fica o dado:** o link é de cada cidade e o resultado é mídia por cidade (`_media/praca/percurso/<cidade>/kmN.json`).
- **Onde já se mexe nisso:** quem publica já edita esses dados no Cadastro.
- **Proposta:** um painel **"Percurso (Google My Maps)"** dentro do Cadastro, como o "Preços do Odoo". Ele aparece só quando o HTML tem colunas `percurso_kmN_link`. Em cada cidade, mostra o estado por distância ("5K: atualizado, 5 km, 2 pontos de hidratação" ou o erro) e o botão "Buscar de novo".
- **Formato do JSON e regras de leitura do KML:** no prompt do Circuito do Sol v6.
