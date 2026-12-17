/**
 * opencode-balance — mostra quanto foi gasto no OpenCode (custo em USD e
 * tokens) num período, a partir dos dados locais do servidor.
 *
 * Rota principal: API oficial de estatísticas do cliente
 * (`experimental.session.stats`), quando acessível no contexto.
 * Reserva: agregação das mensagens de assistente das sessões deste
 * workspace via `ctx.session.list/context` (campos `cost`/`tokens`).
 *
 * Não acessa saldo/créditos de nenhum provedor: o valor exibido é o custo
 * registrado pelo próprio OpenCode nas sessões.
 */
import { Plugin } from '@opencode/plugin'
import { fetchUsdBrlRate } from './lib/exchange.js'
import {
  fetchGoTrainingFlags,
  filterFreeGoModels,
  formatFreeModelsLines,
  withTrainingFlags,
} from './lib/freeModels.js'
import { formatLimitsLines, normalizeLimits } from './lib/limits.js'
import { aggregateMessages, formatBRL, formatSummary } from './lib/stats.js'

const DAY_MS = 86_400_000

/**
 * @param {any} ctx
 * @param {{ from: number, to: number }} range
 * @returns {Promise<any | null>}
 */
async function statsViaClient(ctx, range) {
  const candidates = [
    ctx?.experimental?.session?.stats,
    ctx?.client?.experimental?.session?.stats,
  ]
  for (const fn of candidates) {
    if (typeof fn !== 'function') continue
    try {
      const stats = await fn.call(ctx?.client?.experimental?.session ?? ctx?.experimental?.session, range)
      if (stats && typeof stats.cost === 'number') return stats
    } catch {
      // tenta a próxima rota / agregação local
    }
  }
  return null
}

/**
 * Limites da conta (Go/budgets) — acessíveis no cliente da GUI; no servidor
 * tentamos as mesmas rotas de forma defensiva e, sem elas, a pílula é quem
 * lê os limites direto da conta.
 * @param {any} ctx
 * @returns {Promise<ReturnType<typeof normalizeLimits>>}
 */
async function fetchLimits(ctx) {
  const candidates = [
    ctx?.client?.experimental?.usage?.limits,
    ctx?.experimental?.usage?.limits,
    ctx?.usage?.limits,
  ]
  for (const fn of candidates) {
    if (typeof fn !== 'function') continue
    try {
      const out = await fn.call(ctx?.client?.experimental?.usage ?? ctx?.experimental?.usage, {})
      if (out?.data == null) return null
      const normalized = normalizeLimits(out)
      if (normalized) return normalized
    } catch {
      // próxima rota
    }
  }
  return null
}

/**
 * Modelos grátis ∞ do Go no catálogo local (custo zero), relidos a cada
 * chamada — acompanham as trocas do catálogo do provedor.
 * @param {any} ctx
 * @returns {Promise<ReturnType<typeof filterFreeGoModels>>}
 */
async function fetchFreeGoModels(ctx) {
  try {
    const models = await ctx.model.list()
    return filterFreeGoModels(models)
  } catch {
    return []
  }
}

/**
 * @param {any} ctx
 * @param {{ days: number, maxSessions: number }} options
 */
