# Front, entrega 5: contas e troca de senha. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada pessoa troca a própria senha em `/senha`, e o admin cadastra, desativa, reativa e redefine a senha de contas em `/contas`. Com isso, o front cobre tudo o que a API oferece.

**Architecture:** Regras e textos ficam em `web/src/lib/contas.ts`, sem DOM. Os formulários usam o `Campo` da entrega 4, que ganha tipo e preenchimento automático. `/contas` usa `Consulta("contas")`, e cada mudança confirmada entra na lista por `consulta.mudar`. Senhas existem só no estado do componente: nunca em `memoria`, `Rascunhos`, URL ou log.

**Tech Stack:** a das entregas anteriores; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-front-design.md`, seções "Contas e senha", "Dados e erros" e "Acessibilidade".

## Global Constraints
- A API não muda. Senha: 8 a 128 caracteres, sem aparar espaços. Nome e e-mail: até 255. Perfis: `solicitante`, `atendente`, `admin`.
- `/contas` é só do admin; `/senha`, de todos.
- O admin não vê ações na própria linha, só um atalho para `/senha`.
- Desativar e redefinir a senha avisam que a pessoa será desconectada.
- A senha definida pelo admin nunca aparece de novo depois de salva.
- Aqui o papel fica quieto: sem gesto nem carimbo.
- Cores só pelas variáveis de `estilo.css`. Contraste mínimo de 4,5:1. A situação é sempre texto.
- `bun run test`, `bun run typecheck` e `bun run test:telas` passam antes de cada commit. Branch: `feat/front-contas`, criada da `main` depois do merge do PR 18.

## Review Focus
1. **Troca de senha cuja confirmação se perdeu:** a nova pode já valer. Tentar de novo com a antiga daria "Senha atual incorreta" e gastaria tentativas; a tela explica isso (Tarefa 1).
2. **Senha colada com mais de 128 caracteres:** o navegador corta sem avisar, e a pessoa não entraria com o que copiou; a tela avisa (Tarefa 1).
3. **Senha com espaço no começo ou no fim:** é enviada como foi digitada (Tarefa 1).
4. **Lista que se atualiza enquanto o admin redefine uma senha:** o painel, o texto e o foco continuam (Tarefa 3).
5. **Admin desativado por outro admin com a tela aberta:** a próxima ação leva ao login, sem mostrar a lista (Tarefa 3).

## Decisões
- **"Mostrar senha" no lugar de repetir a senha.** Serve às duas telas, e o admin precisa ler a senha para passá-la à pessoa.
- **Desativar e redefinir abrem um painel na própria linha**, com o aviso, a ação e "Cancelar". Só um painel fica aberto por vez. Reativar não pede confirmação, porque tem volta.
- **Lista na ordem da API** (a do cadastro), sem busca: a spec não a pede.
- **O cadastro não guarda rascunho.** Um erro mantém tudo o que foi digitado; sair da tela descarta.
- **`EmBreve` é removido** na Tarefa 2, quando perde o último uso.

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `web/src/lib/contas.ts` | Limites, nomes dos perfis e validação (sem DOM) |
| `web/src/componentes/Campo.svelte` | Ganha `tipo` e `autocompletar` |
| `web/src/telas/Senha.svelte` | Troca da própria senha |
| `web/src/telas/Contas.svelte` | Lista e cadastro |
| `web/src/componentes/Conta.svelte` | Uma linha da lista, com as ações e o painel |

---

### Task 1: Trocar a própria senha

**Files:**
- Create: `web/src/lib/contas.ts`, `web/src/telas/Senha.svelte`
- Modify: `web/src/componentes/Campo.svelte`, `web/src/App.svelte`, `tests/e2e/ajuda.ts`
- Test: `tests/web/contas.test.ts`, `tests/e2e/escrita/senha.e2e.ts`

**Interfaces — Produces:**
- `LIMITES_DA_CONTA: { nome: 255; email: 255; senha: 128 }`
- `erroDaSenha(senha: string): string`, vazio se ela serve
- `Campo` aceita `tipo?: "text" | "email" | "password"` (padrão `"text"`) e `autocompletar?: string` (padrão `"off"`)
- `criarConta(nome: string, perfil: Perfil): Promise<{ id: number; email: string }>` em `ajuda.ts`: cadastra como `renata`, com a `SENHA` dos testes e e-mail único. Use só em `escrita/`.

- [ ] **Passo 1: Escrever os testes que falham**

```ts
expect(erroDaSenha("")).toBe("Escreva a senha");
expect(erroDaSenha("1234567")).toBe("Use ao menos 8 caracteres");
expect(erroDaSenha("12345678")).toBe("");
expect(erroDaSenha("        ")).toBe("");
```

Tela (cada teste com a própria conta, porque o limite de tentativas é por e-mail):

| Teste | Verifica |
|---|---|
| trocar | "Senha atual", "Senha nova", "Trocar senha": "Senha trocada. Seus outros acessos foram desconectados." em `role="status"`; campos vazios; a sessão atual continua, outra sessão da conta recebe 401, e o login só aceita a nova |
| senha atual errada (403) | "Senha atual incorreta"; a atual é apagada e recebe o foco; a nova continua |
| seis tentativas erradas (429) | "Muitas tentativas. Tente de novo em 15 minutos"; os campos continuam |
| nova curta ou campo vazio | nenhuma requisição; erro ligado ao campo por `aria-describedby`, com foco no primeiro inválido |
| nova colada com 200 caracteres | fica com 128 e mostra "Limite de 128 caracteres atingido" |
| espaços nas pontas | a senha nova vale exatamente como digitada |
| "Mostrar senhas" | os dois campos viram texto e voltam; começa desmarcado |
| clique duplo | uma requisição |
| 500 | alerta, com os campos intactos |
| confirmação perdida (grava e aborta) | "O servidor não confirmou a troca. A senha nova pode já estar valendo: saia e entre com ela para conferir"; os campos são apagados |
| sessão vencida | vai ao login e volta a `/senha`, com os campos vazios |
| gerenciador de senhas | `autocomplete` `current-password` e `new-password`, e o e-mail da pessoa em um campo `username` escondido |
| cada perfil | solicitante, atendente e admin abrem a tela pelo menu |

- [ ] **Passo 2: Ver falhar.** `bun test tests/web` e `bun run test:telas`.
- [ ] **Passo 3: Implementar.** `Folha` de até 440 px, como a do login. `avisoDeLimite` dá o aviso dos 128. No sucesso, o foco vai para a mensagem.
- [ ] **Passo 4: Ver passar** os três comandos, e conferir capturas em 1280 e 390 px: vazia, com erros e com sucesso.
- [ ] **Passo 5: Commit.** `feat: permite trocar a própria senha pelo front`

---

### Task 2: Lista e cadastro de contas

**Files:**
- Create: `web/src/telas/Contas.svelte`, `web/src/componentes/Conta.svelte`
- Modify: `web/src/lib/contas.ts`, `web/src/App.svelte`
- Delete: `web/src/telas/EmBreve.svelte`
- Test: `tests/web/contas.test.ts`, `tests/e2e/contas.e2e.ts`, `tests/e2e/escrita/contas.e2e.ts`

**Interfaces:**
- Consumes: `LIMITES_DA_CONTA`, `erroDaSenha`, `Campo` com `tipo`
- Produces:
  - `type NovaConta = { nome: string; email: string; perfil: Perfil; senha: string }`
  - `PERFIS: { valor: Perfil; texto: string }[]`, com "Solicitante", "Atendente" e "Administrador", nessa ordem
  - `errosDaConta(conta: NovaConta): { nome: string; email: string; senha: string }`
  - `<Conta conta={Usuario} propria={boolean}>`, dentro de `<ul aria-label="Contas">`

- [ ] **Passo 1: Escrever os testes que falham**

```ts
const conta = { nome: "Lia", email: "lia@empresa.com", perfil: "atendente", senha: "12345678" } as const;
expect(errosDaConta(conta)).toEqual({ nome: "", email: "", senha: "" });
expect(errosDaConta({ ...conta, nome: "  ", email: " ", senha: "123" })).toEqual({
  nome: "Escreva o nome", email: "Escreva o e-mail", senha: "Use ao menos 8 caracteres",
});
```

| Teste (`leitura`, como `renata`) | Verifica |
|---|---|
| lista | as seis contas do banco de teste, com nome, e-mail, perfil e "Ativa" ou "Desativada"; Davi está desativado |
| própria linha | "Você" e o link "Trocar minha senha", que leva a `/senha`; nenhum botão |
| falha na primeira busca, e rede que cai depois | como na fila: alerta com "Tentar de novo"; lista mantida com aviso |
| outros perfis | `ana` e `caio` que abrem `/contas` vão à própria tela inicial, sem requisição a `/usuarios` |
| nome com `<b>` e e-mail de 255 caracteres | aparecem como texto; em 390 px, `larguraQueSobra` é 0 |

| Teste (`escrita`) | Verifica |
|---|---|
| cadastrar | "Nome", "E-mail", "Perfil", "Senha", "Cadastrar": a conta entra na lista sem esperar os 15 s; "Conta de Lia criada." em `role="status"`; formulário vazio, com foco em "Nome"; a pessoa consegue entrar |
| senha não reaparece | depois de salvar, ela não está na página, em nenhum campo nem em `localStorage` |
| e-mail repetido (409), com maiúsculas diferentes | "Já existe um usuário com este e-mail" ligado ao campo, com foco nele; o resto continua preenchido |
| e-mail inválido (`lia@`) | o 422 marca só o e-mail: "Confira este campo" |
| campos vazios | nenhuma requisição; foco no primeiro inválido |
| clique duplo | uma conta |
| confirmação perdida | a lista é refeita; se o e-mail já está nela, segue como sucesso |
| atualização durante a digitação | após 15 s, textos, cursor e foco iguais |

- [ ] **Passo 2: Ver falhar.** `bun test tests/web` e `bun run test:telas`.
- [ ] **Passo 3: Implementar.** Uma `Folha` para o cadastro e outra para a lista: lado a lado a partir de 1000 px, empilhadas abaixo disso, com a lista primeiro. Linhas separadas por réguas impressas, sem cartões. Perfil em `<select>`, começando em "Solicitante". Nome e e-mail são aparados; a senha, não.
- [ ] **Passo 4: Ver passar** os três comandos, e conferir capturas em 1280 e 390 px com 6 e 100 contas.
- [ ] **Passo 5: Commit.** `feat: adiciona a lista e o cadastro de contas`

---

### Task 3: Desativar, reativar e redefinir senha

**Files:**
- Modify: `web/src/componentes/Conta.svelte`, `web/src/telas/Contas.svelte`, `CLAUDE.md`, `README.md`
- Test: `tests/e2e/escrita/contas.e2e.ts`

**Interfaces:**
- Consumes: `criarConta`, `erroDaSenha`, `consulta.mudar`, `consulta.refazer`
- Produces: `Conta` recebe também `aberto: "desativar" | "senha" | null`, `aoAbrir(painel)` e `aoMudar(conta: Usuario)`; quem guarda qual painel está aberto é `Contas`

- [ ] **Passo 1: Escrever os testes que falham**

| Teste | Verifica |
|---|---|
| desativar | "Desativar" abre "Lia perde o acesso agora: a sessão será desconectada."; ao confirmar, a linha mostra "Desativada", a sessão dela recebe 401, e o login responde que a conta está desativada |
| reativar | um clique; a pessoa volta a entrar |
| redefinir senha | "Redefinir senha" abre "A pessoa será desconectada e precisará da senha nova."; depois, "Senha de Lia redefinida."; a sessão dela recebe 401, e só a senha nova entra |
| conta bloqueada por tentativas | redefinir a senha libera o login |
| senha curta | nenhuma requisição; erro no campo |
| cancelar e Esc | nada muda, a senha digitada é descartada, e o foco volta ao botão que abriu |
| um painel por vez | abrir outro fecha o primeiro e descarta a senha |
| atualização com o painel aberto | após 15 s, painel, texto, cursor e foco iguais |
| nomes acessíveis | os botões dizem de quem são: "Desativar Lia", "Redefinir senha de Lia" |
| outro admin já desativou | a linha se atualiza, e o painel de desativar fecha |
| falha 500 e sem rede | alerta na linha; o painel continua aberto; sem rede, a lista é refeita |
| admin desativado durante o uso | a ação recebe 401 e leva ao login |
| clique duplo em confirmar | uma requisição |
| movimento reduzido | nenhuma animação em `document.getAnimations()` |

- [ ] **Passo 2: Ver falhar.** `bun run test:telas`.
- [ ] **Passo 3: Implementar.** O painel abre abaixo da linha, com foco no campo de senha ou no botão de confirmar. Depois da ação, o foco vai para o botão equivalente da linha ("Reativar", após desativar). As mensagens usam o nome da pessoa e evitam gênero: "Lia perde o acesso agora: a sessão será desconectada."
- [ ] **Passo 4: Ver passar** os três comandos, e conferir capturas em 1280 e 390 px com cada painel aberto.
- [ ] **Passo 5: Documentar.** `README.md`: o admin administra contas pelo front, e todas as telas estão prontas. `CLAUDE.md`: senha digitada fica só no estado do componente.
- [ ] **Passo 6: Commit.** `feat: permite administrar contas pelo front`
