# Percurso pelo link do Google My Maps: colunas genéricas

**O que muda:** o painel "Percurso (Google My Maps)" do Cadastro hoje só lê colunas de **cidade** com a distância no nome (`percurso_km5_link`). O Circuito das Estações 2027 usa colunas genéricas de **etapa** (`percurso1_link` + `percurso1_km`): cada etapa (Outono, Inverno…) de cada cidade tem o próprio percurso, com distâncias diferentes. O painel precisa aceitar os dois formatos e as colunas tanto na cidade quanto na etapa.

**Como testar:** no Circuito das Estações 2027, a etapa Outono de São Paulo tem `percurso1_km` = 21 e `percurso1_link` = `https://www.google.com/maps/d/embed?mid=1AYMxa2l-ZKPNzL4En770c6Cz-uUE-PM&ehbc=2E312F`. O painel deve baixar o mapa, gravar `_media/etapa/percurso/sao-paulo-outono/rota1.json` e marcar esse arquivo em `arquivo_percurso_rota1` da etapa Outono de São Paulo. O mapa aparece se a etapa tiver 21 em `distancias`; as outras etapas de São Paulo continuam "Em breve".

**Por que um painel e não uma aba nova:** o link é de cada linha do Cadastro (cidade ou etapa) e o resultado é mídia dessa linha. Quem publica já edita esses dados no Cadastro, então fica como o painel "Preços do Odoo".

## O que o HTML espera (contrato)

Dois formatos de colunas. O admin precisa aceitar os dois. O dono da coluna (cidade ou etapa) vem do motor (`inferirDono`): o painel trabalha na linha que tem a coluna.

**A. Percursos genéricos por etapa (Circuito das Estações 2027, o formato novo).** A distância não está no nome da coluna, porque cada etapa tem percursos diferentes.
- Até 4 percursos por etapa, `N` = 1 a 4:
  - `percursoN_km`: a distância digitada (ex.: `5`, `10`, `21,1`, com vírgula ou ponto);
  - `percursoN_link`: o link do My Maps;
  - mídia `arquivo_percurso_rotaN` da etapa, arquivo `_media/etapa/percurso/<slug-da-cidade>-<slug-da-etapa>/rotaN.json` (ex.: `sao-paulo-outono/rota1.json`).
- Regra geral: coluna que bata com `/^percurso(\d+)_link$/`, com a distância em `percurso<N>_km`.
- No JSON, `"km"` = o número de `percursoN_km` (vírgula vira ponto). Sem `percursoN_km`, não buscar e mostrar "Falta a distância do percurso N".
- No JSON, gravar também `"etapa"` = nome da etapa (ex.: `"Outono"`). A página ignora arquivo de outra etapa (pelo campo `etapa` ou, sem ele, pela pasta `<cidade>-<etapa>`).
- A página monta os botões de distância a partir desses arquivos e mostra só as distâncias que estão na coluna `distancias` da etapa.

**B. Distância no nome, por cidade (Circuito do Sol v6).**
- Colunas `percurso_km5_link`, `percurso_km10_link`, …: `/^percurso_km(\d+)_link$/`.
- Mídia `arquivo_percurso_km<N>`, arquivo `_media/praca/percurso/<slug-da-cidade>/km<N>.json`, `"km"` = N.

**Formato do JSON (os dois; `etapa` só no formato A):**
```json
{ "cidade": "São Paulo", "etapa": "Outono", "km": 5,
  "rota": [[lon, lat], …], "largada": [lon, lat], "chegada": [lon, lat],
  "marcas": [{ "t": "km", "n": 1, "ll": [lon, lat] }, { "t": "agua", "n": 2, "ll": [lon, lat] }] }
```
Exemplo pronto: `_media/praca/percurso/sao-paulo/km5.json` do pacote `circuito-do-sol-publicador-v6`.

**O que a página faz sozinha:**
- Ignora arquivo de outra cidade, comparando o campo `cidade`.
- Esconde a distância sem percurso.
- Sem nenhum percurso, mostra "Percurso em breve" (Estações) ou esconde o módulo e o link do menu (Sol).

## O que fazer no admin

1. **Baixar no servidor.** Quando um campo de link de percurso (formato A ou B) recebe ou troca um link do My Maps (`google.com/maps/d/viewer?mid=…`, `/edit?mid=…`, `/u/0/…`), baixar `https://www.google.com/maps/d/kml?mid=<mid>&forcekml=1`. Sem `forcekml` vem KMZ. O navegador não consegue fazer isso, porque o Google não libera CORS.

2. **Ler o KML.**
   - O Worker não tem DOMParser: use um leitor leve.
   - Rota = a LineString mais longa.
   - Pontos pelo nome:
     - "Largada" → `largada`;
     - "Chegada" → `chegada`;
     - "Km 3" → `{t:"km", n:3}`;
     - "Hidratação" / "Água" / "Posto" → `{t:"agua", n: número no nome, se houver}`.
   - Mapa com várias camadas: use a camada cujo nome tem a distância ("5K", "5 km"); senão, o documento todo.
   - Sem largada ou chegada: o primeiro e o último ponto da rota.
   - Simplificar a rota (Douglas-Peucker, ~2 m).

3. **Gravar o JSON.**
   - `"cidade"` = nome da cidade; `"km"` = a distância (A: `percursoN_km`; B: N); no formato A, `"etapa"` = nome da etapa.
   - Caminho e escolha: A → `_media/etapa/percurso/<cidade>-<etapa>/rotaN.json`, marcado na etapa em `arquivo_percurso_rotaN`; B → `_media/praca/percurso/<cidade>/km<N>.json`, marcado na cidade em `arquivo_percurso_km<N>`.
   - Não guardar `.kml`: a mídia não aceita esse tipo e o HTML espera o JSON.

4. **Painel no Cadastro.**
   - Aparece só quando o HTML tem as colunas de link.
   - Por linha (cidade ou etapa) e percurso, mostra "atualizado (x km, y pontos de hidratação)" ou o erro: "Não consegui ler o mapa. Confira se ele está público: Compartilhar → Qualquer pessoa com o link."
   - Botão "Buscar de novo".
   - Link apagado: o arquivo fica, porque não se apagam dados sem confirmação.

5. **Limite de CPU do Worker.** KML grande é processado em pedido próprio, nunca dentro da publicação.

6. **Testes e documentação.**
   - Testes da leitura do KML: rota, largada e chegada, km, hidratação, camadas por distância, os dois formatos de coluna e mapa não público.
   - Atualizar `GUIA_VARIAVEIS_HTML.md`, `ESPECIFICACAO.md` e `CASOS_DE_TESTE.md`.
   - Não mexer em `.github/workflows`.
