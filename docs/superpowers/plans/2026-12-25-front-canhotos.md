# Front, entrega 4: abrir chamado e canhotos. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O solicitante abre um chamado em `/abrir`, vê o canhoto se destacar com o número e o encontra na pilha de `/canhotos`, de onde chega à ficha.

**Architecture:** `/canhotos` e `/abrir` usam a mesma `Consulta("chamados")` da fila, então a ficha já abre preenchida. Os rascunhos passam a aceitar qualquer conteúdo, para o formulário ter as garantias da resposta: sobreviver à sessão vencida e à troca de tela. O canhoto chega à pilha pela transição que já leva a ficha da fila à folha.

**Tech Stack:** a das entregas anteriores; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-front-design.md`, seções "Regras do conceito", "Abrir chamado e canhotos", "Dados e erros", "Movimento" e "Acessibilidade".

## Global Constraints
- A API não muda. `POST /chamados` recebe `titulo` (até 200) e `descricao` (até 5.000), cada um com ao menos um caractere visível. O 422 traz `campos: string[]`.
- Só o solicitante acessa as duas telas, e nada nelas menciona "interna" nem "equipe".
- O número e o canhoto só aparecem depois que a API confirma.
- 5xx ou sem rede mantém o texto digitado e permite tentar de novo.
- Todo movimento nasce de uma ação da pessoa, pode ser interrompido e some com `prefers-reduced-motion`. Animar com `transform` e `opacity`.
- Cores só pelas variáveis de `estilo.css`. Contraste mínimo de 4,5:1. A situação é sempre texto.
- `bun run test`, `bun run typecheck` e `bun run test:telas` passam antes de cada commit. Branch: `feat/front-canhotos`.

## Review Focus
1. **Chamado gravado cuja confirmação se perdeu:** a tela o reconhece na lista em vez de deixar a pessoa abrir outro igual (Tarefa 2).
2. **Sessão que vence no meio do texto:** depois do login, os dois campos continuam preenchidos; outra pessoa que entre não os vê (Tarefa 2).
3. **Texto colado maior que o limite:** o navegador corta sem avisar; a tela diz que o limite foi atingido (Tarefa 2).
4. **Pessoa que sai de `/abrir` durante o envio ou o destaque:** não é puxada de volta para `/canhotos` (Tarefas 2 e 3).
5. **Lista que não carregou antes do envio:** o chamado abre do mesmo jeito, e `/canhotos` busca a pilha (Tarefa 2).

## Decisões
- **Depois da confirmação, a tela vai sozinha para `/canhotos`**, com o foco no canhoto novo e a frase "Chamado nº 0005 aberto.".
- **O aviso de limite aparece quando faltam 10%:** 20 caracteres no problema, 500 na descrição.
- **A pilha é uma só**, do mais novo ao mais antigo, sem divisórias nem busca.
- **A transição da fila vale também entre canhoto e ficha**, com o mesmo mecanismo. A spec só a pede na fila.
- **`EmBreve` continua**, porque `/contas` e `/senha` ainda a usam.

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `web/src/lib/abertura.ts` | Limites, aviso de limite e reconhecimento do chamado gravado (sem DOM) |
| `web/src/lib/rascunhos.ts` | Passa a guardar qualquer conteúdo, por chave |
| `web/src/lib/api.ts` | `Falha` ganha `campos` |
| `web/src/lib/navegacao.svelte.ts` | Transição também com `/canhotos`; `ir` pode levar um chamado |
| `web/src/componentes/Canhoto.svelte` | O papel do canhoto, na pilha e no formulário |
| `web/src/telas/Canhotos.svelte`, `web/src/telas/Abrir.svelte` | As duas telas |

---

### Task 1: A pilha de canhotos

**Files:**
- Create: `web/src/componentes/Canhoto.svelte`, `web/src/telas/Canhotos.svelte`
- Modify: `web/src/App.svelte`, `web/src/lib/navegacao.svelte.ts` (`chamadoEntre`)
- Test: `tests/e2e/canhotos.e2e.ts`, `tests/e2e/transicao.e2e.ts`

**Interfaces — Produces:**
- `<Canhoto chamado={Chamado | null}>`: só o papel e os campos (número, problema, situação); `null` desenha o canhoto em branco. Não é link nem lê a navegação.
- Em `Canhotos.svelte`, cada `<a href="/ficha/:id">` envolve um `Canhoto` e tem `view-transition-name: ficha` quando `navegacao.emTransicao === chamado.id`. A lista é `<ul aria-label="Meus chamados">`.

- [ ] **Passo 1: Escrever os testes que falham** (projeto `leitura`; Ana tem os chamados 1 e 3)

| Teste | Verifica |
|---|---|
| mostra só os próprios chamados | dois links, na ordem 0003 e 0001, cada um com número, problema e situação em texto ("Fechado", "Em andamento") |
| o canhoto leva à ficha e volta | abre `/ficha/1`; "Voltar para meus chamados" devolve a rolagem e o foco àquele canhoto |
| a folha abre preenchida | com `/chamados/1` retido, problema e situação já aparecem |
| pilha vazia (`[]` por `page.route`) | "Você ainda não abriu nenhum chamado." e o link "Abrir o primeiro chamado", que leva a `/abrir` |
| situação mudada pela equipe | após 15 s, o canhoto mostra a nova situação sem perder o foco |
| falha na primeira busca | alerta e "Tentar de novo", que carrega a pilha |
| falha com a pilha na tela | os canhotos continuam, com "Não foi possível atualizar" |
| título com `<b>` e título de 200 letras sem espaço | aparece como texto; em 390 px, `larguraQueSobra` é 0 |
| sem menção à equipe | o texto da página não casa com `/intern\|equipe/i` |
| transição (`transicao.e2e.ts`, `ana`) | ida: `{ antes: ["/ficha/3"], depois: ["Ordem de serviço"] }`; a volta é o inverso; com movimento reduzido, nenhuma |

- [ ] **Passo 2: Ver falhar.** `bun run test:telas`: falham por não encontrar a lista "Meus chamados".
- [ ] **Passo 3: Implementar.** Picote no topo com `contornoDaFolha({ canto: 0, semente: chamado.id })`; número em `--numerador`, problema em `--carbono`, situação com `Carimbo tamanho="tira"`. Coluna de até 520 px. O canhoto é menor e mais estreito que a ficha da fila, sem nome nem data, para não parecer a mesma peça. `Aviso` cobre busca e falhas.
- [ ] **Passo 4: Ver passar** os três comandos, e conferir capturas em 1280 e 390 px com 0, 2 e 200 canhotos.
- [ ] **Passo 5: Commit.** `feat: adiciona a pilha de canhotos do solicitante`

---

### Task 2: Abrir um chamado

**Files:**
- Create: `web/src/lib/abertura.ts`, `web/src/telas/Abrir.svelte`
- Modify: `web/src/lib/rascunhos.ts`, `web/src/lib/api.ts`, `web/src/lib/sessao.svelte.ts`, `web/src/lib/navegacao.svelte.ts`, `web/src/componentes/Resposta.svelte`, `web/src/telas/Canhotos.svelte`, `web/src/App.svelte`
- Test: `tests/web/abertura.test.ts`, `tests/web/rascunhos.test.ts`, `tests/e2e/escrita/abrir.e2e.ts`

**Interfaces:**
- Consumes: `Consulta("chamados")`, `consulta.mudar`, `consulta.refazer`, lista "Meus chamados"
- Produces:
  - `type Pedido = { titulo: string; descricao: string }`; `LIMITES: { titulo: 200; descricao: 5000 }`
  - `avisoDeLimite(texto: string, maximo: number): string`, vazio longe do limite
  - `acharRecemAberto(antes: Chamado[] | undefined, depois: Chamado[], pedido: Pedido): Chamado | undefined`
  - `class Rascunhos<T>`, com `ler(chave)`, `escrever(chave, conteudo)`, `comecarEnvio(chave)`, `entregue(chave)`, `falhou(chave, erro)` e `apagarTudo()`; o rascunho é `{ conteudo: T; enviando: boolean; erro: string | null }`
  - instâncias `respostas: Rascunhos<string>`, com `chaveDaVia(usuarioId, chamadoId, via)`, e `aberturas: Rascunhos<Pedido>`, com a chave `String(usuarioId)`
  - `Falha = { status: number; texto: string; campos: string[] }`, com `campos` vazio fora do 422
  - `navegacao.ir(endereco, { chamado?: number })`: o chamado participa da transição, e o foco vai para o link `/ficha/<chamado>` da tela nova

- [ ] **Passo 1: Refatorar os rascunhos**, com os testes verdes antes e depois. Em `rascunhos.test.ts` mudam só as chamadas; as verificações continuam as mesmas. `sessao.sair` apaga as duas instâncias.
- [ ] **Passo 2: Escrever os testes de unidade que falham**

```ts
expect(avisoDeLimite("a".repeat(179), 200)).toBe("");
expect(avisoDeLimite("a".repeat(180), 200)).toBe("Faltam 20 caracteres");
expect(avisoDeLimite("a".repeat(199), 200)).toBe("Falta 1 caractere");
expect(avisoDeLimite("a".repeat(200), 200)).toBe("Limite de 200 caracteres atingido");
expect(avisoDeLimite("a".repeat(5000), 5000)).toBe("Limite de 5.000 caracteres atingido");

