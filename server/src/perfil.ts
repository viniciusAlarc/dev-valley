/**
 * Contas do Claude Code (decisão do usuário, 01/11/2026; redesenhada em 19/11/2026). Cada conta é um perfil do Claude
 * Code com nome, pasta de configuração e provedor: Claude (a de `~/.claude`) ou DeepSeek (as assinaturas). O objetivo
 * continua o de antes: não gastar a licença do trabalho com coisa pessoal, sem fronteira de dados.
 *
 * A casa escolhe a conta pela raiz (`roots`): a casa pessoal abre na conta pessoal, o resto no Claude. Toda sessão nova
 * pode escolher outra conta do mesmo tipo (pessoal ou trabalho) na tela do painel da casa. A escolha vale só para ela.
 * Desde 30/11/2026 a conta pessoal é o Gemini (Antigravity CLI, `agy`), que não é perfil do Claude Code: fica fora das
 * pastas de conversa e dos plugins do Claude Code, e o terminal dela abre o `agy`.
 * Ao retomar, a pasta da conversa (`.jsonl`) manda, nunca a pasta do projeto.
 */
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLAUDE_PROJECTS_DIR, CONTA_CLAUDE, type Config, type Conta } from './config.js';
import { brainDoAgy } from './gemini.js';

export type { Conta, Finalidade, Provedor } from './config.js';

