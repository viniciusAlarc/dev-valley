import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT_DIR } from './config.js';
import { resultadoDoGate, saidaDoGate, type GateDaRodada } from './gate.js';
import type { Tokens } from './gasto.js';

/**
 * Estado de uma rodada do maestro, conduzido pela vila (maestro v2, `docs-dev/a-codar/maestro-v2.md`, 11/11/2026).
 *
 * A rodada andava por recado entre modelos (`COMECEI`, `PRONTA` pelo `SendMessage`) e o recado se perdia. Agora:
 * 1. o clique no cartão grava o `rodada.json` (único escritor: a vila) com as tarefas, os arquivos e as dependências;
 * 2. cada sessão de trabalho termina gravando a **devolutiva** em `devolutivas/<tarefa>.md`; o hook `Stop` lembra quem
 *    tenta parar sem ela, e o `PreToolUse` não deixa editar arquivo de outra tarefa que ainda trabalha;
 * 3. a vila marca a tarefa pronta (devolutiva gravada e sessão parada), abre a que dependia dela e, com todas prontas,
 *    monta o relatório sem modelo nenhum (D3).
 */

/** `abrindo` = a vila já reservou a tarefa e está subindo o terminal: ninguém mais a abre (corrida de 11/11/2026). */
export type EstadoDaTarefa = 'esperando' | 'abrindo' | 'aberta' | 'pronta' | 'erro';

export interface TarefaDaRodada {
  arquivos: string[];
  testes: string[];
  /** Só abre quando todas estas estiverem prontas (fase 3). */
  dependeDe: string[];
  estado: EstadoDaTarefa;
  sessionId?: string;
  abertaEm?: number;
  prontaEm?: number;
  /** Por que não abriu (ex.: conta DeepSeek sem configuração). */
  erro?: string;
  /** Tokens da conversa, lidos do `.jsonl` quando ficou pronta (maestro v3, medição). Só números. */
  tokens?: Tokens;
}

export interface Rodada {
  versao: 2;
  rodada: string;
  projectId: string;
  /** Pasta do projeto: base dos arquivos das tarefas e do relatório. */
  pasta: string;
  aprovadaEm: number;
  tarefas: Record<string, TarefaDaRodada>;
  /** Relatório montado pela vila, relativo à pasta do projeto. */
  relatorio?: string;
  /** O gongo apagou as conversas: a rodada sai do quadro e nada mais abre. */
  encerradaEm?: number;
  /** Comandos de teste do cartão rodados pela vila antes e depois (maestro v3); ausente = rodada sem `testes`. */
  gate?: GateDaRodada;
  /** Quanto o maestro estimou, antes da rodada, para fazer tudo numa sessão só (minutos). */
  estimativaSessaoUnicaMin?: number;
  /**
   * Rodada de sprint (SP-1, 26/11/2026): o id da pasta da sprint (`<porao.pastaSprints>/<sprint>/`). No fim, o cartão
   * é "Fechar a sprint" em vez do roteiro, e o quadro mostra as 7 etapas.
   */
  sprint?: string;
  /** HEAD do projeto no clique que aprovou a rodada de sprint: a base da revisão do conjunto. */
  commitInicial?: string;
  /**
   * Quem conduz a rodada (02/12/2026): o mesmo agente maestro pode pedir a outro condutor, que grava aqui o nome dele.
   * Sem o campo, ou `dev-valley`, é da vila; com outro valor a vila nunca lê nem grava esta rodada (`deOutroCondutor`).
   */
  condutor?: string;
}

/** A rodada é de outro condutor: tem `condutor` e ele não é a vila. Rodada sem o campo continua da vila. */
export const deOutroCondutor = (r: { condutor?: unknown }): boolean => r.condutor !== undefined && r.condutor !== 'dev-valley';

/**
 * Onde a rodada está no gate (maestro v3), para o quadro e o ❗: null = sem `testes`, sem gate.
 * `linha-de-base` = a vila roda os testes antes de abrir as sessões; `conferindo` = o gate final roda.
 */
