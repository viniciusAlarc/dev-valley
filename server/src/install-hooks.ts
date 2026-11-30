/**
 * Instala (ou remove, com --uninstall) a integração do Dev Valley com o Claude Code:
 * - o mod `dev-valley` (pasta `mod/`, marketplace local na raiz do repo): eventos de sessão, rodapé, nomes e `@Nome`
 *   (decisão de 26/10/2026, PD-11);
 * - os hooks de shell que o mod não consegue fazer (SHELL_EVENTS: o pedido de permissão), no ~/.claude/settings.json;
 * - a bibliotecária em ~/.claude/agents (os outros agentes da vila rodam só pela vila, por `--agents`).
 * Tudo isso vale para cada conta do Claude Code (`config.contas`, 19/11/2026): o de sempre (~/.claude), o pessoal
 * (decisão do usuário de 01/11/2026) e as assinaturas DeepSeek, para toda sessão acender o status na vila.
 * No settings.json só mexe no que é do Dev Valley (entradas marcadas com MARKER): hooks e status line que você já tem
 * ficam intactos.
 * Na conta Gemini (Antigravity CLI, 30/11/2026) põe só a entrada `dev-valley` do `<configDir>/config/hooks.json`, com
 * backup; os outros hooks do `agy` ficam intactos.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { hookCommand, MARKER, SHELL_EVENTS } from './claude-commands.js';
import { CATALOG_PATH } from './catalog.js';
import { loadConfig, ROOT_DIR } from './config.js';
import { CHAVE_AGY, comandoDoHookAgy, hooksDoAgy, hooksJsonDoAgy } from './gemini-hooks.js';
import { MORADORES_DIR } from './moradores.js';

const MARKETPLACE = 'dev-valley';
const PLUGIN = `dev-valley@${MARKETPLACE}`;
/** Porta da vila para o mod (ele não lê o dev-valley.config.json, que mora no repo). */
const VILA_FILE = path.join(MORADORES_DIR, 'vila.json');
/** Agentes da vila que as sessões também usam, por isso copiados para `<conta>/agents`; os demais rodam só pela vila. */
const NA_CONTA = new Set(['bibliotecaria.md']);

interface HookEntry {
  matcher?: string;
  hooks: { type: string; command: string; timeout?: number }[];
}

const isOurs = (entry: HookEntry) => entry.hooks?.some((h) => h.command?.includes(MARKER));
const uninstall = process.argv.includes('--uninstall');
const notes: string[] = [];
const config = loadConfig();
const PADRAO = path.join(os.homedir(), '.claude');
// Só os perfis do Claude Code: a conta Gemini (Antigravity CLI, ~/.gemini) tem hooks próprios (30/11/2026).
const perfis = [...new Set([PADRAO, ...config.contas.filter((c) => c.provedor !== 'gemini').map((c) => c.configDir)])];

