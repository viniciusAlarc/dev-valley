/**
 * Hook da vila no Antigravity CLI (`agy`, conta Gemini, 30/11/2026): a entrada `dev-valley` do `hooks.json` global do
 * `agy` (`<configDir>/config/hooks.json`). O `hooks:install` só mexe nessa chave (regra 4): os hooks do usuário ficam.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from './config.js';

/** Nome da entrada da vila no `hooks.json` do `agy`. */
export const CHAVE_AGY = 'dev-valley';

/** Arquivo de hooks global do `agy` de uma conta Gemini. */
export const hooksJsonDoAgy = (configDir: string) => path.join(configDir, 'config', 'hooks.json');

/**
 * Comando do hook: o Node de verdade (o caminho real, não o atalho de sessão do gerenciador de versões, que some) rodando
 * `mod/gemini/hook.ts` direto, sem `tsx` (o Node tira os tipos), para cada evento custar pouco.
 */
export function comandoDoHookAgy(node = process.execPath): string {
  const real = fs.realpathSync(node);
  return `${JSON.stringify(real)} --no-warnings ${JSON.stringify(path.join(ROOT_DIR, 'mod', 'gemini', 'hook.ts'))}`;
}

/**
 * O `hooks.json` com a entrada da vila posta (ou tirada, com `comando` null). Eventos sem matcher (início, cada chamada
 * do modelo, parada) recebem a lista de handlers direto; os de ferramenta casam todas (`*`). Timeout curto: o hook
 * responde sozinho se a vila não responder.
 */
export function hooksDoAgy(atual: unknown, comando: string | null): Record<string, unknown> {
  const base = atual && typeof atual === 'object' && !Array.isArray(atual) ? { ...(atual as Record<string, unknown>) } : {};
  delete base[CHAVE_AGY];
  if (!comando) return base;
  const handler = [{ type: 'command', command: comando, timeout: 5 }];
  const ferramenta = [{ matcher: '*', hooks: handler }];
  base[CHAVE_AGY] = {
    SessionStart: handler,
    PreInvocation: handler,
    PreToolUse: ferramenta,
    PostToolUse: ferramenta,
    Stop: handler,
  };
  return base;
}