export type EstadoDoGate = 'linha-de-base' | 'trabalhando' | 'conferindo' | 'aprovada' | 'reprovada';

export function estadoDoGate(g: GateDaRodada | undefined): EstadoDoGate | null {
  if (!g?.comandos.length) return null;
  if (g.linhaDeBase && !g.linhaDeBase.fim) return 'linha-de-base';
  const res = resultadoDoGate(g);
  if (res) return res.aprovada ? 'aprovada' : 'reprovada';
  return g.final ? 'conferindo' : 'trabalhando';
}

/** O que o quadro do porão mostra de cada tarefa (o estado ao vivo, trabalhando ou pedindo permissão, vem da sessão). */
export interface TarefaNoMundo {
  id: string;
  estado: EstadoDaTarefa;
  sessionId: string | null;
  dependeDe: string[];
  arquivos: string[];
  abertaEm: number | null;
  prontaEm: number | null;
  erro: string | null;
  /** Aberta, parada sem pedir permissão e sem a devolutiva: precisa do usuário (❗ na estante). */
  parouSemTerminar: boolean;
}

export interface RodadaNoMundo {
  projectId: string;
  rodada: string;
  aprovadaEm: number;
  relatorio: string | null;
  tarefas: TarefaNoMundo[];
  /** Gate da rodada (maestro v3); null = sem comandos de teste. `quebrou` = comandos que passavam e falham. */
  gate: { estado: EstadoDoGate; comandos: string[]; quebrou: string[] } | null;
  /** Rodada de sprint (SP-1): as 7 etapas; null = rodada comum. */
  sprint: SprintNoMundo | null;
}

/** Uma etapa do fluxo da sprint; `arquivo` (absoluto) quando ela é um documento já gravado, para o link no quadro. */
export interface EtapaDaSprint {
  id: 'plano' | 'codigo' | 'testes' | 'revisao' | 'roteiro' | 'estudo' | 'guia';
  nome: string;
  feita: boolean;
  arquivo: string | null;
  /** Feita, mas com problema (gate reprovado): o quadro mostra ❗ em vez de ✔. */
  alerta: boolean;
}

export interface SprintNoMundo {
  id: string;
  /** Pasta da sprint, absoluta. */
  pasta: string;
  etapas: EtapaDaSprint[];
}

/**
 * As 7 etapas da sprint (SP-1, `docs-dev/context/sprint-no-porao.md`). A vila não recebe recado da sessão que fecha a
 * sprint: plano, revisão e os três documentos contam como feitos quando o arquivo existe na pasta da sprint; código e
 * testes saem do `rodada.json`.
 */
export async function etapasDaSprint(r: Rodada, pastaSprints: string): Promise<SprintNoMundo | null> {
  if (!r.sprint) return null;
  const pasta = path.join(r.pasta, pastaSprints, r.sprint);
  const doc = async (id: EtapaDaSprint['id'], nome: string, nomeDoArquivo: string): Promise<EtapaDaSprint> => {
    const arquivo = path.join(pasta, nomeDoArquivo);
    const feita = await fs.access(arquivo).then(() => true, () => false);
    return { id, nome, feita, arquivo: feita ? arquivo : null, alerta: false };
  };
  const tarefas = Object.values(r.tarefas);
  const eg = estadoDoGate(r.gate);
  // Sem comando de teste não há gate: a etapa fecha junto com o relatório, que é quando a vila deixa de esperar.
  const testes = eg ? eg === 'aprovada' || eg === 'reprovada' : !!r.relatorio;
  return {
    id: r.sprint,
    pasta,
    etapas: [
      await doc('plano', 'Plano', 'plano.md'),
      { id: 'codigo', nome: 'Código', feita: tarefas.length > 0 && tarefas.every((t) => t.estado === 'pronta'), arquivo: null, alerta: false },
      { id: 'testes', nome: 'Testes', feita: testes, arquivo: null, alerta: eg === 'reprovada' },
      await doc('revisao', 'Revisão', 'revisao.md'),
      await doc('roteiro', 'Roteiro', 'roteiro.html'),
      await doc('estudo', 'Estudo', 'estudo.html'),
      await doc('guia', 'Guia', 'guia.html'),
    ],
  };
}

