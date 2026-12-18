// Conta + login da Minha Grana no SERVIDOR (função serverless + Vercel
// Blob privado, mesmo padrão do mini-SIEM/encurtador/uptime).
//
// Antes conta, extrato e metas moravam no localStorage de um navegador só.
// Agora ficam no banco (Blob privado do projeto) e sincronizam entre
// aparelhos: entra com o mesmo e-mail/senha no celular e a grana tá lá.
// Senha: scrypt+salt no servidor; sessão em cookie HttpOnly — o navegador
// não guarda senha, token nem dado da conta.
//
// Migração: quem já tinha conta/dados neste navegador não perde nada — no
// primeiro login/cadastro com o mesmo e-mail, se o servidor ainda não tem
// dados pra conta, o extrato/metas locais sobem pro banco e as chaves
// antigas são limpas (ver lerDadosLocaisAntigos).

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface UsuarioPublico {
  id: string
  nome: string
  email: string
}

export class AuthError extends Error {
  status: number
  constructor(mensagem: string, status = 0) {
    super(mensagem)
    this.status = status
  }
}

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

const CONTAS_KEY = 'dashboard-gastos:contas'
const SESSAO_KEY = 'dashboard-gastos:sessao'
export const LEGACY_KEYS = {
  transactions: 'dashboard-gastos:transactions',
  goals: 'dashboard-gastos:goals',
} as const

export interface DadosConta {
  transactions: unknown[]
  goals: Record<string, unknown>
}

export function normalizarEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function validarCadastro(nome: string, email: string, senha: string): void {
  if (nome.trim().length < 2) throw new AuthError('Me fala teu nome (pelo menos 2 letras), mano.')
  if (nome.trim().length > 80) throw new AuthError('Nome muito longo (máximo 80 caracteres).')
  if (normalizarEmail(email).length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizarEmail(email)))
    throw new AuthError('Esse e-mail tá estranho — confere aí.')
  if (senha.length < 8) throw new AuthError('Senha precisa de pelo menos 8 caracteres.')
  if (senha.length > 128) throw new AuthError('Senha muito longa (máximo 128 caracteres).')
}

const fetchPadrao: FetchFn = (url, init) => fetch(url, init)

async function chamarApi<T>(
  acao: string,
  init: { method?: string; body?: unknown } = {},
  fetchFn: FetchFn = fetchPadrao,
): Promise<T> {
  let resposta: Response
  try {
    resposta = await fetchFn(`/api/conta?acao=${acao}`, {
      method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
      credentials: 'same-origin',
      headers: init.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    })
  } catch {
    throw new AuthError('Sem conexão com o servidor. Confere a internet e tenta de novo.')
  }
  const dados = (await resposta.json().catch(() => ({}))) as { erro?: string } & T
  if (!resposta.ok) throw new AuthError(dados.erro || 'Deu ruim no servidor. Tenta de novo.', resposta.status)
  return dados
}

function limparSessaoAntiga(storage: StorageLike) {
  try { storage.removeItem(SESSAO_KEY) } catch { /* segue */ }
}

export async function criarConta(
  dados: { nome: string; email: string; senha: string },
  fetchFn: FetchFn = fetchPadrao,
  storage: StorageLike = localStorage,
): Promise<UsuarioPublico> {
  validarCadastro(dados.nome, dados.email, dados.senha)
  const r = await chamarApi<{ usuario: UsuarioPublico }>('cadastrar', {
    body: { nome: dados.nome.trim(), email: normalizarEmail(dados.email), senha: dados.senha },
  }, fetchFn)
  limparSessaoAntiga(storage)
  return r.usuario
}

export async function login(
  dados: { email: string; senha: string },
  fetchFn: FetchFn = fetchPadrao,
  storage: StorageLike = localStorage,
): Promise<UsuarioPublico> {
  const r = await chamarApi<{ usuario: UsuarioPublico }>('entrar', {
    body: { email: normalizarEmail(dados.email), senha: dados.senha },
  }, fetchFn)
  limparSessaoAntiga(storage)
  return r.usuario
}

