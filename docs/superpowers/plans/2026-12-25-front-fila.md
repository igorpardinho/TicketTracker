# Front, entrega 2: fila e leitura do chamado. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A equipe acha qualquer chamado na fila e lê o chamado inteiro; o solicitante lê os próprios.

**Architecture:** Regras de busca, agrupamento e formato ficam em `.ts` sem DOM. Uma classe `Consulta` cuida de buscar, repetir a cada 15 segundos e guardar o último resultado; as telas só desenham. Situação e busca ficam na URL, para recarregar e Voltar funcionarem.

**Tech Stack:** a da entrega 1; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-front-design.md`, seções "Fila", "Ficha", "Dados e erros" e "Visual"

## Global Constraints
- Só leitura: responder, anotar, carimbar, puxar a via e a transição da fila para a ficha são da entrega 3.
- A API não muda. A lista vem inteira de `GET /chamados`, do mais novo ao mais antigo.
- A tela aberta consulta a API a cada 15 segundos, pausa com a aba oculta e consulta ao voltar.
- Comentário interno nunca aparece na folha branca. O solicitante não vê a amarela nem menção a ela.
- Texto de usuário é exibido como texto, com as quebras de linha, nunca com `{@html}`.
- Cores só pelas variáveis de `estilo.css`. Carimbos: aberto `#2C4BB0`, em andamento `#7A3F9C`, resolvido `#187447`, fechado `#C3202F`.
- Movimento só em resposta à pessoa e nenhum com `prefers-reduced-motion`. Contraste mínimo de 4,5:1.
- `bun run test`, `bun run typecheck` e `bun run test:telas` passam antes de cada commit.
- Branch: `feat/front-fila`.

## Review Focus
1. **Voltar da ficha para a fila:** mesma situação, mesma busca e mesma altura da rolagem, sem piscar vazia (Tarefa 4).
2. **Rede que cai com a tela aberta:** o que estava na tela continua, com aviso de que está desatualizado; a consulta seguinte se recupera sozinha (Tarefa 2).
3. **Centenas de chamados:** a tela continua leve, e a busca acha também os que ainda não foram desenhados (Tarefa 2).
4. **Texto hostil ou estranho:** 200 letras sem espaço, quebras de linha e `<img onerror>` não quebram a folha nem viram HTML (Tarefa 3).
5. **Sair e entrar como outra pessoa na mesma aba:** nada do que a primeira viu aparece, nem por um instante (Tarefa 4).

## Decisões
- **Endereço da fila:** `/fila?situacao=resolvido` ou `/fila?busca=impressora`. Valor desconhecido vale `aberto`. Trocar de situação cria uma entrada no histórico; digitar na busca substitui a atual.
- **Com busca, as divisórias dão lugar ao total** ("3 resultados em todas as situações"), e cada ficha mostra a sua situação.
- **Número com quatro dígitos** (`0048`), inclusive no título da ficha: "Ordem de serviço nº 0048".
- **Fichas de 50 em 50**, com o botão "Mostrar mais".
- **As duas vias ficam lado a lado, sem gesto**, até a entrega 3: a branca com a conversa pública, a amarela com a conversa inteira. Em tela estreita, a amarela vai para baixo.

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `web/src/lib/fila.ts` | Situações, contagem, busca, textos de vazio (sem DOM) |
| `web/src/lib/formato.ts` | Número e data (sem DOM) |
| `web/src/lib/memoria.ts` | Últimos resultados, apagados quando a pessoa muda (sem DOM) |
| `web/src/lib/consulta.svelte.ts` | Buscar, repetir, pausar, tratar 401 |
| `web/src/lib/navegacao.svelte.ts` | Passa a cuidar também de `?…` e da rolagem |
| `web/src/componentes/Tira.svelte`, `Carimbo.svelte`, `Aviso.svelte` | Ficha da fila, situação, estado da consulta |
| `web/src/telas/Fila.svelte`, `Ficha.svelte` | Telas |
| `tests/e2e/ajuda.ts` | `entrar(page, nome)` e `titulo(page, nome)`, tirados de `entrar.e2e.ts` |

---

### Task 1: Regras da fila e formatos

**Files:**
- Create: `web/src/lib/fila.ts`, `web/src/lib/formato.ts`, `web/src/lib/memoria.ts`
- Modify: `web/src/lib/rotas.ts` (título da ficha)
- Test: `tests/web/fila.test.ts`, `tests/web/formato.test.ts`, `tests/web/memoria.test.ts`, `tests/web/rotas.test.ts`

