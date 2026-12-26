# Publicação

Como a demonstração vai para a internet, e o que configurar uma vez.

## O caminho
1. **PR:** testes e um ensaio da publicação, sem publicar.
2. **Merge na `main`:** os testes rodam de novo, e a mudança vai para **dev**. Lá ela sobe em um endereço reservado, é
   conferida pela internet (entrar, abrir chamado, trocar de perfil, recomeçar) e só então é liberada.
3. **Aprovação:** o GitHub avisa. Em **Actions → a execução → Review deployments**, aprove ou recuse.
4. **Produção:** o mesmo commit passa pelos mesmos passos.

Se algo falha, a esteira para, e o que está no ar continua no ar.

**Voltar atrás:** `vercel rollback`, na pasta ligada ao projeto. No plano gratuito, só para a versão imediatamente anterior.

## Configurar uma vez
Faça para `dev` e para `producao`. São projetos e bancos separados, e nenhum valor se repete entre eles.

### 1. Na Vercel
1. Crie o projeto (`tickettracker-dev` e `tickettracker`), **sem** ligar ao repositório: quem publica é a esteira.
2. Em **Storage**, crie um banco Neon gratuito em São Paulo e ligue-o ao projeto, no ambiente Production.
3. Em **Settings → Environment Variables**, no ambiente Production, crie dois segredos com `openssl rand -hex 32`:
   `DEMONSTRACAO_SEGREDO` e `CRON_SECRET`.
4. Em **Settings → Deployment Protection**, mantenha a proteção padrão e crie um **Protection Bypass for Automation**.
5. Em **Account Settings → Tokens**, crie uma chave que alcance só este projeto, com validade.

### 2. No GitHub
Em **Settings → Environments**, crie `dev` e `producao`:
- nos dois, em **Deployment branches**, permita só a `main`;
- em `producao`, marque **Required reviewers** e inclua você. **Sem isso, produção publica sem perguntar.**

Em cada ambiente:

| Tipo | Nome | Valor |
|---|---|---|
| Segredo | `VERCEL_TOKEN` | A chave do passo 5 |
| Segredo | `VERCEL_AUTOMATION_BYPASS_SECRET` | O do passo 4 |
| Segredo | `DATABASE_URL` | A conexão **direta** do Neon (`DATABASE_URL_UNPOOLED`) |
| Variável | `VERCEL_ORG_ID` | O identificador do time |
| Variável | `VERCEL_PROJECT_ID` | O identificador do projeto |
| Variável | `ENDERECO` | O endereço público, como `https://tickettracker-dev.vercel.app` |

### 3. Ligar
Em **Settings → Secrets and variables → Actions → Variables**, crie `ENTREGA`, no repositório:
- `dev`: publica só em dev;
- `producao`: vai até produção, com a sua aprovação.

Sem ela, a `main` só roda os testes. Comece por `dev`.

## Ensaiar neste computador
Precisa do comando `vercel` e de um banco vazio.

```sh
bun run build:demonstracao && bun scripts/empacotar.ts
DATABASE_URL=<banco vazio> bun scripts/preparar-publicacao.ts ensaio
DATABASE_URL=<o mesmo> DEMONSTRACAO_SEGREDO=<32 caracteres> CRON_SECRET=<32 caracteres> bun scripts/servir-publicacao.ts
bun scripts/conferir-publicacao.ts http://localhost:3000
```
