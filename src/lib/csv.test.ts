import { describe, expect, it } from 'vitest'
import { detectDelimiter, parseAmount, parseCsv, parseDate, splitCsvLine } from './csv'

describe('parseAmount', () => {
  it('formato BR com milhar e vírgula decimal', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56)
    expect(parseAmount('-486,32')).toBe(-486.32)
  })
  it('formato US com ponto decimal', () => {
    expect(parseAmount('123.45')).toBe(123.45)
    expect(parseAmount('-32.50')).toBe(-32.5)
  })
  it('R$, parênteses negativo e sinal +', () => {
    expect(parseAmount('R$ 89,90')).toBe(89.9)
    expect(parseAmount('(45,00)')).toBe(-45)
    expect(parseAmount('+500')).toBe(500)
  })
  it('milhar puro sem decimal e inválido', () => {
    expect(parseAmount('1.400')).toBe(1400)
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('')).toBeNull()
  })
})

describe('parseDate', () => {
  it('aceita DD/MM/YYYY, DD-MM-YYYY e ISO', () => {
    expect(parseDate('05/11/2026')).toBe('2026-11-05')
    expect(parseDate('5-11-2026')).toBe('2026-11-05')
    expect(parseDate('2026-11-05')).toBe('2026-11-05')
  })
  it('rejeita data impossível / texto', () => {
    expect(parseDate('32/13/2026')).toBeNull()
    expect(parseDate('ontem')).toBeNull()
  })
})

describe('delimitador e aspas', () => {
  it('detecta ; e ,', () => {
    expect(detectDelimiter('data;descricao;valor')).toBe(';')
    expect(detectDelimiter('date,description,amount')).toBe(',')
  })
  it('respeita campo entre aspas com delimitador dentro', () => {
    expect(splitCsvLine('2026-11-05;"Mercado; centro";-50,00', ';')).toEqual([
      '2026-11-05',
      'Mercado; centro',
      '-50,00',
    ])
  })
})

describe('parseCsv', () => {
  it('CSV brasileiro com ; e cabeçalho em português', () => {
    const r = parseCsv(
      'data;descricao;valor\n05/11/2026;Salário mensal;4.200,00\n03/11/2026;Supermercado;-486,32',
    )
    expect(r.delimiter).toBe(';')
    expect(r.errors).toEqual([])
    expect(r.transactions).toHaveLength(2)
    expect(r.transactions[0]).toMatchObject({ date: '2026-11-05', amount: 4200, category: 'Renda' })
    expect(r.transactions[1]).toMatchObject({ amount: -486.32, category: 'Alimentação' })
  })

  it('CSV com , e cabeçalho em inglês', () => {
    const r = parseCsv('date,description,amount\n2026-11-12,Uber ride,-32.50')
    expect(r.delimiter).toBe(',')
    expect(r.transactions[0]).toMatchObject({ amount: -32.5, category: 'Transporte' })
  })

  it('sem cabeçalho assume data;descrição;valor', () => {
    const r = parseCsv('15/11/2026;Aluguel;-1.400,00')
    expect(r.transactions[0]).toMatchObject({ description: 'Aluguel', category: 'Moradia' })
  })

  it('coluna categoria explícita manda na automática', () => {
    const r = parseCsv('data;descricao;valor;categoria\n10/11/2026;Mercado Livre fone;-189,90;Lazer')
    expect(r.transactions[0].category).toBe('Lazer')
  })

  it('linha ruim vira erro, resto importa', () => {
    const r = parseCsv('data;descricao;valor\nxx;Quebrado;-10,00\n05/11/2026;Salário;1000,00')
    expect(r.transactions).toHaveLength(1)
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0]).toContain('Linha 2')
  })

  it('arquivo vazio', () => {
    expect(parseCsv('').errors).toEqual(['Arquivo vazio.'])
  })
})

describe('regressões 2026-12-18 (adversarial)', () => {
  it('data que não existe no calendário é rejeitada', () => {
    expect(parseDate('31/02/2026')).toBeNull()
    expect(parseDate('29/02/2025')).toBeNull()
    expect(parseDate('29/02/2024')).toBe('2024-02-29')
    expect(parseDate('2026-13-40')).toBeNull()
    expect(parseDate('2026-00-10')).toBeNull()
    expect(parseDate('2026-02-31')).toBeNull()
  })
  it('sinal duplicado não inverte o valor em silêncio', () => {
    expect(parseAmount('--5')).toBeNull()
    expect(parseAmount('(-45,00)')).toBeNull()
    expect(parseAmount('1e5')).toBeNull()
    expect(parseAmount('-5')).toBe(-5)
  })
  it('campo entre aspas com quebra de linha importa inteiro', () => {
    const r = parseCsv('data;descricao;valor\n05/01/2026;"linha1\nlinha2";-10,50')
    expect(r.errors).toEqual([])
    expect(r.transactions[0].description).toBe('linha1\nlinha2')
  })
})