/** Arquivos de rastro que todas as tarefas somam: não têm dona (contrato "Sob o maestro"). */
export const RASTRO = ['PROGRESS.md', 'PENDENCIAS.md'];
/** Script dos hooks das sessões de trabalho (`--settings` no spawn, D1). */
export const HOOK_SCRIPT = path.join(ROOT_DIR, 'scripts', 'porao-hook.sh');

export const arquivoDaRodada = (dir: string) => path.join(dir, 'rodada.json');
/** Fila de testes da rodada (modo início de sprint, P2, 25/11/2026): o script e a trava que o `flock` segura. */
export const testarDaRodada = (dir: string) => path.join(dir, 'testar.sh');
export const travaDosTestes = (dir: string) => path.join(dir, 'testes.lock');
/** Quanto uma suíte espera a vez na fila antes de desistir (30 min). */
export const ESPERA_DA_FILA_S = 1800;

/** Texto entre aspas simples para o bash (a aspa simples de dentro vira `'\''`). */
const aspas = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * `<rodada>/testar.sh <n>` (P2): roda o n-ésimo comando de `testes` da tarefa, a partir da pasta do projeto, com
 * `flock` na trava da rodada: uma suíte por vez, e as sessões, a linha de base e o gate final esperam na mesma fila
 * (rodadas de 11, 19 e 20/11/2026: suítes juntas lotaram o banco local e sujaram a pasta de build). O `flock` solta a
 * trava quando o processo termina, então sessão que cai não deixa a fila presa. A tarefa vem do `DEV_VALLEY_TAREFA`
 * (o `--settings` da sessão) ou do segundo argumento. Os comandos já passaram por `validarPermissoes` (só palavras):
 * viram lista de palavras e rodam sem `eval`.
 */
export function scriptDeTestes(r: Rodada, dir: string): string {
  const casos = Object.entries(r.tarefas).map(([t, x]) => `  ${aspas(t)}) testes=(${x.testes.map(aspas).join(' ')}) ;;`);
  return [
    '#!/usr/bin/env bash',
    `# Fila de testes da rodada ${r.rodada}, gravada pela vila (Dev Valley, P2 do modo início de sprint). Não edite.`,
    '# Uso: bash testar.sh <n> [tarefa]   (n = posição do comando em "Testes liberados" do seu briefing, a partir de 1)',
    'set -u',
    `pasta=${aspas(r.pasta)}`,
    `trava=${aspas(travaDosTestes(dir))}`,
    'n=${1:-}',
    'tarefa=${2:-${DEV_VALLEY_TAREFA:-}}',
    'case "$tarefa" in',
    ...casos,
    `  *) echo "testar.sh: tarefa desconhecida (\${tarefa:-nenhuma}); use: bash ${testarDaRodada(dir).replace(/["$`\\]/g, '\\$&')} <n> <tarefa>" >&2; exit 2 ;;`,
    'esac',
    'if ! [[ "$n" =~ ^[1-9][0-9]*$ ]] || [ "$n" -gt "${#testes[@]}" ]; then',
    '  echo "testar.sh: a tarefa $tarefa tem ${#testes[@]} comando(s) de teste:" >&2',
    '  for i in "${!testes[@]}"; do echo "  $((i + 1)) = ${testes[$i]}" >&2; done',
    '  exit 2',
    'fi',
    'read -r -a cmd <<<"${testes[$((n - 1))]}"',
    'cd "$pasta" || exit 2',
    'if ! command -v flock >/dev/null 2>&1; then',
    '  echo "testar.sh: sem flock nesta máquina; roda sem fila (pode cruzar com outra suíte)." >&2',
    '  "${cmd[@]}"',
    '  exit $?',
    'fi',
    'echo "Fila de testes da rodada: na vez, roda ${testes[$((n - 1))]}" >&2',
    `flock -w ${ESPERA_DA_FILA_S} -E 75 "$trava" "\${cmd[@]}"`,
    'codigo=$?',
    `[ "$codigo" = 75 ] && echo "testar.sh: esperou ${ESPERA_DA_FILA_S / 60} min na fila e não chegou a vez; diga na devolutiva." >&2`,
    'exit "$codigo"',
    '',
  ].join('\n');
}

