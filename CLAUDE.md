# TicketTracker

Gestão de chamados (help desk): API em Bun, Elysia, Drizzle ORM e PostgreSQL; front em Svelte e Vite. Instalação no `README.md`.

Como trabalhar aqui, situação do projeto e lições já aprendidas: @AGENTS.md

## Comandos
- `docker compose up -d --wait`: sobe o banco, exigido pelos testes
- `bun run dev`: sobe a API (3000) e o front (5173); `bun run dev:api` sobe só a API
- `bun run build`: compila o front em `web/dist`, que a API serve
- `bun test tests/env.test.ts`: roda um arquivo; `--watch` repete a cada alteração
- `bun run test` e `bun run typecheck`: os dois precisam passar antes de cada commit
- `bun run test:telas`: testa as telas no navegador; precisa passar antes de cada commit que mexa em `web/` ou nas rotas que ela usa
- `bun run demonstracao`: sobe a demonstração local, com um banco por visita, sem tocar no de desenvolvimento; as telas vêm de `bun run build:demonstracao`, em `web/dist-demonstracao`
- `bun run db:generate --name <descricao>` e `bun run db:migrate`: gera e aplica migrations

## TDD (obrigatório)
Nenhum comportamento novo ou correção de bug entra sem um teste que falhou antes.

1. **Vermelho:** escreva um teste para um único comportamento e rode-o. Ele deve falhar pelo motivo esperado, não por erro de digitação ou import.
2. **Verde:** escreva o mínimo de código para passar.
3. **Refatore:** melhore o código com os testes verdes, sem mudar comportamento.

- Bug: primeiro um teste que o reproduza, depois a correção.
- Não enfraqueça, pule ou apague um teste para ele passar. Se a regra mudou, mude o teste primeiro.
- Dispensam teste prévio: documentação, configuração e código gerado.

### Como testar
- Os testes ficam em `tests/`, espelhando `src/`, com nomes em português que descrevem o comportamento.
- Rotas: use `createApp({ db, cookieSeguro }).handle(new Request(...))`, sem abrir porta. Verifique status e corpo.
- Banco: use o Postgres real em um banco de teste, nunca mocks do Drizzle nem o banco de desenvolvimento. Limpe as tabelas em `beforeEach`.
- Use `abrirBancoDeTeste("<nome>")` (`tests/helpers/banco.ts`) para o banco, com um nome único por arquivo, pois os arquivos rodam em paralelo, e `criarCliente(db)` (`tests/helpers/api.ts`) para requisições e login.
- Não rode a mesma suíte duas vezes ao mesmo tempo: as execuções recriam os mesmos bancos.
- `entrarComo(perfil)` abre a sessão sem calcular hash de senha. Evite Argon2 em testes que não tratam de senha.
- Front: regras em arquivos `.ts` sem DOM (`web/src/lib/`), testadas com `bun test` em `tests/web/`; fluxos em `tests/e2e/*.e2e.ts`, contra a API real e os dados de `servidor.ts`; `comSessao` (`ajuda.ts`) entra sem passar pelo login. Teste que grava dados fica em `tests/e2e/escrita/`, que tem outro banco, e cria o próprio chamado com `abrirChamado` ou a própria conta com `criarConta`. Localize elementos por papel e rótulo. Ajuste fino de aparência dispensa teste prévio.
- Em cada rota, cubra o caso de sucesso, entrada inválida e cada regra de negócio que possa rejeitar a operação.

