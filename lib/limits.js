/**
 * Limites de uso da conta expostos pela API oficial
 * (`experimental.usage.limits`): medidores Go (rolante/semanal/mensal, em
 * % usado) e budgets monetários em USD (limit/spent) quando existirem.
 * Este módulo apenas normaliza/formata o payload — nenhuma fonte é
 * inventada: sem budgets, o restante é percentual, não dinheiro.
 */

/**
 * @param {unknown} payload saída `{ data }` do cliente ou o `data` direto
 * @returns {{ workspace?: string, meters: Array<{ name: string, label: string, percent: number, limited: boolean, resetsAt: number }>, budgets: Array<any> } | null}
 */
export function normalizeLimits(payload) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload
  if (!data || typeof data !== 'object') return null
  const meters = []
  const labels = { rolling: 'Janela de 5 horas', weekly: 'Semanal', monthly: 'Mensal' }
  for (const [name, meter] of Object.entries(data.go ?? {})) {
    if (!meter || typeof meter !== 'object') continue
    meters.push({
      name,
      label: labels[name] ?? name,
      percent: Number(meter.percent) || 0,
      limited: Boolean(meter.limited),
      resetsAt: Number(meter.resetsAt) || 0,
    })
  }
  const budgets = Array.isArray(data.budgets)
    ? data.budgets.filter((b) => b && Number.isFinite(Number(b.limit)))
    : []
  return {
    workspace: typeof data.workspace?.name === 'string' ? data.workspace.name : undefined,
    meters,
    budgets,
  }
}

/** % do budget já usado (0–100+). */
export function budgetPercentUsed(budget) {
  const limit = Number(budget?.limit) || 0
  if (!(limit > 0)) return 0
  return ((Number(budget?.spent) || 0) / limit) * 100
}

/**
 * Budget principal para exibição: o marcado como `picked`, senão o de maior
 * % usado (o mais perto de acabar).
 */
export function primaryBudget(normalized) {
  const budgets = normalized?.budgets ?? []
  if (budgets.length === 0) return null
  return budgets.find((b) => b.picked) ?? [...budgets].sort((a, b) => budgetPercentUsed(b) - budgetPercentUsed(a))[0]
}

/**
 * @param {number} ms
 * @param {boolean} [withSeconds] inclui os segundos (tooltip/tool); na linha
 * visível do chip os segundos são ruído, então ela chama com `false`
 * @returns {string}
 */
export function formatReset(ms, withSeconds = true) {
  if (!ms) return 'sem horário de reset'
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
  }).format(new Date(ms))
}

/**
 * Linhas de texto dos limites para o resumo da tool.
 * @param {ReturnType<typeof normalizeLimits>} limits
 * @param {{ brl?: (usd: number) => string, rate?: number }} [options] formatador BRL quando há câmbio
 * @returns {string[]}
 */
export function formatLimitsLines(limits, { brl = null, rate = 0 } = {}) {
  if (!limits) return ['Limites da conta: indisponíveis nesta rota (a pílula lê direto da conta)']
  const lines = []
  if (limits.workspace) lines.push(`Conta/workspace: ${limits.workspace}`)
  for (const meter of limits.meters) {
    const remaining = Math.max(0, 100 - meter.percent)
    lines.push(
      `${meter.label}: ${meter.percent.toFixed(1)}% usado · falta ${remaining.toFixed(1)}% · reseta em ${formatReset(meter.resetsAt)}${meter.limited ? ' · LIMITADO' : ''}`,
    )
  }
  for (const budget of limits.budgets) {
    const limit = Number(budget.limit) || 0
    const spent = Number(budget.spent) || 0
    const remaining = Math.max(0, limit - spent)
    const pct = budgetPercentUsed(budget).toFixed(1)
    if (brl && rate > 0) {
      lines.push(
        `Budget (${budget.per ?? 'set'}): gasto ${brl(spent * rate)} de ${brl(limit * rate)} · restante ${brl(remaining * rate)} (${pct}% usado) · reseta em ${formatReset(budget.resetsAt)}`,
      )
    } else {
      lines.push(
        `Budget (${budget.per ?? 'set'}): gasto US$ ${spent.toFixed(2)} de US$ ${limit.toFixed(2)} · restante US$ ${remaining.toFixed(2)} (${pct}% usado) · reseta em ${formatReset(budget.resetsAt)}`,
      )
    }
  }
  if (limits.meters.length === 0 && limits.budgets.length === 0) {
    lines.push('Limites da conta: nenhum medidor/budget retornado pela API')
  }
  return lines
}
