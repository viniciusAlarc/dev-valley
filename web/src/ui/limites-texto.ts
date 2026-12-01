import type { JanelaCota, World } from '../api';
import { pct, voltaQuando } from '../game/limites';

/** As linhas do canto inferior esquerdo (os limites das contas), sem DOM para poder ser testado. Uso: `limitesHud.ts`. */
type Sev = 'normal' | 'warning' | 'critical';
const nivel = (valor: number, aviso: number, critico: number): Sev => (valor >= critico ? 'critical' : valor >= aviso ? 'warning' : 'normal');

export interface Linha {
  rotulo: string;
  curto: string;
  percent: number;
  sev: Sev;
  detalhe: string;
}

function curtoDoLimite(kind: string, label: string) {
  if (kind === 'session' || kind === 'five_hour') return '5h';
  if (kind === 'weekly_all' || kind === 'seven_day') return '7d';
  return label.replace(/^Semana — /, '');
}

export function linhasDosLimites(usage: World['usage'], now = new Date()): Linha[] {
  return (usage?.rows ?? []).map((r) => ({
    rotulo: r.label,
    curto: curtoDoLimite(r.kind, r.label),
    percent: pct(r),
    sev: (r.severity as Sev) ?? 'normal',
    detalhe: voltaQuando(r.resetsAt, now),
  }));
}

/**
 * As linhas de um grupo de cota do Antigravity CLI (Gemini, ou Claude e GPT): 5 h e semana, com os mesmos limiares do
 * Claude (75% aviso, 90% crítico, `statusline.ts`). Grupo sem uso não tem data de renovação.
 */
export function linhasDaCota(janelas: JanelaCota[], now = new Date()): Linha[] {
  return janelas.map((j) => {
    const p = Math.round(j.usado);
    return {
      rotulo: j.janela === '5h' ? 'Sessão (5h)' : 'Semana',
      curto: j.janela === '5h' ? '5h' : '7d',
      percent: p,
      sev: nivel(p, 75, 90),
      detalhe: j.renovaEm ? voltaQuando(j.renovaEm, now) : 'sem uso',
    };
  });
}

/** Crédito da DeepSeek: "US$ 4,30" (a lógica é de crédito, não de limite, decisão do usuário de 30/11/2026). */
export function textoDoCredito(moeda: string, total: number): string {
  const valor = total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return moeda === 'USD' ? `US$ ${valor}` : moeda === 'CNY' ? `¥ ${valor}` : `${valor} ${moeda}`.trim();
}