async function aggregateViaSessions(ctx, { days, maxSessions }) {
  const to = Date.now()
  const from = to - days * DAY_MS
  const messages = []
  const sessionTotals = []
  let sessionsSeen = 0
  // SessionListOutput real: { data: SessionInfo[], cursor: { next?: string } }
  const pageItems = (page) => (Array.isArray(page) ? page : page?.data ?? page?.items ?? [])
  const directories = [ctx.location?.directory, undefined]
  for (const directory of directories) {
    if (sessionsSeen > 0) break
    let cursor = undefined
    while (sessionsSeen < maxSessions) {
      const page = await ctx.session.list({
        ...(directory ? { directory } : {}),
        limit: Math.min(50, maxSessions - sessionsSeen),
        ...(cursor ? { cursor } : {}),
      })
      const items = pageItems(page)
      if (items.length === 0) break
      for (const session of items) {
        sessionsSeen += 1
        const updated = Number(session?.time?.updated) || Number(session?.time?.created) || 0
        if (updated && (updated < from || updated > to)) continue
        // SessionInfo já traz cost/tokens da sessão: usa quando presente.
        if (typeof session?.cost === 'number' || session?.tokens) {
          sessionTotals.push(session)
          continue
        }
        const sessionID = session?.id
        if (!sessionID) continue
        try {
          const context = await ctx.session.context({ sessionID })
          const list = Array.isArray(context) ? context : context?.messages ?? []
          messages.push(...list)
        } catch {
          // sessão sem contexto legível: ignora e segue
        }
      }
      cursor = page?.cursor?.next
      if (!cursor) break
    }
  }
  const fromMessages = aggregateMessages(messages, { from, to })
  const cost = fromMessages.cost + sessionTotals.reduce((sum, s) => sum + (Number(s.cost) || 0), 0)
  const tokens = {
    input: fromMessages.tokens.input + sessionTotals.reduce((sum, s) => sum + (Number(s.tokens?.input) || 0), 0),
    output: fromMessages.tokens.output + sessionTotals.reduce((sum, s) => sum + (Number(s.tokens?.output) || 0), 0),
    reasoning:
      fromMessages.tokens.reasoning + sessionTotals.reduce((sum, s) => sum + (Number(s.tokens?.reasoning) || 0), 0),
    cache: {
      read: fromMessages.tokens.cacheRead + sessionTotals.reduce((sum, s) => sum + (Number(s.tokens?.cache?.read) || 0), 0),
      write:
        fromMessages.tokens.cacheWrite + sessionTotals.reduce((sum, s) => sum + (Number(s.tokens?.cache?.write) || 0), 0),
    },
  }
  return {
    cost,
    tokens,
    steps: fromMessages.steps,
    prompts: fromMessages.prompts,
    sessions: Math.max(fromMessages.sessions, sessionTotals.length),
    models: fromMessages.models.map((m) => ({ model: m.model, cost: m.cost, tokens: { input: m.tokens, output: 0 } })),
  }
}

export default Plugin.define({
  id: 'opencode-balance',
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.namespace({
        name: 'opencode_balance',
        description: 'Saldo de uso do OpenCode: custo (USD) e tokens registrados localmente.',
      })
      editor.add({
        name: 'resumo_saldo',
        description:
          'Mostra quanto foi gasto no OpenCode no período (custo total em USD, tokens e top modelos), ' +
          'a partir das estatísticas/sessões locais do servidor. Não consulta saldo de provedor.',
        input: {
          type: 'object',
          properties: {
            days: {
              type: 'integer',
              minimum: 1,
              maximum: 365,
              description: 'Período em dias até hoje (padrão: 30).',
            },
            maxSessions: {
              type: 'integer',
              minimum: 1,
              maximum: 500,
              description: 'Máx. de sessões na agregação local de reserva (padrão: 100).',
            },
            budgetBrl: {
              type: 'number',
              minimum: 0,
              description: 'Limite de gasto em R$ para calcular o restante (padrão: opção budgetBRL do plugin).',
            },
          },
          required: [],
          additionalProperties: false,
        },
        options: { namespace: 'opencode_balance' },
        execute: async (input, context) => {
          const days = Math.min(365, Math.max(1, Math.round(Number(input?.days) || 30)))
          const maxSessions = Math.min(500, Math.max(1, Math.round(Number(input?.maxSessions) || 100)))
          const range = { from: Date.now() - days * DAY_MS, to: Date.now() }
          await context.progress?.({ status: `Consultando gastos dos últimos ${days} dias…` }).catch(() => {})
          const viaStats = await statsViaClient(ctx, range)
          const stats = viaStats ?? (await aggregateViaSessions(ctx, { days, maxSessions }))
          const source = viaStats
            ? 'API de estatísticas do OpenCode (experimental.session.stats)'
            : `agregação local das sessões deste workspace (máx. ${maxSessions})`
          const rate = await fetchUsdBrlRate()
          const budgetBrl = Number(input?.budgetBrl ?? ctx.options?.budgetBRL ?? ctx.options?.budgetBrl) || null
          const limits = await fetchLimits(ctx)
          const limitLines = formatLimitsLines(limits, {
            brl: rate ? formatBRL : null,
            rate: rate?.rate ?? 0,
          })
          const freeModels = await fetchFreeGoModels(ctx)
          const trainingFlags = await fetchGoTrainingFlags().catch(() => null)
          const freeLines = formatFreeModelsLines(withTrainingFlags(freeModels, trainingFlags))
          const content = `${formatSummary(stats, { days, source, rate, budgetBrl })}\n\nLimites da conta:\n${limitLines.join('\n')}\n\n${freeLines.join('\n')}`
          return { content }
        },
      })
    })
  },
})
