import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { exportFileName, transactionsToCsv } from './exportCsv'
import type { Transaction } from './types'

const tx = (partial: Partial<Transaction>): Transaction => ({
  id: 'x',
  date: '2026-11-12',
  description: 'Uber corrida centro',
  amount: -32.5,
  category: 'Transporte',
  ...partial,
})

describe('transactionsToCsv', () => {
  it('cabeçalho + formato brasileiro (data DD/MM/AAAA, valor com vírgula)', () => {
    const csv = transactionsToCsv([tx({}), tx({ date: '2026-11-05', description: 'Salário mensal', amount: 4200, category: 'Renda' })])
    expect(csv).toBe(
      [
        'data;descricao;valor;categoria',
        '05/11/2026;Salário mensal;4200,00;Renda',
        '12/11/2026;Uber corrida centro;-32,50;Transporte',
      ].join('\n'),
    )
  })

  it('ordena cronologicamente mesmo se a lista vier invertida', () => {
    const csv = transactionsToCsv([
      tx({ date: '2026-12-01', description: 'Dezembro' }),
      tx({ date: '2026-10-01', description: 'Outubro' }),
      tx({ date: '2026-11-01', description: 'Novembro' }),
    ])
    const descriptions = csv.split('\n').slice(1).map((l) => l.split(';')[1])
    expect(descriptions).toEqual(['Outubro', 'Novembro', 'Dezembro'])
  })

  it('escapa descrição com ;, aspas e quebra de linha', () => {
    const csv = transactionsToCsv([tx({ description: 'Mercado; "centro"\nfilial 2' })])
    expect(csv).toContain('"Mercado; ""centro""\nfilial 2"')
  })

  it('lista vazia exporta só o cabeçalho', () => {
    expect(transactionsToCsv([])).toBe('data;descricao;valor;categoria')
  })

  it('round-trip: exportar e reimportar preserva data, descrição, valor e categoria manual', () => {
    const original = [
      tx({ date: '2026-11-03', description: 'Supermercado; Boa Praça', amount: -486.32, category: 'Lazer' }),
      tx({ date: '2026-11-05', description: 'Salário mensal', amount: 4200, category: 'Renda' }),
      tx({}),
    ]
    const reparsed = parseCsv(transactionsToCsv(original))
    expect(reparsed.errors).toEqual([])
    expect(reparsed.transactions).toEqual(
      [...original]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ date, description, amount, category }) => ({ date, description, amount, category })),
    )
  })
})

describe('exportFileName', () => {
  it('reflete mês e categoria do filtro, sem acento', () => {
    expect(exportFileName({ month: '2026-11', category: 'Alimentação' })).toBe('lancamentos-2026-11-alimentacao.csv')
    expect(exportFileName({ month: '2026-11', category: 'todas' })).toBe('lancamentos-2026-11.csv')
    expect(exportFileName({ month: 'todos', category: 'todas' })).toBe('lancamentos-todos-os-meses.csv')
    expect(exportFileName({})).toBe('lancamentos-todos-os-meses.csv')
  })
})

describe('regressões 2026-12-18 (adversarial)', () => {
  it('descrição-fórmula é neutralizada e volta idêntica na reimportação', () => {
    const csv = transactionsToCsv([tx({ description: '=2+5+cmd' })])
    expect(csv).toContain("'=2+5+cmd")
    expect(parseCsv(csv).transactions[0].description).toBe('=2+5+cmd')
  })
  it('descrição com quebra de linha sobrevive ao round-trip', () => {
    const csv = transactionsToCsv([tx({ description: 'linha1\nlinha2' })])
    const r = parseCsv(csv)
    expect(r.errors).toEqual([])
    expect(r.transactions[0].description).toBe('linha1\nlinha2')
  })
})