**Interfaces — Produces:**
- `type Chamado = Static<typeof chamadoModel>`, `type Comentario = Static<typeof comentarioModel>`, `type Situacao = Chamado["status"]`
- `SITUACOES: { valor: Situacao; texto: string; divisoria: string }[]`, na ordem do fluxo: Aberto/Abertos, Em andamento/Em andamento, Resolvido/Resolvidos, Fechado/Fechados
- `lerSituacao(valor: string | null): Situacao`
- `contar(chamados: Chamado[]): Record<Situacao, number>`
- `filtrar(chamados: Chamado[], filtro: { situacao: Situacao; busca: string }): Chamado[]`
- `filaVazia(situacao: Situacao, contagem: Record<Situacao, number>): { texto: string; ver?: Situacao }`
- `numero(id: number): string` e `dataHora(iso: string, fuso?: string): string` em `formato.ts`
- `memoria.ler<T>(chave: string): T | undefined`, `memoria.guardar(chave: string, valor: unknown): void`, `memoria.pertence(usuarioId: number | null): void`

- [ ] **Passo 1: Escrever os testes**

```ts
// fila.test.ts — base: 48 "Impressora do 2º andar" (Marina, aberto), 47 "Sem acesso ao e-mail" (João, em_andamento),
// 12 "Troca de senha" (Marina, fechado), 2 "Monitor piscando" (Zé, aberto)
const ids = (busca: string, situacao: Situacao = "aberto") => filtrar(base, { situacao, busca }).map((c) => c.id);

test("sem busca, mostra só a situação escolhida, na ordem da API", () => {
  expect(ids("")).toEqual([48, 2]);
  expect(ids("   ", "fechado")).toEqual([12]);
});
test.each([
  ["impressora", [48]], ["IMPRESSORA andar", [48]], ["andar impressora", [48]],   // todas as palavras, em qualquer ordem
  ["joao", [47]], ["ze", [2]],                                                     // sem acento
  ["marina", [48, 12]],                                                            // em todas as situações
  ["48", [48]], ["0048", [48]], ["nº 48", [48]], ["#48", [48]],
  ["2", [48, 2]],                                                                  // número exato ou texto ("2º andar")
  ["4", []], ["nada disso", []],
])("busca %p", (busca, esperado) => expect(ids(busca)).toEqual(esperado));

test("conta cada situação, inclusive as vazias", () =>
  expect(contar(base)).toEqual({ aberto: 2, em_andamento: 1, resolvido: 0, fechado: 1 }));
test("situação desconhecida na URL vale aberto", () => { /* null, "", "x", "Fechado" → "aberto"; "fechado" → "fechado" */ });

test.each([
  ["aberto", { aberto: 0, em_andamento: 2, resolvido: 1, fechado: 0 }, { texto: "Nenhum chamado aberto.", ver: "em_andamento" }],
  ["resolvido", { aberto: 3, em_andamento: 0, resolvido: 0, fechado: 9 }, { texto: "Nenhum chamado resolvido.", ver: "aberto" }],
  ["fechado", { aberto: 0, em_andamento: 0, resolvido: 0, fechado: 0 }, { texto: "Nenhum chamado ainda. Eles aparecem aqui quando alguém abrir o primeiro." }],
])("fila vazia em %s", /* filaVazia; `ver` é a primeira situação com chamados, na ordem do fluxo */);

// formato.test.ts
expect([1, 48, 12345].map(numero)).toEqual(["0001", "0048", "12345"]);
expect(dataHora("2026-12-22T12:14:00.000Z", "America/Sao_Paulo")).toBe("22/12/2026, 09:14");

// memoria.test.ts — guardar com a pessoa 1; `pertence(1)` mantém; `pertence(2)` e `pertence(null)` apagam
// rotas.test.ts — tituloDaTela({ tela: "ficha", id: 48 }) passa a ser "Ordem de serviço nº 0048"
```

- [ ] **Passo 2: Ver falhar.** `bun test tests/web`. Esperado: módulos ausentes e o título antigo.
- [ ] **Passo 3: Implementar.** Comparar com `normalize("NFD")` sem os sinais e em minúsculas. A busca é número se, tirando `nº`, `n°`, `#` e espaços, sobrarem só dígitos. Sem `fuso`, `dataHora` usa o do navegador.
- [ ] **Passo 4: Ver passar.** `bun run test && bun run typecheck`.
- [ ] **Passo 5: Commit.** `feat: adiciona regras de busca e formato da fila`

---

### Task 2: Fila

**Files:**
- Create: `web/src/lib/consulta.svelte.ts`, `web/src/componentes/Tira.svelte`, `Carimbo.svelte`, `Aviso.svelte`, `web/src/telas/Fila.svelte`, `tests/e2e/ajuda.ts`
- Modify: `web/src/App.svelte`, `web/src/lib/navegacao.svelte.ts`, `tests/e2e/servidor.ts`, `tests/e2e/entrar.e2e.ts`
- Test: `tests/e2e/fila.e2e.ts`

