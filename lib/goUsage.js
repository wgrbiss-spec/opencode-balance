/**
 * Uso do OpenCode Go direto pela API pública do provedor
 * (`GET https://opencode.ai/zen/go/v1/usage`), usando a credencial local do
 * provedor `opencode` quando a rota oficial de limites do Console
 * (`experimental.usage.limits`) não está disponível para a location.
 *
 * A resposta real é:
 *   { usage: { rolling: { status, percent, resetsAt }, weekly: {...}, monthly: {...} } }
 * `resetsAt` vem em ISO 8601; aqui vira milissegundos. Nenhum valor é
 * inventado: sem `usage`, retorna lista vazia.
 */

export const GO_USAGE_URL = 'https://opencode.ai/zen/go/v1/usage'

const LABELS = { rolling: 'Janela de 5 horas', weekly: 'Semanal', monthly: 'Mensal' }
const ORDER = ['rolling', 'weekly', 'monthly']

/**
 * @param {unknown} payload resposta crua da API do Go
 * @returns {Array<{ name: string, label: string, percent: number, limited: boolean, resetsAt: number }>}
 */
export function normalizeGoUsage(payload) {
  const usage = payload?.usage ?? payload?.data?.usage ?? null
  if (!usage || typeof usage !== 'object') return []
  const meters = []
  for (const name of ORDER) {
    const meter = usage[name]
    if (!meter || typeof meter !== 'object') continue
    const resetsAt =
      typeof meter.resetsAt === 'number' ? meter.resetsAt : Number(Date.parse(String(meter.resetsAt ?? ''))) || 0
    meters.push({
      name,
      label: LABELS[name] ?? name,
      percent: Number(meter.percent) || 0,
      limited: meter.status === 'rate-limited',
      resetsAt,
    })
  }
  return meters
}

/**
 * Mesmo formato de `normalizeLimits` (lib/limits.js), ou null sem medidores.
 * @param {unknown} payload
 * @returns {{ meters: ReturnType<typeof normalizeGoUsage>, budgets: [] } | null}
 */
export function goUsageToLimits(payload) {
  const meters = normalizeGoUsage(payload)
  return meters.length > 0 ? { meters, budgets: [] } : null
}
