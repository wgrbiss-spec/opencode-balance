/**
 * Retentativa simples para as buscas da GUI: até 5 tentativas com 10 s entre
 * elas (cobre falha transitória de rede/API). Se todas falharem, retorna
 * null — quem chama mantém o último valor exibido e o ciclo periódico
 * (60 s / evento `online`) tenta de novo depois, sem desistir.
 */

export const RETRY_ATTEMPTS = 5
export const RETRY_DELAY_MS = 10_000

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Executa `fn` até obter um valor não nulo/undefined ou esgotar as tentativas.
 * Erro lançado por `fn` conta como tentativa falha e segue para a próxima.
 * @template T
 * @param {() => Promise<T | null | undefined>} fn
 * @param {{ attempts?: number, delayMs?: number, isDisposed?: () => boolean, sleepImpl?: (ms: number) => Promise<void> }} [options]
 * @returns {Promise<T | null>}
 */
export async function retryOperation(
  fn,
  { attempts = RETRY_ATTEMPTS, delayMs = RETRY_DELAY_MS, isDisposed = () => false, sleepImpl = defaultSleep } = {},
) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (isDisposed()) return null
    try {
      const value = await fn()
      if (value !== null && value !== undefined) return value
    } catch {
      // tentativa falha: aguarda e tenta de novo
    }
    if (attempt < attempts && !isDisposed()) await sleepImpl(delayMs)
  }
  return null
}