**Interfaces:**
- Consumes: tudo da Tarefa 1; `pedir`, `api`, `sessao.venceu()`
- Produces:
  - `class Consulta<T>`: `constructor(chave: string, buscar: () => Promise<{ dados: T; falha: null } | { dados: null; falha: Falha }>)`; `dados: T | undefined`, `falha: Falha | null`, `atualizadaEm: Date | undefined`; `iniciar(): () => void` (devolve a função que para, para usar em `$effect`); `atualizar(): Promise<void>`
  - `navegacao.parametros: URLSearchParams`; `navegacao.ir` aceita caminho com `?…`; `seguirLink` compara e segue `pathname + search`
  - `<Tira chamado={Chamado} mostrarSituacao={boolean}>`, `<Carimbo situacao={Situacao} tamanho="ficha" | "tira">`, `<Aviso consulta={Consulta<unknown>}>`

- [ ] **Passo 1: Semear o banco dos testes de tela**, nesta ordem, para os números serem fixos:

| Nº | Título | Quem | Situação |
|---|---|---|---|
| 1 | Impressora do 2º andar puxa duas folhas | Ana | em_andamento |
| 2 | Sem acesso ao e-mail | Elisa (solicitante nova) | aberto |
| 3 | Troca de teclado | Ana | fechado |
| 4 | Monitor piscando | Elisa | aberto |

O nº 1 tem quatro comentários: Caio público, Caio interno, Ana público, Renata interno, com os textos do mockup. Em `entrar.e2e.ts`, os testes de `/ficha/48` passam a usar `/ficha/1`.

- [ ] **Passo 2: Escrever os testes que falham.** Consultas especiais usam `page.route("**/chamados", …)`; o tempo usa `page.clock`.

| Teste | Verifica |
|---|---|
| abre nos abertos, com a contagem | links "Abertos 2", "Em andamento 1", "Resolvidos 0", "Fechados 1"; "Abertos" com `aria-current`; fichas 0004 e 0002, nesta ordem |
| cada ficha mostra número, problema, solicitante e data | texto de cada um; a ficha inteira é um link para `/ficha/4` |
| trocar de situação muda o endereço | "Fechados" leva a `/fila?situacao=fechado` e mostra a 0003; Voltar retorna aos abertos |
| a situação da URL vale ao recarregar | `/fila?situacao=fechado`; `/fila?situacao=x` mostra abertos |
| busca em todas as situações, sem acento | "teclado" mostra a 0003 com "Fechado" e "1 resultado em todas as situações"; a URL ganha `busca=teclado`; um Voltar sai da fila, sem desfazer letra a letra |
| busca sem resultado | "Nada encontrado para “xyz”" e "Limpar busca", que devolve as divisórias e o foco ao campo |
| divisória vazia indica outra | "Resolvidos" mostra "Nenhum chamado resolvido." e o link "Ver abertos" |
| chamado novo aparece sozinho em 15 s | a resposta ganha um item; `clock.runFor(15_000)`; "Abertos 3"; o texto no campo de busca e o foco não mudam |
| pausa com a aba oculta | `document.hidden` simulado como verdadeiro; em 60 s, nenhuma requisição; ao voltar, uma |
| rede cai com a fila aberta | as fichas continuam; `role="status"` diz "Não foi possível atualizar. Última atualização às HH:MM."; na consulta seguinte, some |
| rede fora na primeira consulta | mensagem de `mensagemDeErro` em `role="alert"` e "Tentar de novo", que carrega a fila |
| sessão vencida durante a consulta | resposta 401 leva a `/entrar?volta=%2Ffila` |
| 120 abertos | 50 fichas; "Mostrar mais" leva a 100 com o foco na 51ª; buscar o título da 120ª a encontra |
| celular de 390 px | sem rolagem lateral, com título de 200 letras sem espaço |

- [ ] **Passo 3: Ver falhar.** `bun run test:telas`. Esperado: só os de `fila.e2e.ts` falham.
- [ ] **Passo 4: Implementar.**
  - `Consulta`: começa com o que houver em `memoria`; não dispara outra busca com uma em andamento; falha com dados na tela não os apaga; 401 chama `sessao.venceu()`; resposta que chega depois de parar é descartada.
  - `Fila.svelte`: título "Fila"; campo "Buscar por título, número ou solicitante" (`type="search"`); `<nav aria-label="Situação">`; lista `<ul>`.
  - `Tira`: papel com o topo rasgado de `contornoDaFolha` (`canto: 0`, `semente: id`), sobreposta à anterior como em uma pilha; no mouse e no foco, sai alguns pixels da pilha.
  - `Carimbo`: texto da situação, cor da tabela e textura de tinta do mockup; sem animação nesta entrega.
- [ ] **Passo 5: Ver passar**, e conferir capturas em 1280 e 390 px: fila cheia, busca e divisória vazia.
- [ ] **Passo 6: Commit.** `feat: adiciona a fila de chamados com busca`

