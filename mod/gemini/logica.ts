// Lógica pura do hook do Antigravity CLI (`agy`, conta Gemini, 30/11/2026), sem rede nem disco, para os testes.
// Traduz cada evento do `agy` no mesmo corpo que o mod do Claude Code manda à vila (`/api/hooks`), com a mesma regra 3:
// à vila vão só ids, `cwd`, nome do evento, categoria da ferramenta e ids dos citados; o texto do prompt é lido só aqui.
// Import com extensão: o hook roda no Node direto (tipos removidos pelo próprio Node), sem `tsx`.

import { citados, contextoCitados, idsCitados, type Atividade, type Mapa } from '../hooks/moradores.ts'

/** O que o `agy` manda no stdin (docs: antigravity.google/docs/hooks). Só os campos que a vila usa. */
export interface EntradaAgy {
  hookEventName?: string
  conversationId?: string
  workspacePaths?: string[]
  lastUserInput?: string
  toolCall?: { name?: string }
  fullyIdle?: boolean
}

/**
 * Corpo do `/api/hooks`, igual ao do mod do Claude Code, mais `terminal` no início: o id provisório da vila herdado do
 * terminal, ou vazio quando o `agy` não passou o ambiente ao hook (a vila liga pela pasta).
 */
export interface CorpoVila {
  session_id: string
  cwd: string
  hook_event_name: string
  terminal?: string
  citados?: string[]
  atividade?: Atividade
}

export interface Traducao {
  /** O que avisar à vila; undefined = nada. */
  corpo?: CorpoVila
  /** O que responder ao `agy` no stdout (sempre um JSON válido, mesmo com a vila fechada). */
  resposta: Record<string, unknown>
  /** Marca do último prompt visto (hash), para o `PreInvocation` de cada chamada do modelo não repetir a mensagem. */
  marcaDoPrompt?: string
}

const UUID = /^[0-9a-f-]{36}$/

/**
 * Categoria da ferramenta do `agy` (regra 3: só ela vai à vila). Nomes da lista "Supported tools" da doc de hooks.
 * `ask_permission` não entra aqui: vira pedido de permissão (o ❗ do morador).
 */
export function atividadeDoAgy(tool: string): Atividade | undefined {
  if (/^(view_file|list_dir|find_by_name|grep_search)$/.test(tool)) return 'ler'
  if (/^(write_to_file|replace_file_content|multi_replace_file_content)$/.test(tool)) return 'editar'
  if (/^(run_command|manage_task|schedule)$/.test(tool)) return 'rodar'
  if (/^(search_web|read_url_content)$/.test(tool)) return 'web'
  if (/^(invoke_subagent|define_subagent|send_message|manage_subagents)$/.test(tool)) return 'agente'
  return undefined
}

/** Texto que o Gemini lê no início da sessão: o próprio nome de morador. */
export function contextoNomeGemini(name: string): string {
  return (
    `No Dev Valley (a vila em pixel art onde o usuário organiza as sessões de IA), esta sessão Gemini é o morador ${name}. ` +
    'O usuário cita outros moradores como @Nome; quando ele citar, quem é o morador chega junto com a mensagem.'
  )
}

/** Um passo de sistema injetado na conversa (`injectSteps` do `agy`). */
export const passoDeSistema = (texto: string) => ({ systemMessage: { systemMessage: texto } })

/**
 * Traduz um evento do `agy`. `terminal`: o `DEV_VALLEY_TERMINAL` herdado (id provisório da vila). `marca`: hash do
 * `lastUserInput` (calculado fora, para esta função não depender de crypto); `marcaAnterior`: a última vista nesta
 * conversa. `mapa`: o mapa de moradores, lido só quando o prompt cita alguém.
 */
export function traduzir(
  e: EntradaAgy,
  {
    terminal,
    pasta,
    marca,
    marcaAnterior,
    mapa,
    mapaPath,
  }: { terminal?: string; pasta?: string; marca?: string; marcaAnterior?: string; mapa?: Mapa; mapaPath?: string } = {},
): Traducao {
  const evento = e.hookEventName ?? ''
  const vazio: Record<string, unknown> = {}
  // PreToolUse e Stop exigem `decision`: "allow" deixa o fluxo normal de permissão e de parada como está (doc de hooks).
  const resposta = evento === 'PreToolUse' || evento === 'Stop' ? { decision: 'allow' } : vazio
  const id = e.conversationId ?? ''
  if (!UUID.test(id)) return { resposta }
  // A pasta do projeto: a que a vila passou (`DEV_VALLEY_PASTA`), se o `agy` a lista; senão a primeira. Com `--add-dir`
  // o `agy` põe as pastas extras antes da do projeto (visto em 30/11/2026).
  const pastas = e.workspacePaths ?? []
  const base = { session_id: id, cwd: pasta && pastas.includes(pasta) ? pasta : (pastas[0] ?? '') }

  switch (evento) {
    case 'SessionStart':
      return {
        resposta,
        // `terminal` vai sempre (vazio sem a variável): é o que diz à vila que o início é do `agy`, e só ele liga terminal.
        corpo: { ...base, hook_event_name: 'SessionStart', terminal: terminal && UUID.test(terminal) ? terminal : '' },
      }
    case 'PreInvocation': {
      // Roda antes de cada chamada do modelo: só a primeira depois de uma mensagem nova é "o usuário mandou algo".
      const texto = e.lastUserInput ?? ''
      if (!texto || marca === marcaAnterior) return { resposta, corpo: { ...base, hook_event_name: 'PostToolUse' } }
      const nomes = citados(texto)
      const ids = mapa ? idsCitados(nomes, mapa, id) : []
      const contexto = mapa && mapaPath ? contextoCitados(nomes, mapa, mapaPath) : undefined
      return {
        resposta: contexto ? { injectSteps: [passoDeSistema(contexto)] } : resposta,
        corpo: { ...base, hook_event_name: 'UserPromptSubmit', ...(ids.length ? { citados: ids } : {}) },
        marcaDoPrompt: marca,
      }
    }
    case 'PreToolUse': {
      const tool = e.toolCall?.name ?? ''
      if (tool === 'ask_permission') return { resposta, corpo: { ...base, hook_event_name: 'PermissionRequest' } }
      const atividade = atividadeDoAgy(tool)
      return { resposta, corpo: { ...base, hook_event_name: 'PreToolUse', ...(atividade ? { atividade } : {}) } }
    }
    case 'PostToolUse':
      return { resposta, corpo: { ...base, hook_event_name: 'PostToolUse' } }
    case 'Stop':
      // Só a parada de verdade (esperando o usuário); `fullyIdle` falso = ainda há trabalho em segundo plano.
      return e.fullyIdle === false ? { resposta } : { resposta, corpo: { ...base, hook_event_name: 'Stop' } }
    default:
      return { resposta }
  }
}