/** Grava o `testar.sh` da rodada (a cada pedido aprovado: um segundo pedido soma tarefas). */
export async function gravarScriptDeTestes(r: Rodada, dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(testarDaRodada(dir), scriptDeTestes(r, dir), { mode: 0o755 });
}
export const devolutivaDe = (dir: string, tarefa: string) => path.join(dir, 'devolutivas', `${tarefa}.md`);

/**
 * A rodada da vila gravada na pasta, ou null. A de outro condutor também volta null: a vila não a mostra, não abre
 * tarefa nem roda gate dela, e o gongo não a encerra (quem confere se a pasta está ocupada é `condutorDe`).
 */
export async function lerRodada(dir: string): Promise<Rodada | null> {
  try {
    const r = JSON.parse(await fs.readFile(arquivoDaRodada(dir), 'utf8'));
    return r?.versao === 2 && r.tarefas && typeof r.tarefas === 'object' && !deOutroCondutor(r) ? (r as Rodada) : null;
  } catch {
    return null;
  }
}

/** O condutor de fora que tem a rodada desta pasta (ex.: `fabrica`), ou null se a pasta está livre ou é da vila. */
export async function condutorDe(dir: string): Promise<string | null> {
  try {
    const r = JSON.parse(await fs.readFile(arquivoDaRodada(dir), 'utf8'));
    return r && typeof r === 'object' && deOutroCondutor(r) ? String(r.condutor) : null;
  } catch {
    return null;
  }
}

export async function gravarRodada(dir: string, r: Rodada): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  const file = arquivoDaRodada(dir);
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(r, null, 2) + '\n');
  await fs.rename(tmp, file);
}

/**
 * Confere as dependências do pedido: só tarefas do mesmo pedido, nenhuma de si mesma, sem ciclo. Devolve o motivo da
 * recusa, ou null.
 */
export function validarDependencias(deps: Record<string, string[]>): string | null {
  const nomes = new Set(Object.keys(deps));
  for (const [t, ds] of Object.entries(deps)) {
    for (const d of ds) {
      if (d === t) return `${t} não pode depender de si mesma.`;
      if (!nomes.has(d)) return `${t} depende de ${d}, que não está no pedido.`;
    }
  }
  // Ciclo: busca em profundidade com as três cores de sempre (0 = não visto, 1 = no caminho, 2 = resolvido).
  const cor = new Map<string, number>();
  const visita = (t: string): string | null => {
    cor.set(t, 1);
    for (const d of deps[t] ?? []) {
      if (cor.get(d) === 1) return `Dependência em ciclo entre ${t} e ${d}.`;
      if (!cor.get(d)) {
        const e = visita(d);
        if (e) return e;
      }
    }
    cor.set(t, 2);
    return null;
  };
  for (const t of nomes) {
    if (!cor.get(t)) {
      const e = visita(t);
      if (e) return e;
    }
  }
  return null;
}

/**
 * Modelo das sessões que o maestro gera (tarefas e roteiro de testes): o maestro abre no modelo que o usuário escolher,
 * quem executa o briefing vai no Sonnet, para gastar menos (decisão do usuário, 20/11/2026). Vai no `--settings`, que
 * vence o `model` do `settings.json` global; nas contas DeepSeek o apelido vira o modelo `ANTHROPIC_DEFAULT_SONNET_MODEL`.
 */
export const MODELO_DAS_SESSOES = 'sonnet';

/**
 * `--settings` da sessão de trabalho (D1): os dois hooks só dela e o modelo, sem mexer no mod nem no `settings.json`
 * global. Vale também ao retomar (MA-3). Rodada e tarefa já passaram pelo `NOME_RE` do porão (letras, números, ponto,
 * hífen): seguras na linha de comando.
 */