export async function logout(fetchFn: FetchFn = fetchPadrao): Promise<void> {
  await chamarApi('sair', { body: {} }, fetchFn).catch(() => undefined)
}

/** Usuário da sessão (cookie HttpOnly), ou null se não tem sessão. */
export async function sessaoAtual(fetchFn: FetchFn = fetchPadrao): Promise<UsuarioPublico | null> {
  try {
    const r = await chamarApi<{ usuario: UsuarioPublico }>('eu', {}, fetchFn)
    return r.usuario
  } catch (e) {
    if (e instanceof AuthError && e.status === 401) return null
    throw e
  }
}

/** Extrato+metas da conta no banco, ou null se ainda não salvou nada. */
export async function carregarDados(fetchFn: FetchFn = fetchPadrao): Promise<DadosConta | null> {
  const r = await chamarApi<{ dados: DadosConta | null }>('dados', {}, fetchFn)
  return r.dados
}

export async function salvarDados(dados: DadosConta, fetchFn: FetchFn = fetchPadrao): Promise<void> {
  await chamarApi('salvar', { method: 'PUT', body: { dados } }, fetchFn)
}

export interface DadosLocaisAntigos {
  dados: DadosConta
  /** Apaga as chaves antigas — só chamar depois de salvar no servidor. */
  limpar: () => void
}

/**
 * Extrato/metas da era localStorage pra migrar: os da conta local com o
 * mesmo e-mail, ou os das chaves legadas pré-login. Null se não há nada.
 * NÃO apaga nada aqui — `limpar()` só depois do salvamento confirmado.
 */
export function lerDadosLocaisAntigos(
  email: string,
  storage: StorageLike = localStorage,
): DadosLocaisAntigos | null {
  try {
    const emailNorm = normalizarEmail(email)
    const brutoContas = storage.getItem(CONTAS_KEY)
    const contas = brutoContas ? (JSON.parse(brutoContas) as { id: string; email: string }[]) : []
    const contaAntiga = Array.isArray(contas)
      ? contas.find((c) => normalizarEmail(c.email ?? '') === emailNorm)
      : undefined
    const lerPar = (chaveTx: string, chaveGoals: string): DadosConta | null => {
      const tx = storage.getItem(chaveTx)
      const goals = storage.getItem(chaveGoals)
      if (!tx && !goals) return null
      const transactions = tx ? (JSON.parse(tx) as unknown) : []
      const metas = goals ? (JSON.parse(goals) as unknown) : {}
      return {
        transactions: Array.isArray(transactions) ? transactions : [],
        goals: metas && typeof metas === 'object' && !Array.isArray(metas)
          ? (metas as Record<string, unknown>) : {},
      }
    }
    if (contaAntiga) {
      const chaveTx = `dashboard-gastos:u:${contaAntiga.id}:transactions`
      const chaveGoals = `dashboard-gastos:u:${contaAntiga.id}:goals`
      const dados = lerPar(chaveTx, chaveGoals)
      if (dados) {
        return {
          dados,
          limpar: () => {
            storage.removeItem(chaveTx)
            storage.removeItem(chaveGoals)
            const restantes = contas.filter((c) => c.id !== contaAntiga.id)
            if (restantes.length) storage.setItem(CONTAS_KEY, JSON.stringify(restantes))
            else storage.removeItem(CONTAS_KEY)
            limparSessaoAntiga(storage)
          },
        }
      }
    }
    const dadosLegados = lerPar(LEGACY_KEYS.transactions, LEGACY_KEYS.goals)
    if (dadosLegados) {
      return {
        dados: dadosLegados,
        limpar: () => {
          storage.removeItem(LEGACY_KEYS.transactions)
          storage.removeItem(LEGACY_KEYS.goals)
          limparSessaoAntiga(storage)
        },
      }
    }
  } catch {
    /* dado antigo corrompido: nada pra migrar */
  }
  return null
}
