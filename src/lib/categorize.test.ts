import { describe, expect, it } from 'vitest'
import { categorize, normalize, toCategory } from './categorize'
import { byMonth, expensesByCategory, summarize } from './aggregate'
import type { Transaction } from './types'

describe('categorize', () => {
  it('reconhece categorias comuns, com ou sem acento', () => {
    expect(categorize('Supermercado Boa Praça', -100)).toBe('Alimentação')
    expect(categorize('UBER *TRIP', -30)).toBe('Transporte')
    expect(categorize('Aluguel apartamento', -1400)).toBe('Moradia')
    expect(categorize('Farmácia Drogasil', -50)).toBe('Saúde')
    expect(categorize('Netflix assinatura', -39.9)).toBe('Assinaturas')
    expect(categorize('Curso Udemy React', -54.9)).toBe('Educação')
  })
  it('salário/pix recebido positivo vira Renda; saída nunca vira Renda', () => {
    expect(categorize('Salário mensal', 4200)).toBe('Renda')
    expect(categorize('Pix recebido - freela', 650)).toBe('Renda')
    expect(categorize('Salário devolvido', -4200)).not.toBe('Renda')
  })
  it('desconhecido cai em Outros', () => {
    expect(categorize('Transferência XYZ 123', -10)).toBe('Outros')
  })
  it('normalize e toCategory ignoram acento/caixa', () => {
    expect(normalize('Alimentação')).toBe('alimentacao')
    expect(toCategory('saude')).toBe('Saúde')
    expect(toCategory('inventada')).toBe('Outros')
  })
})

const tx = (date: string, amount: number, category: Transaction['category']): Transaction => ({
  id: `${date}-${amount}`,
  date,
  description: 'x',
  amount,
  category,
})

describe('agregações', () => {
  const list = [
    tx('2026-10-05', 4000, 'Renda'),
    tx('2026-10-10', -500, 'Alimentação'),
    tx('2026-11-05', 4200, 'Renda'),
    tx('2026-11-10', -300, 'Alimentação'),
    tx('2026-11-12', -200, 'Transporte'),
  ]
  it('summarize separa entradas, saídas e saldo', () => {
    expect(summarize(list)).toEqual({ income: 8200, expenses: 1000, balance: 7200 })
  })
  it('byMonth ordena e totaliza por mês', () => {
    const months = byMonth(list)
    expect(months.map((m) => m.month)).toEqual(['2026-10', '2026-11'])
    expect(months[1]).toMatchObject({ income: 4200, expenses: 500, balance: 3700 })
  })
  it('expensesByCategory só saídas, maior primeiro', () => {
    expect(expensesByCategory(list)).toEqual([
      { category: 'Alimentação', total: 800 },
      { category: 'Transporte', total: 200 },
    ])
  })
})
