# opencode-balance

Veja quanto foi gasto no OpenCode: custo total (USD), tokens e principais modelos — a partir das estatísticas locais do próprio OpenCode. Sem acessar saldo/créditos de nenhum provedor.

## O que ele mostra

- **Chip no canto inferior esquerdo** — mostra os limites da conta em linhas separadas, como no site do OpenCode Go: `Janela de 5 horas: N% usado`, `Semanal: N% usado`, `Mensal: N% usado`, cada um seguido, no mesmo alinhamento do rótulo e em fonte menor/esmaecida, só da data/hora do reinício daquele medidor (`resetsAt` da API oficial, sem o rótulo “Reinicia:” repetido); passar o mouse sobre qualquer parte do bloco daquele medidor (status, rótulo ou data) mostra o mesmo informativo completo com o horário exato do reinício (com segundos), quanto falta, o que acontece nesse horário e o status da consulta (e `Saldo: R$ X` se houver budget monetário); sem limites da conta, cai para `Gasto 30d: R$ X` / `Saldo: R$ X`. Fixo no canto inferior esquerdo da janela e atualizado a cada 60 s (`src/gui.ts`), com o status em texto no início da linha de cada medidor (Janela de 5 horas, Semanal, Mensal), refletindo a consulta de 60 s daquele medidor: **(ONLINE)** em verde ou **(offline)** em vermelho (retentando); passar o mouse sobre cada um mostra o estado dele em texto. Não há slot oficial da API GUI nesse canto; o chip é um elemento DOM fixado, reafirmado em cada atualização (sem observador de mutações)
- **Modelos grátis (∞) do Go** — lista vertical (um por linha, largura máx. 300 px) abaixo do saldo no chip, mais seção no resumo da tool; relidos do catálogo local a cada abertura (provedor `opencode-go` com custo zero; acompanham as trocas diárias sem scraping da página)
- **Uso de dados para treinamento** — no chip, cada modelo grátis é colorido pelo campo `go.training` da API oficial do Go (`https://opencode.ai/inference/go/v1/models`, consultada a cada abertura e a cada atualização de 60 s, com até 5 retentativas a cada 10 s em caso de falha e retomada imediata no evento `online`): **vermelho** = usa seus dados para treinamento, **verde** = não usa; sem o campo, fica neutro (nunca inventa classificação). Ao passar o mouse sobre a linha, uma caixinha de dica ao lado mostra o texto: “Este modelo usa os seus dados para treinamento” (vermelho), “Este modelo não utiliza os dados para treinamento” (verde) ou “Uso de dados para treinamento não informado pela API” (neutro)
- **Limites reais da conta** — lê `experimental.usage.limits` (medidores Go em % com horário de reset e budgets `limit`/`spent` em USD quando existirem); sem budget monetário, o restante é percentual por janela, não um valor em R$ inventado
- **Conversão para reais** — cotação USD→BRL de fontes públicas (AwesomeAPI, com er-api.com de reserva; cache de 1 h), nunca um valor fixo inventado
- **Saldo restante** — defina `budgetBrl` nas opções do plugin (ou por chamada na tool): restante = limite − gasto convertido, com percentual usado
- **Tool** `opencode_balance.resumo_saldo { days?, maxSessions?, budgetBrl? }` — resumo completo em texto:
  - custo total no período em USD e em R$, câmbio usado, limite e restante quando definidos
  - sessões/prompts/steps
  - tokens de entrada, saída, reasoning e cache (leitura/escrita)
  - top 5 modelos por custo

Fonte dos dados, em ordem: API oficial `experimental.session.stats` quando acessível; senão, agregação dos campos `cost`/`tokens` das mensagens das sessões deste workspace (`ctx.session.list/context`, máx. de sessões configurável). O resumo sempre indica a fonte usada.

## Instalação

Requer OpenCode Desktop ≥ 2.5. O bundle da GUI já vem pronto em `dist/`; para reconstruir: `npm install && npm run build:gui`.

Registre no config global (a GUI carrega de lá) usando um caminho **sem espaços**, e localmente no workspace para a tool:

```jsonc
// ~/.config/opencode/opencode.jsonc
{
  "plugins": [
    { "package": "/caminho/sem/espacos/opencode-balance", "options": { "days": 30, "budgetBrl": 100 } }
  ]
}
```

```jsonc
// opencode.jsonc do workspace
{
  "plugins": ["./opencode-balance"]
}
```

### Uso do Go sem Console assinado (v0.7.0)

A rota oficial `experimental.usage.limits` só devolve medidores quando a location está assinada num Console workspace. Sem isso, o plugin consulta direto `https://opencode.ai/zen/go/v1/usage` usando a credencial local do provedor `opencode` (a mesma da CLI) e mostra as três janelas (Janela de 5 horas, Semanal, Mensal) com % usado e horário de reinício. Nada de segredo é exibido ou registrado; se não houver credencial, o chip volta ao gasto convertido.

### Windows

Funciona no Windows com OpenCode Desktop ≥ 2.5, sem adaptação de código (JS puro + DOM + `fetch`; a API HTTP local é lida do `service.json`, que no Windows fica em `%USERPROFILE%\.local\state\opencode\service.json`). No config global use barras escapadas e caminho sem espaços, ex.: `"package": "C:\\Users\\<voce>\\opencode-plugins\\opencode-balance"`. No `opencode.jsonc` do workspace, o caminho absoluto Windows também precisa das barras escapadas. Reinicie o OpenCode Desktop depois de editar o config.

## Limitações

- Não consulta créditos pré-pagos de provedor: o restante vem dos limites que a API do OpenCode expõe para a sua conta (medidores Go em % e budgets em USD quando cadastrados) ou, sem eles, do limite manual `budgetBrl` em R$ menos o gasto convertido. O plugin de referência do DeepSeek lê a conta pelo cofre de credenciais do DSH, que não existe no OpenCode
- A rota de estatísticas é `experimental` e pode mudar entre versões; a agregação local cobre a ausência dela neste workspace
- O chip depende da parte GUI experimental do OpenCode e, por não haver slot oficial no canto inferior esquerdo, é um elemento DOM fixado — se o host re-renderizar a janela, ele é reafirmado na próxima atualização (60 s)

## Licença

MIT