## Arquitetura
Estrutura atual:
- `src/index.ts`: ponto de entrada; lê `process.env` e abre porta. Em `src/`, só ele e `src/vercel.ts`, a entrada da demonstração na Vercel, leem `process.env`
- `src/app.ts`: `createApp({ db, cookieSeguro, documentacao?, proxyConfiavel?, web? })` monta a API, sem efeitos colaterais; `web` é a pasta do front compilado
- `src/web.ts`: serve o front compilado
- `src/env.ts`: valida as variáveis de ambiente
- `src/log.ts`: `resumirErro`, que descreve um erro sem os valores enviados
- `src/prazo.ts`: `comPrazo`, para não esperar sem limite por um banco que não responde
- `src/saude.ts`: `/health`, que consulta o banco
- `src/seguranca.ts`: cabeçalhos de segurança e tamanho máximo das requisições
- `src/erros.ts`: traduz o tipo de cada erro de domínio em status HTTP; erro novo não mexe nele
- `src/modules/auth/`: `senhas.ts` (entrar e trocar a senha), `sessoes.ts`, `tentativas.ts` (limite de erros de senha) e `plugin.ts`, que protege as rotas
- `src/modules/usuarios/`: cadastro, listagem e o que o admin faz com outras contas
- `src/modules/model.ts`: schemas comuns aos módulos
- `src/modules/erros.ts`: `ErroDeDominio`, a base dos erros de cada módulo, que ficam no `erros.ts` dele
- `src/db/erros.ts`: o que se pode saber de uma consulta que falhou, como o e-mail duplicado; `src/db/campos.ts`: o que pode sair do banco sobre uma pessoa
- `src/modules/chamados/`: abertura, consulta e mudança de status; as transições ficam em `ORIGENS`, no `regras.ts`
- `src/modules/comentarios/`: conversa do chamado
- `src/demonstracao/`: demonstração pública, por fora do sistema: `app.ts` acha a visita pelo cookie e entrega o pedido ao `createApp` ligado ao banco dela; `visitas.ts` tem as regras e os limites. Nada fora desta pasta a importa. Prefixo de rota novo no sistema entra em `CAMINHOS_DO_SISTEMA`
- `scripts/`: tarefas de terminal, como criar o primeiro admin e subir o ambiente de desenvolvimento
- `web/src/lib/`: rotas, sessão, chamadas à API e desenho das bordas; `componentes/`: peças visuais; `telas/`: uma por endereço
- `src/db/schema.ts`: tabelas e enums; `src/db/index.ts`: `createDb(url)`; `src/db/migrar.ts`: `migrar(url)`, que aplica as migrations em qualquer ambiente (`drizzle-kit` só as gera)
- `drizzle/`: migrations geradas; `drizzle-demonstracao/`: as do banco de controle da demonstração, geradas com `bunx --bun drizzle-kit generate --config drizzle-demonstracao.config.ts --name <descricao>`

Cada funcionalidade nova vira um módulo em `src/modules/<nome>/`:
- `routes.ts`: plugin Elysia; só HTTP (validação, status, documentação)
- `service.ts`: casos de uso: a ordem dos passos, as transações e os erros; não importa Elysia nem Drizzle
- `regras.ts`: decisões puras, sem banco nem HTTP, como as transições de status
- `repositorio.ts`: todas as consultas e travas, em funções simples; de regra, só o filtro de quem alcança o quê, como `visiveisPara`
- `erros.ts`: os erros do módulo, que estendem `ErroDeDominio`
- `model.ts`: schemas `t.Object` de entrada e saída

Crie só os arquivos de que o módulo precisa. `tests/arquitetura.test.ts` confere as dependências; módulo novo entra em `PODE_USAR`.

Regras:
- Dependências seguem `routes → service → repositorio → db`, nunca o inverso.
- Entre módulos, `comentarios → chamados → auth` e `usuarios → auth`. `auth` não conhece nenhum outro.
- Drizzle só em `src/db/`, nos `repositorio.ts` e em `src/demonstracao/`. A transação é aberta no service e passada ao repositório, que recebe `Conexao`: o banco ou uma transação.
- Passe dependências por parâmetro, como em `createApp({ db })` e `chamadosRoutes(db)`. Não crie conexões globais nem ao importar um módulo.
- Um módulo nunca usa `routes.ts` nem `repositorio.ts` de outro.
- O front importa de `src/` só tipos (`import type`) e chama a API por `pedir(api...)`, em `web/src/lib/api.ts`.
- Tela que mostra dados da API usa `Consulta` (`web/src/lib/consulta.svelte.ts`), que os mantém em dia. O que muda a visão, como filtro e busca, fica na URL. O que fica em `memoria` some quando a pessoa muda. O que a API confirmou entra na tela por `consulta.mudar`, que descarta consultas mais antigas. Texto ainda não enviado fica em `Rascunhos` (`web/src/lib/rascunhos.ts`), com o dono na chave, junto da chave de idempotência do envio (`envio.ts`). Senha digitada fica só no estado do componente.
- O que o front tem só para a demonstração, como a `Capa`, a `Faixa` e a pausa das consultas sem ninguém usando (`presenca.ts`), entra por `import.meta.env.VITE_DEMONSTRACAO === "true"`, escrito em cada condição: a instalação normal não recebe esse código, e `tests/web/compilacao.test.ts` confere. Os testes ficam em `tests/e2e/demonstracao/`, contra a demonstração real.
- Movimento feito em código pergunta antes a `comMovimento()` (`web/src/lib/movimento.ts`).
- Endereço novo no front entra em `web/src/lib/rotas.ts` e em `src/web.ts`, e não pode repetir um da API.
- Não crie interfaces com uma só implementação nem abstrações para uso futuro.

