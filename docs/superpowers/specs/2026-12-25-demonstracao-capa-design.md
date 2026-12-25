# Capa e faixa da demonstração

Status: aprovado em 2026-12-25

Detalha a entrega 3 de [`2026-12-25-demonstracao-design.md`](2026-12-25-demonstracao-design.md), que continua valendo.
As rotas do servidor já existem; aqui entram só as telas, os dados e a compilação.

## Intenção
Quem abre o link do portfólio entende o que é o sistema e entra com um clique, sem cadastro.

## Objetivos
- Entrar como Ana, Caio ou Renata em um clique, e saber o que está acontecendo durante a espera.
- Trocar de perfil, ver quanto tempo resta e recomeçar, em qualquer tela.
- A instalação normal não recebe nada deste código.

## Fora do escopo
- Visita guiada, vídeo e estatísticas.
- Impedir que duas abas, ao mesmo tempo, criem duas visitas. O limite de 5 por hora segura o excesso.

## O que faria disto um fracasso
- O visitante clicar e não saber se algo acontece.
- Dados ou rascunhos de uma visita aparecerem em outra.
- A capa aparecer em uma instalação normal, ou a tela de login comum ser publicada no lugar dela.

## Abordagens
- **Compilação própria (escolhida):** `VITE_DEMONSTRACAO` liga a capa e gera `web/dist-demonstracao`. Um ensaio confirmou
  que a compilação normal sai sem textos nem estilos da capa. Custa compilar duas vezes.
- Perguntar à API ao abrir: uma compilação só, mas um pedido a mais em toda instalação, e o código da capa em todas.

## Capa, em `/entrar`
- Título, uma frase, os três perfis com o que cada um faz, e o rodapé: "Tudo é fictício, só você vê, e some em 24 h.
  Não coloque dados reais", a senha dos perfis, "Entrar com e-mail e senha" e "Código no GitHub".
- Aparece na hora. Enquanto a pessoa lê, consulta `GET /demonstracao`, o que acorda o servidor.
- O primeiro clique trava os três botões até a resposta. O clicado diz "Preparando o seu espaço...", e, depois de
  3 segundos, a capa acrescenta "O primeiro acesso demora um pouco mais".
- "Entrar com e-mail e senha" abre o formulário na própria capa, sem endereço novo.

| Situação | O que a capa diz |
|---|---|
| Visita valendo | "Sua demonstração continua. Some em 23 h" |
| Visita vencida ou encerrada | "Sua demonstração terminou. Escolha um perfil para começar outra" |
| Sem vaga e sem visita | "A demonstração está cheia", com a hora da próxima vaga |
| Situação não carregou | "A demonstração pode estar fora do ar", com o link do código |

Em todas, os botões continuam ativos: a situação pode ter mudado, e quem decide é o servidor.

## Visita nova começa limpa
Ana tem o mesmo número em todas as visitas, e a tela guarda dados e rascunhos por esse número. Ao entrar sem uma visita
valendo, ou ao recomeçar, tudo o que a tela guardou é apagado antes.

## Faixa, em todas as telas
Como no design da demonstração: "Ver como", com os três perfis, o tempo que resta e "Recomeçar", com confirmação no botão.

## Entregas
1. Compilação própria, capa e publicação dela no lugar do login comum.
2. Faixa, pausa da consulta após 5 minutos sem ação e cerca de 14 chamados fictícios.

Produção só deve ser aprovada depois das duas.

## A cargo de quem implementa
Nomes de arquivos, ajuste fino de aparência e textos menores.
