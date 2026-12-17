/**
 * Modelos grátis ∞ do OpenCode Go, a partir do catálogo local de modelos.
 *
 * Critério (conferido no payload real de `GET /api/model`): provedor
 * `opencode-go` com custo zero em todos os tiers (`input`/`output` 0).
 * É o mesmo conjunto marcado com ∞ na página do Go — sem scraping: a
 * lista é relida a cada abertura do app/janela e acompanha as trocas
 * diárias do catálogo. Deduplica por id preferindo `opencode-go`.
 */

/**
 * @param {unknown} payload lista de modelos ou `{ data: [...] }`
 * @returns {Array<{ id: string, name: string, providerID: string }>}
 */
export function filterFreeGoModels(payload) {
  const items = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : []
  const byId = new Map()
  for (const raw of items) {
    const model = /** @type {any} */ (raw)
    if (!model || typeof model !== 'object' || typeof model.id !== 'string') continue
    const providerID = typeof model.providerID === 'string' ? model.providerID : model.provider?.id
    const costs = Array.isArray(model.cost) ? model.cost : model.cost ? [model.cost] : []
    if (costs.length === 0) continue
    const allZero = costs.every(
      (c) => Number(c?.input ?? 0) === 0 && Number(c?.output ?? 0) === 0,
    )
    if (!allZero) continue
    if (providerID && providerID !== 'opencode-go') continue
    const canonicalId = model.canonicalID ?? model.canonical_id ?? model.go?.canonical_id
    const entry = {
      id: model.id,
      name: typeof model.name === 'string' && model.name ? model.name : model.id,
      providerID: providerID ?? 'opencode-go',
      canonicalId: typeof canonicalId === 'string' && canonicalId ? canonicalId : undefined,
    }
    if (!byId.has(entry.id)) byId.set(entry.id, entry)
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

/** Catálogo oficial do OpenCode Go (inclui `go.training` por modelo). */
export const GO_MODELS_URL = 'https://opencode.ai/inference/go/v1/models'

/**
 * Extrai o mapa id → usa dados para treinamento (`go.training`) do catálogo
 * oficial do Go. Retorna Map vazio se o payload não tiver o campo.
 * @param {unknown} payload `{ data: [{ id, go: { training } }] }`
 * @returns {Map<string, boolean>}
 */
export function trainingByModelId(payload) {
  const items = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : []
  const map = new Map()
  for (const raw of items) {
    const model = /** @type {any} */ (raw)
    const id = model?.id
    const training = model?.go?.training ?? model?.training
    if (typeof id === 'string' && typeof training === 'boolean') {
      map.set(id, training)
      // O catálogo local pode identificar o mesmo modelo pelo canonical_id.
      const canonicalId = model?.canonical_id ?? model?.canonicalID
      if (typeof canonicalId === 'string' && canonicalId) map.set(canonicalId, training)
    }
  }
  return map
}

/**
 * Busca no catálogo oficial do Go quais modelos usam dados para treinamento.
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 * @returns {Promise<Map<string, boolean>>}
 */
export async function fetchGoTrainingFlags({ fetchImpl = globalThis.fetch, timeoutMs = 8_000 } = {}) {
  if (typeof fetchImpl !== 'function') return new Map()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(GO_MODELS_URL, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return trainingByModelId(data)
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Anexa `training` (true = usa dados para treinamento) casando por id ou
 * canonical_id. Sem mapa ou sem o modelo no catálogo do Go, fica undefined.
 * @param {Array<{ id: string, name: string, canonicalId?: string }>} models
 * @param {Map<string, boolean> | null | undefined} trainingById
 * @returns {Array<{ id: string, name: string, canonicalId?: string, training?: boolean }>}
 */
export function withTrainingFlags(models, trainingById) {
  if (!trainingById || trainingById.size === 0) return models
  return models.map((m) => ({
    ...m,
    training: trainingById.get(m.id) ?? (m.canonicalId ? trainingById.get(m.canonicalId) : undefined),
  }))
}

/**
 * Linhas de texto dos modelos grátis para o resumo da tool.
 * @param {Array<{ id: string, name: string, training?: boolean }>} freeModels
 * @returns {string[]}
 */
export function formatFreeModelsLines(freeModels) {
  if (!freeModels || freeModels.length === 0) {
    return ['Modelos grátis (∞) agora: nenhum no catálogo do Go']
  }
  return [
    `Modelos grátis (∞) agora (${freeModels.length}):`,
    ...freeModels.map((m) => {
      const flag =
        m.training === true
          ? ' 🔴 usa dados para treinamento'
          : m.training === false
            ? ' 🟢 não usa dados para treinamento'
            : ''
      return `- ${m.name} (${m.id})${flag}`
    }),
  ]
}
