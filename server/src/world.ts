import fs from 'node:fs/promises';
import path from 'node:path';
import type { Config } from './config.js';
import * as gitOps from './git.js';
import type { Atividade, HookState, SessionStatus } from './hooks.js';
import type { StatusLineStore, Usage } from './statusline.js';
import { readEstante, type Livro } from './estante.js';
import { missingStructure, readAuditoria } from './estrutura.js';
import { readGuardrails, type Guardrails } from './guardrails.js';
import { readPainel, type Painel } from './painel.js';
import { readPainelSprints } from './painelSprints.js';
import { readPendencias, type Pendencia } from './pendencias.js';
import { portasOcupadas, readLareira, type Lareira } from './lareira.js';
import { readPombal, type Pombal } from './pombal.js';
import { readQuadro, type PlanoAcao } from './quadro.js';
import { summarizeProgress, type ProgressSummary } from './progress.js';
import { readRetrabalho, type Retrabalho } from './retrabalho.js';
import { readSementes, type Semente } from './sementes.js';
import { readRelatorios, type Relatorio, type RelatoriosLidos } from './relatorios.js';
import type { Skills, SkillSummary } from './skills.js';
import { restartPending, type RestartPending } from './reinicio.js';
import type { AgentSummary, Agents } from './agents.js';
import type { Moradores } from './moradores.js';
import type { Quarto } from './quarto.js';
import { contaDaSessao as contaExataDaSessao, contaPadraoDe, contasDaCasa, contasDe, projectsDirs, type Conta, type Finalidade, type Provedor } from './perfil.js';
import { conversasGemini } from './gemini.js';
import { listSessions, type SessionInfo } from './sessions.js';
import type { PapelNoPorao, PedidoPorao, Porao } from './porao.js';
import type { RodadaNoMundo } from './rodada.js';

/**
 * O que o front precisa saber de uma conta, sem o caminho de configuração: nome, provedor (decide a roupa) e finalidade
 * (decide em que casas ela aparece). Espelha `Conta` em `config.ts`.
 */
export interface ContaResumo {
  nome: string;
  provedor: Provedor;
  finalidade: Finalidade;
}

export const resumoDe = (c: Conta): ContaResumo => ({ nome: c.nome, provedor: c.provedor, finalidade: c.finalidade });

export interface Project {
  id: string;
  name: string;
  path: string;
  isGit: boolean;
  /**
   * Worktree ligada: id da casa do repositório principal, de que ela é um andar (WT-1, 30/11/2026); o mapa não a desenha
   * como casa. null = repositório comum, ou worktree cujo repositório principal não está na vila (continua casa própria).
   */
  casaPrincipal: string | null;
  /** Conta que abre a casa por padrão (pela raiz; sem raiz, o Claude). */
  contaPadrao: ContaResumo;
  /** Contas que a casa oferece na sessão nova: as da mesma finalidade da padrão (a pessoal, também as DeepSeek de trabalho). */
  contas: ContaResumo[];
  branch: string | null;
  remote: string | null;
  changes: gitOps.FileChange[];
  /** Linhas abertas do `PENDENCIAS.md`; null = o projeto não tem o arquivo. */
  pendencias: Pendencia[] | null;
  /** `docs-dev/painel.json` (plano e fases); null = o projeto não tem o arquivo. */
  painel: Painel | null;
  /** Documentos citados no `painel.json` (`doc` do plano e das fases) que o quadro negro abre. */
  quadro: PlanoAcao[];
  /** Resumo do `PROGRESS.md`; null = o projeto não tem o arquivo. */
  progress: ProgressSummary | null;
  /** Arquivos de acompanhamento que faltam (casa em obra); vazio = estrutura completa. */
  missingStructure: string[];
  /** Planos em `docs-dev/a-codar/` (caixa de sementes); null = o projeto não tem a pasta. */
  sementes: Semente[] | null;
  /** Relatórios das rodadas do maestro em `docs-dev/maestro/` (estante de partitura do porão); null = o projeto não tem a pasta. */
  relatorios: Relatorio[] | null;
  /** `docs-dev/context/` (estante); null = o projeto não tem a pasta. */
  estante: Livro[] | null;
  /** `RETRABALHO.md` (lixeira da casa); null = o projeto não tem o arquivo. */
  retrabalho: Retrabalho | null;
  /** Vencimento da auditoria das regras, `AAAA-MM-DD` (placa de vistoria); null = sem `.claude/auditoria-regras.txt`. */
  auditoria: string | null;
  /** Pombal (pull e push da branch com o upstream dela); null = sem git ou branch sem upstream. */
  pombal: Pombal | null;
  /** Tabela "Subir" do `OPERACAO.md` com o estado das portas (lareira); null = sem lado com comando. */
  lareira: Lareira | null;
  /** Link do artifact "Sprints" (`<porao.pastaSprints>/painel/artifact.txt`): quadrinho ao lado do agente de sprint; null = sem. */
  painelSprints: string | null;
}

