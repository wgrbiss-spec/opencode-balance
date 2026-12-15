/**
 * Agregação pura de uso/custo a partir de mensagens de sessão.
 * Rota principal do plugin é a API oficial de estatísticas
 * (`experimental.session.stats`); este módulo é a reserva local, que soma
 * os campos `cost`/`tokens` das mensagens de assistente de cada sessão.
 */

/** @param {unknown} value @returns {number} epoch ms (0 se inválido) */
export function parseTimeMs(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

/**
 * @param {readonly unknown[]} messages
 * @param {{ from?: number, to?: number }} [range]
 */
export function aggregateMessages(messages, { from = 0, to = Number.POSITIVE_INFINITY } = {}) {
  const totals = {
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cacheRead: 0, cacheWrite: 0 },
    steps: 0,
    prompts: 0,
    sessions: new Set(),
    models: new Map(),
  }
  for (const raw of messages ?? []) {
    const msg = /** @type {any} */ (raw)
    if (!msg || typeof msg !== 'object') continue
    const at = parseTimeMs(msg.time?.created)
    if (at && (at < from || at > to)) continue
    if (msg.role === 'user' || msg.type === 'user') {
      totals.prompts += 1
      continue
    }
    const cost = typeof msg.cost === 'number' && Number.isFinite(msg.cost) ? msg.cost : null
    const tokens = msg.tokens && typeof msg.tokens === 'object' ? msg.tokens : null
    if (cost === null && !tokens) continue
    if (cost !== null) totals.cost += cost
    totals.steps += 1
    if (msg.sessionID) totals.sessions.add(msg.sessionID)
    if (tokens) {
      totals.tokens.input += Number(tokens.input) || 0
      totals.tokens.output += Number(tokens.output) || 0
      totals.tokens.reasoning += Number(tokens.reasoning) || 0
      totals.tokens.cacheRead += Number(tokens.cache?.read) || 0
      totals.tokens.cacheWrite += Number(tokens.cache?.write) || 0
    }
    const model = msg.model
    const key = model?.id ? `${model.providerID ?? ''}/${model.id}` : 'desconhecido'
    const entry = totals.models.get(key) ?? { model: key, cost: 0, tokens: 0 }
    entry.cost += cost ?? 0
    entry.tokens += (Number(tokens?.input) || 0) + (Number(tokens?.output) || 0)
    totals.models.set(key, entry)
  }
  return {
    cost: totals.cost,
    tokens: totals.tokens,
    steps: totals.steps,
    prompts: totals.prompts,
    sessions: totals.sessions.size,
    models: [...totals.models.values()].sort((a, b) => b.cost - a.cost),
  }
}

/** @param {number} value */
export function formatUSD(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(Number(value) || 0)
}

/** @param {number} value */
export function formatBRL(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0)
}

/** @param {number} value */
export function formatInt(value) {
  return new Intl.NumberFormat('pt-BR').format(Math.round(Number(value) || 0))
}

/**
 * Monta o resumo textual (pt-BR) a partir de um agregado no formato da API
 * de estatísticas ou da agregação local (mesmos nomes de campo).
 * @param {{ cost?: number, tokens?: any, sessions?: number, prompts?: number, steps?: number, models?: any[] }} stats
 * @param {{ days: number, source: string }} options
 */
export function formatSummary(stats, { days, source, rate = null, budgetBrl = null }) {
  const tokens = stats?.tokens ?? {}
  const lines = [
    `Gastos OpenCode — últimos ${days} dias`,
    `Fonte: ${source}`,
    `Custo total: ${formatUSD(stats?.cost ?? 0)}`,
    `Sessões: ${formatInt(stats?.sessions ?? 0)} · Prompts: ${formatInt(stats?.prompts ?? 0)} · Steps: ${formatInt(stats?.steps ?? 0)}`,
    `Tokens — entrada: ${formatInt(tokens.input)} · saída: ${formatInt(tokens.output)} · reasoning: ${formatInt(tokens.reasoning)} · cache (leitura/escrita): ${formatInt(tokens.cache?.read)}/${formatInt(tokens.cache?.write)}`,
  ]
  if (rate && Number.isFinite(rate.rate) && rate.rate > 0) {
    const spentBrl = (Number(stats?.cost) || 0) * rate.rate
    lines.push(`Câmbio: US$ 1 = R$ ${rate.rate.toFixed(4)} (${rate.source})`)
    lines.push(`Gasto em reais: ${formatBRL(spentBrl)}`)
    const budget = Number(budgetBrl)
    if (Number.isFinite(budget) && budget > 0) {
      const remaining = budget - spentBrl
      const pctUsed = Math.min(999, (spentBrl / budget) * 100)
      lines.push(
        remaining >= 0
          ? `Limite: ${formatBRL(budget)} · Restante: ${formatBRL(remaining)} (${(100 - pctUsed).toFixed(1)}% restante, ${pctUsed.toFixed(1)}% usado)`
          : `Limite: ${formatBRL(budget)} · Restante: ${formatBRL(0)} (limite excedido em ${formatBRL(-remaining)})`,
      )
    } else {
      lines.push('Limite: não definido (configure budgetBrl nas opções do plugin para ver o restante)')
    }
  } else {
    lines.push('Câmbio: indisponível no momento (valor apenas em USD)')
  }
  const models = Array.isArray(stats?.models) ? stats.models.slice(0, 5) : []
  if (models.length > 0) {
    lines.push('', 'Por modelo (top 5 por custo):')
    for (const m of models) {
      const name = typeof m?.model === 'string' ? m.model : `${m?.model?.providerID ?? ''}/${m?.model?.id ?? '?'}`
      const modelTokens = m?.tokens ? formatInt((Number(m.tokens.input) || 0) + (Number(m.tokens.output) || 0)) : '0'
      lines.push(`- ${name}: ${formatUSD(m?.cost ?? 0)} · ${modelTokens} tokens`)
    }
  }
  return lines.join('\n')
}
