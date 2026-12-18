import { describe, expect, it } from 'vitest'
import { dedupeImport, transactionHash, transactionKey } from './dedupe'

const uber = { date: '2026-11-12', description: 'Uber corrida centro', amount: -32.5 }
const mercado = { date: '2026-11-03', description: 'Supermercado Boa Praça', amount: -486.32 }
const salario = { date: '2026-11-05', description: 'Salário mensal', amount: 4200 }

describe('transactionKey / transactionHash', () => {
  it('mesmo lançamento gera mesma chave e mesmo hash', () => {
    expect(transactionKey(uber)).toBe(transactionKey({ ...uber }))
    expect(transactionHash(uber)).toBe(transactionHash({ ...uber }))
    expect(transactionHash(uber)).toMatch(/^[0-9a-f]{8}$/)
  })

  it('ignora acento, caixa e espaço duplicado na descrição', () => {
    const variant = { ...mercado, description: '  SUPERMERCADO   boa praca ' }
    expect(transactionKey(variant)).toBe(transactionKey(mercado))
    expect(transactionHash(variant)).toBe(transactionHash(mercado))
  })

  it('valor é comparado em centavos (ruído de float não duplica)', () => {
    expect(transactionKey({ ...uber, amount: -32.5000000001 })).toBe(transactionKey(uber))
  })

  it('data, descrição ou valor diferentes geram hash diferente', () => {
    expect(transactionHash({ ...uber, date: '2026-11-13' })).not.toBe(transactionHash(uber))
    expect(transactionHash({ ...uber, description: 'Uber aeroporto' })).not.toBe(transactionHash(uber))
    expect(transactionHash({ ...uber, amount: -32.51 })).not.toBe(transactionHash(uber))
    expect(transactionHash({ ...uber, amount: 32.5 })).not.toBe(transactionHash(uber))
  })
})

describe('dedupeImport', () => {
  it('reimportar o mesmo arquivo ignora tudo', () => {
    const existing = [uber, mercado, salario]
    const r = dedupeImport(existing, [uber, mercado, salario])
    expect(r.toImport).toEqual([])
    expect(r.duplicates).toHaveLength(3)
    expect(r.duplicateFlags).toEqual([true, true, true])
  })

  it('arquivo com parte nova e parte repetida importa só o novo', () => {
    const novo = { date: '2026-11-20', description: 'Netflix assinatura', amount: -39.9 }
    const r = dedupeImport([uber, mercado], [uber, novo, mercado])
    expect(r.toImport).toEqual([novo])
    expect(r.duplicates).toEqual([uber, mercado])
    expect(r.duplicateFlags).toEqual([true, false, true])
  })

  it('repetido legítimo no mesmo arquivo entra na primeira importação', () => {
    // duas corridas iguais no mesmo dia: as duas são reais
    const r = dedupeImport([], [uber, uber])
    expect(r.toImport).toHaveLength(2)
    expect(r.duplicates).toEqual([])
  })

  it('conta ocorrências: já tem 1, arquivo traz 2 iguais, importa 1 e ignora 1', () => {
    const r = dedupeImport([uber], [uber, uber])
    expect(r.toImport).toHaveLength(1)
    expect(r.duplicates).toHaveLength(1)
    expect(r.duplicateFlags).toEqual([true, false])
  })

  it('descrição com acento/caixa diferente ainda conta como duplicado', () => {
    const r = dedupeImport([mercado], [{ ...mercado, description: 'supermercado boa praca' }])
    expect(r.toImport).toEqual([])
    expect(r.duplicates).toHaveLength(1)
  })

  it('sem nada existente importa tudo; arquivo vazio não importa nada', () => {
    expect(dedupeImport([], [uber, salario]).toImport).toHaveLength(2)
    expect(dedupeImport([uber], [])).toEqual({ toImport: [], duplicates: [], duplicateFlags: [] })
  })
})
