import { categorize, normalize, toCategory } from './categorize'
import type { ParseResult } from './types'

/** Detecta ; ou , contando ocorrências fora de aspas na primeira linha útil. */
export function detectDelimiter(text: string): ';' | ',' {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? ''
  let semis = 0
  let commas = 0
  let inQuotes = false
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes
    if (!inQuotes && ch === ';') semis++
    if (!inQuotes && ch === ',') commas++
  }
  return semis >= commas ? ';' : ','
}

/** Divide uma linha CSV respeitando aspas duplas ("" = aspas escapada). */
export function splitCsvLine(line: string, delimiter: ';' | ','): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

/**
 * Aceita: 1.234,56 | -123,45 | 123.45 | R$ 89,90 | (45,00) | +500
 * Retorna null se não der pra entender.
 */
export function parseAmount(raw: string): number | null {
  let s = raw.trim().replace(/R\$\s*/gi, '').replace(/\s/g, '')
  if (!s) return null
  let negative = false
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true
    s = s.slice(1, -1)
  }
  // Sinal duplicado/confuso ("--5", "+-5", "(-5)") é inválido — antes
  // "--5" virava +5 (sinal invertido em silêncio).
  if (/^[+-]/.test(s) && negative) return null
  if (/^[+-]{2,}/.test(s)) return null
  if (s.startsWith('-')) negative = true
  s = s.replace(/^[+-]/, '')
  // Só dígitos e separadores: barra "1e5", "0x10", "12abc" etc.
  if (!/^[\d.,]+$/.test(s)) return null

  if (s.includes(',')) {
    // formato BR: ponto é milhar, vírgula é decimal
    s = s.replace(/\./g, '').replace(',', '.')
  }
  // sem vírgula: ponto já é decimal (123.45) — ou milhar puro (1.234)
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '')
  }
  const value = Number(s)
  if (!Number.isFinite(value)) return null
  return negative ? -value : value
}

/** Data existe no calendário? (31/02 e 29/02 em ano não bissexto não.) */
function dataReal(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false
  const diasNoMes = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return day <= diasNoMes
}

/** Aceita DD/MM/YYYY, DD-MM-YYYY e YYYY-MM-DD. Retorna ISO ou null. */
export function parseDate(raw: string): string | null {
  const s = raw.trim()
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) {
    const [, y, mo, d] = m
    if (!dataReal(Number(y), Number(mo), Number(d))) return null
    return `${y}-${mo}-${d}`
  }
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/)
  if (m) {
    const [, d, mo, y] = m
    const day = Number(d)
    const month = Number(mo)
    if (!dataReal(Number(y), month, day)) return null
    return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  return null
}

const DATE_HEADERS = ['data', 'date', 'dia']
const DESC_HEADERS = ['descricao', 'description', 'historico', 'lancamento', 'detalhe', 'memo', 'nome']
const AMOUNT_HEADERS = ['valor', 'amount', 'quantia', 'total', 'montante']
const CATEGORY_HEADERS = ['categoria', 'category']

function findColumn(headers: string[], candidates: string[]): number {
  return headers.findIndex((h) => candidates.includes(normalize(h)))
}

/**
 * Importa extrato em formato flexível:
 * - delimitador ; ou , (detectado)
 * - com ou sem cabeçalho (sem cabeçalho assume data;descrição;valor)
 * - coluna de categoria opcional; sem ela, categoriza por palavra-chave
 * Linhas inválidas viram erro legível, não quebram a importação inteira.
 */
/**
 * Divide o texto em registros CSV respeitando aspas: quebra de linha
 * dentro de campo entre aspas NÃO separa registro (antes, descrição
 * exportada com \n se perdia na reimportação). Devolve também a linha
 * física onde cada registro começa, pra mensagem de erro bater.
 */
function splitCsvRecords(text: string): { record: string; lineNo: number }[] {
  const records: { record: string; lineNo: number }[] = []
  let current = ''
  let inQuotes = false
  let line = 1
  let startLine = 1
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '""'
        i++
      } else {
        inQuotes = !inQuotes
        current += ch
      }
    } else if (ch === '\n' && !inQuotes) {
      if (current.trim().length > 0) records.push({ record: current, lineNo: startLine })
      current = ''
      line++
      startLine = line
    } else {
      if (ch === '\n') line++
      if (ch !== '\r' || inQuotes) current += ch
    }
  }
  if (current.trim().length > 0) records.push({ record: current, lineNo: startLine })
  return records
}

export function parseCsv(text: string): ParseResult {
  const delimiter = detectDelimiter(text)
  const records = splitCsvRecords(text)
  const lines = records.map((r) => r.record)
  const errors: string[] = []
  const transactions: ParseResult['transactions'] = []
  if (lines.length === 0) return { transactions, errors: ['Arquivo vazio.'], delimiter }

  const firstCells = splitCsvLine(lines[0], delimiter)
  const dateCol = findColumn(firstCells, DATE_HEADERS)
  const descCol = findColumn(firstCells, DESC_HEADERS)
  const amountCol = findColumn(firstCells, AMOUNT_HEADERS)
  const categoryCol = findColumn(firstCells, CATEGORY_HEADERS)
  const hasHeader = dateCol >= 0 || descCol >= 0 || amountCol >= 0

  const cols = hasHeader
    ? {
        date: dateCol >= 0 ? dateCol : 0,
        desc: descCol >= 0 ? descCol : 1,
        amount: amountCol >= 0 ? amountCol : 2,
        category: categoryCol,
      }
    : { date: 0, desc: 1, amount: 2, category: 3 }

  const start = hasHeader ? 1 : 0
  for (let i = start; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter)
    const lineNo = records[i].lineNo
    const date = parseDate(cells[cols.date] ?? '')
    // Desfaz a proteção anti-fórmula do export ('=... -> =...) pra
    // descrição voltar idêntica na reimportação.
    const description = (cells[cols.desc] ?? '').trim().replace(/^'([=+\-@])/, '$1')
    const amount = parseAmount(cells[cols.amount] ?? '')
    if (!date) {
      errors.push(`Linha ${lineNo}: data não reconhecida ("${cells[cols.date] ?? ''}").`)
      continue
    }
    if (!description) {
      errors.push(`Linha ${lineNo}: descrição vazia.`)
      continue
    }
    if (amount === null || amount === 0) {
      errors.push(`Linha ${lineNo}: valor não reconhecido ("${cells[cols.amount] ?? ''}").`)
      continue
    }
    const rawCategory = cols.category >= 0 ? cells[cols.category] : undefined
    const category = rawCategory ? toCategory(rawCategory) : categorize(description, amount)
    transactions.push({ date, description, amount, category })
  }
  return { transactions, errors, delimiter }
}
