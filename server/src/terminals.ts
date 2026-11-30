import pty, { type IPty } from 'node-pty';
import type { WebSocket } from 'ws';
import type { Programa } from './perfil.js';
import type { LiveSession } from './world.js';

const SCROLLBACK_LIMIT = 256 * 1024;

export interface SpawnOpts {
  sessionId: string;
  cwd: string;
  mode: 'resume' | 'new';
  agent?: string;
  /** Primeira mensagem da sessão nova. */
  prompt?: string;
  /** Regras `--allowedTools` (sessão de trabalho do porão: só os arquivos e testes da tarefa; também no resume, MA-3). */
  permitir?: string[];
  /** `--settings` em JSON (sessão de trabalho do porão: os hooks da tarefa, maestro v2; também no resume). */
  settings?: string;
  cols: number;
  rows: number;
  env?: Record<string, string | undefined>;
  /** `claude` (padrão) ou `agy`, o Antigravity CLI da conta Gemini (30/11/2026). */
  programa?: Programa;
  /** Pastas fora do projeto que o `agy` enxerga (`--add-dir`; `pastasDoGemini` em perfil.ts). */
  pastas?: string[];
}

interface Terminal extends LiveSession {
  programa: Programa;
  /** Terminal do `agy` que ainda não sabe o id da conversa (o hook `SessionStart` conta). */
  aguardandoConversa: boolean;
  pty: IPty;
  buffer: string;
  clients: Set<WebSocket>;
}

/**
 * Argumentos do `claude` de um terminal da vila. As regras de `--allowedTools` vão por último: a opção aceita vários
 * valores e engoliria a primeira mensagem se ela viesse depois.
 */
export function argsDoTerminal(opts: Pick<SpawnOpts, 'sessionId' | 'mode' | 'agent' | 'prompt' | 'permitir' | 'settings'>): string[] {
  const args = opts.mode === 'resume' ? ['--resume', opts.sessionId] : ['--session-id', opts.sessionId];
  if (opts.mode === 'new') {
    // Conversa com um agente da Fábrica: o próprio agente é quem responde na sessão.
    if (opts.agent) args.push('--agent', opts.agent);
    // Primeira mensagem já digitada (sessão de trabalho do porão: a frase do briefing).
    if (opts.prompt) args.push(opts.prompt);
  }
  // Regras e hooks da tarefa do porão valem também ao retomar (MA-3): sem eles, a sessão voltava pedindo permissão.
  if (opts.settings) args.push('--settings', opts.settings);
  if (opts.permitir?.length) args.push('--allowedTools', ...opts.permitir);
  return args;
}

/**
 * Argumentos do `agy` (Antigravity CLI, conta Gemini, 30/11/2026). Ele não aceita id escolhido: a sessão nova abre sem
 * argumento e o hook `SessionStart` dele conta à vila o id da conversa (pela variável `DEV_VALLEY_TERMINAL`, posta no
 * spawn). Retomar é `--conversation <id>`. Agente, primeira mensagem e regras do porão são do Claude Code e não vão.
 */
export function argsDoAgy(opts: Pick<SpawnOpts, 'sessionId' | 'mode' | 'pastas'>): string[] {
  const pastas = (opts.pastas ?? []).flatMap((p) => ['--add-dir', p]);
  return [...(opts.mode === 'resume' ? ['--conversation', opts.sessionId] : []), ...pastas];
}

/**
 * Mantém um processo `claude` por sessão. Fechar o painel na cidade não mata a sessão:
 * o processo continua vivo e o próximo cliente recebe o scrollback acumulado.
 */
export class TerminalManager {
  private terminals = new Map<string, Terminal>();
  /** Id provisório da vila → id da conversa do `agy`, depois que o hook ligou os dois (o painel aberto segue no antigo). */
  private apelidos = new Map<string, string>();

  constructor(private onChange: () => void) {}

  private achar(sessionId: string): Terminal | undefined {
    return this.terminals.get(sessionId) ?? this.terminals.get(this.apelidos.get(sessionId) ?? '');
  }

  has(sessionId: string): boolean {
    return !!this.achar(sessionId);
  }

  /** O processo `claude` do terminal (a clínica lê os filhos dele no `/proc`); null = sem terminal na vila. */
  pidDe(sessionId: string): number | null {
    return this.achar(sessionId)?.pty.pid ?? null;
  }

  /**
   * Terminal do `agy` que espera o id da conversa: o do id provisório, se o hook o mandou (`DEV_VALLEY_TERMINAL`); sem
   * ele, o mais novo esperando na mesma pasta (plano B: a doc do `agy` não garante que o hook herde o ambiente).
   */
  aguardandoConversa(provisorio: string | undefined, cwd: string): string | null {
    // Terminal conhecido pelo id (sessão retomada, ou já ligada): nunca cai no plano B e pega o de outra sessão.
    const t = provisorio ? this.achar(provisorio) : undefined;
    if (t) return t.aguardandoConversa ? t.id : null;
    const naPasta = [...this.terminals.values()].filter((x) => x.aguardandoConversa && x.cwd === cwd).sort((a, b) => b.startedAt - a.startedAt);
    return naPasta[0]?.id ?? null;
  }