export interface WorldSession extends SessionInfo {
  /** Nome do morador, único na vila (ver moradores.ts). */
  name: string;
  /** Marca do nome (`f`, `m` ou neutro): a aparência combina com ela (ver `generoDoNome`). */
  genero: 'f' | 'm' | null;
  /** Conta exata da sessão, como o terminal abre (perfil.ts); `provedor` decide a roupa (fria no DeepSeek). */
  conta: ContaResumo;
  /** Id do projeto onde o NPC mora; null = mora na praça. */
  projectId: string | null;
  /** Terminal aberto pela própria vila. */
  inTown: boolean;
  /** Processo do Claude rodando (na vila ou fora dela, visto pelos hooks). */
  live: boolean;
  /** Estado informado pelos hooks; null = sem hooks para esta sessão. */
  status: SessionStatus | null;
  /** O que está fazendo agora, pela categoria da ferramenta (balão da vila); null = sem categoria ou parada. */
  atividade: Atividade | null;
  /** Janela de contexto usada. `estimated` = calculada do .jsonl, sem o status line. */
  context: { percent: number; tokens: number; window: number; estimated: boolean } | null;
  /** Mora no porão da casa (maestro ou tarefa de uma rodada, ver porao.ts): não aparece no mapa nem na casa. */
  porao: PapelNoPorao | null;
  /** Dorme no quarto da casa (quarto.ts): fora da sala e do mapa. Sessão com processo rodando nunca aparece dormindo. */
  dormindo: boolean;
}

export interface World {
  projects: Project[];
  sessions: WorldSession[];
  /** Agentes globais e dos projetos (Fábrica, PD-4). */
  agents: AgentSummary[];
  /** Skills globais e dos projetos (Fábrica, parede de ferramentas). */
  skills: SkillSummary[];
  usage: Usage | null;
  /** Código do Dev Valley mudou depois que a vila subiu (sino da praça). */
  restart: RestartPending;
  /** Outdoor dos guardrails; null = não configurado (`guardrails` no config local). */
  guardrails: Guardrails | null;
  /** NPCs conversando: `de` citou `para` com `@Nome` na mensagem em curso (só entre sessões da vila). */
  conversas: { de: string; para: string }[];
  /** Pedidos do maestro para abrir sessões, esperando o clique no cartão do porão (MA-1, fase 3). */
  pedidosPorao: PedidoPorao[];
  /** Maestros que chamaram o usuário no meio da rodada: id da sessão → motivo (❗ no maestro, 04/11/2026). */
  maestroChamando: Record<string, string>;
  /** Rodadas do maestro em andamento, conduzidas pela vila (maestro v2): o quadro da estante de partitura. */
  rodadasPorao: RodadaNoMundo[];
  /** Contas configuradas, Claude primeiro: o seletor de conta da sessão avulsa (banco da praça). */
  contas: ContaResumo[];
}

/** Janelas possíveis quando ainda não sabemos o tamanho real para o modelo. */
const DEFAULT_WINDOW = 200_000;
const LARGE_WINDOW = 1_000_000;

/**
 * Sem o status line, deduz a janela de cada modelo: se alguma sessão dele já passou de 200k
 * tokens, a janela só pode ser a grande.
 */
function guessWindows(sessions: SessionInfo[]): Map<string, number> {
  const guess = new Map<string, number>();
  for (const s of sessions) {
    if (!s.model || s.contextTokens === null) continue;
    if (s.contextTokens > DEFAULT_WINDOW) guess.set(s.model, LARGE_WINDOW);
    else if (!guess.has(s.model)) guess.set(s.model, DEFAULT_WINDOW);
  }
  return guess;
}

