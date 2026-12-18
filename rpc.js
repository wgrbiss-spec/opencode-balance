/**
 * Contrato RPC do balance (servidor <-> GUI): a GUI não tem acesso à
 * credencial nem ao domínio `integration`; o servidor consulta o uso do Go
 * pela API pública e devolve os medidores já normalizados.
 *
 * A definição é espelhada no bundle da GUI (`src/gui.ts`), que não importa
 * este arquivo em runtime.
 */
import { Rpc } from '@opencode/plugin/rpc'

const empty = { type: 'object', properties: {}, required: [], additionalProperties: false }

export const BalanceGo = Rpc.define({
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
