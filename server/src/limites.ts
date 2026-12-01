/**
 * Limites das contas além do Claude (decisão do usuário, 30/11/2026): o canto "Limites" mostra o profissional (Claude e
 * o crédito da DeepSeek) e o pessoal (as cotas do plano Google AI Pro no Antigravity CLI: Gemini, e Claude e GPT, cada
 * grupo com limite de 5 h e semanal; o segundo aparece como "Claude AGY").
 *
 * - **Gemini:** `agy -p /usage --output-format json`, comando do próprio `agy` (não chama o modelo, não gasta cota nem
 *   cria conversa; conferido em 30/11/2026).
 * - **DeepSeek:** `GET https://api.deepseek.com/user/balance` com a chave do `settings.json` da conta (a mesma consulta
 *   da skill `/saldo`). A chave fica no servidor: nunca vai ao front nem a log (G13).
 */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Config } from './config.js';
import { acharAgy } from './perfil.js';

/** Quanto tempo uma leitura vale: a cota muda devagar e cada leitura abre um processo (agy) ou vai à rede (DeepSeek). */
const VALIDADE_MS = 3 * 60_000;

export interface JanelaCota {
  janela: '5h' | 'semana';
  /** Quanto já foi usado, de 0 a 100 (o `agy` dá o que resta). */
  usado: number;
  /** Quando renova; null = grupo ainda sem uso (o `agy` manda 1970). */
  renovaEm: string | null;
}

export interface GrupoCota {
  nome: string;
  janelas: JanelaCota[];
}

export interface SaldoConta {
  conta: string;
  moeda: string;
  total: number;
}

export interface LimitesExtras {
  /** Cotas do plano no Antigravity CLI; null = sem conta Gemini, sem `agy` ou leitura falhou. */
  gemini: { grupos: GrupoCota[]; atualizadoEm: number } | null;
  /** Crédito de cada conta DeepSeek que respondeu. */
  deepseek: SaldoConta[];
}

/**
 * "Gemini Models" → "Gemini"; "Claude and GPT models" → "Claude AGY" (nome escolhido pelo usuário em 01/12/2026: é a
 * cota do Claude dentro do Antigravity, separada da do Claude profissional). Outro grupo: o nome sem " models".
 */
const nomeDoGrupo = (n: string) => (/^claude\b/i.test(n.trim()) ? 'Claude AGY' : n.replace(/\s+models$/i, '').replace(/\s+and\s+/i, ' e ').trim());

/** As cotas do JSON do `/usage` do `agy` (`command.data.groups`); [] = formato inesperado. */
export function lerUsageDoAgy(json: unknown): GrupoCota[] {
  const grupos = (json as any)?.command?.data?.groups;
  if (!Array.isArray(grupos)) return [];
  return grupos
    .map((g: any): GrupoCota => ({
      nome: nomeDoGrupo(String(g?.name ?? '')),
      janelas: (Array.isArray(g?.buckets) ? g.buckets : [])
        .filter((b: any) => (b?.window === '5h' || b?.window === 'weekly') && typeof b?.remaining_fraction === 'number')
        .map((b: any): JanelaCota => {
          const t = Date.parse(b.reset_time);
          return {
            janela: b.window === '5h' ? '5h' : 'semana',
            usado: Math.max(0, Math.min(100, (1 - b.remaining_fraction) * 100)),
            renovaEm: Number.isFinite(t) && t > 0 ? new Date(t).toISOString() : null,
          };
        })
        .sort((a: JanelaCota, b: JanelaCota) => (a.janela === '5h' ? -1 : 1) - (b.janela === '5h' ? -1 : 1)),
    }))
    .filter((g: GrupoCota) => g.nome && g.janelas.length);
}

