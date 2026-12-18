// Cliente da conta da Minha Grana no servidor: fala com /api/conta
// (cookie HttpOnly), não guarda senha/extrato no navegador, e sabe ler o
// extrato/metas antigos do localStorage pra migração.
import { describe, expect, it } from 'vitest'
import {
  AuthError, carregarDados, criarConta, lerDadosLocaisAntigos, login,
  salvarDados, sessaoAtual, validarCadastro, type FetchFn, type StorageLike,
} from './auth'

function armazenamentoFalso(): StorageLike & { mapa: Map<string, string> } {
  const mapa = new Map<string, string>()
  return {
    mapa,
    getItem: (chave) => mapa.get(chave) ?? null,
    setItem: (chave, valor) => void mapa.set(chave, valor),
    removeItem: (chave) => void mapa.delete(chave),
  }
}

function fetchFalso(respostas: Record<string, { status: number; corpo: unknown }>) {
  const chamadas: { url: string; init?: RequestInit }[] = []
  const fetchFn: FetchFn = async (url, init) => {
    chamadas.push({ url, init })
    const acao = new URL(url, 'http://local').searchParams.get('acao') ?? ''
    const r = respostas[acao] ?? { status: 404, corpo: { erro: 'sem rota' } }
    return new Response(JSON.stringify(r.corpo), {
      status: r.status, headers: { 'Content-Type': 'application/json' },
    })
  }
  return { fetchFn, chamadas }
}

describe('auth da Minha Grana no servidor (cliente da API)', () => {
  it('cria conta e entra pela API, sem guardar senha no navegador', async () => {
    const store = armazenamentoFalso()
    store.setItem('dashboard-gastos:sessao', 'sessao-antiga')
    const { fetchFn, chamadas } = fetchFalso({
      cadastrar: { status: 201, corpo: { usuario: { id: 'u-1', nome: 'Victor', email: 'victor@exemplo.com' } } },
      entrar: { status: 200, corpo: { usuario: { id: 'u-1', nome: 'Victor', email: 'victor@exemplo.com' } } },
    })
    const user = await criarConta(
      { nome: 'Victor', email: 'Victor@Exemplo.com', senha: 'senha-forte-1' }, fetchFn, store)
    expect(user.email).toBe('victor@exemplo.com')
    expect(chamadas[0].url).toContain('acao=cadastrar')
    expect(chamadas[0].init?.credentials).toBe('same-origin')
    expect(store.mapa.has('dashboard-gastos:sessao')).toBe(false)
    expect([...store.mapa.values()].join('')).not.toContain('senha-forte-1')
    await login({ email: 'victor@exemplo.com', senha: 'senha-forte-1' }, fetchFn, store)
    expect(chamadas[1].url).toContain('acao=entrar')
  })

  it('valida cadastro, erro do servidor vira mensagem, 401 em eu = sem sessão', async () => {
    expect(() => validarCadastro('X', 'nao-e-email', 'curta')).toThrow(AuthError)
    const { fetchFn } = fetchFalso({
      entrar: { status: 401, corpo: { erro: 'E-mail ou senha não conferem.' } },
      eu: { status: 401, corpo: { erro: 'Sem sessão aberta.' } },
    })
    await expect(login({ email: 'a@exemplo.com', senha: 'errada-123' }, fetchFn, armazenamentoFalso()))
      .rejects.toThrow('não conferem')
    expect(await sessaoAtual(fetchFn)).toBeNull()
  })

  it('carrega e salva extrato+metas pela API', async () => {
    const { fetchFn, chamadas } = fetchFalso({
      dados: { status: 200, corpo: { dados: { transactions: [{ id: '1' }], goals: { mercado: 500 } } } },
      salvar: { status: 200, corpo: { ok: true } },
    })
    expect(await carregarDados(fetchFn)).toEqual({ transactions: [{ id: '1' }], goals: { mercado: 500 } })
    await salvarDados({ transactions: [], goals: {} }, fetchFn)
    expect(chamadas[1].init?.method).toBe('PUT')
  })

  it('migração: extrato/metas da conta local com o mesmo e-mail, limpa só no limpar()', () => {
    const store = armazenamentoFalso()
    store.setItem('dashboard-gastos:contas', JSON.stringify([
      { id: 'velha1', email: 'victor@exemplo.com' },
      { id: 'velha2', email: 'ana@exemplo.com' },
    ]))
    store.setItem('dashboard-gastos:u:velha1:transactions', JSON.stringify([{ id: 't1', amount: -50 }]))
    store.setItem('dashboard-gastos:u:velha1:goals', JSON.stringify({ mercado: 800 }))
    store.setItem('dashboard-gastos:u:velha2:transactions', JSON.stringify([{ id: 't2' }]))
    const antigos = lerDadosLocaisAntigos('VICTOR@exemplo.com', store)
    expect(antigos?.dados.transactions).toEqual([{ id: 't1', amount: -50 }])
    expect(antigos?.dados.goals).toEqual({ mercado: 800 })
    expect(store.mapa.has('dashboard-gastos:u:velha1:transactions')).toBe(true)
    antigos?.limpar()
    expect(store.mapa.has('dashboard-gastos:u:velha1:transactions')).toBe(false)
    expect(store.mapa.has('dashboard-gastos:u:velha2:transactions')).toBe(true)
    expect(lerDadosLocaisAntigos('ninguem@exemplo.com', store)).toBeNull()
  })

  it('migração: chaves legadas pré-login também sobem', () => {
    const store = armazenamentoFalso()
    store.setItem('dashboard-gastos:transactions', JSON.stringify([{ id: 'legada' }]))
    const antigos = lerDadosLocaisAntigos('victor@exemplo.com', store)
    expect(antigos?.dados.transactions).toEqual([{ id: 'legada' }])
    antigos?.limpar()
    expect(store.mapa.has('dashboard-gastos:transactions')).toBe(false)
  })
})
