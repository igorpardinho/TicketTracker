# Front do TicketTracker: a ordem de serviço em vias

Status: aprovado em 2026-12-25

Referência visual: [`2026-12-25-front-mockup.html`](2026-12-25-front-mockup.html), no nível "Bem vivas".
É descartável: serve de referência para aparência e movimento, não de base para o código.

## Intenção
Dar à API um front que mostre o projeto em um portfólio. Quem abre o link decide em
cerca de um minuto se o trabalho é bom. As telas também precisam servir para uso real,
porque o projeto é portfólio "por enquanto".

O conceito é o bloco de ordem de serviço com papel carbono de uma assistência técnica.

## Objetivos
- Cobrir tudo o que a API oferece aos três perfis: solicitante, atendente e admin.
- Ter identidade própria, tirada do assunto, com movimento que responde à ação da pessoa.
- Funcionar no celular, no teclado e com movimento reduzido.
- Manter a animação fluida (60 quadros por segundo em um computador comum).

## Fora do escopo
- **Demonstração pública.** É o projeto seguinte, com decisão já tomada: um banco por
  visitante, copiado de um banco-modelo e apagado após 24 horas, com botões para entrar
  como cada perfil. Terá o próprio design. A rota pública que ele exige será combinada lá.
- Mudar regras ou formatos da API. Responsável, prioridade, anexos, histórico de status
  e aviso em tempo real não existem hoje e não entram.
- Tema escuro e outros idiomas.

## O que faria disto um fracasso
- Parecer um painel genérico: cartões iguais, cantos iguais, degradês.
- Animação que atrasa quem atende ou que se mexe sozinha.
- O solicitante perceber, por texto, espaço vazio ou dado recebido, que há comentários internos.

## Abordagens
**Tecnologia**
- **Svelte + Vite (escolhida pelo usuário):** animações incluídas, menos código, páginas leves.
- React + Vite + Motion: era a recomendação, pelo arraste e pela procura em vagas; mais código e peso.
- HTML gerado pelo Elysia com transições nativas: quase sem dependências, mas o arraste das vias ficaria trabalhoso.

**Via interna**
- **Puxar (escolhida):** a borda amarela aparece ao lado da branca; clique ou arraste.
- Levantar: a branca vira para cima e deixa de ser vista.
- Lado a lado: sem gesto, mas sem o momento marcante.

**Intensidade das bordas**
- **Bem vivas (escolhida)**, em vez de uma versão mais discreta.

## Regras do conceito
1. **Papel carbono:** o que se escreve na branca aparece também na amarela, nunca o contrário.
   A amarela mostra a conversa inteira: cópias mais claras e anotações internas em destaque.
2. **O status é um carimbo.** Só o atual aparece, porque a API não guarda histórico.
   `Fechado` é definitivo.
3. **Papel impresso não se mexe.** Réguas e campos são retos; vivos são o corte da folha,
   a caneta e o carimbo.
4. **Todo movimento nasce de uma ação da pessoa** e pode ser interrompido.

## Telas
Os endereços diferem dos da API porque os dois dividem o mesmo domínio e a API já usa
`/chamados` e `/usuarios`.

| Endereço | Quem | O que mostra |
|---|---|---|
| `/entrar` | Todos | E-mail e senha |
| `/fila` | Atendente e admin | Todos os chamados, por status, com busca |
| `/canhotos` | Solicitante | Os próprios chamados |
| `/abrir` | Solicitante | Formulário de novo chamado |
| `/ficha/:id` | Todos | O chamado e a conversa |
| `/contas` | Admin | Cadastro, ativação e redefinição de senha |
| `/senha` | Todos | Troca da própria senha |

`/` leva à fila ou aos canhotos, conforme o perfil. Sem sessão, qualquer endereço leva a
`/entrar` e, depois do login, de volta ao destino. Um endereço de outro perfil leva à tela
inicial de quem está logado.

### Fila
- Fichas empilhadas com número, problema, solicitante e data de abertura.
- Quatro divisórias, uma por status, com a contagem. Abre em `aberto`.
- A busca olha título, número e nome do solicitante em todos os status, no próprio navegador.
- A ficha clicada cresce até virar a tela do chamado e volta ao lugar na saída. Entrar direto
  pelo endereço mostra a ficha sem essa transição.
- Divisória vazia diz o que fazer em seguida, por exemplo "Nenhum chamado aberto. Veja os que estão em andamento".

### Ficha
- Folha branca: número, solicitante, data, problema, descrição, situação, conversa e resposta.
- Folha amarela, só para atendente e admin, com o recorte para o dedo. Em tela larga, as
  duas ficam lado a lado; em tela estreita, a branca desliza e deixa uma borda para voltar.
- O solicitante recebe só a branca, sem menção à outra via e centralizada.
- Botão de status:

| Situação | Ações da equipe |
|---|---|
| Aberto | Começar atendimento |
| Em andamento | Marcar como resolvido |
| Resolvido | Fechar chamado; Reabrir |
| Fechado | Nenhuma; a ficha explica que não recebe comentários |

- "Fechar chamado" pede confirmação no próprio botão ("Confirmar: é definitivo"), sem janela.
- O carimbo voa ao clicar, mas só bate quando a API confirma. Se ela demorar, ele espera
  sobre o campo; se recusar, volta sem carimbar e a tela diz o motivo.
