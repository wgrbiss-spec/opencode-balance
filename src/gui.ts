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
import { Rpc } from '@opencode/plugin/rpc'
import { createSignal } from 'solid-js'
import { fetchUsdBrlRate } from '../lib/exchange.js'
import { fetchGoTrainingFlags, filterFreeGoModels, withTrainingFlags } from '../lib/freeModels.js'
import { budgetPercentUsed, formatReset, normalizeLimits, primaryBudget } from '../lib/limits.js'
import { retryOperation } from '../lib/retry.js'

// Espelho de `../rpc.js` (o bundle da GUI não importa arquivos do pacote).
const empty = { type: 'object', properties: {}, required: [], additionalProperties: false }
const BalanceGo = Rpc.define({
  id: 'balance-go',
  methods: {
    usage: {
      input: empty,
      output: {
        type: 'object',
        properties: {
          meters: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                label: { type: 'string' },
                percent: { type: 'number' },
                limited: { type: 'boolean' },
                resetsAt: { type: 'number' },
              },
              required: ['name', 'label', 'percent', 'limited', 'resetsAt'],
              additionalProperties: false,
            },
          },
          error: { type: 'string' },
        },
        required: ['meters'],
        additionalProperties: false,
      },
    },
  },
  events: {},
})

const BALANCE_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="display:block;flex:none" aria-hidden="true"><path d="M2.5 4a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 13.5 4v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 12V4Z" stroke="currentColor" stroke-width="1.3"/><path d="M2.5 6h11" stroke="currentColor" stroke-width="1.3"/><circle cx="11.2" cy="9.6" r="1.1" fill="currentColor"/></svg>`

const DAY_MS = 86_400_000

// Medidores consultados a cada 60 s, um para cada bolinha do chip.
const METERS = [
  { name: 'rolling', label: 'Janela de 5 horas' },
  { name: 'weekly', label: 'Semanal' },
  { name: 'monthly', label: 'Mensal' },
] as const

function windowSetup(ctx: any) {
  const days = Math.min(365, Math.max(1, Math.round(Number(ctx.options?.days) || 30)))
  const [label, setLabel] = createSignal(`Saldo ${days}d: …`)
  const [tone, setTone] = createSignal<'success' | 'warning' | 'danger' | undefined>(undefined)
  const [freeItems, setFreeItems] = createSignal<Array<{ id: string; name: string; training?: boolean }> | null>(null)
  // Status por linha do chip (um por medidor): (ONLINE) verde = consulta de 60 s funcionando
  // para aquele medidor, vermelho = offline/falhando (retentando).
  const initiallyOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
  const [meterOnline, setMeterOnline] = createSignal<Record<string, boolean>>(
    Object.fromEntries(METERS.map((m) => [m.name, initiallyOnline])),
  )
  const setAllMeters = (on: boolean) =>
    setMeterOnline(Object.fromEntries(METERS.map((m) => [m.name, on])))
  const setMetersFromLimits = (limits: ReturnType<typeof normalizeLimits>) => {
    const present = new Set((limits?.meters ?? []).map((m) => m.name))
    setMeterOnline(Object.fromEntries(METERS.map((m) => [m.name, present.has(m.name)])))
  }

  let disposed = false
  let refreshRunning = false
  let freeRunning = false
  let lastLimits: ReturnType<typeof normalizeLimits> = null
  // Tooltip da data de reinício por medidor (rótulo -> texto), montado no
  // refresh junto das linhas: a linha visível mostra só data/hora, e o
  // informativo completo (com segundos e quanto falta) só aparece no hover.
  let resetTips: Record<string, string> = {}

  const budgetBrl = Number(ctx.options?.budgetBRL ?? ctx.options?.budgetBrl) || null
  const fmtBRL = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
  const fmtUSD = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(v)
  const formatTimeUntil = (ms: number) => {
    if (!ms) return ''
    const diff = ms - Date.now()
    if (diff <= 0) return 'horário já atingido'
    const mins = Math.floor(diff / 60_000)
    if (mins < 1) return 'em menos de 1 min'
    const days = Math.floor(mins / 1440)
    const hours = Math.floor((mins % 1440) / 60)
    const restMins = mins % 60
    return days > 0 ? `em ${days}d ${hours}h` : hours > 0 ? `em ${hours}h ${restMins}min` : `em ${restMins}min`
  }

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

  function makeStatusDot(kind: string) {
    const dot = document.createElement('span')
    dot.setAttribute('data-status', kind)
    dot.setAttribute('role', 'img')
    dot.textContent = '(offline)'
    dot.style.cssText =
      'display:inline-block;flex:none;font-size:10px;font-weight:700;line-height:1;' +
      'color:#dc2626;pointer-events:auto;cursor:default'
    dot.addEventListener('mouseenter', () => showTip(dot))
    dot.addEventListener('mouseleave', hideTip)
    dot.addEventListener('focus', () => showTip(dot))
    dot.addEventListener('blur', hideTip)
    return dot
  }

  function ensureChip() {
    if (typeof document === 'undefined' || !document.body) return null
    const existing = document.querySelector('button[data-opencode-balance="1"], div[data-opencode-balance="1"]')
    if (existing) {
      // Sem title no chip: o tooltip nativo do ancestral aparecia junto da
      // dica customizada ao passar o mouse sobre um modelo grátis (as linhas
      // têm pointer-events:auto, o chip não).
      existing.removeAttribute('title')
      // Chip de versão anterior (bolinhas fora das linhas): remove só as
      // antigas — as que já estão dentro das linhas são as novas, ficam.
      const main = existing.querySelector('[data-main="1"]') as HTMLElement | null
      const dotsHost = existing.querySelector('[data-dots="1"]')
      let migrated = false
      if (dotsHost) {
        dotsHost.remove()
        migrated = true
      }
      existing.querySelectorAll('[data-status]').forEach((n) => {
        if (!main?.contains(n)) {
          n.remove()
          migrated = true
        }
      })
      if (migrated && main) delete main.dataset.key
      if (main?.parentElement === existing) {
        const row = document.createElement('span')
        row.style.cssText = 'display:flex;align-items:flex-start;gap:6px'
        existing.insertBefore(row, main)
        row.appendChild(main)
      }
      return existing as HTMLElement
    }
    const chip = document.createElement('div')
    chip.setAttribute('data-opencode-balance', '1')
    chip.setAttribute('role', 'status')
    chip.innerHTML =
      `<span data-row="1" style="display:flex;align-items:flex-start;gap:6px">` +
      `<span data-main="1" style="display:block;white-space:pre-line;line-height:1.35;text-align:left">${label()}</span></span>` +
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
    const span = chip.querySelector('[data-main="1"]') as HTMLElement | null
    if (span && span.dataset.key !== text) {
      span.dataset.key = text
      span.textContent = ''
      const rawLines = text.split('\n')
      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i]
        const meter = METERS.find((m) => line.startsWith(`${m.label}:`))
        const lineSpan = document.createElement('span')
        if (meter) {
          // Status centrado verticalmente em relação às duas linhas do campo
          // (rótulo + data/hora), para pertencer visualmente ao bloco inteiro.
          lineSpan.style.cssText = 'display:flex;align-items:center;gap:6px;pointer-events:auto'
          lineSpan.setAttribute('data-meter', meter.name)
          // Hover em qualquer parte do bloco do medidor (status, rótulo ou
          // data/hora) mostra o mesmo informativo completo do reinício.
          lineSpan.addEventListener('mouseenter', () => showTip(lineSpan))
          lineSpan.addEventListener('mouseleave', hideTip)
          lineSpan.addEventListener('focus', () => showTip(lineSpan))
          lineSpan.addEventListener('blur', hideTip)
          lineSpan.appendChild(makeStatusDot(meter.name))
          // Coluna do medidor: rótulo e, logo abaixo, só a data/hora do
          // reinício (sem o rótulo "Reinicia:", que repetido 3x pesava no
          // chip) — os dois começando no mesmo alinhamento (após o status).
          const col = document.createElement('span')
          col.style.cssText = 'display:block;min-width:0'
          const txt = document.createElement('span')
          txt.style.display = 'block'
          txt.textContent = line
          txt.addEventListener('mouseenter', () => showTip(txt))
          txt.addEventListener('mouseleave', hideTip)
          txt.addEventListener('focus', () => showTip(txt))
          txt.addEventListener('blur', hideTip)
          col.appendChild(txt)
          const next = rawLines[i + 1]
          if (next !== undefined && !METERS.some((mm) => next.startsWith(`${mm.label}:`))) {
            const resetDate = document.createElement('span')
            resetDate.style.cssText = 'display:block;font-size:11px;opacity:.75'
            resetDate.textContent = next
            const tipText = resetTips[meter.label]
            if (tipText) {
              resetDate.setAttribute('data-tip', tipText)
              resetDate.setAttribute('aria-label', tipText)
              // O chip tem pointer-events:none; a data precisa reativar para
              // receber o hover e mostrar o informativo do reinício.
              resetDate.style.pointerEvents = 'auto'
              resetDate.style.cursor = 'default'
              resetDate.addEventListener('mouseenter', () => showTip(resetDate))
              resetDate.addEventListener('mouseleave', hideTip)
              resetDate.addEventListener('focus', () => showTip(resetDate))
              resetDate.addEventListener('blur', hideTip)
            }
            col.appendChild(resetDate)
            i++
          }
          lineSpan.appendChild(col)
        } else {
          lineSpan.style.display = 'block'
          lineSpan.textContent = line
        }
        span.appendChild(lineSpan)
      }
    }
    for (const m of METERS) {
      const dot = chip.querySelector(`[data-status="${m.name}"]`) as HTMLElement | null
      if (!dot) continue
      const on = meterOnline()[m.name] ?? false
      const label = on ? '(ONLINE)' : '(offline)'
      if (dot.textContent !== label) dot.textContent = label
      const fg = on ? '#16a34a' : '#dc2626'
      if (dot.style.color !== fg) dot.style.color = fg
      const statusText = on
        ? 'online — consulta de 60 s funcionando'
        : 'offline — sem consulta funcionando (retentando 5x a cada 10 s e a cada 60 s)'
      const resetTip = resetTips[m.label]
      const tipText = resetTip ? `${resetTip} • Status: ${statusText}` : `${m.label}: ${statusText}`
      if (dot.getAttribute('data-tip') !== tipText) {
        dot.setAttribute('data-tip', tipText)
        dot.setAttribute('aria-label', tipText)
      }
      // Mesmo informativo em todo o contexto do medidor (bloco, rótulo e
      // data/hora), atualizado a cada paint para acompanhar status/reinício.
      const row = chip.querySelector(`[data-meter="${m.name}"]`) as HTMLElement | null
      if (row) {
        if (row.getAttribute('data-tip') !== tipText) {
          row.setAttribute('data-tip', tipText)
          row.setAttribute('aria-label', tipText)
        }
        row.querySelectorAll('span').forEach((n) => {
          if (n.getAttribute('data-tip') !== tipText) {
            n.setAttribute('data-tip', tipText)
            n.setAttribute('aria-label', tipText)
          }
        })
      }
    }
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
  // janela e a cada refresh de 60 s (acompanham as trocas diárias do
  // provedor, sem scraping). Antes a busca rodava só na abertura: se aquela
  // chamada falhasse, `training` ficava undefined e as cores nunca voltavam.
  // Vermelho = usa dados para treinamento; verde = não usa; neutro = não informado.
  // Retentativa: até 5 tentativas a cada 10 s; se falhar tudo, mantém a lista
  // já exibida e o ciclo de 60 s (e o evento `online`) tenta de novo.
  let lastTraining = new Map<string, boolean>()
  async function fetchFreeModels() {
    if (freeRunning || disposed) return
    freeRunning = true
    try {
      const items = await retryOperation(
        async () => {
          const [models, training] = await Promise.all([
            ctx.client.model.list(),
            fetchGoTrainingFlags().catch(() => null),
          ])
          if (training && training.size > 0) lastTraining = training
          const free = withTrainingFlags(filterFreeGoModels(models), lastTraining)
          const mapped = free.map((m) => ({ id: m.id, name: m.name, training: m.training }))
          setFreeItems(mapped)
          // Só conta como sucesso quando as cores vieram; senão retenta.
          return lastTraining.size > 0 ? mapped : null
        },
        { isDisposed: () => disposed },
      )
      if (items === null && freeItems() === null) setFreeItems(null)
    } catch {
      if (freeItems() === null) setFreeItems(null)
    } finally {
      freeRunning = false
    }
    if (!disposed) paintChip()
  }

  async function refresh() {
    if (refreshRunning || disposed) return
    refreshRunning = true
    try {
      // Limites (janela de 5 horas/semanal/mensal): até 5 tentativas a cada
      // 10 s; se falhar tudo, mantém os últimos medidores exibidos e o ciclo
      // de 60 s (e o evento `online`) tenta de novo, sem desistir.
      // Quando a rota oficial do Console devolve null (location não
      // assinada), cai para o uso do Go consultado pelo servidor via RPC
      // com a credencial local do provedor opencode (só há medidores lá).
      const fetchLimits = async () => {
        try {
          const official = normalizeLimits(await ctx.client.experimental.usage.limits({}))
          if (official && (official.meters.length > 0 || official.budgets.length > 0)) return official
        } catch {
          // tenta o RPC do servidor
        }
        try {
          const out = await ctx.client.rpc(BalanceGo).usage({})
          if (out && Array.isArray(out.meters) && out.meters.length > 0) return { meters: out.meters, budgets: [] }
        } catch {
          // sem servidor/credencial: fica sem medidores
        }
        return null
      }
      const freshLimits = retryOperation(fetchLimits, { isDisposed: () => disposed })
      const [stats, rate, fresh] = await Promise.all([
        ctx.client.experimental.session.stats({
          from: Date.now() - days * DAY_MS,
          to: Date.now(),
        }),
        fetchUsdBrlRate(),
        freshLimits,
      ])
      const limitsOut = fresh ?? lastLimits
      if (fresh) {
        lastLimits = fresh
        setMetersFromLimits(fresh)
      } else {
        setAllMeters(false)
      }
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
        const nextTips: Record<string, string> = {}
        for (const m of meters) {
          lines.push(`${m.label}: ${Math.round(m.percent)}% usado`)
          // Visível só a data/hora (sem segundos); o completo vai no tooltip.
          lines.push(formatReset(m.resetsAt, false))
          nextTips[m.label] = m.resetsAt
            ? `${m.label} reinicia em ${formatReset(m.resetsAt)} (${formatTimeUntil(m.resetsAt)}) — nesse horário o medidor zera e volta a aceitar uso`
            : `${m.label}: sem horário de reinício informado pela API`
          toneLevel = Math.max(toneLevel, m.limited || m.percent >= 90 ? 2 : m.percent >= 70 ? 1 : 0)
        }
        resetTips = nextTips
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
      setAllMeters(false)
    } finally {
      refreshRunning = false
    }
    if (!disposed) paintChip()
  }

  void refresh()
  void fetchFreeModels()
  const timer = setInterval(() => {
    void refresh()
    void fetchFreeModels()
  }, 60_000)
  // Internet voltou: retenta na hora em vez de esperar o próximo ciclo de 60 s.
  const onOnline = () => {
    setAllMeters(true)
    paintChip()
    void refresh()
    void fetchFreeModels()
  }
  const onOffline = () => {
    setAllMeters(false)
    paintChip()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
  }

  return () => {
    disposed = true
    clearInterval(timer)
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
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
