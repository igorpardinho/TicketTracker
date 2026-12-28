# Contexto para agentes

Leia este arquivo e depois o [`CLAUDE.md`](CLAUDE.md), que vale para qualquer agente e é a única fonte das regras de código: comandos, TDD, arquitetura, segurança e Git. Aqui fica só o que não está lá: como trabalhar neste projeto, em que pé ele está e o que já se aprendeu.

## O projeto
Gestão de chamados (help desk), feito como portfólio, com uso real possível. São três perfis: solicitante, atendente e admin. A demonstração pública dá a cada visita um banco próprio, com dados fictícios, que some em 24 horas.

## Onde está cada coisa
| Para saber | Leia |
|---|---|
| Regras de código, arquitetura e segurança | `CLAUDE.md` |
| Instalar, rodar e onde mexer | `README.md` |
| Como publicar e configurar os ambientes | `docs/publicacao.md` |
| Por que algo foi feito assim | `docs/superpowers/specs/` (designs) e `docs/superpowers/plans/` (planos) |
| O que mudou por último | `git log` e a descrição dos PRs |

Nos planos antigos há tarefas sem marcar que já foram entregues. Para saber o que falta, confie no código e nos PRs.

## Como trabalhar
- **Antes de codar algo novo:** mostre um design curto e o plano, e espere a aprovação.
- **Depois de aprovado:** faça as tarefas direto. Neste projeto não há pair programming nem perguntas para conferir entendimento.
- **PRs pequenos,** até cerca de 400 linhas. Passou disso, proponha dividir. Explique o que mudou, por quê e o risco, em linguagem simples.
- **O merge e a aprovação de produção são sempre da pessoa.** Nunca faça nenhum dos dois por ela.
- **Comunicação em português,** direta. Diga o que foi conferido e o que não foi.
- **Segredos nunca passam pelo chat, pelo log nem pelo repositório,** que é público. Se for preciso um, dê à pessoa um comando que o receba no terminal sem mostrá-lo.
- **Meça antes de mudar** o que parece lento ou brusco, e compare com a mesma medição depois.

## Publicação
| Ambiente | Endereço | Quando publica |
|---|---|---|
| dev | https://tickettracker-dev.vercel.app | A cada merge na `main` |
| produção | https://tickettracker-nine.vercel.app | Depois de dev, com aprovação em **Review deployments** |

- Todo merge na `main` dispara a esteira, até o de documentação.
- Cada execução pede a própria aprovação. Antes de dizer que algo está em produção, confira de qual commit foi a publicação aprovada.
- A variável `ENTREGA` do repositório está em `producao`. Com `dev`, a esteira para em dev.

## O que já se aprendeu
- **Limite da demonstração:** cada rede cria até 5 visitas por hora (`LIMITES`, em `src/demonstracao/visitas.ts`). Conferir o site publicado muitas vezes dá 429; não é defeito. Prefira medir na demonstração local.
- **Testes de tela:** rode depois de `bun run test`, não junto. Tipos e testes podem rodar ao mesmo tempo.
- **Compilações do front:** rode `build` e `build:demonstracao` uma depois da outra. Juntas, a segunda já falhou, e o teste seguinte usou a versão antiga sem avisar.
- **Codespaces:** o `GITHUB_TOKEN` padrão não lê nem grava ambientes, segredos e variáveis. É preciso `gh auth login` e rodar o `gh` sem essa variável.
- **Chaves da Vercel:** só podem ser criadas no site, uma por projeto, e têm validade. Vencidas, a esteira para de publicar, mas o site continua no ar.

## Movimento das telas
O ritmo foi ajustado a pedido, porque a folha amarela parecia brusca. Ao mexer, mantenha:
- **Folha da via interna:** chega ao lugar sem passar dele, com 90% do caminho em cerca de 0,4 s (`MOLA_DA_FOLHA`, em `web/src/lib/mola.ts`).
- **Troca de tela e de divisória da fila:** passagem curta com `surgir` (`web/src/lib/surgir.ts`). Entre a lista e a ficha, só a ficha se move.
- **Comentário novo:** `abrirEspaco` só para o que a pessoa acabou de escrever, com `use:`. Com `@attach`, a animação se repetia a cada atualização da conversa.
- **Carimbo:** a batida é seca de propósito. **Contas:** a tela fica quieta de propósito.

## Situação em 2026-12-28
- **Entregue:** API, front, demonstração pública, esteira até produção, README com link e capturas, e a revisão das animações (PRs #31 a #33).
- **Em aberto:** apagar da Vercel o projeto `tickettracker-prototipo` e o banco dele, que a demonstração publicada substituiu. Só com a confirmação da pessoa.
- **Para depois, sem data:** paginação da fila; hoje o teto da demonstração é de 200 chamados.

Ao terminar uma entrega que mude algo daqui, atualize este arquivo no mesmo PR.