const dentro = (dir: string, root: string) => {
  const rel = path.relative(root, dir);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/** Um arquivo de conversa mora em `<configDir>/projects/...` de uma das contas. */
const dentroDoPerfil = (file: string, configDir: string) => dentro(file, path.join(configDir, 'projects'));

/** Todas as contas, Claude primeiro; tolera um Config montado à mão sem a conta do Claude. */
export function contasDe(config: Pick<Config, 'contas'>): Conta[] {
  const contas = config.contas ?? [];
  return contas.some((c) => c.configDir === CONTA_CLAUDE.configDir) ? contas : [CONTA_CLAUDE, ...contas];
}

/** A conta padrão de uma pasta: a primeira cuja raiz contém a pasta; sem raiz, o Claude. */
export function contaPadraoDe(dir: string, config: Pick<Config, 'contas'>): Conta {
  return contasDe(config).find((c) => c.roots.some((r) => dentro(dir, r))) ?? CONTA_CLAUDE;
}

/**
 * As contas que a casa oferece: as da mesma finalidade da conta padrão (pessoal ou trabalho). A casa pessoal abre só as
 * pessoais, que hoje são o Gemini (decisão do usuário, 30/11/2026; substitui a de 25/11, que oferecia também as
 * DeepSeek de trabalho); o Claude segue fora dela, que é a licença do trabalho.
 */
export function contasDaCasa(dir: string, config: Pick<Config, 'contas'>): Conta[] {
  const padrao = contaPadraoDe(dir, config);
  return contasDe(config).filter((c) => c.finalidade === padrao.finalidade);
}

/** A conta é um perfil do Claude Code (Claude ou DeepSeek); o Gemini roda no Antigravity CLI. */
export const ehClaudeCode = (c: Pick<Conta, 'provedor'>) => c.provedor !== 'gemini';

/** Só as contas que são perfis do Claude Code: as que têm `projects/`, plugins e `settings.json` do Claude Code. */
export const contasClaudeCode = (config: Pick<Config, 'contas'>): Conta[] => contasDe(config).filter(ehClaudeCode);

/** Conta pelo nome (o que o front manda ao abrir a sessão); null = não existe mais no config. */
export function contaPorNome(config: Pick<Config, 'contas'>, nome: string | null | undefined): Conta | null {
  if (!nome) return null;
  return contasDe(config).find((c) => c.nome === nome) ?? null;
}

/**
 * A conta dona de uma conversa salva: a pasta de configuração em que o `.jsonl` mora. É a fonte para retomar sem abrir
 * na conta errada (um `--resume` no perfil de sempre não encontra a conversa gravada no DeepSeek). null = arquivo fora
 * das contas configuradas (config mudou desde a sessão).
 */
export function contaDoArquivo(file: string, config: Pick<Config, 'contas'>): Conta | null {
  // Transcript do `agy` (conta Gemini, 30/11/2026): mora na pasta de conversas dele.
  const gemini = contasDe(config).find((c) => c.provedor === 'gemini' && dentro(file, brainDoAgy(c.configDir)));
  if (gemini) return gemini;
  return contasClaudeCode(config).find((c) => dentroDoPerfil(file, c.configDir)) ?? (dentro(file, CLAUDE_PROJECTS_DIR) ? CONTA_CLAUDE : null);
}

/**
 * Conta exata de uma sessão: a conversa salva manda; sem arquivo ainda, a escolha feita ao abrir; sem escolha, a pasta
 * do projeto (como era antes das contas).
 */
export function contaDaSessao(
  s: { cwd: string; file: string | null },
  config: Pick<Config, 'contas'>,
  escolha?: Conta | null,
): Conta {
  if (s.file) {
    const doArquivo = contaDoArquivo(s.file, config);
    if (doArquivo) return doArquivo;
  }
  return escolha ?? contaPadraoDe(s.cwd, config);
}

/** Onde o Claude Code grava as conversas: a pasta de cada conta. */
export function projectsDirs(config: Pick<Config, 'contas'>): string[] {
  return [...new Set(contasClaudeCode(config).map((c) => path.join(c.configDir, 'projects')))];
}

/** A mesma lista, com a conta dona de cada pasta (moinho e biblioteca). */
export function projectsDirsPorConta(config: Pick<Config, 'contas'>): { dir: string; conta: Conta }[] {
  return contasClaudeCode(config).map((c) => ({ dir: path.join(c.configDir, 'projects'), conta: c }));
}

/**
 * Trava: uma conta que fala com outra API só abre se o `settings.json` dela manda para fora da Anthropic e tem a chave
 * preenchida. Sem isso o `claude` cairia no login de sempre, que é a licença do trabalho. Devolve o motivo, ou null
 * quando está tudo certo. Nunca põe o valor da chave na mensagem (G13).
 */
export function problemaDaContaSync(configDir: string): string | null {
  const arquivo = path.join(configDir, 'settings.json');
  let env: Record<string, unknown>;
  try {
    env = JSON.parse(readFileSync(arquivo, 'utf8')).env ?? {};
  } catch {
    return `${arquivo} não existe ou não é JSON válido.`;
  }
  const url = typeof env.ANTHROPIC_BASE_URL === 'string' ? env.ANTHROPIC_BASE_URL : '';
  if (!url || /(^|\.)anthropic\.com/.test(new URL(url, 'http://x').hostname)) {
    return `${arquivo} não tem ANTHROPIC_BASE_URL apontando para outra API (env).`;
  }
  const chave = [env.ANTHROPIC_AUTH_TOKEN, env.ANTHROPIC_API_KEY].find((v) => typeof v === 'string' && v.trim()) as string | undefined;
  if (!chave || chave.startsWith('COLE_')) return `${arquivo} está sem a chave da API (ANTHROPIC_AUTH_TOKEN no env).`;
  return null;
}

/** Delega para a síncrona: a regra de "fora da Anthropic + chave" mora num lugar só. */
export async function problemaDaConta(configDir: string): Promise<string | null> {
  return problemaDaContaSync(configDir);
}

/**
 * Pastas fora do projeto que a sessão Gemini enxerga (`--add-dir`): o mapa de moradores e as conversas do Claude Code,
 * para o `@Nome` funcionar como no Claude (o contexto do citado aponta o `.jsonl` dele). Sem isso a sandbox do `agy`
 * não acha a pasta (visto na vila em 30/11/2026). Sem fronteira de dados entre as contas: decisão D5, 01/11/2026.
 */
export function pastasDoGemini(
  config: Pick<Config, 'contas'> & Partial<Pick<Config, 'guardrails'>>,
  home = os.homedir(),
  existe = existsSync,
): string[] {
  // O repositório de regras (fase 4, 30/11/2026): o `~/.gemini/GEMINI.md` manda ler arquivos de lá sob demanda. Vem do
  // config local (`guardrails.core` = `<regras>/guardrails-ia/guardrails-core.md`), nunca de caminho escrito aqui.
  const regras = config.guardrails?.core ? [path.dirname(path.dirname(config.guardrails.core))] : [];
  return [path.join(home, '.claude', 'dev-valley'), ...projectsDirs(config), ...regras].filter((p) => existe(p));
}

/** Programa que o terminal da vila abre: o Claude Code, ou o Antigravity CLI na conta Gemini (30/11/2026). */
export type Programa = 'claude' | 'agy';

/** Onde o `agy` está, procurado no PATH do servidor; null = não instalado. */
export function acharAgy(caminhos = process.env.PATH ?? ''): string | null {
  for (const dir of caminhos.split(path.delimiter)) {
    if (dir && existsSync(path.join(dir, 'agy'))) return path.join(dir, 'agy');
  }
  return null;
}

/**
 * Variáveis extras do terminal de uma pasta e o programa que ele abre. Com escolha (conta escolhida na sessão, ou a
 * conversa que já diz onde mora): abre nela, ou devolve o motivo de não poder. Sem escolha: a conta padrão pela raiz da
 * pasta. O Claude de ~/.claude nunca recebe `CLAUDE_CONFIG_DIR`, e as contas DeepSeek sempre recebem (com a trava da
 * chave). A conta Gemini abre o `agy` sem `CLAUDE_CONFIG_DIR` e só se ele estiver instalado.
 */
export async function ambienteDoTerminal(
  cwd: string,
  config: Pick<Config, 'contas'> & Partial<Pick<Config, 'guardrails'>>,
  escolha?: Conta | null,
  agy: () => string | null = acharAgy,
): Promise<{ env: Record<string, string | undefined>; programa: Programa; pastas?: string[] } | { erro: string }> {
  const alvo = escolha ?? contaPadraoDe(cwd, config);
  if (alvo.provedor === 'gemini') {
    if (!agy()) return { erro: `${alvo.nome}: o Antigravity CLI (agy) não está instalado no PATH da vila.` };
    return { env: { CLAUDE_CONFIG_DIR: undefined }, programa: 'agy', pastas: pastasDoGemini(config) };
  }
  if (alvo.provedor === 'claude') {
    return { env: { CLAUDE_CONFIG_DIR: alvo.configDir === CONTA_CLAUDE.configDir ? undefined : alvo.configDir }, programa: 'claude' };
  }
  const erro = await problemaDaConta(alvo.configDir);
  return erro ? { erro: `${alvo.nome}: ${erro}` } : { env: { CLAUDE_CONFIG_DIR: alvo.configDir }, programa: 'claude' };
}
