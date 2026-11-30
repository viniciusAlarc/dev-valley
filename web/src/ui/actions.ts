import { agents, api, getWorld, rodadaConduzindo, type AgentSummary, type PedidoPorao, type GastoView, type JornalView, type Project, type Session, type World } from '../api';
import { villagerName } from '../game/names';
import { openConferir } from './conferir';
import { openGuardrails } from './guardrails';
import { openLibrary } from './library';
import { openAdministrador, openJornaleiro, openLibrarian, openMedica, openMirim } from './librarian';
import { button, escapeHtml, isPanelOpen, openPanel } from './panel';
import { openDiary } from './diario';
import { openFactory } from './factory';
import { openObra } from './obra';
import { openPainel } from './painel';
import { openPendencias } from './pendencias';
import { carregarContagemDeNotas, notasNoQuadro, openQuadroDeNotas } from './notas';
import { openProject } from './project';
import { openRetrabalho } from './retrabalho';
import { openSementes } from './sementes';
import { openAndares } from './andares';
import { openQuadro } from './quadro';
import { openPombal } from './pombal';
import { openEncerrarRodada, openPedidoPorao, openQuadroRodada } from './porao';
import { openRelatorios } from './relatorios';
import { openLareira } from './lareira';
import { openSkills } from './skills';
import { openPlugins } from './plugins';
import { openGasto } from './gasto';
import { openJornal } from './jornal';
import { openArmario, openTriagem } from './clinica';
import { openSessionTerminal, openTerminal } from './terminal';
import { openNovaSessao } from './novaSessao';

const tooltip = () => document.getElementById('tooltip')!;

document.addEventListener('mousemove', (e) => {
  const el = tooltip();
  if (el.hidden) return;
  el.style.left = `${e.clientX + 14}px`;
  el.style.top = `${e.clientY + 14}px`;
});