export function settingsDaTarefa(rodadaDir: string, tarefa: string, script = HOOK_SCRIPT): string {
  if (/'/.test(rodadaDir + script)) throw new Error('caminho com aspas simples');
  const cmd = (modo: string) => `bash '${script}' ${modo} '${rodadaDir}' ${tarefa}`;
  return JSON.stringify({
    model: MODELO_DAS_SESSOES,
    // O `testar.sh` da rodada sabe de qual tarefa é a fila pedida (P2, 25/11/2026).
    env: { DEV_VALLEY_TAREFA: tarefa },
    hooks: {
      Stop: [{ hooks: [{ type: 'command', command: cmd('parar') }] }],
      PreToolUse: [
        { matcher: 'Edit|Write|MultiEdit|NotebookEdit', hooks: [{ type: 'command', command: cmd('posse') }] },
        // Edição pelo Bash passava por fora da posse (ensaio de 11/11/2026): só Edit/Write escrevem arquivo.
        { matcher: 'Bash', hooks: [{ type: 'command', command: cmd('bash') }] },
      ],
    },
  });
}

export interface Devolutiva {
  campos: Record<string, string>;
  /** O que a sessão fez, em 2 ou 3 linhas. */
  corpo: string;
}

/**
 * Devolutiva gravada pela sessão: cabeçalho `chave: valor` entre `---` e o corpo. Sem cabeçalho, o texto todo vale como
 * corpo (o relatório sai com menos colunas, mas sai). Arquivo vazio ou ausente = null.
 */
export async function lerDevolutiva(file: string): Promise<Devolutiva | null> {
  let texto: string;
  try {
    texto = (await fs.readFile(file, 'utf8')).trim();
  } catch {
    return null;
  }
  if (!texto) return null;
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(texto);
  if (!m) return { campos: {}, corpo: texto };
  const campos: Record<string, string> = {};
  for (const linha of m[1]!.split('\n')) {
    const i = linha.indexOf(':');
    if (i > 0) campos[linha.slice(0, i).trim().toLowerCase()] = linha.slice(i + 1).trim();
  }
  return { campos, corpo: m[2]!.trim() };
}

/**
 * Campo `aceite` da devolutiva (maestro v3): "sim" ou "não", e como conferiu. Devolutiva antiga, sem o campo, continua
 * sendo lida: null.
 */
export function aceiteDe(d: Devolutiva | null): { ok: boolean; como: string } | null {
  const v = d?.campos.aceite?.trim();
  if (!v) return null;
  const m = /^(sim|s|yes|true|não|nao|n|no|false)\b[\s:,;.—–-]*(.*)$/i.exec(v);
  if (!m) return null;
  return { ok: /^(sim|s|yes|true)$/i.test(m[1]!), como: m[2]!.trim() };
}

/** "sim" (ou "true") em `mexeu_em_tela`: a rodada pede o roteiro de testes. */
export const mexeuEmTela = (d: Devolutiva | null) => /^(sim|s|true|yes)$/i.test(d?.campos.mexeu_em_tela ?? '');

/** Valor que diz "nada": vazio, "nada", "nenhum", "-". */
const ehNada = (v: string) => !v.trim() || /^(nada|nenhum|nenhuma|-)\.?$/i.test(v.trim());

/**
 * Lastro na spec (21/11/2026): `lastro` (regras da spec que a entrega cumpre e as que ficaram para fase futura, com a
 * spec de origem), `fora_da_spec` (o que fez sem estar na spec, ou "nada") e `revisao` (o resultado do `/revisar`, ou
 * "não se aplica: <por quê>"). Devolutiva sem nenhum dos três (antiga) = null.
 */
export function lastroDe(d: Devolutiva | null): { lastro: string; fora: string; revisao: string } | null {
  const c = d?.campos;
  if (!c || (c.lastro === undefined && c.fora_da_spec === undefined && c.revisao === undefined)) return null;
  return { lastro: c.lastro ?? '', fora: c.fora_da_spec ?? '', revisao: c.revisao ?? '' };
}

/**
 * Seção "Lastro na spec" do relatório: uma linha por tarefa e um aviso para cada uma que fez algo fora da spec ou não
 * disse o lastro. Rodada sem nenhuma devolutiva com os campos (anterior a 21/11/2026) = sem a seção.
 */
function secaoDoLastro(ids: string[], devolutivas: Record<string, Devolutiva | null>): string[] {
  const porTarefa = ids.map((t) => [t, lastroDe(devolutivas[t] ?? null)] as const);
  if (porTarefa.every(([, l]) => !l)) return [];
  const nInf = 'não informado';
  const fora = porTarefa.filter(([, l]) => l && !ehNada(l.fora)).map(([t]) => t);
  const semLastro = porTarefa.filter(([, l]) => !l || !l.lastro.trim()).map(([t]) => t);
  return [
    '## Lastro na spec',
    '',
    '| Tarefa | Lastro | Fora da spec | Revisão |',
    '|---|---|---|---|',
    ...porTarefa.map(([t, l]) => `| ${celula(t)} | ${celula(l?.lastro || nInf)} | ${celula(l ? l.fora || nInf : nInf)} | ${celula(l?.revisao || nInf)} |`),
    '',
    ...(fora.length ? [`**Fora da spec em ${fora.join(', ')}:** confira antes do commit; o que não estiver na spec volta ou vira decisão registrada (G1, G2).`] : []),
    ...(semLastro.length ? [`**Sem lastro informado em ${semLastro.join(', ')}:** a devolutiva não diz de qual regra da spec a entrega saiu.`] : []),
    ...(fora.length || semLastro.length ? [''] : []),
  ];
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const hora = (ms: number) => {
  const d = new Date(ms);
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
};
export function duracao(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} min ${s % 60} s`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}
/** Célula de tabela markdown: sem quebra de linha nem barra vertical solta. */
const celula = (s: string) => s.replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim() || '-';

/** Assunto da rodada pelo id (`AAAAMMDD-HHMM-<assunto>`); id fora do padrão vale inteiro. */
export function assuntoDe(rodada: string): string {
  const m = /^\d{8}-\d{4}-(.+)$/.exec(rodada);
  return m ? m[1]! : rodada;
}

/** Caminho do relatório, relativo ao projeto: `docs-dev/maestro/AAAA-MM-DD-<assunto>.md`, sem sobrescrever outro. */
export async function caminhoDoRelatorio(r: Rodada): Promise<string> {
  const d = new Date(r.aprovadaEm);
  const base = `docs-dev/maestro/${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}-${assuntoDe(r.rodada)}`;
  for (let i = 1; ; i++) {
    const rel = `${base}${i === 1 ? '' : `-${i}`}.md`;
    try {
      await fs.access(path.join(r.pasta, rel));
    } catch {
      return rel;
    }
  }
}

/** Número com ponto de milhar (fixo, sem depender do idioma da máquina). */
const milhar = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Fim da rodada no relatório: o fim do gate final; sem gate, a última tarefa pronta. */
function fimDaRodada(r: Rodada): number {
  return r.gate?.final?.fim ?? Math.max(r.aprovadaEm, ...Object.values(r.tarefas).map((t) => t.prontaEm ?? r.aprovadaEm));
}

/** Linha do topo do relatório: aprovada, reprovada (com o que quebrou) ou sem verificação automática. */
function vereditoDoTopo(r: Rodada, pastaDaRodada: string): string {
  const res = r.gate?.comandos.length ? resultadoDoGate(r.gate) : null;
  if (!r.gate?.comandos.length) return '**Sem verificação automática:** nenhuma tarefa trouxe comando de teste.';
  if (!res) return '**Gate não terminou:** o relatório saiu sem o resultado dos testes.';
  if (res.aprovada) return '**Aprovada:** nenhum comando de teste quebrou (gate rodado pela vila antes e depois).';
  const quebrou = res.linhas.filter((l) => l.veredito === 'quebrou');
  return `**Reprovada:** a rodada quebrou ${quebrou
    .map((l) => `\`${l.comando}\` (saída em \`${saidaDoGate(pastaDaRodada, 'depois', l.i)}\`)`)
    .join(', ')}. Nenhuma sessão foi reaberta: a decisão é sua.`;
}

/** Seção do gate: cada comando antes → depois, com o veredito. */
function secaoDoGate(r: Rodada, pastaDaRodada: string): string[] {
  const res = r.gate?.comandos.length ? resultadoDoGate(r.gate) : null;
  if (!res) return [];
  const como = (x: { codigo: number | null; duracaoMs: number; estourou?: boolean } | undefined) =>
    !x ? 'não rodou' : `${x.codigo === 0 ? 'passou' : x.estourou ? 'estourou o tempo' : `falhou (código ${x.codigo ?? '-'})`}, ${duracao(x.duracaoMs)}`;
  return [
    '## Verificação',
    '',
    '| Comando | Antes | Depois | Resultado |',
    '|---|---|---|---|',
    ...res.linhas.map((l) => `| \`${celula(l.comando)}\` | ${como(l.antes)} | ${como(l.depois)} | ${l.veredito} |`),
    '',
    `Antes = linha de base, rodada pela vila antes de abrir as sessões; depois = com todas as tarefas prontas. Saída de cada comando em \`${path.join(pastaDaRodada, 'gate')}/\`.`,
    '',
  ];
}