/** O saldo da resposta do `/user/balance` da DeepSeek: o primeiro em dólar, senão o primeiro; null = sem saldo. */
export function lerSaldoDeepSeek(json: unknown): { moeda: string; total: number } | null {
  const infos = (json as any)?.balance_infos;
  if (!Array.isArray(infos) || !infos.length) return null;
  const b = infos.find((i: any) => i?.currency === 'USD') ?? infos[0];
  const total = Number(b?.total_balance);
  return Number.isFinite(total) ? { moeda: String(b.currency ?? ''), total } : null;
}

/** Chave da DeepSeek do `settings.json` da conta, só se a conta fala com a DeepSeek; null = não consulta. */
export function chaveDaDeepSeek(configDir: string): string | null {
  try {
    const env = JSON.parse(readFileSync(path.join(configDir, 'settings.json'), 'utf8')).env ?? {};
    const url = typeof env.ANTHROPIC_BASE_URL === 'string' ? env.ANTHROPIC_BASE_URL : '';
    if (!/(^|\.)deepseek\.com$/.test(new URL(url).hostname)) return null;
    const chave = [env.ANTHROPIC_AUTH_TOKEN, env.ANTHROPIC_API_KEY].find((v) => typeof v === 'string' && v.trim() && !v.startsWith('COLE_'));
    return chave ?? null;
  } catch {
    return null;
  }
}

type Rodar = (programa: string, args: string[]) => Promise<string>;
const rodar: Rodar = (programa, args) =>
  new Promise((resolve, reject) =>
    execFile(programa, args, { cwd: os.tmpdir(), timeout: 30_000, maxBuffer: 1 << 20 }, (err, out) => (err ? reject(err) : resolve(out))),
  );

export class Limites {
  private guardado: { em: number; valor: LimitesExtras } | null = null;
  private lendo: Promise<LimitesExtras> | null = null;

  constructor(
    private config: Pick<Config, 'contas'>,
    private agy: () => string | null = acharAgy,
    private executar: Rodar = rodar,
    private buscar: typeof fetch = fetch,
  ) {}

  /** A última leitura, se ainda vale; senão lê de novo (uma leitura por vez). */
  async ler(agora = Date.now()): Promise<LimitesExtras> {
    if (this.guardado && agora - this.guardado.em < VALIDADE_MS) return this.guardado.valor;
    this.lendo ??= this.lerAgora(agora).finally(() => (this.lendo = null));
    return this.lendo;
  }

  private async lerAgora(agora: number): Promise<LimitesExtras> {
    const [gemini, deepseek] = await Promise.all([this.lerGemini(agora), this.lerDeepSeek()]);
    // Leitura do Gemini que falhou mantém a anterior (o `agy` pode estar se atualizando): melhor velha que vazia.
    const valor = { gemini: gemini ?? this.guardado?.valor.gemini ?? null, deepseek };
    this.guardado = { em: agora, valor };
    return valor;
  }

  private async lerGemini(agora: number): Promise<LimitesExtras['gemini']> {
    const agy = this.agy();
    if (!agy || !this.config.contas.some((c) => c.provedor === 'gemini')) return null;
    try {
      const grupos = lerUsageDoAgy(JSON.parse(await this.executar(agy, ['-p', '/usage', '--output-format', 'json'])));
      return grupos.length ? { grupos, atualizadoEm: agora } : null;
    } catch {
      return null;
    }
  }

  private async lerDeepSeek(): Promise<SaldoConta[]> {
    const out: SaldoConta[] = [];
    for (const c of this.config.contas.filter((x) => x.provedor === 'deepseek')) {
      const chave = chaveDaDeepSeek(c.configDir);
      if (!chave) continue;
      try {
        const res = await this.buscar('https://api.deepseek.com/user/balance', {
          headers: { Authorization: `Bearer ${chave}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        });
        const saldo = res.ok ? lerSaldoDeepSeek(await res.json()) : null;
        if (saldo) out.push({ conta: c.nome, ...saldo });
      } catch {
        // sem rede ou API fora: a conta só não aparece nesta leitura
      }
    }
    return out;
  }
}