  /** Liga o terminal provisório à conversa do `agy`: o terminal passa a ter o id dela; o provisório vira apelido. */
  ligar(provisorio: string, conversa: string): boolean {
    const t = this.terminals.get(provisorio);
    if (!t || !t.aguardandoConversa || this.terminals.has(conversa)) return false;
    this.terminals.delete(provisorio);
    t.id = conversa;
    t.aguardandoConversa = false;
    this.terminals.set(conversa, t);
    this.apelidos.set(provisorio, conversa);
    this.onChange();
    return true;
  }

  /** Pasta do terminal (a do projeto, que a vila abriu); null = sem terminal na vila. */
  pastaDe(sessionId: string): string | null {
    return this.achar(sessionId)?.cwd ?? null;
  }

  live(): LiveSession[] {
    return [...this.terminals.values()].map(({ id, cwd, startedAt }) => ({ id, cwd, startedAt }));
  }

  /**
   * Abre a sessão sem ninguém olhando (porão, fase 3 do MA-1): o processo roda e guarda o scrollback; o clique no morador
   * conecta depois, como em qualquer terminal da vila.
   */
  start(opts: SpawnOpts) {
    if (!this.has(opts.sessionId)) this.spawn(opts);
  }

  attach(ws: WebSocket, opts: SpawnOpts) {
    let term = this.achar(opts.sessionId);
    if (!term) {
      term = this.spawn(opts);
    } else if (term.buffer) {
      ws.send(term.buffer);
    }
    const t = term;
    t.clients.add(ws);

    ws.on('message', (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.t === 'in' && typeof msg.d === 'string') t.pty.write(msg.d);
      if (msg.t === 'resize' && msg.cols > 0 && msg.rows > 0) t.pty.resize(msg.cols, msg.rows);
    });
    ws.on('close', () => t.clients.delete(ws));
  }

  /**
   * Digita uma mensagem no terminal de uma sessão aberta pela vila e manda (passagem de bastão, 08/11/2026). O Enter vai
   * um instante depois do texto: chegando junto, o Claude Code o trataria como parte de uma colagem. Sem terminal, false.
   */
  escrever(sessionId: string, texto: string): boolean {
    const t = this.achar(sessionId);
    if (!t) return false;
    t.pty.write(texto);
    setTimeout(() => t.pty.write('\r'), 400);
    return true;
  }

  /**
   * Encerra o processo e só resolve quando ele saiu de vez: quem apaga a conversa depois disso não corre o risco
   * de o `claude` gravar o `.jsonl` de novo ao fechar. Sem resposta ao SIGHUP em 5s, vai SIGKILL.
   */
  kill(sessionId: string): Promise<void> {
    const t = this.achar(sessionId);
    if (!t) return Promise.resolve();
    return new Promise((resolve) => {
      const force = setTimeout(() => t.pty.kill('SIGKILL'), 5000);
      t.pty.onExit(() => {
        clearTimeout(force);
        resolve();
      });
      t.pty.kill();
    });
  }

  killAll() {
    for (const t of this.terminals.values()) t.pty.kill();
  }

  private spawn(opts: SpawnOpts): Terminal {
    const agy = opts.programa === 'agy';
    const proc = pty.spawn(agy ? 'agy' : 'claude', agy ? argsDoAgy(opts) : argsDoTerminal(opts), {
      name: 'xterm-256color',
      cols: opts.cols,
      rows: opts.rows,
      cwd: opts.cwd,
      // `env` do perfil (perfil.ts): CLAUDE_CONFIG_DIR do pessoal, ou undefined para tirar o herdado.
      env: Object.fromEntries(
        Object.entries({
          ...process.env,
          TERM: 'xterm-256color',
          COLORTERM: 'truecolor',
          ...opts.env,
          // O hook do `agy` herda o ambiente e devolve este id junto do id da conversa (o `agy` não aceita id escolhido).
          // e a pasta do projeto: com `--add-dir`, o `agy` lista as pastas extras antes dela (visto em 30/11/2026).
          ...(agy ? { DEV_VALLEY_TERMINAL: opts.sessionId, DEV_VALLEY_PASTA: opts.cwd } : {}),
        }).filter(([, v]) => v !== undefined),
      ) as Record<string, string>,
    });
    const term: Terminal = {
      id: opts.sessionId,
      programa: agy ? 'agy' : 'claude',
      aguardandoConversa: agy && opts.mode === 'new',
      cwd: opts.cwd,
      startedAt: Date.now(),
      pty: proc,
      buffer: '',
      clients: new Set(),
    };
    proc.onData((data) => {
      term.buffer = (term.buffer + data).slice(-SCROLLBACK_LIMIT);
      for (const c of term.clients) c.send(data);
    });
    proc.onExit(({ exitCode }) => {
      const note = `\r\n\x1b[33m[sessão encerrada — código ${exitCode}]\x1b[0m\r\n`;
      for (const c of term.clients) {
        c.send(note);
        c.close();
      }
      // Pelo id atual: o terminal do `agy` pode ter trocado de id depois de nascer (`ligar`).
      this.terminals.delete(term.id);
      for (const [apelido, alvo] of this.apelidos) if (alvo === term.id) this.apelidos.delete(apelido);
      this.onChange();
    });
    this.terminals.set(opts.sessionId, term);
    this.onChange();
    return term;
  }
}
