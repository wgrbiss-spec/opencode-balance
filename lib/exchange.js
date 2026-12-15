/**
 * Cotação USD→BRL de fontes públicas gratuitas, com cache de 1 hora.
 * Primária: AwesomeAPI (economia.awesomeapi.com.br/last/USD-BRL, campo
 * `USDBRL.bid`). Reserva: er-api.com (open.er-api.com/v6/latest/USD,
 * campo `rates.BRL`). Retorna null quando nenhuma fonte responde (nunca
 * inventa cotação); usa o cache anterior se existir, mesmo vencido.
 */

export const EXCHANGE_CACHE_MS = 3_600_000

/** @type {{ rate: number, source: string, at: number } | null} */
let cache = null

/**
 * @param {{ fetchImpl?: typeof fetch, now?: number, timeoutMs?: number }} [options]
 * @returns {Promise<{ rate: number, source: string } | null>}
 */
export async function fetchUsdBrlRate({ fetchImpl = globalThis.fetch, now = Date.now(), timeoutMs = 8_000 } = {}) {
  if (cache && now - cache.at < EXCHANGE_CACHE_MS) return cache
  if (typeof fetchImpl !== 'function') return cache

  const attempts = [
    async (signal) => {
      const res = await fetchImpl('https://economia.awesomeapi.com.br/last/USD-BRL', { signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const rate = Number(data?.USDBRL?.bid)
      if (!Number.isFinite(rate) || rate <= 0) throw new Error('bid USD-BRL inválido')
      return { rate, source: 'AwesomeAPI (economia.awesomeapi.com.br)' }
    },
    async (signal) => {
      const res = await fetchImpl('https://open.er-api.com/v6/latest/USD', { signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const rate = Number(data?.rates?.BRL)
      if (!Number.isFinite(rate) || rate <= 0) throw new Error('rates.BRL inválido')
      return { rate, source: 'er-api.com (open.er-api.com)' }
    },
  ]

  for (const attempt of attempts) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const { rate, source } = await attempt(controller.signal)
      cache = { rate, source, at: now }
      return cache
    } catch {
      // próxima fonte
    } finally {
      clearTimeout(timer)
    }
  }
  return cache
}