---

### Task 3: Leitura do chamado

**Files:**
- Create: `web/src/telas/Ficha.svelte`
- Modify: `web/src/lib/fila.ts` (conversas), `web/src/App.svelte`
- Test: `tests/web/fila.test.ts`, `tests/e2e/ficha.e2e.ts`

**Interfaces:**
- Consumes: `Consulta`, `Carimbo`, `Aviso`, `Folha`, `numero`, `dataHora`
- Produces: `conversaPublica(comentarios: Comentario[]): Comentario[]`; `<Ficha id={number} usuario={Usuario}>`, recriada a cada `id`

- [ ] **Passo 1: Escrever os testes que falham.**
  - Unidade: `conversaPublica` tira os internos e mantém a ordem.
  - Tela:

| Teste | Verifica |
|---|---|
| a equipe lê as duas vias (`caio`, `renata`) | região "Via do solicitante": número, Ana, data, título, descrição, "Em andamento" e só os 2 comentários públicos; região "Via interna": os 4, com "só para a equipe" nos internos |
| o solicitante só vê a branca (`ana`) | nenhuma região "Via interna"; a página não contém "interna", "equipe" nem o texto dos internos |
| chamado alheio ou inexistente | `ana` em `/ficha/2` e `/ficha/999999`: "Este chamado não existe ou não é seu" e link para "Meus chamados" |
| chamado sem comentários | "Nenhuma resposta ainda." |
| comentário novo aparece em 15 s | pela resposta alterada e `clock.runFor` |
| texto hostil | descrição com `<img src=x onerror=…>`, quebras de linha e 200 letras sem espaço: aparece igual, as linhas são mantidas, nenhum elemento `img` existe e não há rolagem lateral em 390 px |
| rede fora ao abrir | mensagem e "Tentar de novo" |

- [ ] **Passo 2: Ver falhar.** `bun test tests/web/fila.test.ts` e `bun run test:telas`.
- [ ] **Passo 3: Implementar.** Uma `Consulta` com a chave `ficha/<id>` busca chamado e comentários juntos; se um falhar, vale a falha dele. `h1` com o número em vermelho, campos impressos retos e o carimbo no campo "Situação", como no mockup. Cada comentário tem autor, `<time>` e texto com `white-space: pre-wrap`. Falha 404 troca o texto padrão pelo da tabela acima e para as consultas.
- [ ] **Passo 4: Ver passar**, e conferir capturas em 1280 e 390 px para equipe e solicitante.
- [ ] **Passo 5: Commit.** `feat: adiciona a leitura do chamado`

---

### Task 4: Ida e volta entre fila e ficha

**Files:**
- Modify: `web/src/lib/navegacao.svelte.ts`, `web/src/lib/sessao.svelte.ts`, `web/src/telas/Ficha.svelte`, `CLAUDE.md`, `README.md`
- Test: `tests/e2e/ficha.e2e.ts`

**Interfaces — Produces:** `navegacao.anterior: string | null`, o endereço de onde a pessoa veio nesta aba; `navegacao.voltar(padrao: string): void`

- [ ] **Passo 1: Escrever os testes que falham**

| Teste | Verifica |
|---|---|
| Voltar mantém situação, busca e rolagem | com 120 abertos e "Mostrar mais", rolar até a 80ª, abrir e voltar pelo navegador: mesma posição (tolerância de 5 px), com `/chamados` atrasado em 2 s |
| "Voltar para a fila" faz o mesmo | a partir de `/fila?busca=teclado`, retorna a esse endereço, com o foco na ficha que foi aberta |
| ficha aberta direto pelo endereço | "Voltar para a fila" leva a `/fila`; para `ana`, o link é "Voltar para meus chamados" |
| trocar de pessoa não mostra dados da anterior | `renata` vê a fila e sai; `ana` entra com `/chamados` atrasado: nenhum título de outra pessoa aparece |
| tela nova começa no topo | abrir uma ficha a partir da fila rolada deixa `scrollY` em 0 |

- [ ] **Passo 2: Ver falhar.** `bun run test:telas`.
- [ ] **Passo 3: Implementar.** `history.scrollRestoration = "manual"`; cada entrada do histórico guarda rolagem, quantidade de fichas mostradas e endereço anterior em `history.state`. `sessao` chama `memoria.pertence(usuario?.id ?? null)` sempre que a pessoa muda.
- [ ] **Passo 4: Ver passar.** Os três comandos de teste.
- [ ] **Passo 5: Documentar.** `CLAUDE.md`: telas que mostram dados da API usam `Consulta`; o que muda a visão fica na URL; o que fica em `memoria` some quando a pessoa muda. `README.md`: uma linha sobre a fila e a leitura.
- [ ] **Passo 6: Commit.** `feat: mantém a fila no lugar ao voltar de um chamado`
