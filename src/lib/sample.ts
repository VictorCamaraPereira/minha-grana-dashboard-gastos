import { categorize } from './categorize'
import type { Transaction } from './types'

/**
 * Dados 100% FICTÍCIOS de demonstração (nunca dado financeiro real).
 * Gerados nos últimos 3 meses pra demo sempre parecer atual.
 */
const TEMPLATE: Array<[day: number, description: string, amount: number]> = [
  [5, 'Salário mensal', 4200],
  [7, 'Pix recebido - freela site', 650],
  [3, 'Supermercado Boa Praça', -486.32],
  [10, 'Mercado Livre - fone bluetooth', -189.9],
  [12, 'Uber corrida centro', -32.5],
  [14, 'Posto Shell gasolina', -180],
  [15, 'Aluguel apartamento', -1400],
  [16, 'Enel energia elétrica', -142.77],
  [17, 'Internet Vivo Fibra', -119.9],
  [18, 'Farmácia Drogasil', -86.4],
  [19, 'iFood delivery jantar', -74.8],
  [20, 'Netflix assinatura', -39.9],
  [20, 'Spotify assinatura', -21.9],
  [21, 'Academia SmartFit', -99.9],
  [22, 'Curso Udemy React', -54.9],
  [24, 'Cinema ingresso', -48],
  [26, 'Padaria do bairro', -36.25],
  [28, '99app corrida', -27.9],
]

export function sampleTransactions(now = new Date()): Transaction[] {
  const result: Transaction[] = []
  for (let offset = 2; offset >= 0; offset--) {
    const base = new Date(now.getFullYear(), now.getMonth() - offset, 1)
    const year = base.getFullYear()
    const month = base.getMonth() + 1
    // variaçãozinha por mês pra evolução não ficar idêntica
    const factor = offset === 2 ? 0.92 : offset === 1 ? 1.08 : 1
    for (const [day, description, amount] of TEMPLATE) {
      const value = Math.round(amount * (amount < 0 ? factor : 1) * 100) / 100
      result.push({
        id: `demo-${year}-${month}-${day}-${description}`,
        date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        description: `[DEMO] ${description}`,
        amount: value,
        category: categorize(description, value),
        isDemo: true,
      })
    }
  }
  return result.sort((a, b) => b.date.localeCompare(a.date))
}

export const SAMPLE_CSV = `data;descricao;valor
05/11/2026;Salário mensal;4.200,00
03/11/2026;Supermercado Boa Praça;-486,32
12/11/2026;Uber corrida centro;-32,50
15/11/2026;Aluguel apartamento;-1.400,00
20/11/2026;Netflix assinatura;-39,90`
