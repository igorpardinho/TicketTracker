# Demonstração pública do TicketTracker

Status: proposto em 2026-12-25, aguardando aprovação

## Intenção
Quem abre o link do portfólio entra com um clique e usa o sistema de verdade, sem cadastro.
Decide em cerca de um minuto se o trabalho é bom, então o melhor momento precisa vir rápido:
abrir um chamado como solicitante e atendê-lo como atendente.

## Objetivos
- Entrar em um clique como solicitante, atendente ou admin, e trocar de perfil sem perder nada.
- Cada visitante com o próprio banco: ninguém vê nem estraga o que o outro fez.
- Custo zero, no plano gratuito da Vercel e do Neon.
- As regras do sistema continuam as mesmas; a instalação normal não muda.

## Fora do escopo
- Uso real ou comercial neste endereço. O plano gratuito da Vercel é só para uso pessoal ou não comercial.
- Guardar o que o visitante fez por mais de 24 horas.
- Visita guiada, vídeo e estatísticas de acesso.

## O que faria disto um fracasso
- O visitante esperar sem saber o que está acontecendo.
- Uma visita enxergar dados de outra.
- Qualquer caminho da demonstração funcionar em uma instalação normal, onde daria entrada sem senha.

## Decidido antes deste documento
Pelo usuário: um banco por visitante, copiado de um banco-modelo e apagado após 24 horas; botões
para cada perfil; hospedagem gratuita, na Vercel com o Neon.

## Abordagens
**Como ligar cada visitante ao seu banco**
- **Uma camada por fora da API (recomendada):** lê o cookie da visita, abre o banco dela e entrega o
  pedido a `createApp({ db })`. Os módulos atuais não mudam. Custa manter um `createApp` por visita ativa.
- Escolher o banco dentro de cada rota: uma instância só, mas toda rota passa a conhecer a demonstração.
- Uma cópia do projeto só para a demonstração: isolada, mas envelhece longe do sistema real.

**Como o front sabe que está na demonstração**
- **Na compilação (recomendada):** a variável `VITE_DEMONSTRACAO` liga a capa e a faixa. A instalação
  normal nem recebe esse código.
- Perguntar à API ao abrir: uma compilação só, mas um pedido a mais para todos.

## O que o protótipo mostrou
Medido em 2026-12-25, com Bun 1.4 na Vercel e o Neon, ambos em São Paulo, usando a API real.

| Situação | Tempo |
|---|---|
| Copiar o modelo | 0,06 a 0,19 s |
| Visita completa, serviço acordado | 0,6 a 0,75 s |
| Cinco visitas ao mesmo tempo | 0,85 a 2,3 s |
| Visita só com a Vercel dormindo | 2,4 s |
| Visita com a Vercel e o Neon dormindo (20 minutos sem uso) | 3,8 s |

- A cópia falha se houver conexão aberta no modelo. Com `ALLOW_CONNECTIONS false`, funcionou em todas as tentativas.
- Cada banco ocupa 7,8 MB, e o plano gratuito dá 1 GB.
- A Vercel recusou o TypeScript do projeto e aceitou a API compilada em um arquivo com `bun build`.
- Sem declarar o framework, ela publicou o código-fonte como site estático. A configuração precisa declará-lo.

## O que o visitante vê
### Capa (`/entrar`)
```
┌──────────────────────────────────────────────┐
│ TicketTracker                                │
│ Chamados como ordens de serviço em papel     │
│ carbono. Entre e mexa à vontade.             │
│                                              │
│ [ Ana, solicitante ]   abre e acompanha      │
│ [ Caio, atendente ]    atende a fila         │
│ [ Renata, admin ]      cuida das contas      │
│                                              │
│ Tudo é fictício, só você vê, e some em 24 h. │
│ Não coloque dados reais.                     │
│ Entrar com e-mail e senha · Código no GitHub │
└──────────────────────────────────────────────┘
```
- Enquanto a pessoa lê, a capa consulta `GET /demonstracao`, o que acorda a Vercel e o Neon. Assim o
  clique costuma cair no caso rápido, e não nos 3,8 s. Só o navegador faz isso; prévias de link, não.
- Ao clicar, o botão fica ocupado e diz "Preparando o seu espaço...". Passados 3 segundos,
  acrescenta "o primeiro acesso demora um pouco mais".
- "Entrar com e-mail e senha" serve às contas que a própria pessoa criar como admin. A capa diz a
  senha dos três perfis, `demonstracao`, que também é pedida na tela de trocar senha.

### Faixa, em todas as telas
```
Demonstração   Ver como: Ana · [Caio] · Renata        Some em 23 h   Recomeçar
```
- Trocar de perfil mantém o banco e leva à tela inicial do novo perfil. Na ficha, fica na mesma
  ficha se o novo perfil puder vê-la.
- "Recomeçar" pede confirmação no próprio botão, apaga a visita e cria outra.
- No celular, a faixa quebra em duas linhas, sem cobrir a folha.

### Dados do modelo
- Três perfis e mais dois solicitantes, com cerca de 14 chamados plausíveis nas quatro situações.
- Conversas com anotações internas, para a via amarela ter o que mostrar.
- Ana começa com um chamado em andamento e um resolvido.
- As datas são deslocadas ao criar a visita, para os chamados parecerem de hoje e desta semana.

