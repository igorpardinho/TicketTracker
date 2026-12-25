# Refatoração: concorrência, idempotência e módulos. Design

**Situação:** abordagem aprovada em 2026-12-25. Este documento aguarda revisão.

## Objetivo
Um sistema que não erra quando duas coisas acontecem ao mesmo tempo, que aceita reenvio sem duplicar, e que outra pessoa
consegue ler e manter sem ajuda.

**Não pode acontecer:** a organização nova ser mais difícil de seguir do que a atual.

## O que existe hoje
- **Já protegido e testado:** mudanças de status simultâneas, comentário durante o fechamento, dois admins se desativando,
  limite de tentativas de login, vagas da demonstração.
- **Falha 1, reproduzida:** um login em andamento enquanto o admin redefine a senha responde 200, e a sessão aberta com a
  senha antiga continua valendo.
- **Falha 2, reproduzida:** uma troca de senha em andamento sobrescreve a redefinição do admin: a senha que ele definiu
  não entra.
- **Reenvio:** abrir chamado e comentar gravam de novo a cada envio. O front compara textos ou pede para conferir.
- **Organização:** `auth` e `usuarios` dependem um do outro, `auth/service.ts` trata de quatro assuntos, e cada erro novo
  exige alterar `src/erros.ts`.

## 1. Concorrência
A senha é conferida fora de transação, porque o cálculo é lento de propósito. Por isso, quem grava confere de novo:
- **Entrar:** a sessão é criada em uma transação que trava a linha da pessoa e exige o mesmo hash que foi conferido. Se
  mudou, 401, como senha errada. Se a conta foi desativada no meio, 403.
- **Trocar a senha:** o `UPDATE` só vale se o hash ainda for o conferido. Se mudou, 403, "Senha atual incorreta".
- **Ações do admin:** cadastrar, redefinir senha e ativar ou desativar travam a conta de quem pede e exigem que ela ainda
  esteja ativa. Se foi desativada no meio, 401. Acrescentado depois da revisão da Tarefa 1.

## 2. Idempotência
`POST /chamados` e `POST /chamados/:id/comentarios` aceitam o cabeçalho opcional `Idempotency-Key`, um UUID.

| Situação | Resposta |
|---|---|
| Sem chave | Como hoje |
| Chave nova | Grava, 201 |
| Mesma pessoa, mesma chave, mesmo conteúdo | 201 com o registro original, sem gravar |
| Mesma pessoa, mesma chave, conteúdo diferente | 409, com `codigo: "chave_reutilizada"` |
| Chave que não é UUID | 422 |

- A chave é uma coluna do próprio registro, com índice único por pessoa. O banco decide entre envios simultâneos.
- O conteúdo é comparado com o que foi gravado; chamado e comentário não são editados, então isso basta. Em comentário, o
  número do chamado faz parte do conteúdo.
- A mesma chave usada por outra pessoa não tem relação nenhuma com a primeira.
- Repetir um comentário já gravado funciona mesmo que o chamado tenha sido fechado depois.
- A coluna aceita nulo, então a versão que está no ar continua funcionando durante a publicação.

**No front**, a chave nasce no primeiro envio e fica com o rascunho até a API confirmar, mesmo que a pessoa mude o texto.
Apagar o texto todo recomeça com outra chave. Isso muda o que a pessoa vê:

| Quando | Hoje | Depois |
|---|---|---|
| A confirmação se perde | Procura o chamado na lista ou pede para conferir | "O servidor não confirmou o envio. Pode enviar de novo: nada será repetido" |
| Reenvia o mesmo texto | Confere a lista antes | Recebe o registro original e segue como em um envio comum |
| Muda o texto e reenvia, mas o primeiro tinha chegado | Avisa que o chamado foi aberto, se achar na lista | Avisa que o texto anterior já foi enviado e mantém o novo no campo; enviar outra vez cria outro registro |
| O chamado fecha antes do reenvio de uma resposta | O texto fica no campo, sem botão | O mesmo, com "O chamado foi fechado. Veja na conversa se a sua mensagem chegou antes" |