## Patterns
- **Rotas:** declare `body`, `params`, `query` e `response` com `t`. A resposta expõe só os campos do `model.ts`, nunca a linha do banco inteira por padrão.
- **Erros:** o service lança erros de domínio, como `ChamadoFechadoError`, que declaram o seu tipo (`conflito`); a camada HTTP converte o tipo em status. Não exponha mensagens do Postgres ao cliente.
- **Concorrência:** quem grava com base em algo lido antes confere de novo na gravação, no próprio `UPDATE` ou com a linha travada na mesma transação.
- **Integridade:** garanta unicidade, chaves estrangeiras e enums no banco, não só no código. Para saber se o valor já existe, use `duplicado` (`src/db/erros.ts`).
- **Reenvio:** criação que a pessoa pode repetir sem saber se a primeira chegou aceita `Idempotency-Key` (`cabecalhoDeEnvio`), guardada no registro com índice único por pessoa. Mesma chave e mesmo conteúdo devolvem o original; conteúdo diferente lança `ChaveReutilizadaError`.
- **Tipos:** derive do schema (`typeof chamados.$inferSelect`, `Static`). Evite `any` e `as`.
- **Datas:** sempre `timestamp` com `withTimezone: true`; na API, ISO 8601 em UTC.
- **Nomes:** domínio em português (`chamados`, `usuarioId`), termos técnicos em inglês (`service`, `createDb`). Colunas em `snake_case`.
- **Migrations:** altere `schema.ts` e gere. Nunca edite uma migration já commitada; crie outra.
- **Drizzle:** fique na versão 0.45.x até a 1.0 ser estável.

## Visual do front
O conceito é a ordem de serviço em vias de papel carbono; design em `docs/superpowers/specs/2026-12-25-front-design.md`.
- Todo movimento nasce de uma ação da pessoa e some com `prefers-reduced-motion`.
- Todo gesto tem um botão equivalente, com foco visível.
- Cores só pelas variáveis de `web/src/estilo.css`; letra só Archivo, servida pelo projeto.

## Segurança
- Segredos só no `.env`. Ao criar uma variável, atualize `src/env.ts` e `.env.example`.
- Só admin cadastra usuários; não existe autocadastro.
- Sessões ficam no banco, com o hash do token; o token só vai no cookie `HttpOnly`.
- Toda conferência de senha passa por `conferirSenha` (`auth/senhas.ts`), que limita as tentativas por conta e endereço de rede, por endereço e por conta.
- Usuários são desativados (`ativo`), não excluídos. Desativar ou redefinir a senha encerra as sessões da pessoa.
- Admin não altera a própria conta por essas rotas, e o sistema nunca pode ficar sem um admin ativo.
- Comentários internos nunca chegam ao solicitante. Comentários não são editados nem apagados, e chamado fechado não recebe novos.
- Toda rota nova declara `perfis: [...]` (de `auth/plugin.ts`) e tem testes para 401 e 403. Rota pública é exceção e precisa ser combinada; na demonstração, são `POST /demonstracao/entrar` e `GET /demonstracao`.
- Nunca devolva nem registre em log senha, hash ou token. Todo erro que vai para o log passa por `resumirErro`.
- `/openapi` carrega um script de fora e fica desligada em produção. A página do front só aceita o que vem do próprio endereço (`POLITICA`, em `src/web.ts`).
- Solicitante abre chamados e só alcança os próprios (os demais respondem 404). Atendente e admin veem todos e mudam o status. O filtro fica em `visiveisPara`, no repositório de chamados; use-o em toda consulta nova deles.

## Entrega
- Cada PR roda os testes e ensaia a publicação. Na `main`, `entrega.yml` testa, publica em dev, confere e, depois da aprovação, faz o mesmo em produção. Guia: `docs/publicacao.md`.
- Migration precisa funcionar também com a versão que ainda está no ar: apagar ou renomear coluna pede duas publicações.
- Fluxo novo e essencial entra em `scripts/conferir-publicacao.ts`.
- A publicação roda em um repositório público: nunca escreva segredo em log de workflow, e só a `main` publica.

## Git
Commits em português no padrão Conventional Commits (`feat:`, `fix:`, `docs:`), cada um com os testes do que altera.
