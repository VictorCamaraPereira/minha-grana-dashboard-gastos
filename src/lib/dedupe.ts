import { normalize } from './categorize'

/** Campos que identificam um lançamento pra deduplicação. */
export interface TxLike {
  date: string
  description: string
  amount: number
}

/**
 * Chave de identidade do lançamento: data + descrição normalizada + valor em
 * centavos. Normalizar (sem acento/caixa/espaço duplicado) faz "UBER  Corrida"
 * e "uber corrida" contarem como o mesmo lançamento, e arredondar pra centavo
 * evita que 32.5 e 32.5000000001 virem coisas diferentes.
 */
export function transactionKey(t: TxLike): string {
  const description = normalize(t.description).replace(/\s+/g, ' ')
  const cents = Math.round(t.amount * 100)
  return `${t.date}|${description}|${cents}`
}

/** Hash FNV-1a (32 bits) da chave — identificador curto e estável do lançamento. */
export function transactionHash(t: TxLike): string {
  const key = transactionKey(t)
  let hash = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export interface DedupeResult<T> {
  /** Lançamentos novos, prontos pra importar (na ordem do arquivo). */
  toImport: T[]
  /** Lançamentos ignorados por já existirem (na ordem do arquivo). */
  duplicates: T[]
  /** Alinhado com `incoming`: true = duplicado/ignorado (pra marcar na prévia). */
  duplicateFlags: boolean[]
}

/**
 * Separa o que é novo do que já existe, comparando por data+descrição+valor.
 *
 * Conta OCORRÊNCIAS (multiset), não só presença: se já existe 1 "Uber -32,50"
 * no dia e o arquivo traz 2 iguais, o segundo é lançamento legítimo repetido
 * e entra — só 1 é ignorado. Reimportar o mesmo arquivo inteiro, aí sim,
 * ignora tudo. A comparação usa a chave exata (não só o hash), então colisão
 * de hash nunca descarta lançamento de verdade.
 */
export function dedupeImport<T extends TxLike>(existing: TxLike[], incoming: T[]): DedupeResult<T> {
  const available = new Map<string, number>()
  for (const t of existing) {
    const key = transactionKey(t)
    available.set(key, (available.get(key) ?? 0) + 1)
  }

  const toImport: T[] = []
  const duplicates: T[] = []
  const duplicateFlags: boolean[] = []

  for (const t of incoming) {
    const key = transactionKey(t)
    const count = available.get(key) ?? 0
    if (count > 0) {
      available.set(key, count - 1)
      duplicates.push(t)
      duplicateFlags.push(true)
    } else {
      toImport.push(t)
      duplicateFlags.push(false)
    }
  }
  return { toImport, duplicates, duplicateFlags }
}
