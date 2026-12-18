## 2026-12-18 (instalação e teste da v0.7.0 no Linux + guarda do RPC)

- **Decisão/alteração:** v0.7.0 (criada no Windows) instalada e testada neste notebook Linux: pasta normalizada (nomes com `\` do zip Windows viraram subpastas reais), `rpc.js` incluído no campo `files` do `package.json` (o `index.js` importa `./rpc.js`, que faltava na lista) e registro do RPC no servidor envolvido em guarda defensiva — sem `ctx.rpc` no host, o `setup` inteiro falhava e a tool sumia; agora só o fallback RPC da GUI fica indisponível. GUI reconstruída no Linux (`npm run build:gui`) com bundle byte a byte idêntico ao do Windows; sintaxe de todos os JS conferida; `lib/goUsage.js` testado com payload realista (ISO 8601, status rate-limited, payload vazio).
- **Motivo:** pedido do usuário — instalar a 0.7.0 aqui, conferir que funciona no Linux e publicar no GitHub (`wgrbiss-spec/opencode-balance`, até então na v0.6.0).
- **Verificação:** tool `opencode_balance.resumo_saldo` executada ao vivo nesta máquina: limites da conta retornados (janela 5 h/semanal/mensal), câmbio AwesomeAPI e modelos grátis com cores. A rota nova (credencial → API pública do Go) não foi a fonte aqui porque a API local já respondeu os limites; foi exercitada em simulação de `setup` com `ctx` falso (com e sem `rpc`).
- **Arquivos afetados:** `package.json` (`files`), `index.js` (guarda do registro RPC), este `CHANGELOG.md`.

# CHANGELOG

## 2026-12-18 (v0.7.0 — uso do Go sem depender do Console assinado)

- **Decisão/alteração:** quando `experimental.usage.limits` devolve `null` (location não assinada no Console) ou falha, o plugin passa a consultar o uso do Go direto na API pública do provedor (`GET https://opencode.ai/zen/go/v1/usage`) com a credencial local do integration `opencode` (a mesma da CLI), sem `x-opencode-org-id` — conferido nesta máquina: a API responde 200 só com a chave e devolve `rolling/weekly/monthly` (percent, status, resetsAt). No servidor a credencial vem de `ctx.integration.connection.active('opencode')` + `resolve` (domínio disponível no plugin V2); a GUI não tem esse acesso, então o servidor expõe o contrato RPC `balance-go.usage` e a GUI consome quando a rota oficial não traz medidores. A rota oficial continua tendo prioridade.
- **Motivo:** relato do usuário de que o chip seguia no fallback `Gasto 30d: R$ 0,00` mesmo na versão atual, porque a rota do Console só responde em workspace assinado na conta Go.
- **Arquivos afetados:** `lib/goUsage.js` (criado), `rpc.js` (criado), `index.js` (fallback por credencial + registro do RPC), `src/gui.ts` (espelho do contrato e fallback RPC), `dist/gui-experimental.cjs` (build), `package.json` (0.7.0), `README.md`, este `CHANGELOG.md`.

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

## 2026-12-15 (instalação via GitHub)

- **Decisão/alteração:** reinstalado o plugin a partir do GitHub: clone de `wgrbiss-spec/opencode-balance` (commit `d4b1159`) para a pasta do projeto `opencode-balance/`, `npm install --omit=dev`, symlink sem espaços em `~/.local/share/opencode/plugins/opencode-balance` e registros no config global e no `opencode.jsonc` do workspace. Nenhuma alteração de código; esta entrada fica apenas local (não commitada).
- **Motivo:** pedido do usuário para instalar o plugin via GitHub após a desinstalação local.
- **Arquivos afetados:** `opencode-balance/` (clone criado), `~/.config/opencode/opencode.jsonc` (entrada do plugin restaurada), `opencode.jsonc` do workspace (registro `./opencode-balance`), symlink de registro (criado), este `CHANGELOG.md` (esta entrada, somente local).

## 2026-12-15 (instalação fora do workspace)

- **Decisão/alteração:** instalação movida da pasta do projeto no workspace para a pasta do OpenCode (`~/.config/opencode/plugins/opencode-balance`), como cópia real sem symlink: o workspace é temporário e será apagado pelo usuário, sem afetar o plugin instalado. Config global reapontado para o novo caminho, com valores/opções preservados.
- **Motivo:** pedido do usuário para os plugins ficarem instalados junto do OpenCode, e não no workspace.
- **Arquivos afetados:** `~/.config/opencode/plugins/opencode-balance/` (cópia instalada a partir da pasta do projeto, com dependências), `~/.config/opencode/opencode.jsonc` (caminho do pacote atualizado), este `CHANGELOG.md` (esta entrada, somente na cópia instalada).

## 2026-12-15 (modelos grátis em vermelho/verde conforme treinamento)

- **Decisão/alteração:** o chip do canto inferior esquerdo passou a colorir cada modelo grátis (∞) conforme uso dos dados para treinamento: vermelho (`#dc2626`) quando `go.training === true`, verde (`#16a34a`) quando `false`, neutro quando a API não informa; o `title` de cada linha explica o estado. A classificação vem da API oficial do Go (`https://opencode.ai/inference/go/v1/models`, campo `go.training`), consultada em paralelo ao catálogo local a cada abertura da janela (sem hardcode; CORS liberado). Adicionados `trainingByModelId` e `fetchGoTrainingFlags` em `lib/freeModels.js`; `fetchFreeModels` da GUI combina a lista local de grátis com o mapa de treinamento por id. Conferido na API real: Beam Contributor e Iceman Contributor Free = `true` (vermelho); Muse Ember 1.1 Free e SubQ Savant 1.4 Free = `false` (verde). Mudanças locais ainda não commitadas/publicadas no GitHub.
- **Motivo:** pedido do usuário para ver no chip, atualizado a cada abertura como o saldo, quais modelos grátis usam seus dados para treinamento (vermelho) e quais não usam (verde), conforme a página de privacidade do Go.
- **Arquivos afetados:** `lib/freeModels.js` (`GO_MODELS_URL`, `trainingByModelId`, `fetchGoTrainingFlags`), `src/gui.ts` (`fetchFreeModels` busca o mapa de treinamento; `paintChip` cria uma linha por modelo grátis com cor e `title`), `dist/gui-experimental.cjs` (build, também sincronizado para a cópia instalada em `~/.config/opencode/plugins/opencode-balance`), `package-lock.json` (dependências restauradas no projeto para o build), `README.md`, este `CHANGELOG.md` (esta entrada, somente local).

## 2026-12-15 (versão 0.2.0)

- **Decisão/alteração:** versão do `package.json` elevada de 0.1.0 para 0.2.0 (modelos grátis ∞ no chip com cor por uso de dados para treinamento via `go.training` da API oficial do Go), pasta do projeto renomeada para `opencode-balance-v0.2.0`, commit local e zip de backup `opencode_balance_v0.2.0.zip` gerado na raiz do workspace. Publicação no GitHub pendente.
- **Motivo:** pedido do usuário para versionar a pasta do balanço e gerar o zip após a melhoria de privacidade/treinamento no chip.
- **Arquivos afetados:** `package.json` (versão 0.2.0), `CHANGELOG.md` (esta entrada), `lib/freeModels.js`, `src/gui.ts`, `dist/gui-experimental.cjs`, `package-lock.json`, `README.md` (alterações locais acumuladas, commitadas nesta versão), pasta do projeto renomeada para `opencode-balance-v0.2.0/`, `opencode_balance_v0.2.0.zip` (criado, fora do repositório).

## 2026-12-15 (publicação v0.2.0 no GitHub)

- **Decisão/alteração:** publicado no repositório remoto `wgrbiss-spec/opencode-balance` (branch `main`) o commit da v0.2.0 (modelos grátis ∞ no chip em vermelho/verde conforme uso de dados para treinamento, via `go.training` da API oficial do Go), mais esta entrada de CHANGELOG; o remoto estava em `d4b1159` (v0.1.0).
- **Motivo:** pedido do usuário para comitar/publicar a versão 0.2.0 do balanço no GitHub.
- **Arquivos afetados:** repositório remoto `wgrbiss-spec/opencode-balance` (branch `main` avançada para a v0.2.0), este `CHANGELOG.md` (esta entrada, incluída no push). Nenhum arquivo de código alterado nesta etapa.

## 2026-12-15 (caixinha de dica ao passar o mouse nos modelos grátis)

- **Decisão/alteração:** adicionada ao chip uma caixinha de dica (tooltip customizada, `[data-balance-tip="1"]`, fixa ao lado da linha) exibida ao passar o mouse (e ao focar) sobre cada modelo grátis: vermelho → “Este modelo usa os seus dados para treinamento”; verde → “Este modelo não utiliza os dados para treinamento”; neutro → “Uso de dados para treinamento não informado pela API”. As linhas receberam `pointer-events:auto` (o chip tem `pointer-events:none`, motivo pelo qual o `title` nativo não aparecia), `data-tip`/`aria-label` e eventos mouseenter/mouseleave/focus/blur; a dica é escondida ao refazer a lista e removida no cleanup. Mudanças locais sobre a v0.2.0, ainda não commitadas/publicadas.
- **Motivo:** pedido do usuário para mostrar, ao passar o mouse sobre os itens vermelhos/verdes, uma caixinha de texto ao lado explicando se o modelo usa ou não os dados para treinamento.
- **Arquivos afetados:** `src/gui.ts` (`ensureTip`, `hideTip`, `showTip`, linhas com eventos e remoção da dica no cleanup), `dist/gui-experimental.cjs` (build, também sincronizado para a cópia instalada em `~/.config/opencode/plugins/opencode-balance`), `README.md`, este `CHANGELOG.md` (esta entrada, somente local).

## 2026-12-15 (três limites no chip: Janela de 5 horas, Semanal e Mensal)

- **Decisão/alteração:** o chip passou a mostrar os três medidores Go em linhas separadas com o percentual usado, como no site do OpenCode Go: `Janela de 5 horas: N% usado`, `Semanal: N% usado`, `Mensal: N% usado` (quando houver budget monetário, a linha `Saldo: R$ X` vem primeiro). Rótulo `rolling` renomeado de “Janela rolante” para “Janela de 5 horas” em `lib/limits.js` (vale também para o resumo da tool). O tom do chip considera o maior percentual entre os medidores (limite atingido ou ≥90% = vermelho; ≥70% = amarelo). O `[data-main]` do chip recebeu `white-space: pre-line` para exibir as linhas. Mudanças locais sobre a v0.2.0, ainda não commitadas/publicadas.
- **Motivo:** pedido do usuário para deixar igual ao site do OpenCode Go, mostrando Janela de 5 horas, Semanal e Mensal, cada um com seu percentual, em vez de só a janela mais cheia como “Janela rolante”.
- **Arquivos afetados:** `lib/limits.js` (rótulo `rolling`), `src/gui.ts` (montagem das linhas dos três medidores + budget no chip), `dist/gui-experimental.cjs` (build, também sincronizado para a cópia instalada em `~/.config/opencode/plugins/opencode-balance`), `README.md`, este `CHANGELOG.md` (esta entrada, somente local).

## 2026-12-15 (chip sem ícone e alinhado à esquerda)

- **Decisão/alteração:** removido o ícone de carteira do topo do chip e o bloco principal virou texto direto (`[data-main]` como `display:block`, `text-align:left`), com as linhas dos medidores (`Janela de 5 horas`, `Semanal`, `Mensal`) e dos modelos grátis começando na mesma margem esquerda do chip. O ícone continua declarado em `icons` do plugin, mas não é mais desenhado no chip. Mudanças locais sobre a v0.2.0, ainda não commitadas/publicadas.
- **Motivo:** pedido do usuário após ver o chip na janela — estava desorganizado com o ícone ao lado do texto de várias linhas; queria retirar o ícone e alinhar os valores à esquerda, no mesmo alinhamento dos modelos.
- **Arquivos afetados:** `src/gui.ts` (`ensureChip`: remoção do `BALANCE_ICON` do HTML e alinhamento à esquerda), `dist/gui-experimental.cjs` (build, também sincronizado para a cópia instalada em `~/.config/opencode/plugins/opencode-balance`), este `CHANGELOG.md` (esta entrada, somente local).

## 2026-12-15 (versão 0.3.0)

- **Decisão/alteração:** versão do `package.json` elevada de 0.2.0 para 0.3.0 reunindo as melhorias desta rodada: tooltip ao passar o mouse nos modelos grátis (vermelho = usa dados para treinamento; verde = não usa; neutro = não informado), três limites no chip em linhas separadas como no site do OpenCode Go (`Janela de 5 horas`, `Semanal`, `Mensal`, cada um com `% usado`, e rótulo `rolling` renomeado para “Janela de 5 horas”), e remoção do ícone de carteira do chip com alinhamento à esquerda igual ao das linhas dos modelos. Pasta do projeto renomeada para `opencode-balance-v0.3.0`, commit local e zip de backup `opencode_balance_v0.3.0.zip` gerado na raiz do workspace.
- **Motivo:** pedido do usuário para versionar a pasta do balanço, gerar zip de backup e publicar a nova versão no GitHub.
- **Arquivos afetados:** `package.json` (versão 0.3.0), `CHANGELOG.md` (esta entrada), `src/gui.ts`, `lib/limits.js`, `dist/gui-experimental.cjs`, `README.md` (alterações locais desta rodada, commitadas nesta versão), pasta do projeto renomeada para `opencode-balance-v0.3.0/`, `opencode_balance_v0.3.0.zip` (criado, fora do repositório).

## 2026-12-15 (publicação v0.3.0 no GitHub)

- **Decisão/alteração:** publicado no repositório remoto `wgrbiss-spec/opencode-balance` (branch `main`) o commit da v0.3.0 (tooltip nos modelos grátis, três limites no chip — Janela de 5 horas/Semanal/Mensal — e chip sem ícone alinhado à esquerda), mais esta entrada de CHANGELOG; o remoto estava em `7b4239c` (v0.2.0).
- **Motivo:** pedido do usuário para versionar, gerar zip e comitar/publicar direto no GitHub.
- **Arquivos afetados:** repositório remoto `wgrbiss-spec/opencode-balance` (branch `main` avançada para a v0.3.0), este `CHANGELOG.md` (esta entrada, incluída no push). Nenhum arquivo de código alterado nesta etapa.

## 2026-12-15 (tooltip nativo do chip sobre os modelos)

- **Decisão/alteração:** removido o `title` nativo do chip (`Custo registrado pelo OpenCode nos últimos N dias (tokens na tool opencode_balance.resumo_saldo)`) em `ensureChip` e limpeza defensiva (`removeAttribute('title')`) no chip já existente no DOM ao reaproveitá-lo. Causa: o chip tem `pointer-events:none`, então o `title` nunca aparecia — até as linhas dos modelos grátis ganharem `pointer-events:auto` para a dica customizada; aí o navegador passou a mostrar também o `title` do ancestral chip, sobreposto à caixinha de treinamento. A dica customizada dos modelos (vermelho/verde/neutro) fica intacta. Build refeito (`npm run build:gui`, após `npm install --include=dev`) e bundle sincronizado para a cópia instalada. Mudanças locais sobre a v0.3.0, ainda não commitadas/publicadas.
- **Motivo:** pedido do usuário após ver, ao passar o mouse sobre um modelo, duas dicas sobrepostas: a de treinamento (correta) e a faixa “Custo registrado pelo OpenCode nos últimos 30 dias (tokens na tool opencode_balance.resumo_saldo)” (não era para aparecer).
- **Arquivos afetados:** `src/gui.ts` (`ensureChip`: remoção do `chip.title` + limpeza no reaproveitamento), `dist/gui-experimental.cjs` (build, também sincronizado para a cópia instalada em `~/.config/opencode/plugins/opencode-balance`, incluindo o `src/gui.ts` dela), `package-lock.json` (restaurado pelo `npm install --include=dev`), este `CHANGELOG.md` (esta entrada, somente local).

## 2026-12-15 (versão 0.3.1)

- **Decisão/alteração:** versão do `package.json`/`package-lock.json` elevada de 0.3.0 para 0.3.1 (somente a correção do tooltip nativo do chip sobre os modelos), pasta do projeto renomeada para `opencode-balance-v0.3.1` e zip de backup `opencode_balance_v0.3.1.zip` gerado na raiz do workspace (sem `node_modules`). A cópia instalada em `~/.config/opencode/plugins/opencode-balance` também teve a versão elevada para 0.3.1. Correção testada pelo usuário no app antes da publicação.
- **Motivo:** pedido do usuário para versionar a correção como 0.3.1, gerar o zip de backup na pasta e publicar no GitHub.
- **Arquivos afetados:** `package.json` (versão 0.3.1), `package-lock.json` (versão da raiz 0.3.1), pasta do projeto renomeada para `opencode-balance-v0.3.1/`, `opencode_balance_v0.3.1.zip` (criado na raiz do workspace, fora do repositório), cópia instalada `~/.config/opencode/plugins/opencode-balance/package.json` e `package-lock.json` (versão 0.3.1), este `CHANGELOG.md` (esta entrada).

## 2026-12-15 (publicação v0.3.1 no GitHub)

- **Decisão/alteração:** publicado no repositório remoto `wgrbiss-spec/opencode-balance` (branch `main`) o commit `54ea561` da v0.3.1 (remoção do `title` nativo do chip, que aparecia sobreposto à dica de treinamento dos modelos grátis), mais esta entrada de CHANGELOG; o remoto estava em `6491668` (publicação da v0.3.0).
- **Motivo:** pedido do usuário, após testar a correção no app, para versionar como 0.3.1, gerar o zip de backup e publicar no GitHub.
- **Arquivos afetados:** repositório remoto `wgrbiss-spec/opencode-balance` (branch `main` avançada para a v0.3.1), este `CHANGELOG.md` (esta entrada, incluída no push). Nenhum arquivo de código alterado nesta etapa.

## 2026-12-15 (desinstalação e reinstalação via GitHub v0.3.1)

- **Decisão/alteração:** desinstalado o `opencode-balance` do OpenCode (entrada removida do config global e pasta instalada `~/.config/opencode/plugins/opencode-balance` removida, preservando `voz-pt` e `opencode-tray`); em seguida, reinstalado do GitHub: clone de `wgrbiss-spec/opencode-balance` (commit `23d754f`, versão 0.3.1) para `opencode-balance-v0.3.1/` no workspace, `npm install --omit=dev`, cópia instalada em `~/.config/opencode/plugins/opencode-balance` (sem `.git`) e registro no config global restaurado com `days: 30`. Nenhuma alteração de código; esta entrada fica apenas local (não commitada).
- **Motivo:** pedido do usuário para desinstalar e reinstalar o plugin do balanço pelo GitHub e conferir se a v0.3.1 publicada ficou tudo certo.
- **Arquivos afetados:** `~/.config/opencode/opencode.jsonc` (entrada do `opencode-balance` removida e restaurada), `~/.config/opencode/plugins/opencode-balance/` (removida e recriada a partir do clone), `opencode-balance-v0.3.1/` (clone criado), este `CHANGELOG.md` (esta entrada, somente local).

## 2026-12-17 (cores verde/vermelho dos modelos grátis voltaram)

- **Decisão/alteração:** corrigida a perda das cores por treinamento no chip. Causa: `fetchFreeModels` da GUI rodava só na abertura da janela; se aquela única chamada à API do Go falhasse (timeout/rede), `training` ficava `undefined` para sempre e todos os modelos ficavam neutros até reiniciar o app — o refresh de 60 s só atualizava o saldo/limites. Agora o intervalo de 60 s também refaz `fetchFreeModels`, a última classificação conhecida é preservada quando uma busca falha, e o casamento modelo↔treinamento também aceita o `canonical_id` do catálogo do Go (`trainingByModelId` indexa id e canonical_id; `filterFreeGoModels` guarda `canonicalId`; novo `withTrainingFlags` em `lib/freeModels.js`, usado pela GUI e pela tool). O resumo da tool também passa a marcar cada modelo grátis com 🔴/🟢 + texto. Conferido na API real em 2026-12-17: Beam Contributor e Iceman Contributor Free = `training: true` (vermelho), SubQ Savant 1.4 Free = `false` (verde); endpoint e CORS (`access-control-allow-origin: *`) seguem OK, ou seja, não houve mudança no payload. Build da GUI refeito (`npm run build:gui`, após `npm install --include=dev` para repor a dependência opcional do rollup que faltava); tool `resumo_saldo` testada ao vivo nesta sessão já com os marcadores. A conferência visual no chip depende de a janela recarregar o plugin (watcher ativo; senão, reabrir a janela/reiniciar o app).
- **Motivo:** pedido do usuário — o plugin de balance parou de mostrar os modelos em verde/vermelho (verde = não usa dados para treinamento).
- **Arquivos afetados:** `lib/freeModels.js` (`canonicalId`, índice por canonical_id, `withTrainingFlags`, marcadores em `formatFreeModelsLines`), `index.js` (tool busca os flags e anexa ao resumo), `src/gui.ts` (refresh de 60 s inclui `fetchFreeModels`; preserva a última classificação), `dist/gui-experimental.cjs` (build), `package-lock.json`/`node_modules` (devDependencies restauradas para o build), `README.md`, este `CHANGELOG.md` (esta entrada, somente local). Mudanças locais ainda não commitadas/publicadas no GitHub.

## 2026-12-17 (retentativas 5× a cada 10 s + espera contínua)

- **Decisão/alteração:** adicionada retentativa nas buscas da GUI via novo `lib/retry.js` (`retryOperation`, padrões 5 tentativas/10 s): em `fetchFreeModels` (modelos grátis + `go.training`, só conta como sucesso quando as flags vieram) e nos limites da conta em `refresh` (medidores Janela de 5 horas/Semanal/Mensal via `experimental.usage.limits`, preservando os últimos medidores em `lastLimits` se a busca falhar tudo). Se as 5 tentativas falharem, **não desiste**: mantém o último valor exibido e o ciclo de 60 s tenta de novo indefinidamente, além de retomada imediata no evento `online` do `window` (internet voltou). Guardas `refreshRunning`/`freeRunning` impedem ciclos sobrepostos e `disposed` interrompe as esperas no cleanup (listener `online` removido ao desmontar). Helper testado em Node (sucesso na 3ª tentativa, esgotamento após 5 chamadas, interrupção por dispose) e build `npm run build:gui` refeito com sintaxe conferida. Conferência visual no chip após queda/retorno de rede depende do teste do usuário no app.
- **Motivo:** pedido do usuário — até 5 tentativas a cada 10 segundos e, se não conseguir, ficar aguardando a internet voltar; retentativa também nos medidores de 60 s da janela/semanal/mensal.
- **Arquivos afetados:** `lib/retry.js` (novo), `src/gui.ts` (`retryOperation` em `fetchFreeModels` e nos limites, `lastLimits`, guardas, listener `online`, cleanup com `disposed`), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md` (esta entrada, somente local). Mudanças locais ainda não commitadas/publicadas no GitHub.

## 2026-12-17 (bolinha de status online/offline no chip)

- **Decisão/alteração:** adicionada bolinha de status (`[data-status="1"]`, 8 px) no início da linha principal do chip, ao lado do saldo/medidores: **verde** (`#16a34a`) quando as consultas respondem (sucesso em `fetchFreeModels` ou nos limites frescos; evento `online`), **vermelha** (`#dc2626`) quando offline/falhando (evento `offline`, esgotamento das 5 retentativas sem nenhum sucesso conhecido, ou erro no `refresh` sem flags conhecidas). Hover/foco na bolinha mostra a caixinha de dica existente com o estado em texto. Chip de versão anterior sem a bolinha é migrado no lugar em `ensureChip` (cria a linha bolinha+texto). Build refeito (`npm run build:gui`) e sintaxe do bundle conferida; a aparência (bolinha verde) é a mesma cor dos modelos que não usam dados para treinamento, mas com significado distinto (conectividade/consulta), conforme o texto da dica.
- **Motivo:** pedido do usuário — bolinha verde no card para saber se está online consultando e vermelha para offline.
- **Arquivos afetados:** `src/gui.ts` (sinal `isOnline`, `makeStatusDot`, migração no `ensureChip`, pintura da bolinha no `paintChip`, transições em `fetchFreeModels`/`refresh` e listeners `online`/`offline` com cleanup), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md` (esta entrada, somente local). Mudanças locais ainda não commitadas/publicadas no GitHub.

## 2026-12-17 (três bolinhas: janela/semanal/mensal)

- **Decisão/alteração:** a bolinha única de status virou três (`[data-status="rolling"|"weekly"|"monthly"]`), uma por medidor consultado a cada 60 s via `experimental.usage.limits` (os três vêm do mesmo payload), cada uma **no início da linha do seu medidor** no chip (● Janela de 5 horas: …, ● Semanal: …, ● Mensal: …; o bloco principal passou a ser montado linha a linha no `paintChip`, reaproveitando as bolinhas quando o texto não muda). Estado por medidor em `meterOnline`/`setMetersFromLimits`: medidor presente na resposta fresca = verde, ausente ou consulta falhou após as 5 retentativas = vermelho; eventos `online`/`offline` ligam/desligam as três (a busca de modelos grátis deixou de mexer nas bolinhas). Cada bolinha tem dica própria com o nome do medidor. Chip de versão anterior (uma bolinha) é migrado no lugar em `ensureChip`. Build refeito (`npm run build:gui`) e sintaxe conferida; como os medidores vêm na mesma resposta, na prática as três tendem a ficar verdes/vermelhas juntas.
- **Motivo:** pedido do usuário — três bolinhas no card, uma para a janela (como já estava), uma para o semanal e uma para o mensal, indicando a consulta de cada um a cada 60 s.
- **Arquivos afetados:** `src/gui.ts` (`METERS`, `meterOnline`/`setMetersFromLimits`/`setAllMeters`, `makeStatusDot(kind)`, migração/criação das três bolinhas, pintura por medidor, transições no `refresh` e nos eventos online/offline), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md` (esta entrada, somente local). Mudanças locais ainda não commitadas/publicadas no GitHub.

## 2026-12-17 (status (ONLINE)/(offline) no lugar da bolinha)

- **Decisão/alteração:** o marcador por linha deixou de ser uma bolinha colorida e passou a ser o texto **`(ONLINE)` em verde** (`#16a34a`) ou **`(offline)` em vermelho** (`#dc2626`, como pedido), no início da linha de cada medidor; a pintura no `paintChip` agora troca texto (`textContent`) e cor (`color`), mantendo a dica de hover com o nome do medidor e o estado. Lógica de estados (consulta de 60 s por medidor, retentativas, eventos online/offline) inalterada. Build refeito (`npm run build:gui`) e sintaxe conferida.
- **Motivo:** pedido do usuário — trocar a bolinha por (ONLINE) em verde e (offline) em vermelho.
- **Arquivos afetados:** `src/gui.ts` (`makeStatusDot` vira selo de texto, pintura por medidor com texto/cor), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md` (esta entrada, somente local). Mudanças locais ainda não commitadas/publicadas no GitHub.

## 2026-12-17 (versão 0.4.0)

- **Decisão/alteração:** versão do `package.json`/`package-lock.json` elevada de 0.3.1 para **0.4.0** (novas funcionalidades desde a 0.3.1: cores de treinamento restauradas com casamento por canonical_id e marcadores na tool, retentativas 5× a cada 10 s com espera contínua e retomada no evento `online`, e status por linha de medidor com `(ONLINE)` verde/`(offline)` vermelho). Pasta do workspace `opencode-balance/` sincronizada a partir da cópia instalada e commitada localmente com tag `v0.4.0`; publicação no GitHub pendente da autenticação do usuário (3 commits anteriores + este). A cópia instalada em `~/.config/opencode/plugins/opencode-balance` também está em 0.4.0.
- **Motivo:** pedido do usuário — atualizar a pasta do workspace e versioná-la.
- **Arquivos afetados:** `package.json`, `package-lock.json` (versão da raiz), este `CHANGELOG.md` (esta entrada, somente local), cópia do workspace `opencode-balance/` (sincronizada e commitada com tag `v0.4.0`).

## 2026-12-18 (clone no workspace)

- **Decisão/alteração:** clonado `wgrbiss-spec/opencode-balance` (branch `main`, commit `91513be`, versão 0.4.0) do GitHub para `opencode-balance/` no workspace; nenhuma alteração de código. Esta entrada fica apenas local (não commitada).
- **Motivo:** pedido do usuário — baixar o plugin para o workspace.
- **Arquivos afetados:** `opencode-balance/` (clone criado), este `CHANGELOG.md` (esta entrada, somente local).

## 2026-12-18 (chip: linha Reinicia por medidor)

- **Decisão/alteração:** cada medidor do chip (Janela de 5 horas, Semanal, Mensal) passou a ser seguido de uma linha `Reinicia: dd/mm/aaaa hh:mm:ss`, com data e hora do campo `resetsAt` já retornado pela rota oficial `experimental.usage.limits` e já capturado por `normalizeLimits` — nenhuma fonte nova e nenhum dado de conta salvo no repositório (a conferência ao vivo na conta foi efêmera, só em memória). `formatReset` em `lib/limits.js` passou a formatar dia/mês/ano e hora/minuto/segundo em pt-BR (vale também para as linhas da tool). Build da GUI refeito (`npm run build:gui`, após `npm ci`); teste sintético de `normalizeLimits`/`formatReset`/`formatLimitsLines` conferindo as três linhas `Reinicia:` (e o caso sem `resetsAt`).
- **Motivo:** pedido do usuário — mostrar no plugin, abaixo de cada medidor, quando ele reinicia (data e hora), para publicar essa melhoria no GitHub.
- **Arquivos afetados:** `src/gui.ts` (linha `Reinicia:` após cada medidor), `lib/limits.js` (`formatReset` com ano e segundos), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`.

## 2026-12-18 (chip: Reinicia em cima, data embaixo)

- **Decisão/alteração:** ajuste de layout pedido em seguida — a linha única `Reinicia: <data>` virou duas linhas sob cada medidor: `Reinicia:` na linha de cima e a data/hora na linha de baixo, ambas dentro da coluna do medidor no chip (após o status), começando no mesmo alinhamento do rótulo (Janela de 5 horas, Semanal, Mensal). `paintChip` passou a agrupar rótulo + `Reinicia:` + data numa coluna flex; build da GUI refeito e cópia instalada sincronizada (`src/gui.ts`, `dist/gui-experimental.cjs`). Nenhum dado de conta adicionado aos arquivos.
- **Motivo:** pedido do usuário — colocar o `Reinicia:` na linha de cima da data, no mesmo alinhamento dos medidores.
- **Arquivos afetados:** `src/gui.ts` (linhas `Reinicia:`/data separadas e coluna alinhada no `paintChip`), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`, cópia instalada em `~/.config/opencode/plugins/opencode-balance/` (`src/gui.ts`, `dist/gui-experimental.cjs`).

## 2026-12-18 (chip: só data/hora visível, reinício completo no hover)

- **Decisão/alteração:** ajuste de estética/UX pedido em seguida — removido o rótulo `Reinicia:` repetido por medidor; visível fica só a data/hora do reinício (`dd/mm/aaaa, hh:mm`, sem segundos), em fonte menor e esmaecida, na coluna do medidor sob o rótulo. Passar o mouse sobre essa data abre o informativo (mesmo padrão visual do tooltip dos modelos grátis) com o horário exato do reinício com segundos, quanto falta até ele (calculado na hora) e o que acontece nesse horário (`<Medidor> reinicia em <data> (<falta>) — nesse horário o medidor zera e volta a aceitar uso`); sem `resetsAt`, informa que a API não retornou horário. `formatReset` ganhou o parâmetro `withSeconds` (padrão `true`, tool intacta); build refeito e cópia instalada sincronizada. Nenhum dado de conta gravado.
- **Motivo:** pedido do usuário — estética do chip com 9 linhas (rótulo/`Reinicia:`/data ×3) estava pesada; sugestão de UX adotada: esconder o rótulo repetido e o detalhe no hover.
- **Arquivos afetados:** `src/gui.ts` (linha visível só data/hora menor/esmaecida com `data-tip` de reinício completo no hover, `resetTips`/`formatTimeUntil`), `lib/limits.js` (`formatReset(ms, withSeconds)`), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`, cópia instalada em `~/.config/opencode/plugins/opencode-balance/` (`src/gui.ts`, `lib/limits.js`, `dist/gui-experimental.cjs`).

## 2026-12-18 (chip: status centrado no bloco do medidor)

- **Decisão/alteração:** o status `(ONLINE)`/`(offline)` de cada medidor passou de `align-items:flex-start` para `align-items:center` na linha flex do `paintChip`, ficando centrado verticalmente em relação às duas linhas do campo (rótulo + data/hora) a que pertence, em vez de alinhado só ao topo da primeira linha. Build refeito e cópia instalada sincronizada (`src/gui.ts`, `dist/gui-experimental.cjs`); nenhum outro comportamento alterado e nenhum dado de conta gravado.
- **Motivo:** pedido do usuário — o status ficou meio desalinhado em relação às duas linhas do campo após o layout de duas linhas.
- **Arquivos afetados:** `src/gui.ts` (`align-items:center` na linha do medidor), `dist/gui-experimental.cjs` (build), este `CHANGELOG.md`, cópia instalada em `~/.config/opencode/plugins/opencode-balance/` (`src/gui.ts`, `dist/gui-experimental.cjs`).

## 2026-12-18 (chip: informativo de reinício em todo o bloco do medidor)

- **Decisão/alteração:** o informativo completo do reinício deixou de aparecer só no hover sobre a data e passou a aparecer em todo o contexto do medidor — status `(ONLINE)`/`(offline)`, rótulo (Janela de 5 horas/Semanal/Mensal) e data/hora: a linha do medidor no chip ganhou `data-meter` + `pointer-events:auto` + listeners de hover, o rótulo ganhou os mesmos listeners, e o texto do tooltip foi unificado (`<reinício completo> • Status: <status da consulta>`, preservando a dica anterior do status), aplicado a todos os elementos do bloco a cada `paintChip` para acompanhar status/reinício sem exigir rebuild do DOM. Build refeito e cópia instalada sincronizada; nenhum dado de conta gravado.
- **Motivo:** pedido do usuário — mostrar a informação completa de reinício em todo o contexto do medidor, não só ao passar o mouse sobre a data.
- **Arquivos afetados:** `src/gui.ts` (hover no bloco inteiro do medidor com tooltip unificado reinício+status), `dist/gui-experimental.cjs` (build), `README.md`, este `CHANGELOG.md`, cópia instalada em `~/.config/opencode/plugins/opencode-balance/` (`src/gui.ts`, `dist/gui-experimental.cjs`).

## 2026-12-18 (zip de backup e preparação para publicar)

- **Decisão/alteração:** gerado `opencode_balance_reinicia_20261218.zip` na raiz do workspace a partir desta pasta do projeto (sem `node_modules` nem `.git`), contendo o plugin com a melhoria do reinício (data/hora visível, tooltip completo no hover de todo o bloco do medidor), build `dist/` atualizado e este registro — conferido sem dados pessoais (nenhum ID de conta/horário real) antes do zip. Alterações seguem não commitadas na branch `main`, prontas para o usuário commitar/publicar no GitHub; versão do `package.json` mantida em 0.4.0.
- **Motivo:** pedido do usuário — separar um zip no workspace para backup e preparar para publicar no GitHub.
- **Arquivos afetados:** `opencode_balance_reinicia_20261218.zip` (criado na raiz do workspace, fora do repositório), este `CHANGELOG.md` (esta entrada).

## 2026-12-18 (pasta com versão no nome e novo zip)

- **Decisão/alteração:** pasta do projeto renomeada de `opencode-balance/` para `opencode-balance-v0.4.0/` (versão atual do `package.json`, mantida sem bump nesta etapa) e novo `opencode_balance_v0.4.0.zip` gerado na raiz do workspace a partir dela, sem `node_modules` nem `.git`, conferido sem dados pessoais nem credenciais. Alterações seguem não commitadas, prontas para publicar. O zip anterior `opencode_balance_reinicia_20261218.zip` foi mantido no workspace.
- **Motivo:** pedido do usuário — colocar a versão no final da pasta e zipar novamente.
- **Arquivos afetados:** `opencode-balance-v0.4.0/` (renomeação da pasta do projeto), `opencode_balance_v0.4.0.zip` (criado na raiz do workspace, fora do repositório), este `CHANGELOG.md` (esta entrada).

## 2026-12-18 (versão 0.5.0)

- **Decisão/alteração:** correção de versão — a melhoria de reinício publicada sobre a `main` ainda constava como 0.4.0, versão que já existia (tag `v0.4.0` no commit anterior). Versão do `package.json`/`package-lock.json` elevada de 0.4.0 para **0.5.0**, pasta do projeto renomeada para `opencode-balance-v0.5.0/` e novo zip `opencode_balance_v0.5.0.zip` gerado na raiz do workspace (sem `node_modules` nem `.git`); commit e tag `v0.5.0` com push nesta etapa. Nenhum dado pessoal ou credencial nos arquivos.
- **Motivo:** pedido do usuário — a melhoria não é a versão 4, que já existia.
- **Arquivos afetados:** `package.json`, `package-lock.json` (versão 0.5.0), `opencode-balance-v0.5.0/` (renomeação da pasta), `opencode_balance_v0.5.0.zip` (raiz do workspace, fora do repositório), este `CHANGELOG.md` (esta entrada), cópia instalada em `~/.config/opencode/plugins/opencode-balance/` (`package.json`, `package-lock.json`).

## 2026-12-18 (janela via API local no servidor)

- **Decisão/alteração:** sim, a janela (5 h/semanal/mensal) é consultável via API — `GET /api/experimental/usage/limits` responde os medidores (`go.rolling` etc.). O fallback no lado servidor era porque o contexto V2 do servidor não expõe essa rota nem `ctx.client` (sonda em runtime: `ctx.experimental` só tem terminal/generate/artifact/automation/push), ao contrário do cliente completo da GUI. Correção só em `fetchLimits`: mantém as rotas `ctx` defensivas (host futuro) e, sem elas, busca url+password no `service.json` local (mesma descoberta da CLI `opencode api`) e consulta a API HTTP local com Basic `opencode:<password>`, passando `location[directory]` do `ctx`; payload sem `data` ou qualquer falha volta ao fallback anterior. Também removido o descarte precoce por `out?.data == null`, que jogava fora payload já desembrulhado.
- **Motivo:** pedido do usuário — via API (tool) a janela caía no fallback "indisponíveis nesta rota", embora a pílula/GUI mostrasse os medidores.
- **Arquivos afetados:** `index.js` (fetchLimits + `fetchLimitsViaLocalApi`), este `CHANGELOG.md`, cópia instalada `~/.config/opencode/plugins/opencode-balance/index.js` (sincronizada) e seu `CHANGELOG.md`. Fora do escopo, só registrado: `experimental.session.stats` tem a mesma causa raiz no servidor e segue no fallback de agregação local.

## 2026-12-18 (versão 0.6.0)

- **Decisão/alteração:** versão elevada de 0.5.0 para **0.6.0** (`package.json`/`package-lock.json`), pasta do projeto renomeada para `opencode-balance-v0.6.0/` e novo zip `opencode_balance_v0.6.0.zip` na raiz do workspace (sem `node_modules` nem `.git`), conferido sem dados pessoais nem credenciais. A versão consolida a correção anterior da janela via API local no servidor (`fetchLimitsViaLocalApi`): a descoberta do serviço (`service.json` em `$XDG_STATE_HOME/opencode/` ou `~/.local/state/opencode/`) é a mesma do cliente oficial também no Windows (via `homedir()`), então o mesmo pacote atende o notebook Linux via conta e o notebook Windows via API; sem conta conectada, a API responde `data: null` e a seção de limites segue no fallback, como antes. Sem commit/tag/push nesta etapa — alterações seguem não commitadas na branch `main` para o usuário commitar/publicar.
- **Motivo:** pedido do usuário — fazer a versão 6 no workspace, para levar ao outro notebook (Windows, via API).
- **Arquivos afetados:** `package.json`, `package-lock.json` (versão 0.6.0), `opencode-balance-v0.6.0/` (renomeação da pasta), `opencode_balance_v0.6.0.zip` (raiz do workspace, fora do repositório), este `CHANGELOG.md` (esta entrada). Cópia instalada neste notebook Linux não foi alterada nesta etapa além da sincronização de `index.js` da etapa anterior.


## 2026-12-18 (publicação da 0.6.0 no GitHub)

- **Decisão/alteração:** commit, tag `v0.6.0` e push da branch `main` para `wgrbiss-spec/opencode-balance` nesta etapa, usando credencial fornecida pelo usuário apenas em memória da sessão de publicação — nenhum token gravado em arquivo, remote ou histórico; conferido antes do commit que não há token nem dado pessoal nos arquivos do repositório.
- **Motivo:** pedido do usuário — publicar a versão 6 no GitHub.
- **Arquivos afetados:** este `CHANGELOG.md` (esta entrada); nenhum arquivo de código além do já incluído na 0.6.0.
