/**
 * Conversas do Antigravity CLI (`agy`, conta Gemini, fase 3 do GM-1, 30/11/2026): a vila lê do disco as sessões Gemini,
 * como lê os `.jsonl` do Claude Code, para elas não sumirem quando o servidor reinicia.
 *
 * O transcript do `agy` não diz em que pasta a conversa nasceu. A fonte é o **cadastro da vila**
 * (`~/.claude/dev-valley/gemini-conversas.json`, id → pasta), gravado no `SessionStart` do hook do `agy` (que manda a
 * pasta); o plano B é o `cache/last_conversations.json` do `agy` (a última conversa de cada pasta). O banco SQLite do
 * `agy` também guarda a pasta, mas num blob sem formato documentado: a vila não depende dele.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { MORADORES_DIR } from './moradores.js';
import type { SessionInfo } from './sessions.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const REGISTRO_GEMINI = path.join(MORADORES_DIR, 'gemini-conversas.json');

/** Pasta de dados do `agy` dentro da pasta da conta Gemini (`~/.gemini`). */
export const dadosDoAgy = (configDir: string) => path.join(configDir, 'antigravity-cli');
/** Transcript de uma conversa do `agy` (o mesmo `transcriptPath` que o hook recebe). */
export const transcriptDoAgy = (configDir: string, id: string) =>
  path.join(dadosDoAgy(configDir), 'brain', id, '.system_generated', 'logs', 'transcript.jsonl');
/** Pasta das conversas do `agy`: um transcript é dele quando mora aqui dentro. */
export const brainDoAgy = (configDir: string) => path.join(dadosDoAgy(configDir), 'brain');

/** O texto que a pessoa digitou, sem a moldura que o `agy` põe em volta (`<USER_REQUEST>` e metadados). */
export function pedidoDoUsuario(conteudo: string): string {
  const m = conteudo.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
  return (m ? m[1]! : conteudo).replace(/\s+/g, ' ').trim();
}

/** Uma resposta do modelo numa linha do transcript do `agy`, no formato de `usage` do moinho; null = linha sem gasto. */
export function respostaDoAgy(e: any): { id: string; usage: Record<string, number>; em: number } | null {
  if (e?.type !== 'PLANNER_RESPONSE' || e.source !== 'MODEL') return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    id: `agy-${e.step_index ?? ''}`,
    usage: { input_tokens: n(e.input_tokens), output_tokens: n(e.output_tokens), cache_read_input_tokens: n(e.cache_read_tokens) },
    em: Date.parse(e.created_at),
  };
}

/** Lê o transcript: primeiro pedido (título de reserva), último modelo e contexto ocupado na última resposta. */
export function lerTranscriptAgy(raw: string): { primeiroPedido: string | null; model: string | null; contextTokens: number | null } {
  let primeiroPedido: string | null = null;
  let model: string | null = null;
  let contextTokens: number | null = null;
  for (const line of raw.split('\n')) {
    if (!line) continue;
    let e: any;
    try {
      e = JSON.parse(line);
    } catch {
      continue; // linha sendo escrita
    }
    if (!primeiroPedido && e.type === 'USER_INPUT' && typeof e.content === 'string') primeiroPedido = pedidoDoUsuario(e.content) || null;
    const r = respostaDoAgy(e);
    if (r) {
      contextTokens = r.usage.input_tokens + r.usage.cache_read_input_tokens || contextTokens;
      if (typeof e.model === 'string' && e.model) model = e.model;
    }
  }
  return { primeiroPedido, model, contextTokens };
}

/** Título que o `agy` deu à conversa (`annotations/<id>.pbtxt`, linha `title:"..."`); null = ainda sem título. */
export function tituloDaAnotacao(pbtxt: string): string | null {
  const m = pbtxt.match(/^title:"((?:[^"\\]|\\.)*)"/m);
  if (!m) return null;
  try {
    return JSON.parse(`"${m[1]}"`) || null;
  } catch {
    return m[1] || null;
  }
}

async function lerJson<T>(arquivo: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(arquivo, 'utf8')) as T;
  } catch {
    return null;
  }
}

/** Cadastro e leitura das conversas Gemini: o hook grava (`index.ts`), o mundo lê (`world.ts`). */
export class ConversasGemini {
  private registro: Record<string, { cwd: string }> | null = null;
  private cache = new Map<string, { mtimeMs: number; info: SessionInfo }>();

  constructor(private arquivo = REGISTRO_GEMINI) {}