## Regras
### Visita
1. O banco nasce só no clique em um perfil (`POST`). Abrir a página não cria nada, então robôs e
   prévias de link não gastam bancos.
2. O cookie `visita` guarda um código aleatório de 256 bits, `HttpOnly`, `Secure` e `SameSite=Lax`.
   O servidor guarda só o hash, e o nome do banco nunca vem do navegador.
3. A visita vale 24 horas a partir da criação, mesmo que o banco ainda não tenha sido apagado.
4. Com a visita vencida, qualquer pedido responde 401 e a capa explica: "Sua demonstração terminou".
   Sem visita nenhuma, o login com e-mail e senha responde "Comece por um dos perfis".
5. Publicar uma versão nova encerra as visitas antigas, com o mesmo aviso.

### Limites
| Limite | Valor | Ao atingir |
|---|---|---|
| Visitas ao mesmo tempo | 80 | "A demonstração está cheia", com a previsão da próxima vaga |
| Novas visitas por IP | 5 por hora | 429, com o tempo de espera |
| Chamados por visita | 200 | Mensagem na tela de abrir |
| Comentários por visita | 1.000 | Mensagem na ficha |

- Do IP fica só um HMAC com segredo do servidor, apagado junto com a visita.
- O teto vale também para cliques simultâneos: a vaga é reservada antes de criar o banco.
- "Recomeçar" conta como nova visita.

### Limpeza
- Cada nova visita apaga até 5 bancos vencidos, depois de responder.
- Uma tarefa diária da Vercel apaga o resto, inclusive bancos sem registro. Ela exige um segredo.

### Entrada sem senha
- Existe só na aplicação da demonstração, em um ponto de entrada próprio. A instalação normal
  (`src/index.ts`) não importa esse código, e um teste garante que a rota responde 404 lá.
- Aceita só os três perfis do modelo, nunca um e-mail ou id informado.
- Se a pessoa tiver desativado o perfil, a capa diz isso e oferece entrar como admin ou recomeçar.

### Cota do Neon
O plano gratuito dá 100 horas de computação por mês, cerca de 400 horas acordado no menor tamanho, e a
consulta a cada 15 segundos não deixa o banco dormir. Na demonstração, a tela para de consultar após 5 minutos sem ação da pessoa e volta na
ação seguinte. Se a cota acabar, a capa diz que a demonstração está fora do ar e aponta para o GitHub.

## Rotas novas, só na demonstração
| Rota | Acesso | Função |
|---|---|---|
| `POST /demonstracao/entrar` | **Pública** | Recebe `perfil`; cria a visita se preciso e abre a sessão |
| `GET /demonstracao` | **Pública** | Diz se há visita, quando ela termina e se há vaga |
| `POST /demonstracao/recomecar` | Visita | Apaga a visita e cria outra, com o mesmo perfil |
| `GET /demonstracao/limpeza` | Segredo da tarefa | Apaga o que venceu |

As duas primeiras são exceções à regra do `CLAUDE.md` de que rota pública precisa ser combinada.
**Aprovar este documento é aprovar essas exceções.**

## Construção
- `src/demonstracao/`: visitas, limpeza e as rotas acima, no padrão `routes → service → db`.
- `src/vercel.ts`: ponto de entrada da Vercel. O `CLAUDE.md` passa a permitir que ele também leia `process.env`.
- Um banco de controle guarda as visitas (hash, banco, criação, HMAC do IP), com migrations próprias.
- O modelo é criado na publicação de produção: banco com nome da versão, migrations, dados fictícios
  e, por fim, fechado para conexões. O anterior só é apagado depois que o novo estiver pronto.
- Poucas conexões por visita, fechadas quando ociosas, para caber no limite do Neon.
- Variáveis novas em `src/env.ts` e `.env.example`; segredos só na Vercel.

## Antes de publicar
O PR 21 já resolveu os riscos do login, do log de erros, do `/openapi` e das requisições gigantes. Faltam
duas coisas que valem para qualquer instalação, e por isso entram em um PR próprio:
- um comando de migration que funcione em produção, sem as dependências de desenvolvimento;
- `/health` que consulta o banco.

Na Vercel, `PROXY_CONFIAVEL=true`, para o limite por IP enxergar o endereço real.

A paginação da fila fica para depois: com o teto de 200 chamados, a lista atual basta.

## Testes
Vale o TDD do `CLAUDE.md`, com o Postgres real.
- **API:** isolamento entre duas visitas, teto com cliques simultâneos, limite por IP, vencimento,
  limpeza, perfil desativado, cookie inventado e ausência das rotas na instalação normal.
- **Telas:** entrar com um clique; abrir como Ana e atender como Caio; recomeçar; demonstração cheia; celular e teclado.
- **Depois de publicar:** conferir o fluxo principal no endereço real e que nenhum arquivo-fonte abre.

## Entregas
1. Preparo para produção (seção "Antes de publicar").
2. Visitas no servidor: criação, isolamento, limites e limpeza.
3. Capa, faixa e dados do modelo.
4. Publicação na Vercel, README com o link e capturas, e remoção do protótipo, com a sua confirmação.

## A cargo de quem implementa
Nomes de arquivos, forma de guardar em memória as visitas ativas, textos dos chamados fictícios e textos menores.
