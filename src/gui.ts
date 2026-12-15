/**
 * GUI do opencode-balance: chip "Saldo/Falta %" no canto inferior esquerdo
 * da janela (área vazia da barra lateral), lido da API oficial de
 * estatísticas/limites do cliente e atualizado a cada 60 s.
 *
 * Não há slot oficial da API GUI nesse canto (os slots são window.bottom,
 * header, menu do projeto e fim do painel), então o chip é um elemento DOM
 * fixado no canto inferior esquerdo do body — sem MutationObserver: ele é
 * reafirmado a cada refresh, com escritas só quando o valor muda (anti-loop).
 *
 * Build oficial: `npm run build:gui` -> `dist/gui-experimental.cjs`.
 */
import { Plugin } from '@opencode/plugin/gui'
import { createSignal } from 'solid-js'
import { fetchUsdBrlRate } from '../lib/exchange.js'
import { fetchGoTrainingFlags, filterFreeGoModels } from '../lib/freeModels.js'
import { budgetPercentUsed, normalizeLimits, primaryBudget } from '../lib/limits.js'

const BALANCE_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="display:block;flex:none" aria-hidden="true"><path d="M2.5 4a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 13.5 4v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 12V4Z" stroke="currentColor" stroke-width="1.3"/><path d="M2.5 6h11" stroke="currentColor" stroke-width="1.3"/><circle cx="11.2" cy="9.6" r="1.1" fill="currentColor"/></svg>`

const DAY_MS = 86_400_000

function windowSetup(ctx: any) {
  const days = Math.min(365, Math.max(1, Math.round(Number(ctx.options?.days) || 30)))
  const [label, setLabel] = createSignal(`Saldo ${days}d: …`)
  const [tone, setTone] = createSignal<'success' | 'warning' | 'danger' | undefined>(undefined)
  const [freeItems, setFreeItems] = createSignal<Array<{ id: string; name: string; training?: boolean }> | null>(null)

  const budgetBrl = Number(ctx.options?.budgetBRL ?? ctx.options?.budgetBrl) || null
  const fmtBRL = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
  const fmtUSD = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(v)

  function ensureTip() {
    if (typeof document === 'undefined' || !document.body) return null
    const existing = document.querySelector('[data-balance-tip="1"]')
    if (existing) return existing as HTMLElement
    const tip = document.createElement('div')
    tip.setAttribute('data-balance-tip', '1')
    tip.setAttribute('role', 'tooltip')
    tip.style.cssText =
      'position:fixed;z-index:100000;display:none;max-width:260px;padding:6px 8px;border-radius:6px;' +
      'background:#111827;color:#fff;font-size:11px;font-weight:500;line-height:1.35;text-align:left;' +
      'box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none;white-space:normal;'
    document.body.appendChild(tip)
    return tip
  }

  function hideTip() {
    if (typeof document === 'undefined') return
    const tip = document.querySelector('[data-balance-tip="1"]') as HTMLElement | null
    if (tip && tip.style.display !== 'none') tip.style.display = 'none'
  }

  function showTip(line: HTMLElement) {
    const text = line.getAttribute('data-tip')
    if (!text) return
    const tip = ensureTip()
    if (!tip) return
    if (tip.textContent !== text) tip.textContent = text
    tip.style.display = 'block'
    try {
      const rect = line.getBoundingClientRect()
      const viewportW = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1200
      const left = Math.max(8, Math.min(rect.right + 10, viewportW - 276))
      tip.style.left = `${Math.round(left)}px`
      tip.style.top = `${Math.round(rect.top + rect.height / 2)}px`
      tip.style.transform = 'translateY(-50%)'
    } catch {
      // sem geometria disponível
    }
  }

  function ensureChip() {
    if (typeof document === 'undefined' || !document.body) return null
    const existing = document.querySelector('button[data-opencode-balance="1"], div[data-opencode-balance="1"]')
    if (existing) {
      // Sem title no chip: o tooltip nativo do ancestral aparecia junto da
      // dica customizada ao passar o mouse sobre um modelo grátis (as linhas
      // têm pointer-events:auto, o chip não).
      existing.removeAttribute('title')
      return existing as HTMLElement
    }
    const chip = document.createElement('div')
    chip.setAttribute('data-opencode-balance', '1')
    chip.setAttribute('role', 'status')
    chip.innerHTML =
      `<span data-main="1" style="display:block;white-space:pre-line;line-height:1.35;text-align:left">${label()}</span>` +
      `<span data-free="1" style="font-size:11px;font-weight:500;opacity:.85;display:block;white-space:pre-line;text-align:left"></span>`
    chip.style.cssText =
      'position:fixed;left:12px;bottom:12px;z-index:99999;max-width:min(300px,90vw);display:inline-flex;flex-direction:column;align-items:flex-start;gap:2px;' +
      'padding:6px 10px;border-radius:12px;border:1px solid rgba(128,128,128,.45);background:Canvas;color:CanvasText;' +
      'font-size:12px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.18);pointer-events:none;'
    document.body.appendChild(chip)
    return chip
  }

  function paintChip() {
    const chip = ensureChip()
    if (!chip) return
    const text = label()
    const span = chip.querySelector('[data-main="1"]')
    if (span && span.textContent !== text) span.textContent = text
    const freeSpan = chip.querySelector('[data-free="1"]')
    const items = freeItems()
    const freeKey = items === null ? 'null' : JSON.stringify(items)
    if (freeSpan && freeSpan.dataset.key !== freeKey) {
      freeSpan.dataset.key = freeKey
      hideTip()
      freeSpan.textContent = ''
      if (items !== null) {
        const list = items.length > 0 ? items : [{ id: '', name: 'nenhum grátis agora', training: undefined }]
        for (const m of list) {
          const line = document.createElement('span')
          line.setAttribute('data-free-line', '1')
          line.style.display = 'block'
          line.textContent = `∞ ${m.name}`
          let tipText = ''
          if (m.training === true) {
            line.style.color = '#dc2626'
            tipText = 'Este modelo usa os seus dados para treinamento'
          } else if (m.training === false) {
            line.style.color = '#16a34a'
            tipText = 'Este modelo não utiliza os dados para treinamento'
          } else if (items.length > 0) {
            tipText = 'Uso de dados para treinamento não informado pela API'
          }
          if (tipText) {
            line.setAttribute('data-tip', tipText)
            line.setAttribute('aria-label', `${line.textContent} — ${tipText}`)
            // O chip tem pointer-events:none; a linha precisa reativar para
            // receber o hover e mostrar a caixinha de dica ao lado.
            line.style.pointerEvents = 'auto'
            line.style.cursor = 'default'
            line.addEventListener('mouseenter', () => showTip(line))
            line.addEventListener('mouseleave', hideTip)
            line.addEventListener('focus', () => showTip(line))
            line.addEventListener('blur', hideTip)
          }
          freeSpan.appendChild(line)
        }
      }
    }
    const t = tone()
    const background = t === 'danger' ? 'rgba(220,38,38,.16)' : t === 'warning' ? 'rgba(217,119,6,.16)' : 'Canvas'
    if (chip.style.background !== background) chip.style.background = background
  }

  // Modelos grátis ∞ do Go + uso de dados para treinamento (`go.training`):
  // relidos do catálogo local e da API oficial do Go a cada abertura da
  // janela (acompanham as trocas diárias do provedor, sem scraping).
  // Vermelho = usa dados para treinamento; verde = não usa; neutro = não informado.
  async function fetchFreeModels() {
    try {
      const [models, training] = await Promise.all([
        ctx.client.model.list(),
        fetchGoTrainingFlags().catch(() => null),
      ])
      const free = filterFreeGoModels(models)
      setFreeItems(free.map((m) => ({ id: m.id, name: m.name, training: training ? training.get(m.id) : undefined })))
    } catch {
      setFreeItems(null)
    }
    paintChip()
  }

  async function refresh() {
    try {
      const [stats, rate, limitsOut] = await Promise.all([
        ctx.client.experimental.session.stats({
          from: Date.now() - days * DAY_MS,
          to: Date.now(),
        }),
        fetchUsdBrlRate(),
        ctx.client.experimental.usage
          .limits({})
          .then((out: any) => normalizeLimits(out))
          .catch(() => null),
      ])
      const costUSD = Number(stats?.cost) || 0

      // 1) Limites da conta: budget monetário (se existir) + os três medidores
      // Go (Janela de 5 horas, Semanal, Mensal), cada um com o % usado, como
      // no site do OpenCode Go.
      const budget = primaryBudget(limitsOut)
      const meters = limitsOut?.meters ?? []
      if (budget || meters.length > 0) {
        const lines: string[] = []
        let toneLevel = 0
        if (budget) {
          const remainingUSD = Math.max(0, (Number(budget.limit) || 0) - (Number(budget.spent) || 0))
          const pct = budgetPercentUsed(budget)
          lines.push(rate ? `Saldo: ${fmtBRL(remainingUSD * rate.rate)}` : `Saldo: ${fmtUSD(remainingUSD)}`)
          toneLevel = Math.max(toneLevel, pct >= 100 ? 2 : pct >= 80 ? 1 : 0)
        }
        for (const m of meters) {
          lines.push(`${m.label}: ${Math.round(m.percent)}% usado`)
          toneLevel = Math.max(toneLevel, m.limited || m.percent >= 90 ? 2 : m.percent >= 70 ? 1 : 0)
        }
        setLabel(lines.join('\n'))
        setTone(toneLevel === 2 ? 'danger' : toneLevel === 1 ? 'warning' : 'success')
      } else {
        // 2) Sem limites/budget da conta: gasto convertido / limite manual do usuário.
        if (rate) {
          // 3) Sem limites da conta: gasto convertido / limite manual do usuário.
          const spentBrl = costUSD * rate.rate
          if (budgetBrl && budgetBrl > 0) {
            const remaining = Math.max(0, budgetBrl - spentBrl)
            const pctUsed = spentBrl / budgetBrl
            setLabel(`Saldo: ${fmtBRL(remaining)}`)
            setTone(pctUsed >= 1 ? 'danger' : pctUsed >= 0.8 ? 'warning' : 'success')
          } else {
            setLabel(`Gasto ${days}d: ${fmtBRL(spentBrl)}`)
            setTone(undefined)
          }
        } else {
          setLabel(`Gasto ${days}d: ${fmtUSD(costUSD)}`)
          setTone(costUSD >= 50 ? 'danger' : costUSD >= 10 ? 'warning' : 'success')
        }
      }
    } catch {
      setLabel('Saldo: indisponível')
      setTone('danger')
    }
    paintChip()
  }

  void refresh()
  void fetchFreeModels()
  const timer = setInterval(() => void refresh(), 60_000)

  return () => {
    clearInterval(timer)
    if (typeof document !== 'undefined') {
      document.querySelectorAll('[data-opencode-balance="1"], [data-balance-tip="1"]').forEach((node) => node.remove())
    }
  }
}

export default Plugin.define({
  icons: { balance: BALANCE_ICON },
  i18n: {
    en: { balance: 'OpenCode spending (local)' },
    'pt-BR': { balance: 'Gastos do OpenCode (local)' },
  },
  setup: windowSetup,
})