for (const perfilDir of perfis) {
  const SETTINGS = path.join(perfilDir, 'settings.json');
  const env = { ...process.env, CLAUDE_CONFIG_DIR: perfilDir === PADRAO ? undefined : perfilDir };
  const claude = (...args: string[]) => execFileSync('claude', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env });

  // ---- settings.json: tira tudo o que é do Dev Valley e repõe só os hooks de permissão ----
  if (fs.existsSync(SETTINGS)) {
    const settings = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
    const before = JSON.stringify(settings);
    const hooks: Record<string, HookEntry[]> = settings.hooks ?? {};
    for (const event of Object.keys(hooks)) {
      hooks[event] = hooks[event].filter((e) => !isOurs(e));
      if (!hooks[event].length) delete hooks[event];
    }
    settings.hooks = hooks;
    if (!Object.keys(hooks).length) delete settings.hooks;
    if (settings.statusLine?.command?.includes(MARKER)) delete settings.statusLine;
    if (!uninstall) {
      const command = hookCommand(config.port);
      for (const event of SHELL_EVENTS) {
        const entry: HookEntry = { hooks: [{ type: 'command', command, timeout: 3 }] };
        if (event === 'PermissionRequest') entry.matcher = '*';
        (hooks[event] ??= []).push(entry);
      }
      settings.hooks = hooks;
    }
    if (JSON.stringify(settings) !== before) {
      fs.copyFileSync(SETTINGS, `${SETTINGS}.bak-dev-valley`);
      fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n');
      const what = uninstall ? 'entradas do Dev Valley tiradas' : `só ${SHELL_EVENTS.join(' e ')} ficam como hook de shell`;
      notes.push(`${SETTINGS} atualizado: ${what} (backup: ${SETTINGS}.bak-dev-valley).`);
    }
  }

  // ---- o mod ----
  const hasMarketplace = () => claude('plugin', 'marketplace', 'list').includes(`❯ ${MARKETPLACE}\n`);
  const hasPlugin = () => claude('plugin', 'list').includes(`❯ ${PLUGIN}\n`);
  if (uninstall) {
    if (hasPlugin()) claude('plugin', 'uninstall', PLUGIN, '--scope', 'user');
    if (hasMarketplace()) claude('plugin', 'marketplace', 'remove', MARKETPLACE);
    if (perfilDir === PADRAO) fs.rmSync(VILA_FILE, { force: true });
    notes.push(`Mod dev-valley removido de ${perfilDir}.`);
  } else {
    fs.mkdirSync(MORADORES_DIR, { recursive: true });
    fs.writeFileSync(VILA_FILE, JSON.stringify({ port: config.port }, null, 2) + '\n');
    if (!hasMarketplace()) claude('plugin', 'marketplace', 'add', ROOT_DIR);
    if (!hasPlugin()) claude('plugin', 'install', PLUGIN, '--scope', 'user');
    notes.push(`Mod ${PLUGIN} instalado em ${perfilDir} (lido direto de ${path.join(ROOT_DIR, 'mod')}: editar lá vale na próxima sessão).`);
  }

  // ---- Agentes permanentes (NPCs especiais) ----
  const AGENTS_DIR = path.join(perfilDir, 'agents');
  const AGENT_MARKER = '<!-- dev-valley:';
  for (const file of fs.readdirSync(path.join(ROOT_DIR, 'server', 'agents'))) {
    const target = path.join(AGENTS_DIR, file);
    const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
    // Um agente com o mesmo nome criado por você nunca é sobrescrito nem apagado.
    if (existing !== null && !existing.includes(AGENT_MARKER)) {
      notes.push(`⚠ ${target} já existe e não é do Dev Valley — mantive o seu.`);
      continue;
    }
    // Os outros agentes da vila rodam só pela vila (`--agents` em consulta.ts, lidos de server/agents/): a cópia na
    // conta só poluía a lista de subagentes das sessões. Cópia de instalação antiga sai (24/11/2026).
    if (uninstall || !NA_CONTA.has(file)) {
      if (existing !== null) {
        fs.rmSync(target);
        if (!uninstall) notes.push(`Cópia antiga removida (o agente roda só pela vila): ${target}`);
      }
      continue;
    }
    const content = fs.readFileSync(path.join(ROOT_DIR, 'server', 'agents', file), 'utf8').replaceAll('{{CATALOGO}}', CATALOG_PATH);
    fs.mkdirSync(AGENTS_DIR, { recursive: true });
    fs.writeFileSync(target, content);
    notes.push(`Agente instalado: ${target}`);
  }
}

// ---- Conta Gemini: o hook da vila no Antigravity CLI ----
for (const conta of config.contas.filter((c) => c.provedor === 'gemini')) {
  const arquivo = hooksJsonDoAgy(conta.configDir);
  const existe = fs.existsSync(arquivo);
  let atual: unknown = {};
  if (existe && fs.readFileSync(arquivo, 'utf8').trim()) {
    try {
      atual = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    } catch {
      notes.push(`⚠ ${arquivo} não é JSON válido: não mexi (conserte e rode de novo).`);
      continue;
    }
  }
  const novo = hooksDoAgy(atual, uninstall ? null : comandoDoHookAgy());
  if (JSON.stringify(novo) === JSON.stringify(atual)) continue;
  if (existe) fs.copyFileSync(arquivo, `${arquivo}.bak-dev-valley`);
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, JSON.stringify(novo, null, 2) + '\n');
  notes.push(`${arquivo}: entrada "${CHAVE_AGY}" ${uninstall ? 'tirada' : 'posta'}${existe ? ` (backup: ${arquivo}.bak-dev-valley)` : ''}.`);
}

console.log(
  `${uninstall ? '🧹 Integração do Dev Valley removida.' : '🔔 Integração do Dev Valley instalada.'}\n   ${notes.join('\n   ')}` +
    (uninstall ? '' : '\n   Vale para sessões novas ou reabertas (numa aberta: /reload-plugins).'),
);