Sai a comparação de textos (`acharRecemAberto`) e, com ela, o aviso automático que aparecia quando a lista voltava.

**Sem chave, por já serem seguros:** cadastro (e-mail único), redefinir senha e ativar ou desativar. Mudança de status
repetida continua respondendo 409, e o front já recarrega o chamado.

## 3. Módulos

```
routes ──► service ──► repositorio ──► db
              │
              └──► regras
```

| Arquivo | Contém | Não contém |
|---|---|---|
| `routes.ts` | HTTP: validação, status, documentação | regra de negócio |
| `service.ts` | casos de uso: ordem dos passos, transações, erros | Drizzle, Elysia |
| `regras.ts` | decisões puras, como as transições de status | banco, HTTP |
| `repositorio.ts` | todas as consultas e travas, em funções simples | regra de negócio |
| `erros.ts` | os erros do módulo | |
| `model.ts` | entrada e saída da API | |

Módulo pequeno só tem os arquivos de que precisa.

**Dependências entre módulos, em um só sentido:** `comentarios → chamados → auth` e `usuarios → auth`. `auth` não conhece
nenhum outro.
- `auth` se divide em `sessoes.ts`, `senhas.ts` e `tentativas.ts`, no lugar de um `service.ts`.
- Redefinir a senha de outra pessoa e ativar ou desativar contas vão para `usuarios`.
- O que os dois usam sobe um nível: os schemas em `modules/model.ts` e os campos públicos do usuário em `src/db/campos.ts`.

**Erros:** cada erro de domínio estende `ErroDeDominio` e declara seu tipo, como `conflito`. `src/erros.ts` só traduz tipo
em status, e um erro novo não mexe nele.

**Guarda:** um teste lê os imports e falha se Drizzle aparecer fora de `src/db/`, `src/demonstracao/` e dos
`repositorio.ts`, se um módulo depender do que não deve, ou se `regras.ts` importar banco ou HTTP.

### SOLID, na prática
- **Uma responsabilidade:** um assunto por arquivo.
- **Aberto a extensão:** erro novo não altera o tradutor.
- **Dependências para dentro e por parâmetro:** `db` continua sendo recebido, nunca importado pronto.
- **Interfaces:** só quando houver duas implementações.

## Testes de integração
Os testes de rota já usam a API e um Postgres real, e continuam assim. Entram: as duas falhas acima, a tabela de
idempotência inteira, envios simultâneos com a mesma chave, e o reenvio visto pela tela. Na etapa 3, os testes existentes
são a prova de que nada mudou: só seus imports podem mudar.

## Fora do escopo
- Reorganizar as telas ou a demonstração além do que estas etapas exigem.
- Clique duplo em `POST /demonstracao/entrar`, que pode criar duas visitas: fica para a capa da demonstração.
- Trocar o Postgres. As travas e os índices únicos dependem dele.

## Alternativas
- **Clássica, com interfaces e injeção:** isola o banco do mesmo jeito, mas declara cada operação duas vezes e atrapalha
  seguir o código. A interface pode ser extraída no dia em que houver uma segunda implementação.
- **Enxuta, sem repositories:** menos arquivos, mas o Drizzle ficaria nas regras, e trocá-lo mexeria nelas.
- **Escolhida:** repositories em funções simples, sem interfaces. Trocar o Drizzle mexe em `src/db/`, nos repositories,
  nas migrations, na demonstração e na preparação dos testes.
- **Tabela separada para as chaves:** serviria a qualquer rota, mas pede limpeza e guarda respostas. Para duas rotas, a
  coluna é mais simples.

## Entrega
Três PRs, nesta ordem, cada um publicável sozinho: concorrência, idempotência, módulos.