// `novo` tem id 9, título "Mouse" e descrição "Parou"; `velho`, id 8 e os mesmos textos.
const pedido = { titulo: " Mouse ", descricao: "Parou\n" };
expect(acharRecemAberto([velho], [novo, velho], pedido)).toBe(novo);
expect(acharRecemAberto([velho], [velho], pedido)).toBeUndefined();
expect(acharRecemAberto([], [{ ...novo, descricao: "Outra" }], pedido)).toBeUndefined();
// Sem saber o que havia antes, não dá para dizer que é novo.
expect(acharRecemAberto(undefined, [novo], pedido)).toBeUndefined();
```

- [ ] **Passo 3: Escrever os testes de tela que falham** (como `ana`; cada um com título próprio, porque os testes dividem o banco)

| Teste | Verifica |
|---|---|
| abrir | "Problema", "Descrição", "Abrir chamado": vai a `/canhotos`, com "Chamado nº N aberto.", foco no canhoto novo e situação "Aberto"; a API guardou os textos, inclusive a quebra de linha |
| voltar a `/abrir` depois | campos vazios; em `/canhotos` de novo, a frase não se repete |
| campo vazio ou só com espaços | nenhuma requisição; "Escreva o problema" ou "Escreva a descrição" ligado ao campo por `aria-describedby`, com `aria-invalid` e foco no primeiro inválido; digitar limpa o aviso |
| perto do limite | "Faltam 20 caracteres" com 180; colar 250 deixa 200 e mostra o limite atingido |
| clique duplo e Enter repetido no problema | um só `POST` |
| 422 com `campos: ["descricao"]` | marca só a descrição, com "Confira este campo" e foco nela |
| 500 | alerta, textos intactos, e o segundo envio funciona |
| confirmação perdida (a rota grava e aborta) | segue como sucesso, e existe um só chamado com o título |
| sem rede, e a lista também falha | "O servidor não confirmou o envio. Veja em Meus chamados se ele chegou antes de enviar de novo"; textos intactos |
| lista que nunca respondeu antes do envio | abre e vai a `/canhotos`, que busca a pilha |
| sessão vencida ao enviar | login e volta a `/abrir` com os textos; se quem entra é `elisa`, campos vazios |
| ir a `/canhotos` e voltar com texto digitado | os textos continuam |
| sair da tela com o envio retido | ao liberar, a pessoa continua onde está; o chamado aparece na pilha, e `/abrir` está vazio |
| atualização durante a digitação | após 15 s, texto, cursor e foco iguais |
| sem menção à equipe | o texto da página não casa com `/intern\|equipe/i` |

- [ ] **Passo 4: Ver falhar.** `bun test tests/web` e `bun run test:telas`.
- [ ] **Passo 5: Implementar.**
  - Formulário em uma `Folha`, com `novalidate`; "Problema" é `input`, e "Descrição", `textarea` com as linhas de escrita de `Resposta`. Os avisos de limite ficam em `aria-live="polite"`.
  - Guardar a lista de antes do envio. Em falha de status 0, `consulta.refazer()` e, se deu certo, `acharRecemAberto`; se nada foi achado, mostrar o texto da falha. Se `refazer` falhou, ou se não havia lista de antes, mostrar a frase de "não confirmou".
  - No sucesso: `aberturas.entregue`, chamado no início da lista por `consulta.mudar` e, só se a tela ainda estiver aberta, `memoria.guardar("canhotos/novo", id)` e `navegacao.ir("/canhotos", { chamado: id })`. `Canhotos` lê a chave ao abrir e a apaga.
- [ ] **Passo 6: Ver passar** os três comandos, e conferir capturas em 1280 e 390 px: vazio, com erros e no limite.
- [ ] **Passo 7: Commit.** `feat: permite abrir um chamado pelo front`

---

### Task 3: O canhoto se destaca

**Files:**
- Modify: `web/src/telas/Abrir.svelte`, `web/src/componentes/Canhoto.svelte`, `web/src/componentes/Folha.svelte` (se o canto dobrado atrapalhar o encaixe), `CLAUDE.md`, `README.md`
- Test: `tests/e2e/escrita/destaque.e2e.ts`

**Interfaces:**
- Consumes: `<Canhoto chamado={null}>`, `navegacao.ir(..., { chamado })`, `comMovimento()`
- Produces: nada usado por outra tarefa

- [ ] **Passo 1: Escrever os testes que falham**

| Teste | Verifica |
|---|---|
| o canhoto em branco faz parte da folha | aparece sob o formulário, com `aria-hidden="true"` e fora do Tab |
| só se destaca quando a API confirma | com a resposta retida, continua em branco e sem animação; ao liberar, recebe o número e se move |
| recusa (500) | continua preso e em branco |
| vai para a pilha | uma transição, com `view-transition-name: ficha` no canhoto de `/abrir` antes e só no link do chamado novo depois |
| clicar em "Trocar senha" durante o destaque | fica em `/senha`, sem ser levada a `/canhotos` |
| movimento reduzido | nenhuma animação nem transição; chega a `/canhotos` com a frase e o foco |
| navegador sem `startViewTransition` | o canhoto se destaca, e a tela troca na hora |

- [ ] **Passo 2: Ver falhar.** `bun run test:telas`.
- [ ] **Passo 3: Implementar.** O canhoto fica encostado na base da folha, que usa `canto={0}` nesta tela; os furos do topo dele formam o picote. Ao confirmar, recebe número, problema e situação e se solta em 320 ms: gira até 3° por um dos cantos e desce 26 px, com `cubic-bezier(.3, .1, .2, 1)`. Ao fim, `navegacao.ir`, se a tela ainda estiver aberta. O foco e os campos não mudam durante o destaque.
- [ ] **Passo 4: Ver passar** os três comandos, e conferir quadro a quadro em 1280 e 390 px, inclusive com o canhoto fora da janela em uma descrição longa: aí ele não anima, e a tela troca direto.
- [ ] **Passo 5: Documentar.** `CLAUDE.md`: texto ainda não enviado fica em `Rascunhos` (`web/src/lib/rascunhos.ts`), com o dono na chave. `README.md`: o solicitante abre chamados e os acompanha nos canhotos; faltam só contas e senha.
- [ ] **Passo 6: Commit.** `feat: destaca o canhoto ao abrir um chamado`