  private async carregar(): Promise<Record<string, { cwd: string }>> {
    if (!this.registro) this.registro = (await lerJson<Record<string, { cwd: string }>>(this.arquivo)) ?? {};
    return this.registro;
  }

  /** Grava a pasta de uma conversa (`SessionStart` do hook do `agy`). */
  async registrar(id: string, cwd: string): Promise<void> {
    if (!UUID.test(id) || !path.isAbsolute(cwd)) return;
    const r = await this.carregar();
    if (r[id]?.cwd === cwd) return;
    r[id] = { cwd };
    await fs.mkdir(path.dirname(this.arquivo), { recursive: true });
    await fs.writeFile(this.arquivo, JSON.stringify(r, null, 2) + '\n');
  }

  /** Pasta de uma conversa: o cadastro; sem ele, o `last_conversations.json` do `agy`. */
  async pastaDe(id: string, configDir: string): Promise<string | null> {
    const r = await this.carregar();
    if (r[id]) return r[id].cwd;
    const ultimas = (await lerJson<Record<string, string>>(path.join(dadosDoAgy(configDir), 'cache', 'last_conversations.json'))) ?? {};
    return Object.entries(ultimas).find(([, conversa]) => conversa === id)?.[0] ?? null;
  }

  /**
   * As conversas Gemini como sessões da vila: as do cadastro e as do `last_conversations.json` que têm transcript, mais
   * novas que `maxAgeDays` (ou em `sempre`, como o quarto). Mesmo formato do `listSessions` do Claude Code.
   */
  async listar(configDir: string, maxAgeDays: number, sempre: Set<string> = new Set()): Promise<SessionInfo[]> {
    const r = await this.carregar();
    const ultimas = (await lerJson<Record<string, string>>(path.join(dadosDoAgy(configDir), 'cache', 'last_conversations.json'))) ?? {};
    const pastas = new Map<string, string>(Object.entries(ultimas).map(([cwd, id]) => [id, cwd]));
    for (const [id, { cwd }] of Object.entries(r)) pastas.set(id, cwd);
    const minMtime = Date.now() - maxAgeDays * 24 * 3600_000;
    const out: SessionInfo[] = [];
    for (const [id, cwd] of pastas) {
      if (!UUID.test(id)) continue;
      const file = transcriptDoAgy(configDir, id);
      const st = await fs.stat(file).catch(() => null);
      if (!st || (st.mtimeMs < minMtime && !sempre.has(id))) continue;
      const guardado = this.cache.get(id);
      if (guardado && guardado.mtimeMs === st.mtimeMs && guardado.info.cwd === cwd) {
        out.push(guardado.info);
        continue;
      }
      const t = lerTranscriptAgy(await fs.readFile(file, 'utf8'));
      const anotacao = await fs.readFile(path.join(dadosDoAgy(configDir), 'annotations', `${id}.pbtxt`), 'utf8').catch(() => '');
      const title = (tituloDaAnotacao(anotacao) ?? t.primeiroPedido ?? 'Sessão Gemini sem título').slice(0, 80);
      const info: SessionInfo = { id, cwd, title, gitBranch: null, lastActivity: st.mtimeMs, contextTokens: t.contextTokens, model: t.model, file, briefing: null };
      this.cache.set(id, { mtimeMs: st.mtimeMs, info });
      out.push(info);
    }
    return out;
  }

  /**
   * Encerrar na vila = a conversa deixa de existir (como no Claude Code, 26/10/2026): pelo próprio `agy`
   * (`conversations clean -y <id>`), que sabe todas as pastas dele, e sai do cadastro. Só UUID vira argumento.
   */
  async apagar(id: string, configDir: string, agy: string | null): Promise<void> {
    if (!UUID.test(id)) return;
    const r = await this.carregar();
    const conhecida = !!r[id];
    const noAgy = !!(await fs.stat(path.join(brainDoAgy(configDir), id)).catch(() => null));
    if (!conhecida && !noAgy) return; // sessão do Claude Code: nada do `agy` a apagar
    if (agy && noAgy) {
      await new Promise<void>((resolve) => execFile(agy, ['conversations', 'clean', '-y', id], { timeout: 15_000 }, () => resolve()));
    }
    this.cache.delete(id);
    if (conhecida) {
      delete r[id];
      await fs.writeFile(this.arquivo, JSON.stringify(r, null, 2) + '\n');
    }
  }
}

/** A instância da vila (testes criam a própria, com outro arquivo). */
export const conversasGemini = new ConversasGemini();