function contextOf(s: SessionInfo, statusLine: StatusLineStore, guessed: Map<string, number>): WorldSession['context'] {
  const exact = statusLine.context(s.id);
  // O status line é a fonte exata; o .jsonl só ganha se for mais novo (ex.: sessão continuou sem ele).
  if (exact && exact.updatedAt >= s.lastActivity - 5000) {
    return { percent: Math.round(exact.percent), tokens: exact.tokens, window: exact.window, estimated: false };
  }
  if (s.contextTokens === null) return null;
  const window = statusLine.windowFor(s.model) ?? (s.model ? guessed.get(s.model) : undefined) ?? DEFAULT_WINDOW;
  return { percent: Math.min(100, Math.round((s.contextTokens / window) * 100)), tokens: s.contextTokens, window, estimated: true };
}

async function discoverProjectDirs(config: Config): Promise<string[]> {
  const dirs = new Set<string>(config.extraProjects);
  for (const root of [...config.projectRoots, ...contasDe(config).flatMap((c) => c.roots)]) {
    let entries;
    try {
      entries = await fs.readdir(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.') || config.ignore.includes(e.name)) continue;
      dirs.add(path.join(root, e.name));
    }
  }
  return [...dirs].sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
}

async function loadProject(dir: string, config: Config, portas: Map<number, number | null>, lidos: ReadonlySet<string>): Promise<Project> {
  const [isGit, pendencias, painel, progress, missing, sementes, relatorios, estante, retrabalho, auditoria, lareira, painelSprints] = await Promise.all([
    gitOps.isGitRepo(dir),
    readPendencias(dir),
    readPainel(dir),
    summarizeProgress(dir),
    missingStructure(dir),
    readSementes(dir),
    readRelatorios(dir, lidos),
    readEstante(dir),
    readRetrabalho(dir),
    readAuditoria(dir),
    readLareira(dir, portas),
    readPainelSprints(dir, config.porao.pastaSprints),
  ]);
  const base: Project = {
    id: dir,
    name: path.basename(dir),
    path: dir,
    isGit,
    casaPrincipal: null,
    contaPadrao: resumoDe(contaPadraoDe(dir, config)),
    contas: contasDaCasa(dir, config).map(resumoDe),
    branch: null,
    remote: null,
    changes: [],
    pendencias,
    painel,
    quadro: await readQuadro(dir, painel),
    progress,
    missingStructure: missing,
    sementes,
    relatorios,
    estante,
    retrabalho,
    auditoria,
    pombal: null,
    lareira,
    painelSprints,
  };
  if (!isGit) return base;
  const [branch, remote, changes] = await Promise.all([
    gitOps.branch(dir),
    gitOps.remoteUrl(dir),
    gitOps.changes(dir).catch(() => []),
  ]);
  return { ...base, branch, remote, changes, pombal: await readPombal(dir, branch) };
}

/**
 * Worktree vira andar (WT-1, decisão do usuário, 30/11/2026): preenche `casaPrincipal` de cada worktree cujo repositório
 * principal também é casa da vila. Compara pelo caminho real, porque o git devolve o caminho sem link simbólico.
 */
export async function ligarAndares(projects: Project[]): Promise<void> {
  const real = (p: string) => fs.realpath(p).catch(() => path.resolve(p));
  const porCaminho = new Map(await Promise.all(projects.map(async (p) => [await real(p.path), p] as const)));
  await Promise.all(
    projects
      .filter((p) => p.isGit)
      .map(async (p) => {
        const principal = await gitOps.repositorioPrincipal(p.path);
        const casa = principal ? porCaminho.get(await real(principal)) : undefined;
        if (casa && casa !== p) p.casaPrincipal = casa.id;
      }),
  );
}

function ownerOf(session: SessionInfo, projects: Project[]): Project | null {
  // O projeto de caminho mais longo vence (subpastas aninhadas).
  let best: Project | null = null;
  for (const p of projects) {
    if (session.cwd === p.path || session.cwd.startsWith(p.path + '/')) {
      if (!best || p.path.length > best.path.length) best = p;
    }
  }
  return best;
}

export interface LiveSession {
  id: string;
  cwd: string;
  startedAt: number;
}

export async function buildWorld(
  config: Config,
  terminals: LiveSession[],
  hooks: HookState[],
  statusLine: StatusLineStore,
  moradores: Moradores,
  agents: Agents,
  skills: Skills,
  porao: Pick<Porao, 'papeis' | 'pedidosAbertos' | 'chamadosAbertos' | 'rodadasNoMundo'>,
  relatoriosLidos: Pick<RelatoriosLidos, 'lidos'>,
  /** Conta escolhida ao abrir a sessão (`contas`), para a roupa sair certa antes de a conversa ser gravada. */
  contaEscolhida: (id: string) => Conta | null = () => null,
  /** Quarto (quem dorme entra qualquer que seja a idade); sem ele, ninguém dorme. */
  quarto: Pick<Quarto, 'ids' | 'manter'> | null = null,
): Promise<World> {
  const dirs = await discoverProjectDirs(config);
  // Uma checagem de portas por atualização, para todas as casas.
  const portas = await portasOcupadas();
  const lidos = await relatoriosLidos.lidos();
  const projects = await Promise.all(dirs.map((d) => loadProject(d, config, portas, lidos)));
  await ligarAndares(projects);
  const dormindo = (await quarto?.ids()) ?? new Set<string>();
  const all = await listSessions(config.sessionMaxAgeDays, projectsDirs(config), dormindo);
  // Conversas do Antigravity CLI (conta Gemini, 30/11/2026): lidas do disco, para não sumirem quando a vila reinicia.
  for (const c of contasDe(config).filter((x) => x.provedor === 'gemini')) all.push(...(await conversasGemini.listar(c.configDir, config.sessionMaxAgeDays, dormindo)));
  all.sort((a, b) => b.lastActivity - a.lastActivity);
  const known = new Set(all.map((s) => s.id));
  await quarto?.manter(known);
  const inTown = new Set(terminals.map((t) => t.id));
  const hookById = new Map(hooks.map((h) => [h.id, h]));

  // Sessões recém-abertas que ainda não gravaram o .jsonl.
  for (const s of [...terminals.map((t) => ({ id: t.id, cwd: t.cwd, at: t.startedAt })), ...hooks.map((h) => ({ id: h.id, cwd: h.cwd, at: h.updatedAt }))]) {
    if (known.has(s.id) || !s.cwd) continue;
    known.add(s.id);
    all.unshift({ id: s.id, cwd: s.cwd, title: 'Nova sessão', gitBranch: null, lastActivity: s.at, contextTokens: null, model: null, file: null, briefing: null });
  }

  const guessed = guessWindows(all);
  const papeis = await porao.papeis();
  const sessions: WorldSession[] = all.map((s) => {
    const hook = hookById.get(s.id);
    return {
      ...s,
      name: '',
      genero: null,
      conta: resumoDe(contaExataDaSessao(s, config, contaEscolhida(s.id))),
      lastActivity: Math.max(s.lastActivity, hook?.updatedAt ?? 0),
      projectId: ownerOf(s, projects)?.id ?? null,
      inTown: inTown.has(s.id),
      live: inTown.has(s.id) || !!hook,
      status: hook?.status ?? null,
      atividade: hook?.atividade ?? null,
      context: contextOf(s, statusLine, guessed),
      porao: papeis.get(s.id) ?? (s.briefing ? { papel: 'tarefa', ...s.briefing } : null),
      dormindo: dormindo.has(s.id) && !inTown.has(s.id) && !hook,
    };
  });
  await moradores.sync(sessions, projects);
  const naVila = new Set(sessions.map((s) => s.id));
  const conversas = hooks.flatMap((h) => (naVila.has(h.id) ? h.citados.filter((c) => naVila.has(c)).map((para) => ({ de: h.id, para })) : []));
  return {
    projects,
    sessions,
    agents: await agents.list(projects),
    skills: await skills.list(projects),
    usage: statusLine.usage,
    restart: await restartPending(),
    guardrails: await readGuardrails(config),
    conversas,
    pedidosPorao: porao.pedidosAbertos(),
    maestroChamando: porao.chamadosAbertos(),
    rodadasPorao: porao.rodadasNoMundo(),
    contas: contasDe(config).map(resumoDe),
  };
}
