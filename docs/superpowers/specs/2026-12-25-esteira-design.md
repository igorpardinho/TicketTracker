# Esteira de CI/CD: design

**Situação:** proposto em 2026-12-25, a pedido. Nada é publicado enquanto os segredos não forem cadastrados.

## Objetivo
Toda mudança passa por testes, vai para um ambiente de dev na internet, é conferida ali e só então chega à produção,
com a sua aprovação. Custo zero.

## O caminho de uma mudança

```
PR aberto ──► testes (unidade, tipos, telas) ──► seu merge
                                                   │
main ──► testes de novo ──► publica em DEV ──► confere DEV pela internet
                                                   │ passou
                                          espera a sua aprovação
                                                   │ aprovado
         publica em PRODUÇÃO, em endereço reservado ──► confere ──► libera para o público
```

Qualquer etapa que falha interrompe as seguintes, e o que está no ar continua no ar.

## Regras
1. **Só a `main` publica.** PR roda testes, mas não recebe segredos nem publica: o repositório é público.
2. **Dev e produção são projetos separados**, na Vercel e no Neon. Um erro em dev não alcança os dados de produção.
3. **Produção vai exatamente do mesmo commit** que passou em dev.
4. **O que se libera é o que se conferiu:** a versão de produção sobe em um endereço reservado, é testada e depois
   liberada, sem compilar de novo.
5. **Uma publicação por vez.** A mais nova espera a que está em andamento.
6. **Voltar atrás:** `vercel rollback`. No plano gratuito, só para a versão imediatamente anterior.
7. **O banco acompanha as duas versões.** A migration roda antes de liberar, então ela precisa funcionar também com a
   versão que ainda está no ar. Apagar ou renomear coluna pede duas publicações.

## O que a conferência faz
Um script (`scripts/conferir-publicacao.ts`) usa o endereço publicado como uma pessoa usaria:
- `/health` responde 200 e a página abre, com a política de segurança;
- entra como solicitante, abre um chamado, troca para atendente e muda a situação dele;
- a limpeza sem segredo responde 404, e `/openapi` também;
- nenhum arquivo-fonte abre pela internet.

## Peças
| Peça | Papel |
|---|---|
| `.github/workflows/ci.yml` | Testes e ensaio da publicação, em cada PR e antes de cada entrega |
| `.github/workflows/entrega.yml` | A ordem: testes, dev, aprovação, produção |
| `.github/workflows/publicar.yml` | Os passos de uma publicação, iguais nos dois ambientes |
| `src/vercel.ts` | Ponto de entrada na Vercel |
| `scripts/preparar-publicacao.ts` | Migrations do controle e banco-modelo da versão |
| `scripts/empacotar.ts` | Monta a pasta que vai para a Vercel, só com o compilado |
| `scripts/conferir-publicacao.ts` | A conferência acima |

## Segredos
Ficam nos ambientes `dev` e `producao` do GitHub e nos projetos da Vercel, nunca no repositório. A chave da Vercel vale só para o projeto do ambiente.

## Alternativas
- **Integração automática da Vercel com o GitHub:** mais simples, mas publica sem esperar os nossos testes, e a Vercel recusou o TypeScript do projeto no protótipo.
- **Um projeto só, com dev em "preview":** menos coisas para configurar, mas promover um preview compila de novo, e o testado deixa de ser o publicado.
- **Escolhida:** GitHub Actions no comando, dois projetos.

## Limites
- Dev fica visível na internet, com dados fictícios, como produção.
- A capa da demonstração ainda não existe (entrega 3). Até lá, dev responde pela API, e **produção não deve ser aprovada**.
- Uso pessoal ou não comercial, pelo plano gratuito da Vercel.
