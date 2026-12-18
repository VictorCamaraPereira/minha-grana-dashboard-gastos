import { describe, expect, it } from 'vitest'
import { budgetForCategory, budgetsByCategory, parseBudgetInput, resolveBudgetMonth } from './budget'
import type { Transaction } from './types'

const tx = (date: string, amount: number, category: Transaction['category']): Transaction => ({
  id: `${date}-${amount}-${category}`,
  date,
  description: 'x',
  amount,
  category,
})

describe('budgetForCategory', () => {
  it('sem limite (ou limite inválido) é sem-orcamento', () => {
    expect(budgetForCategory('Lazer', 100).status).toBe('sem-orcamento')
    expect(budgetForCategory('Lazer', 100, 0).status).toBe('sem-orcamento')
    expect(budgetForCategory('Lazer', 100, -50).status).toBe('sem-orcamento')
    expect(budgetForCategory('Lazer', 100).percent).toBeUndefined()
  })

  it('abaixo de 80% tá ok, com percentual e sobra certos', () => {
    const b = budgetForCategory('Alimentação', 400, 1000)
    expect(b).toMatchObject({ status: 'ok', percent: 40, barPercent: 40, remaining: 600 })
  })

  it('de 80% até bater o limite é atenção (inclusive 100% exato)', () => {
    expect(budgetForCategory('Alimentação', 800, 1000).status).toBe('atencao')
    const full = budgetForCategory('Alimentação', 1000, 1000)
    expect(full.status).toBe('atencao')
    expect(full.remaining).toBe(0)
  })

  it('passou do limite é estourado, sobra negativa e barra travada em 100', () => {
    const b = budgetForCategory('Alimentação', 1250, 1000)
    expect(b).toMatchObject({ status: 'estourado', percent: 125, barPercent: 100, remaining: -250 })
  })
})

describe('budgetsByCategory', () => {
  const list = [
    tx('2026-11-05', 4200, 'Renda'),
    tx('2026-11-10', -900, 'Alimentação'),
    tx('2026-11-12', -200, 'Transporte'),
    tx('2026-11-15', -1400, 'Moradia'),
  ]

  it('inclui todas as categorias de gasto (menos Renda), mesmo sem gasto', () => {
    const budgets = budgetsByCategory(list, {})
    expect(budgets).toHaveLength(9)
    expect(budgets.some((b) => b.category === 'Renda')).toBe(false)
    expect(budgets.find((b) => b.category === 'Saúde')).toMatchObject({ spent: 0, status: 'sem-orcamento' })
  })

  it('só conta saída: entrada na categoria não abate o gasto', () => {
    const budgets = budgetsByCategory([...list, tx('2026-11-20', 100, 'Alimentação')], {})
    expect(budgets.find((b) => b.category === 'Alimentação')?.spent).toBe(900)
  })

  it('ordena estourado primeiro, depois atenção, depois maior gasto', () => {
    const budgets = budgetsByCategory(list, { Alimentação: 800, Transporte: 220, Moradia: 2000 })
    expect(budgets.slice(0, 3).map((b) => [b.category, b.status])).toEqual([
      ['Alimentação', 'estourado'],
      ['Transporte', 'atencao'],
      ['Moradia', 'ok'],
    ])
  })
})

describe('resolveBudgetMonth', () => {
  const list = [tx('2026-10-05', -10, 'Lazer'), tx('2026-11-05', -10, 'Lazer')]

  it('mês filtrado manda', () => {
    expect(resolveBudgetMonth('2026-10', list)).toBe('2026-10')
  })

  it('"todos" usa o mês mais recente com lançamento', () => {
    expect(resolveBudgetMonth('todos', list)).toBe('2026-11')
  })

  it('sem lançamento usa o mês atual', () => {
    expect(resolveBudgetMonth('todos', [], new Date(2026, 11, 18))).toBe('2026-12')
  })
})

describe('parseBudgetInput', () => {
  it('aceita formatos BR e remove com vazio', () => {
    expect(parseBudgetInput('500')).toBe(500)
    expect(parseBudgetInput('500,00')).toBe(500)
    expect(parseBudgetInput('1.234,56')).toBe(1234.56)
    expect(parseBudgetInput('R$ 300')).toBe(300)
    expect(parseBudgetInput('')).toBeUndefined()
    expect(parseBudgetInput('   ')).toBeUndefined()
  })

  it('inválido ou não-positivo retorna null (não mexe no orçamento)', () => {
    expect(parseBudgetInput('abc')).toBeNull()
    expect(parseBudgetInput('0')).toBeNull()
    expect(parseBudgetInput('-100')).toBeNull()
  })
})
