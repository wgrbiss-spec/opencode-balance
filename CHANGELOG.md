# CHANGELOG

## 2026-12-15

- **Decisão/alteração:** criado o plugin `opencode-balance` v0.1.0 na pasta do projeto `opencode-balance/`: servidor com a tool `opencode_balance.resumo_saldo` (estatísticas oficiais via `experimental.session.stats` quando acessível; agregação local de sessões como reserva) e pílula GUI no composer com o gasto dos últimos dias (opção `days`, padrão 30). Registro nos configs global e do workspace.
- **Motivo:** pedido do usuário para ver a quantidade de gastos/saldo do OpenCode, com publicação futura no GitHub.
- **Arquivos afetados:** `opencode-balance/package.json`, `opencode-balance/index.js`, `opencode-balance/lib/stats.js`, `opencode-balance/src/gui.ts`, `opencode-balance/vite.config.ts`, `opencode-balance/dist/gui-experimental.cjs` (build), `opencode-balance/README.md`, `opencode-balance/CHANGELOG.md` (este arquivo), `~/.config/opencode/opencode.jsonc` (entrada do plugin via symlink sem espaços), `opencode.jsonc` do workspace (registro `./opencode-balance`).

## 2026-12-15 (saldo em R$)

- **Decisão/alteração:** conversão USD→BRL com cotação pública consultada na hora (AwesomeAPI primária, er-api.com de reserva, cache de 1 h em `lib/exchange.js`); resumo passa a mostrar gasto em reais, câmbio usado e restante sobre o limite `budgetBrl` (opção do plugin ou campo da tool); pílula do composer mostra o restante quando há limite, atualizando a cada 60 s. Referência: padrão do `dsh-saldo-deepseek-harness` (chip de 60 s e er-api com cache), sem o endpoint de conta DeepSeek, que depende do cofre de credenciais do DSH e não existe no OpenCode.
- **Motivo:** pedido do usuário para ver quanto resta para gastar, convertido para reais, em vez de apenas o total em dólares.
- **Arquivos afetados:** `lib/exchange.js` (criado), `lib/stats.js` (`formatBRL` e linhas de câmbio/limite/restante no resumo), `index.js` (campo `budgetBrl` e busca da cotação), `src/gui.ts` (pílula em R$ com restante), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`.

## 2026-12-15 (limites Go)

- **Decisão/alteração:** leitura dos limites reais da conta via API oficial `experimental.usage.limits` (`lib/limits.js`): medidores Go (rolante/semanal/mensal, % usado e horário de reset) e budgets monetários (`limit`/`spent` em USD) quando existirem. A tool anexa a seção de limites ao resumo (no servidor, de forma defensiva — a rota não é exposta no contexto do servidor e a pílula é quem lê a conta direto); a pílula passa a mostrar, por prioridade, restante de budget em R$, `Falta N%` da janela Go mais cheia, ou o gasto convertido/limite manual, sempre atualizando a cada 60 s. Conferido na conta do usuário pela CLI: workspace com Go em 0% nas três janelas e nenhum budget monetário cadastrado (restante, portanto, 100% nas janelas).
- **Motivo:** pedido do usuário para descobrir quanto tem e quanto falta para acabar, sem definir um limite arbitrário, com referência ao plugin `dsh-saldo-deepseek-harness` no GitHub dele.
- **Arquivos afetados:** `lib/limits.js` (criado), `index.js` (busca defensiva de limites e seção no resumo), `src/gui.ts` (prioridade budget → medidores Go → gasto convertido), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`.

## 2026-12-15 (posição do chip)

- **Decisão/alteração:** o indicador saiu da pílula acima do composer para um chip DOM fixo no canto inferior esquerdo da janela (área vazia da barra lateral indicada pelo usuário), por não existir slot oficial da API GUI nesse canto. Sem MutationObserver: o chip é reafirmado a cada refresh de 60 s e as escritas no DOM só ocorrem quando o texto/cor mudam (anti-loop preservado).
- **Motivo:** pedido do usuário para colocar o indicador no canto inferior esquerdo, junto à barra lateral.
- **Arquivos afetados:** `src/gui.ts` (chip fixo substitui a pílula), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`.

## 2026-12-15 (modelos grátis ∞)

- **Decisão/alteração:** chip e resumo passam a mostrar também os modelos grátis (∞) do OpenCode Go, relidos do catálogo local a cada abertura da janela/chamada (provedor `opencode-go` com custo zero em todos os tiers, deduplicado por id), em vez de raspar a página do Go. Segunda linha do chip fixo lista os nomes; a janela rolante do Go é de 5 horas (conferido na página oficial do Go: limites compartilhados de 5 h/semanal/mensal). Verificado no catálogo real: 4 modelos grátis do Go (Beam Contributor, Iceman Contributor Free, Muse Ember 1.1 Free, SubQ Savant 1.4 Free), os mesmos marcados ∞ na página.
- **Motivo:** pedido do usuário para acompanhar, junto do saldo na mesma janelinha, quais modelos estão grátis — atualizados a cada abertura do OpenCode — ao lado do percentual da janela rolante.
- **Arquivos afetados:** `lib/freeModels.js` (criado), `index.js` (seção de modelos grátis no resumo), `src/gui.ts` (segunda linha do chip relida na abertura), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`.

## 2026-12-15 (lista vertical do chip)

- **Decisão/alteração:** os modelos grátis (∞) deixaram de ficar em linha única (que estourava a barra lateral e invadia a conversa) e passaram a uma lista vertical no chip — um nome por linha, com largura máxima de 300 px.
- **Motivo:** pedido do usuário após conferir o chip na janela: nomes um embaixo do outro, sem passar para dentro da conversa.
- **Arquivos afetados:** `src/gui.ts` (lista vertical e `max-width`), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`.

## 2026-12-15 (zip pré-publicação)

- **Decisão/alteração:** gerado `opencode_balance_v1.zip` na raiz do workspace a partir da pasta atualizada `opencode-balance/` (sem `node_modules` nem `.git`), antes da publicação no GitHub — publicação pendente do token que o usuário vai gerar.
- **Motivo:** pedido do usuário para guardar uma cópia em zip antes de publicar.
- **Arquivos afetados:** `opencode_balance_v1.zip` (criado, fora do repositório), este `CHANGELOG.md` (esta entrada). Nenhum arquivo de código alterado nesta etapa.

## 2026-12-15 (publicação no GitHub)

- **Decisão/alteração:** publicado o plugin no GitHub em `wgrbiss-spec/opencode-balance` (branch `main`, primeiro commit com todo o projeto, incluindo este CHANGELOG e o bundle `dist/` compilado).
- **Motivo:** pedido do usuário para disponibilizar o plugin no GitHub dele, após o zip de backup.
- **Arquivos afetados:** repositório remoto `wgrbiss-spec/opencode-balance` (criado via API se não existia), metadados git locais em `opencode-balance/.git` (criados), este `CHANGELOG.md` (esta entrada, incluída no push).
