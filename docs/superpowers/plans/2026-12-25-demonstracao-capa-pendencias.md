# Capa da demonstração: o que a revisão deixou pendente

> Para o agente que continuar: leia antes o `CLAUDE.md`, o design (`../specs/2026-12-25-demonstracao-capa-design.md`) e o
> plano (`2026-12-25-demonstracao-capa.md`). Cada item segue o TDD do projeto: primeiro o teste que falha.

A revisão independente da branch `feat/demonstracao-capa`, em 2026-12-25, não achou nada crítico nem mudança na instalação
normal. Todos os itens estão corrigidos; o 9 entrou com a faixa (`2026-12-26-demonstracao-faixa.md`).

Os arquivos principais são `web/src/telas/Capa.svelte` e `tests/e2e/demonstracao/capa.e2e.ts`.

## Importantes: corrigir primeiro

- [x] **1. Um rascunho da visita anterior pode aparecer na nova.** Em `entrar`, `sessao.esquecerTudo()` só roda depois do
  sucesso. Se o servidor cria a visita, grava o cookie e responde erro, a consulta seguinte já traz a visita nova como
  valendo, e o segundo clique não apaga nada.
  - **Teste:** Ana escreve uma resposta sem enviar; os cookies somem; `page.route` em `/demonstracao/entrar` devolve a
    resposta real (`rota.fetch()`) com status 500; sem a rota, ela clica de novo; o campo precisa estar vazio.
  - **Correção:** chamar `esquecerTudo` antes do `POST` quando `visitaValendo` for falso.
- [x] **2. Uma consulta atrasada apaga o aviso de "cheia".** `consultar` não descarta respostas antigas: a da abertura, se
  chegar depois da que veio após o clique, vale por cima. Também pode fazer falhar, às vezes, o teste "cheia no momento do clique".
  - **Teste:** segurar a primeira consulta, com `vaga: true`; responder "cheia" às demais e 503 à entrada; clicar; soltar a
    primeira; o aviso continua.
  - **Correção:** numerar as consultas e ignorar a que não for a última, como `#vez` em `web/src/lib/consulta.svelte.ts`.
- [x] **3. Teste sensível a tempo (corrigido neste PR, porque falhou de verdade na suíte):** "durante a espera, trava os três botões e explica a demora". A mensagem surge aos 3,0 s e
  o teste desiste aos 3,4 s; em uma máquina lenta, pode falhar sem defeito.
  - **Correção:** segurar a rota com uma promessa que o teste solta depois de ver a mensagem, com limite de 6 s.

## Menores

- [x] **4. Fora do ar com cookie de visita.** `/auth/eu` falha antes, e `App.svelte` mostra "Sem conexão. Verifique a internet",
  sem o link do código. O design pede que a capa apareça. **Correção:** na compilação da demonstração, mostrar `Capa` também
  no estado `sem-conexao`. Teste: `/auth/eu` e `/demonstracao` com 500.
- [x] **5. Aviso parado.** Com a capa aberta por horas, ela segue dizendo "Some em 23 h" ou "cheia". **Correção:** consultar de
  novo quando a aba volta a ficar visível, se não houver entrada em curso.
- [x] **6. `VITE_DEMONSTRACAO=false` liga a capa,** porque o texto "false" conta como verdadeiro. **Correção:** comparar com
  `"true"` em cada condição de `App.svelte`; guardada em uma constante, a compilação normal deixa de descartar a capa.
- [x] **7. Sobra na compilação normal:** a chamada `treaty(...)` de `web/src/lib/api-demonstracao.ts`, sem uso e inofensiva.
  **Correção:** `/* @__PURE__ */` antes dela, e conferir em `web/dist`.
- [x] **8. Voltar do navegador durante a espera** recria a capa destravada, e outro clique pode criar uma segunda visita.
  **Correção:** guardar a entrada em curso fora do componente.
- [x] **9. Duas abas:** uma cria uma visita nova, e a outra, com o rascunho antigo, segue sem passar pela capa.
  **Correção:** na faixa, comparar o `expiraEm` e limpar quando ele mudar.

## Depois disto
A entrega 2 do design ainda não tem plano: a faixa, com "Ver como" e "Recomeçar", a pausa da consulta após 5 minutos sem
ação e cerca de 14 chamados fictícios. **Produção não deve ser aprovada antes dela.**