/** Seção "Custo e ganho" (maestro v3, item 5): só os números; a conclusão é do usuário. */
function secaoDeCusto(r: Rodada): string[] {
  const ids = Object.keys(r.tarefas);
  const parede = fimDaRodada(r) - r.aprovadaEm;
  const etapa = (e: { inicio: number; fim?: number } | undefined) => (e?.fim ? duracao(e.fim - e.inicio) : '-');
  const soma = ids.reduce((n, t) => {
    const x = r.tarefas[t]!;
    return n + (x.abertaEm && x.prontaEm ? x.prontaEm - x.abertaEm : 0);
  }, 0);
  const est = r.estimativaSessaoUnicaMin;
  let estimativa = 'não declarada';
  if (est) {
    const dif = Math.round(est - parede / 60_000);
    estimativa = `${est} min · diferença: ${dif === 0 ? 'a rodada levou o mesmo que a estimativa' : `a rodada levou ${Math.abs(dif)} min a ${dif > 0 ? 'menos' : 'mais'} que a estimativa`}`;
  }
  const comTokens = ids.filter((t) => r.tarefas[t]!.tokens);
  const total = comTokens.reduce(
    (acc, t) => {
      const k = r.tarefas[t]!.tokens!;
      return { entrada: acc.entrada + k.entrada, saida: acc.saida + k.saida, cacheCriado: acc.cacheCriado + k.cacheCriado, cacheLido: acc.cacheLido + k.cacheLido };
    },
    { entrada: 0, saida: 0, cacheCriado: 0, cacheLido: 0 },
  );
  const linha = (nome: string, k: Tokens | undefined) => (k ? `| ${nome} | ${milhar(k.entrada)} | ${milhar(k.saida)} | ${milhar(k.cacheCriado)} | ${milhar(k.cacheLido)} |` : `| ${nome} | - | - | - | - |`);
  return [
    '## Custo e ganho',
    '',
    `- Tempo de parede (clique → ${r.gate?.final?.fim ? 'fim do gate' : 'última tarefa pronta'}): ${duracao(parede)}`,
    `- Linha de base: ${r.gate?.comandos.length ? etapa(r.gate.linhaDeBase) : 'sem gate'} · gate final: ${r.gate?.comandos.length ? etapa(r.gate.final) : 'sem gate'}`,
    `- Soma dos tempos das tarefas: ${duracao(soma)}`,
    `- Estimativa em sessão única: ${estimativa}`,
    '',
    '| Tarefa | Entrada | Saída | Cache criado | Cache lido |',
    '|---|---|---|---|---|',
    ...ids.map((t) => linha(celula(t), r.tarefas[t]!.tokens)),
    linha('**Total**', comTokens.length ? total : undefined),
    '',
    'A estimativa foi declarada antes da rodada; não é medição.',
    '',
  ];
}

