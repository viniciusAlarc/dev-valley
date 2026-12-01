import { api, onWorld, type LimitesExtras, type World } from '../api';
import { linhasDaCota, linhasDosLimites, textoDoCredito, type Linha } from './limites-texto';
import { escapeHtml, timeAgo } from './panel';

/**
 * Canto inferior esquerdo: os limites das contas (decisão do usuário, 30/11/2026: só limites, sem a máquina), em dois
 * grupos. **Profissional:** Claude (5h e semana, pela status line) e o crédito da DeepSeek (a lógica dela é de crédito).
 * **Pessoal:** as cotas do plano Google AI Pro no Antigravity CLI, contadas em separado: Gemini, e Claude e GPT. Voltou
 * para o canto em 09/11/2026 (dentro da clínica ficava difícil de achar). Minimizado, vira uma linha de chips; a escolha
 * fica no navegador.
 */
const COLLAPSED_KEY = 'dv-usage-collapsed';
/** O servidor guarda a leitura por 3 min (cada uma abre o `agy` ou vai à API da DeepSeek). */
const LIMITES_MS = 3 * 60_000;

const barra = (l: Linha) => `
  <div class="usage-row">
    <div class="usage-label"><span>${escapeHtml(l.rotulo)}</span><b>${Math.round(l.percent)}%</b></div>
    <div class="usage-bar"><div class="usage-fill sev-${l.sev}" style="width:${Math.max(0, Math.min(100, l.percent))}%"></div></div>
    ${l.detalhe ? `<div class="usage-reset">${escapeHtml(l.detalhe)}</div>` : ''}
  </div>`;

const chip = (dono: string, l: Linha) => `<span class="usage-chip sev-${l.sev}">${escapeHtml(dono)} ${escapeHtml(l.curto)} ${Math.round(l.percent)}%</span>`;

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function mountLimitesHud() {
  const el = document.createElement('div');
  el.className = 'hud-usage';
  document.getElementById('hud')!.append(el);
  let usage: World['usage'] = null;
  let contas: World['contas'] = [];
  let extras: LimitesExtras | null = null;
  let collapsed = readCollapsed();

  const render = () => {
    el.classList.toggle('collapsed', collapsed);
    const claude = linhasDosLimites(usage);
    const temDeepSeek = (contas ?? []).some((c) => c.provedor === 'deepseek');
    const temGemini = (contas ?? []).some((c) => c.provedor === 'gemini');
    const grupos = (extras?.gemini?.grupos ?? []).map((g) => ({ nome: g.nome, linhas: linhasDaCota(g.janelas) }));
    const header = `
      <button class="usage-title" title="${collapsed ? 'Expandir' : 'Minimizar'}">
        <span>Limites</span>
        ${
          collapsed
            ? `<span class="usage-chips">${[...claude.map((l) => chip('Claude', l)), ...(grupos[0]?.linhas ?? []).map((l) => chip(grupos[0]!.nome, l))].join('')}</span>`
            : ''
        }
        <span class="usage-toggle">${collapsed ? '▴' : '▾'}</span>
      </button>`;
    if (collapsed) {
      el.innerHTML = header;
      return;
    }
    const creditos = (extras?.deepseek ?? [])
      .map((d) => `<div class="usage-label usage-credito"><span>Crédito${extras!.deepseek.length > 1 ? ` · ${escapeHtml(d.conta)}` : ''}</span><b>${escapeHtml(textoDoCredito(d.moeda, d.total))}</b></div>`)
      .join('');
    const pessoal = grupos.length
      ? grupos.map((g) => `<div class="usage-section">${escapeHtml(g.nome)}</div>${g.linhas.map(barra).join('')}`).join('')
      : `<p class="usage-empty">${extras ? 'Sem leitura da cota do Antigravity CLI (agy).' : 'Lendo a cota do Antigravity CLI…'}</p>`;
    el.innerHTML = `
      ${header}
      <div class="usage-grupo">Profissional</div>
      <div class="usage-section">Claude${usage ? ` <span>· atualizado ${escapeHtml(timeAgo(usage.updatedAt))}</span>` : ''}</div>
      ${claude.length ? claude.map(barra).join('') : '<p class="usage-empty">Aparece após a primeira resposta do Claude numa sessão (com o status line instalado).</p>'}
      ${
        temDeepSeek
          ? `<div class="usage-section">DeepSeek</div>${creditos || `<p class="usage-empty">${extras ? 'Sem leitura do crédito.' : 'Lendo o crédito…'}</p>`}`
          : ''
      }
      ${temGemini ? `<div class="usage-grupo">Pessoal <span>· plano Google AI Pro</span></div>${pessoal}` : ''}`;
  };

  el.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('.usage-title')) return;
    collapsed = !collapsed;
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // sem armazenamento: só não lembra a preferência
    }
    render();
  });

  const ler = async () => {
    try {
      extras = await api.limites();
    } catch {
      // servidor sem a rota (antes do reinício) ou fora do ar: mantém a última leitura
    }
    render();
  };

  onWorld((w) => {
    usage = w.usage;
    contas = w.contas;
    render();
  });
  void ler();
  setInterval(ler, LIMITES_MS);
  render();
}