/** Tudo o que a cidade pode pedir para a interface fazer. */
export const ui = {
  isPanelOpen,
  /** Onde o jogador está: null = na vila, ou o nome da casa. */
  setLocation(placeName: string | null, helpText?: string) {
    const title = document.querySelector('.hud-title');
    const help = document.querySelector('.hud-help');
    if (title) title.textContent = placeName ? `Dev Valley › ${placeName}` : 'Dev Valley';
    if (help)
      help.textContent =
        helpText ??
        (placeName
          ? 'Clique num morador para abrir o chat · escrivaninha = painel do projeto · quadro = pendências · atril = diário · Esc ou tapete para sair'
          : 'Arraste ou WASD para andar · roda do mouse para zoom · clique em pessoas, casas e caixas');
  },
  showTooltip(text: string) {
    const el = tooltip();
    el.textContent = text;
    el.hidden = false;
  },
  hideTooltip() {
    tooltip().hidden = true;
  },
  openSession(session: Session) {
    this.hideTooltip();
    // Retomar uma sessão que já roda em outro terminal criaria dois processos na mesma conversa.
    if (session.live && !session.inTown) {
      const panel = openPanel({ title: `${villagerName(session.id)} está ocupado(a)` });
      panel.body.innerHTML = `
        <p>A sessão <b>${escapeHtml(session.title)}</b> está aberta em outro terminal (VS Code, por exemplo).</p>
        <p class="muted">Continue por lá — ou encerre a sessão lá e clique de novo aqui para retomá-la na vila.</p>`;
      // Atalho da clínica (09/11/2026): é justamente a sessão de fora que costuma demorar sem ninguém ver.
      panel.actions.append(button('🩺 Chamar a médica', () => openMedica(session)));
      return;
    }
    openSessionTerminal(session);
  },
  openProject(project: Project) {
    this.hideTooltip();
    openProject(project);
  },
  openPendencias(project: Project) {
    this.hideTooltip();
    openPendencias(project);
  },
  openQuadroDeNotas() {
    this.hideTooltip();
    openQuadroDeNotas();
  },
  carregarContagemDeNotas,
  notasNoQuadro,
  openGuardrails(g: NonNullable<World['guardrails']>) {
    this.hideTooltip();
    openGuardrails(g);
  },
  openJornaleiro() {
    this.hideTooltip();
    openJornaleiro();
  },
  openJornal(onChange?: (v: JornalView) => void, modo: 'dia' | 'extra' = 'dia') {
    this.hideTooltip();
    void openJornal(onChange, modo);
  },
  openGasto(v: GastoView | null) {
    this.hideTooltip();
    openGasto(v);
  },
  openPlugins() {
    this.hideTooltip();
    void openPlugins();
  },
  /** Clínica (09/11/2026): maca de triagem, armário e a médica. */
  openTriagem() {
    this.hideTooltip();
    void openTriagem();
  },
  openArmario() {
    this.hideTooltip();
    void openArmario();
  },
  openConferir(world: World) {
    this.hideTooltip();
    openConferir(world);
  },
  openDiary(project: Project) {
    this.hideTooltip();
    void openDiary(project);
  },
  openObra(project: Project) {
    this.hideTooltip();
    openObra(project);
  },
  openRetrabalho(project: Project) {
    this.hideTooltip();
    openRetrabalho(project);
  },
  openSementes(project: Project) {
    this.hideTooltip();
    openSementes(project);
  },
  openAndares(casa: Project, subir: (andarId: string) => void) {
    this.hideTooltip();
    openAndares(casa, subir);
  },
  openLareira(project: Project) {
    this.hideTooltip();
    openLareira(project);
  },
  openEstante(project: Project) {
    this.hideTooltip();
    void openLibrary({ project: { id: project.id, name: project.name } });
  },
  openQuadro(project: Project) {
    this.hideTooltip();
    openQuadro(project);
  },
  openPainel(project: Project) {
    this.hideTooltip();
    openPainel(project);
  },
  openPombal(project: Project) {
    this.hideTooltip();
    openPombal(project);
  },
  openLibrary(opts: { sectionId?: string; search?: boolean; path?: string } = {}) {
    this.hideTooltip();
    void openLibrary(opts);
  },
  openAdministrador() {
    this.hideTooltip();
    openAdministrador();
  },
  openLibrarian() {
    this.hideTooltip();
    openLibrarian();
  },
  /** Clique num NPC ✦ da Fábrica: conversa nova com o agente (decisão do usuário, 26/10/2026). */
  async talkToAgent(agent: AgentSummary) {
    this.hideTooltip();
    const { sessionId, projectId, name } = await agents.talk(agent.path);
    const project = getWorld().projects.find((p) => p.id === agent.projectId);
    const where = project ? `Agente do projeto ${project.name}` : 'Agente global';
    const description = agent.description.length > 140 ? `${agent.description.slice(0, 139)}…` : agent.description;
    openTerminal({ sessionId, projectId, title: `✦ ${name}`, agent: { subtitle: description ? `${where}: ${description}` : where } });
  },
  /**
   * Clique no maestro ✦: a conversa da rodada em andamento, se houver; senão, rodada nova. A sessão do maestro nunca vira
   * morador, ela mora no ✦ (decisão do usuário, 03/11/2026).
   */
  async falarComMaestro(project: Project, ativo?: Session) {
    if (!ativo) return this.abrirMaestro(project);
    // Aberta em outro terminal (VS Code): o mesmo aviso de sempre, para não ter dois processos na mesma conversa.
    if (!ativo.inTown) return this.openSession(ativo);
    this.hideTooltip();
    const world = getWorld();
    const chamou = ativo.id in world.maestroChamando;
    const abrir = (somenteLeitura: boolean) =>
      openTerminal({
        sessionId: ativo.id,
        projectId: ativo.projectId,
        title: '✦ Maestro',
        somenteLeitura,
        agent: { subtitle: somenteLeitura ? `Regendo a rodada em ${project.name}: só para ver` : `Rodada em andamento em ${project.name}` },
      });
    // Regendo e sem precisar de você (decisão do usuário, 04/11/2026): o clique vai para o mirim; o maestro, só para ver.
    if (rodadaConduzindo(world, project.id) && !chamou && ativo.status !== 'permission') return openMirim(project, () => abrir(true));
    if (chamou) void api.atenderChamado(ativo.id).catch(() => {});
    abrir(false);
  },
  /** Maestro mirim do porão: dúvidas sobre a rodada, só lendo (04/11/2026). */
  openMirim(project: Project) {
    this.hideTooltip();
    openMirim(project);
  },
  /** Maestro ✦ do porão: rodada nova de trabalho paralelo no projeto, até 5 sessões, todas só no porão (MA-1). */
  async abrirMaestro(project: Project) {
    this.hideTooltip();
    try {
      const { sessionId, projectId } = await api.novoMaestro(project.id);
      openTerminal({ sessionId, projectId, title: '✦ Maestro', agent: { subtitle: `Rodada nova em ${project.name}: diga o que precisa e ele divide entre até 5 sessões` } });
    } catch (e) {
      const panel = openPanel({ title: 'O maestro não pôde começar' });
      panel.body.innerHTML = `<p>${escapeHtml(e instanceof Error ? e.message : String(e))}</p>`;
    }
  },
  /** Estante de partitura do porão: os relatórios das rodadas (`docs-dev/maestro/`), abrindo no leitor. */
  openRelatorios(project: Project) {
    this.hideTooltip();
    openRelatorios(project);
  },
  /** Gongo do porão: confirmar e apagar as conversas da rodada (decisão do usuário, 03/11/2026). */
  openEncerrarRodada(project: Project) {
    this.hideTooltip();
    openEncerrarRodada(project);
  },
  /** Estante de partitura durante a rodada: o quadro com o estado de cada tarefa (maestro v2, fase 4). */
  openQuadroRodada(project: Project) {
    this.hideTooltip();
    openQuadroRodada(project);
  },
  /** Cartão do porão: aprovar ou recusar as sessões que o maestro pediu (MA-1, fase 3). */
  openPedidoPorao(pedido: PedidoPorao, project: Project) {
    this.hideTooltip();
    openPedidoPorao(pedido, project);
  },
  /** Banco da praça: sessão nova avulsa, na home (decisão do usuário, 27/10/2026); a tela escolhe a conta. */
  newAvulsa() {
    this.hideTooltip();
    openNovaSessao({});
  },
  /** `path`: abre já na edição desse agente. */
  openSkills(path?: string) {
    this.hideTooltip();
    void openSkills(path);
  },
  openFactory(path?: string) {
    this.hideTooltip();
    void openFactory(path);
  },
};