/**
 * Relatório da rodada (D3): montado só com as devolutivas e os horários que a vila anotou, sem reler código e sem
 * modelo. Maestro v3: veredito do gate no topo, coluna do aceite, seções "Verificação" e "Custo e ganho".
 * `pastaDaRodada` = onde ficam as devolutivas e a saída do gate (`~/.claude/maestro/rodadas/<id>`).
 */
export function montarRelatorio(r: Rodada, devolutivas: Record<string, Devolutiva | null>, nomeDe: (sessionId: string) => string, pastaDaRodada = `~/.claude/maestro/rodadas/${r.rodada}`): string {
  const ids = Object.keys(r.tarefas);
  const fim = fimDaRodada(r);
  const d = new Date(r.aprovadaEm);
  const linhas = ids.map((t) => {
    const tarefa = r.tarefas[t]!;
    const dev = devolutivas[t] ?? null;
    const tempo = tarefa.abertaEm && tarefa.prontaEm ? duracao(tarefa.prontaEm - tarefa.abertaEm) : '-';
    const arquivos = dev?.campos.arquivos || tarefa.arquivos.join(', ');
    const arqs = arquivos
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean)
      .map((a) => `\`${a.replace(/`/g, '')}\``)
      .join(', ');
    const sessao = tarefa.sessionId ? nomeDe(tarefa.sessionId) : '-';
    const aceite = aceiteDe(dev);
    const ac = aceite ? `${aceite.ok ? 'sim' : 'não'}${aceite.como ? `: ${aceite.como}` : ''}` : '';
    return `| ${celula(t)} | ${celula(sessao)} | ${tempo} | ${celula(dev?.corpo ?? 'sem devolutiva')} | ${celula(arqs)} | ${celula(dev?.campos.testes ?? '')} | ${celula(ac)} |`;
  });
  const fora = ids
    .map((t) => [t, devolutivas[t]?.campos.ficou_de_fora ?? ''] as const)
    .filter(([, f]) => !ehNada(f));
  const tela = ids.some((t) => mexeuEmTela(devolutivas[t] ?? null));
  return [
    `# Rodada: ${assuntoDe(r.rodada).replace(/-/g, ' ')}`,
    '',
    vereditoDoTopo(r, pastaDaRodada),
    '',
    `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()} · ${ids.length} ${ids.length === 1 ? 'sessão' : 'sessões'} · ${hora(r.aprovadaEm)} → ${hora(fim)} · ${duracao(fim - r.aprovadaEm)}`,
    '',
    '| Tarefa | Sessão | Tempo | O que fez | Arquivos | Testes | Aceite |',
    '|---|---|---|---|---|---|---|',
    ...linhas,
    '',
    `Tempo = da sessão aberta pela vila até a devolutiva; início = o clique no cartão, fim = ${r.gate?.final?.fim ? 'o fim do gate' : 'a última tarefa pronta'}.`,
    '',
    `**Ficou de fora / pendências:** ${fora.length ? fora.map(([t, f]) => `${t}: ${f}`).join(' · ') : 'nada'}`,
    `**Roteiro de testes:** ${tela ? 'a fazer (o cartão está na estante de partitura do porão)' : 'não se aplica: nenhuma tarefa mexeu em tela'}`,
    '**Commits:** pelo pombal, a fazer.',
    '',
    ...secaoDoLastro(ids, devolutivas),
    ...secaoDoGate(r, pastaDaRodada),
    ...secaoDeCusto(r),
    `Montado pela vila com as devolutivas das sessões (\`${pastaDaRodada}/devolutivas/\`).`,
    '',
  ].join('\n');
}
