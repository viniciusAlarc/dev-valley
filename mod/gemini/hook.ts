// Hook do Antigravity CLI (`agy`) para a Dev Valley (conta Gemini, 30/11/2026). Instalado pelo `npm run hooks:install`
// em ~/.gemini/config/hooks.json, roda como `node --no-warnings <este arquivo>` a cada evento. Lê o evento no stdin,
// avisa a vila (só ids, evento, cwd, categoria e ids citados: regra 3) e responde SEMPRE ao `agy` no stdout, mesmo com a
// vila fechada ou com erro: um hook sem resposta não pode travar a sessão.

import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import type { Mapa } from '../hooks/moradores.ts'
import { contextoNomeGemini, passoDeSistema, traduzir, type EntradaAgy } from './logica.ts'

/** Espera máxima de cada aviso à vila. */
const AVISO_MS = 1000
const PASTA = path.join(os.homedir(), '.claude', 'dev-valley')
/** Marca (hash) do último prompt de cada conversa: nunca o texto. */
const MARCAS = path.join(PASTA, 'gemini-marcas')

async function lerStdin(): Promise<string> {
  let texto = ''
  for await (const parte of process.stdin) texto += parte
  return texto
}

async function json<T>(arquivo: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(arquivo, 'utf8')) as T
  } catch {
    return undefined
  }
}

async function post(base: string, rota: string, corpo: unknown): Promise<string | undefined> {
  try {
    const res = await fetch(`${base}${rota}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(AVISO_MS),
    })
    return res.ok ? await res.text() : undefined
  } catch {
    return undefined
  }
}

/** Resposta neutra do evento, usada também se algo der errado no meio (PreToolUse e Stop exigem `decision`). */
let saida: Record<string, unknown> = {}

async function principal(): Promise<Record<string, unknown>> {
  let entrada: EntradaAgy
  try {
    entrada = JSON.parse(await lerStdin()) as EntradaAgy
  } catch {
    return {}
  }
  saida = traduzir({ hookEventName: entrada.hookEventName }).resposta
  const id = entrada.conversationId ?? ''
  const porta = Number((await json<{ port?: number }>(path.join(PASTA, 'vila.json')))?.port) || 4777
  const base = `http://127.0.0.1:${porta}`

  // Prompt: só a marca (hash) é guardada, para saber se é mensagem nova; o mapa só é lido se alguém foi citado.
  const texto = entrada.hookEventName === 'PreInvocation' ? (entrada.lastUserInput ?? '') : ''
  const marca = texto ? createHash('sha1').update(texto).digest('hex') : undefined
  const arquivoMarca = /^[0-9a-f-]{36}$/.test(id) ? path.join(MARCAS, id) : undefined
  const marcaAnterior = marca && arquivoMarca ? await readFile(arquivoMarca, 'utf8').catch(() => undefined) : undefined
  const mapaPath = path.join(PASTA, 'moradores.json')
  const mapa = texto && /@\p{L}/u.test(texto) ? await json<Mapa>(mapaPath) : undefined

  const t = traduzir(entrada, { terminal: process.env.DEV_VALLEY_TERMINAL, pasta: process.env.DEV_VALLEY_PASTA, marca, marcaAnterior, mapa, mapaPath })
  if (t.marcaDoPrompt && arquivoMarca) {
    await mkdir(MARCAS, { recursive: true }).catch(() => {})
    await writeFile(arquivoMarca, t.marcaDoPrompt).catch(() => {})
  }
  if (t.corpo) await post(base, '/api/hooks', t.corpo)

  // Início da sessão: o Gemini fica sabendo o próprio nome de morador (a vila já ligou o terminal à conversa acima).
  if (t.corpo?.hook_event_name === 'SessionStart') {
    const resposta = await post(base, '/api/moradores/nome', { session_id: id })
    const name = resposta ? (JSON.parse(resposta) as { name?: string | null }).name : null
    if (name) return { ...t.resposta, injectSteps: [passoDeSistema(contextoNomeGemini(name))] }
  }
  return t.resposta
}

try {
  saida = await principal()
} catch {
  // qualquer erro: resposta neutra
}
process.stdout.write(JSON.stringify(saida))