- Responder com a amarela guardada faz a borda dela dar um pulo.

### Abrir chamado e canhotos
- Problema (até 200 caracteres) e descrição (até 5000), com aviso perto do limite.
- Depois da confirmação da API, o canhoto com o número se destaca pelo picote e vai para a
  pilha em `/canhotos`.
- Cada canhoto mostra número, problema e situação, e leva à ficha.
- Pilha vazia convida a abrir o primeiro chamado.

### Contas e senha
- Lista com nome, e-mail, perfil e situação. Aqui o papel fica quieto: sem gesto nem carimbo.
- O admin não vê ações na própria linha, só um atalho para `/senha`.
- Desativar e redefinir a senha avisam que a pessoa será desconectada.
- A senha definida pelo admin nunca aparece de novo depois de salva.

## Dados e erros
- **Atualização:** a tela aberta consulta a API a cada 15 segundos, pausa com a aba oculta e
  consulta ao voltar. O que a pessoa está digitando ou arrastando nunca é interrompido.
- **Textos** de usuários são sempre exibidos como texto, nunca como HTML.
- **Senha e token** não ficam em `localStorage`, na URL nem em log.

| Resposta | O que a tela faz |
|---|---|
| 401 | Vai para `/entrar` e volta depois ao mesmo lugar |
| 401 no login | "E-mail ou senha inválidos", sem apagar o e-mail |
| 403 | Mostra a mensagem da API |
| 404 | "Este chamado não existe ou não é seu", com link para a tela inicial |
| 409 | Mostra o motivo e recarrega o chamado, que mudou enquanto a tela estava aberta |
| 422 | Marca os campos indicados pela API |
| 429 | Mostra quanto falta, a partir de `Retry-After` |
| 5xx ou sem rede | Mantém o texto digitado e oferece tentar de novo |

## Visual
| Nome | Cor | Uso |
|---|---|---|
| Bancada | `#93A8A0` | Fundo |
| Branca | `#FAFCFD` | 1ª via |
| Amarela | `#FFE27A` | 2ª via, só da equipe |
| Carbono | `#25318A` | O que as pessoas escreveram |
| Impresso | `#2F6157` | O que já vem impresso no formulário |
| Numerador | `#C3202F` | Número do chamado e carimbo de fechado |

Carimbos: aberto `#2C4BB0`, em andamento `#7A3F9C`, resolvido `#187447`.

- **Letra:** Archivo variável, uma família só. Condensada no que é impresso, larga nos
  carimbos. Servida pelo próprio projeto, sem depender do Google Fonts.
- **Folhas:** topo rasgado no picote, canto dobrado, laterais que curvam com a velocidade.
- **Botões:** contorno de caneta para ações comuns; carimbo de borracha só para mudar status.

## Movimento
- Tempos curtos: o carimbo bate em cerca de 0,35 s e a tela já aceita outra ação enquanto ele volta.
- Arraste acompanha o dedo; ao soltar, termina conforme posição e velocidade.
- Animar com `transform` e `opacity`; o contorno das folhas é redesenhado só enquanto se move.
- Com movimento reduzido, tudo muda na hora, sem voo, curva nem rabisco.

## Acessibilidade
- Todo gesto tem um botão equivalente, alcançável pelo teclado e com foco visível.
- Folha guardada fica fora da navegação por teclado e do leitor de tela.
- A situação é sempre texto, não só cor, e a mudança é anunciada.
- Contraste mínimo de 4,5:1 nos textos, inclusive nas cópias da via amarela.

## Construção
- O front fica em `web/`, no mesmo repositório e no mesmo `package.json`.
- Tipos vêm da API pelo Eden (`@elysiajs/eden`): se uma rota mudar, a checagem de tipos acusa.
  O front importa só tipos de `src/`.
- **Desenvolvimento:** o Vite serve o front e repassa os caminhos da API.
- **Produção:** `createApp` recebe a pasta do front já compilado como parâmetro opcional e serve
  só os endereços da tabela e os arquivos. Sem o parâmetro, a API funciona como hoje.
  Endereço desconhecido continua respondendo o 404 em JSON.
- `bun run dev` sobe a API e o front juntos.

## Testes
Vale o TDD do `CLAUDE.md`.
- **`bun test`:** regras puras, como ações por situação, busca, agrupamento, destino por
  perfil, tradução de erros, término do arraste; e as rotas que servem o front.
- **Playwright**, contra a API real e um banco de teste: login, abrir chamado, atender até
  fechar, via interna invisível para o solicitante, contas, teclado e movimento reduzido.
- Ajuste fino de aparência é conferido por captura de tela, sem teste prévio.
- O Playwright exige Node: entra no devcontainer. O CI ganha uma etapa paralela para esses testes.

## Entregas
Cada uma é um PR que funciona sozinho:
1. Base: `web/`, login, sessão, casca das telas, front servido pela API e `CLAUDE.md` atualizado.
2. Fila com busca, e ficha só para leitura.
3. Ficha completa: duas vias, respostas, carimbo e a transição a partir da fila.
4. Abrir chamado e canhotos.
5. Contas e troca de senha.

## A cargo de quem implementa
Nomes de arquivos e componentes, biblioteca de rotas ou solução própria, constantes das
molas, técnica da transição entre fila e ficha, e textos menores.
