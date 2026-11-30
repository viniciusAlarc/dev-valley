import Phaser from 'phaser';
import { activityOf, andaresDa, andarPedeVoce, estadoLareira, getWorld, nomeDoAndar, naSala, noQuarto, onWorld, poraoPrecisaDeVoce, rodadaEmAndamento, type AgentSummary, type Project, type Session, type World } from '../api';
import { ui } from '../ui/actions';
import { AgentNpc, CONVERSA_DX, makeInteractive, TALK_Y, VillagerView } from './common';
import { generateInteriorTextures, generatePoraoTextures, generateQuartoTextures, SEED_COLORS, SHELF_BOOKS } from './interiorTextures';
import type { Facing } from './villager';

/** Visita de um morador a outro na sala: de onde saiu (para voltar) e para onde o visitado olhava. */
interface Visita {
  para: string;
  volta: { x: number; y: number; sentado: Facing | null };
  hostOlhava: Facing;
  balao?: Phaser.GameObjects.Image;
}

const W = 288;
const WALL_H = 40;
const DESK_COLS = 3;
const DESK_SPACING_X = 80;
const FIRST_DESK_Y = WALL_H + 64;
const DESK_SPACING_Y = 58;
const MIN_DESKS = 3;
const MAX_DESKS = 9;
const SOFA_SEATS = 3;
const MAX_WANDERERS = 6;
/** Quadro de pendências na parede: posição e grade dos bilhetes (5 colunas x 3 linhas). */
const BOARD_X = 86;
const BOARD_Y = WALL_H - 4;
const NOTE_COLS = 5;
const MAX_NOTES = 15;
/** Atril do diário (PROGRESS.md), no chão entre a estante e o quadro. */
const DIARY_X = 53;
/** Caixa de sementes (docs-dev/a-codar/), no chão embaixo do quadro negro. */
const SEEDS_X = 175;
const SEEDS_Y = WALL_H + 16;
/** Estante (`docs-dev/context/`), no canto esquerdo; 34x44, os livros são pregados a partir do canto de cima. */
const SHELF_X = 26;
const SHELF_Y = WALL_H + 8;
/** Quadro negro (o docs-dev/painel.json inteiro), na parede entre a janela e a escrivaninha. */
const CHALK_X = 175;
/** Parede de cima, da esquerda para a direita, 8px entre as peças: janela, quadro negro, escrivaninha e a lareira no canto. */
const WINDOW_X = 132;
const STUDY_X = 223;
const FIREPLACE_X = W - 21;
const FIREPLACE_Y = WALL_H + 10;
/**
 * Lixeira do retrabalho (`RETRABALHO.md`, G17) no canto de baixo à direita, encostada na parede da porta: uma bolinha de
 * papel por linha, cinco dentro (três no fundo e duas por cima) e as demais transbordando no chão, até nove.
 */
const TRASH_X = W - 16;
const TRASH_IN: [number, number][] = [[-4, -14], [0, -14], [4, -14], [-2, -17], [2, -17]];
const TRASH_FLOOR: [number, number][] = [[-12, 0], [-19, -3], [-14, -7], [-25, 1]];
/** Alçapão do porão (MA-1) no canto de baixo à esquerda, espelhando a lixeira: rente ao chão, quem passeia pisa nele. */
const TRAPDOOR_X = 22;
/** Escada dos andares (WT-1) na parede esquerda, espelhando a porta do quarto; só em casa com andar ou dentro de um. */
const STAIRS_X = 11;
/** Mesinhas dos agentes do projeto na sala de estar: duas à direita do sofá, depois duas à esquerda (o sofá ocupa 116–172). */
const AGENT_TABLE_X = [246, 210, 48, 84];
/** Quadrinho da sprint ao lado da mesinha: nas de fora, para a parede; nas de dentro, para o sofá (onde não há outra mesinha). */
const AGENT_BOARD_DX = [21, -21, -21, 21];

const LAREIRA_TEXTO = {
  apagada: 'apagada, clique para ver os comandos e acender',
  acendendo: 'acendendo (ou só parte do sistema no ar)',
  acesa: 'acesa, sistema no ar',
  erro: 'com erro, algum lado parou sozinho',
} as const;

interface Placement {
  desks: (Session | null)[];
  sofa: Session[];
  wanderers: Session[];
  hidden: number;
  /** Agentes do projeto (`.claude/agents/`), sentados nas mesinhas da sala esperando um clique. */
  agents: AgentSummary[];
}

/**
 * Dentro da casa de um projeto: cada sessão viva trabalha numa mesa com computador,
 * as antigas descansam no sofá ou circulam pela sala. A escrivaninha abre o painel do projeto.
 */
export class InteriorScene extends Phaser.Scene {
  private projectId = '';
  private signature = '';
  private villagers = new Map<string, VillagerView>();
  /**
   * NPCs conversando dentro da casa (decisão do usuário, 30/10/2026): quem citou com `@Nome` → visita em curso, com o
   * lugar de onde saiu para voltar depois.
   */
  private visitas = new Map<string, Visita>();
  /** Área de passeio da sala, para quem passeava voltar a passear depois da visita. */
  private wanderArea = { x: 0, y: 0, w: 0, h: 0 };
  private monitors = new Map<string, Phaser.GameObjects.Image>();
  private notes: Phaser.GameObjects.Image[] = [];
  private notesKey = '';
  private packets: Phaser.GameObjects.Image[] = [];
  private packetsKey = '';
  private chalkboard?: Phaser.GameObjects.Image;
  private fireplace?: Phaser.GameObjects.Image;
  private books: Phaser.GameObjects.Image[] = [];
  private booksKey = '';
  private trashY = 0;
  /** Alçapão do porão e o ❗ dele (MA-1, fase 4): aceso com rodada em andamento, ❗ quando o porão precisa de você. */
  private alcapao?: Phaser.GameObjects.Image;
  private alcapaoAviso?: Phaser.GameObjects.Image;
  /** ❗ na escada do térreo: alguém de algum andar pede permissão (WT-1). */
  private escadaAviso?: Phaser.GameObjects.Image;
  private balls: Phaser.GameObjects.Image[] = [];
  private ballsKey = '';
  private unsubscribe?: () => void;

  constructor() {
    super('interior');
  }

  private instant = false;

  init(data: { projectId: string; instant?: boolean }) {
    this.projectId = data.projectId;
    this.instant = !!data.instant;
    this.signature = '';
  }

  create() {
    generateInteriorTextures(this);
    generatePoraoTextures(this);
    generateQuartoTextures(this);
    this.cameras.main.setBackgroundColor('#1a120b');
    this.unsubscribe = onWorld((w) => this.applyWorld(w));
    const onResize = () => this.frameCamera();
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      this.unsubscribe?.();
      this.villagers.clear();
      this.monitors.clear();
    });
    this.input.keyboard!.on('keydown-ESC', () => {
      if (!ui.isPanelOpen()) this.leave();
    });
    // Voltando do porão: a placa do HUD volta a ser a da casa.
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      const p = this.project(getWorld());
      if (p) ui.setLocation(this.nomeDoLugar(p, getWorld()));
      this.cameras.main.fadeIn(250);
    });
    this.applyWorld(getWorld());
    if (!this.instant) this.cameras.main.fadeIn(250);
  }

  private project(world: World): Project | undefined {
    return world.projects.find((p) => p.id === this.projectId);
  }

  /** Placa do HUD: a casa, ou "casa › andar <branch>" dentro de um andar (WT-1). */
  private nomeDoLugar(project: Project, world: World): string {
    if (!project.casaPrincipal) return project.name;
    const casa = world.projects.find((p) => p.id === project.casaPrincipal);
    return `${casa?.name ?? project.name} › andar ${nomeDoAndar(project)}`;
  }

  /**
   * Sobe a um andar ou desce ao térreo pela escada (WT-1): a mesma cena, só com o projeto da worktree no lugar. A sala
   * é remontada do zero, como quando chega ou sai alguém.
   */
  private irPara(projectId: string) {
    ui.hideTooltip();
    this.cameras.main.fadeOut(200);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.projectId = projectId;
      this.signature = '';
      this.applyWorld(getWorld());
      this.cameras.main.fadeIn(200);
    });
  }

  private leave() {
    ui.hideTooltip();
    this.cameras.main.fadeOut(200);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      ui.setLocation(null);
      this.scene.stop();
      this.scene.wake('town');
    });
  }

  /** Entra no quarto (21/11/2026): como o porão, a casa dorme e acorda quando o quarto fecha. */
  private entrarNoQuarto() {
    ui.hideTooltip();
    this.cameras.main.fadeOut(200);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.sleep();
      this.scene.launch('quarto', { projectId: this.projectId });
    });
  }

  /** Desce ao porão: a casa dorme (continua acompanhando o mundo) e acorda quando o porão fecha. */
  private descer() {
    ui.hideTooltip();
    this.cameras.main.fadeOut(200);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.sleep();
      this.scene.launch('porao', { projectId: this.projectId });
    });
  }

  private place(sessions: Session[]): Placement {
    const sorted = [...sessions].sort((a, b) => b.lastActivity - a.lastActivity);
    const live = sorted.filter((s) => s.live);
    const offline = sorted.filter((s) => !s.live);
    const deskCount = Phaser.Math.Clamp(live.length, MIN_DESKS, MAX_DESKS);
    const desks: (Session | null)[] = Array.from({ length: deskCount }, (_, i) => live[i] ?? null);
    const extraLive = live.slice(deskCount);
    const rest = [...extraLive, ...offline];
    const sofa = rest.slice(0, SOFA_SEATS);
    const wanderers = rest.slice(SOFA_SEATS, SOFA_SEATS + MAX_WANDERERS);
    return { desks, sofa, wanderers, hidden: Math.max(0, rest.length - SOFA_SEATS - MAX_WANDERERS), agents: [] };
  }

  applyWorld(world: World) {
    const project = this.project(world);
    if (!project) return this.leave();
    const sessions = world.sessions.filter((s) => s.projectId === this.projectId && naSala(s));
    const placement = this.place(sessions);
    placement.agents = world.agents.filter((a) => a.projectId === this.projectId && !a.managed).slice(0, AGENT_TABLE_X.length);
    const andares = andaresDa(world, this.projectId);
    const signature = JSON.stringify([
      // a escada aparece ou some quando a casa ganha ou perde andar
      andares.map((a) => a.id),
      project.casaPrincipal ?? null,
      placement.agents.map((a) => a.path),
      project.painelSprints,
      placement.desks.map((s) => s?.id ?? '-'),
      placement.sofa.map((s) => s.id),
      placement.wanderers.map((s) => s.id),
      placement.hidden,
    ]);
    if (signature !== this.signature) {
      this.signature = signature;
      this.buildRoom(project, placement);
    }
    this.pinNotes(project);
    this.fillSeedBox(project);
    this.fillShelf(project);
    this.fillTrash(project);
    this.chalkboard?.setTexture(project.painel ? 'chalkboardWritten' : 'chalkboard');
    this.lightFireplace(project);
    this.alcapao?.setTexture(rodadaEmAndamento(world, this.projectId) ? 'trapdoorLit' : 'trapdoor');
    this.alcapaoAviso?.setVisible(poraoPrecisaDeVoce(world, this.projectId));
    this.escadaAviso?.setVisible(andares.some((a) => andarPedeVoce(world, a.id)));
    for (const s of sessions) this.villagers.get(s.id)?.update(s);
    this.syncConversas(world);
    for (const [id, monitor] of this.monitors) {
      const s = sessions.find((x) => x.id === id);
      const a = s ? activityOf(s) : 'offline';
      monitor.setTexture(a === 'permission' ? 'monitorAlert' : a === 'offline' ? 'monitorOff' : 'monitorOn');
      const typing = a === 'working';
      const v = this.villagers.get(id);
      if (v) v.sprite.setData('typing', typing);
    }
  }

  private buildRoom(project: Project, placement: Placement) {
    for (const v of this.villagers.values()) v.destroy();
    this.villagers.clear();
    // Os balões somem com a sala; a próxima atualização do mundo recomeça as visitas.
    this.visitas.clear();
    this.monitors.clear();
    this.notes = [];
    this.notesKey = '';
    this.packets = [];
    this.packetsKey = '';
    this.books = [];
    this.booksKey = '';
    this.balls = [];
    this.ballsKey = '';
    this.children.removeAll(true);
    this.time.removeAllEvents();

    const deskRows = Math.ceil(placement.desks.length / DESK_COLS);
    const loungeTop = FIRST_DESK_Y + (deskRows - 1) * DESK_SPACING_Y + 30;
    const H = loungeTop + 100;

    // ---- paredes e piso ----
    this.add.tileSprite(0, WALL_H, W, H - WALL_H, 'floor').setOrigin(0).setDepth(-20);
    this.add.tileSprite(0, 0, W, WALL_H, 'wall').setOrigin(0).setDepth(-19);
    const frame = this.add.graphics().setDepth(100000 - 1);
    frame.fillStyle(0x3a2412).fillRect(-6, 0, 6, H).fillRect(W, 0, 6, H).fillRect(-6, H, W + 12, 6);
    frame.fillStyle(0x3a2412).fillRect(0, H - 4, W / 2 - 18, 4).fillRect(W / 2 + 18, H - 4, W / 2 - 18, 4);

    this.add.image(WINDOW_X, 22, 'wallWindow').setDepth(-18);
    ui.setLocation(this.nomeDoLugar(project, getWorld()));
    const shelf = this.prop('bookshelf', SHELF_X, SHELF_Y);
    makeInteractive(
      shelf,
      () => 'Estante — instruções e documentação deste projeto',
      () => ui.openEstante(this.project(getWorld()) ?? project),
    );

    const study = this.prop('study', STUDY_X, WALL_H + 16);
    makeInteractive(
      study,
      () => `Escrivaninha — ${project.name}${placement.hidden ? ` (+${placement.hidden} moradores antigos)` : ''}`,
      () => ui.openProject(this.project(getWorld()) ?? project),
    );

    if (project.pendencias) {
      const board = this.prop('corkBoard', BOARD_X, BOARD_Y);
      makeInteractive(
        board,
        () => {
          const list = this.project(getWorld())?.pendencias ?? [];
          if (!list.length) return 'Quadro de pendências — nenhuma aberta';
          const urgent = list.filter((p) => p.priority <= 2).length;
          const mine = list.filter((p) => p.owner === 'user').length;
          return `Quadro de pendências — ${list.length} aberta(s)${urgent ? `, ${urgent} P1/P2` : ''}${mine ? ` · ${mine} esperam decisão sua` : ''}`;
        },
        () => ui.openPendencias(this.project(getWorld()) ?? project),
      );
    }

    if (project.progress) {
      const lectern = this.prop('lectern', DIARY_X, WALL_H + 18);
      makeInteractive(
        lectern,
        () => {
          const p = this.project(getWorld())?.progress;
          return p?.entries ? `Diário — ${p.entries} entrega(s)${p.lastDate ? `, a última em ${p.lastDate}` : ''}` : 'Diário — nenhuma entrega ainda';
        },
        () => ui.openDiary(this.project(getWorld()) ?? project),
      );
    }

    if (project.sementes) {
      const box = this.prop('seedBox', SEEDS_X, SEEDS_Y);
      makeInteractive(
        box,
        () => {
          const n = this.project(getWorld())?.sementes?.length ?? 0;
          return n ? `Caixa de sementes — ${n} plano(s) decidido(s) e ainda não codado(s)` : 'Caixa de sementes — vazia, nenhum plano esperando código';
        },
        () => ui.openSementes(this.project(getWorld()) ?? project),
      );
    }

    // Todo projeto tem quadro negro com o docs-dev/painel.json inteiro; sem o arquivo, ele fica limpo.
    this.chalkboard = this.prop(project.painel ? 'chalkboardWritten' : 'chalkboard', CHALK_X, BOARD_Y);
    makeInteractive(
      this.chalkboard,
      () => {
        const painel = this.project(getWorld())?.painel;
        if (!painel) return 'Quadro negro — sem docs-dev/painel.json';
        const plano = painel.plano;
        if (!plano) return `Quadro negro — nenhum plano em andamento, ${painel.entregas.length} entrega(s)`;
        const done = plano.fases.filter((f) => f.estado === 'feito').length;
        return `Quadro negro — ${plano.nome}: ${done} de ${plano.fases.length} fase(s) feitas`;
      },
      () => ui.openQuadro(this.project(getWorld()) ?? project),
    );

    // Lixeira do retrabalho, como as outras peças de arquivo: só aparece se o projeto tem o RETRABALHO.md.
    this.trashY = H - 5;
    if (project.retrabalho) {
      this.add.image(TRASH_X, this.trashY, 'trashCanBack').setOrigin(0.5, 1).setDepth(this.trashY - 1);
      const can = this.prop('trashCan', TRASH_X, this.trashY);
      makeInteractive(
        can,
        () => {
          const n = this.project(getWorld())?.retrabalho?.rows.length ?? 0;
          return n ? `Lixeira do retrabalho — ${n} registro(s) no RETRABALHO.md — clique para ver` : 'Lixeira do retrabalho — vazia, nenhum retrabalho registrado';
        },
        () => ui.openRetrabalho(this.project(getWorld()) ?? project),
      );
    }

    const mat = this.prop('doormat', W / 2, H + 2);
    makeInteractive(mat, () => 'Sair (Esc)', () => this.leave());

    // Alçapão do porão (MA-1): rente ao piso, abaixo do tapete e de quem passeia.
    const alcapao = this.add.image(TRAPDOOR_X, H - 6, 'trapdoor').setOrigin(0.5, 1).setDepth(-14);
    this.alcapao = alcapao;
    this.alcapaoAviso = this.add.image(TRAPDOOR_X, H - 22, 'alert').setDepth(100000).setVisible(false);
    this.tweens.add({ targets: this.alcapaoAviso, y: H - 24, yoyo: true, repeat: -1, duration: 400 });
    makeInteractive(
      alcapao,
      () => {
        const doPorao = getWorld().sessions.filter((s) => s.projectId === this.projectId && s.porao?.papel === 'tarefa');
        const vivas = doPorao.filter((s) => s.live).length;
        const rodada = getWorld().sessions.some((s) => s.projectId === this.projectId && s.porao?.papel === 'maestro' && s.live);
        const tarefas = doPorao.length ? `${vivas} sessão(ões) trabalhando, ${doPorao.length - vivas} encerrada(s)` : 'nenhuma sessão de tarefa';
        const resumo = rodada ? ` — rodada em andamento, ${tarefas}` : doPorao.length ? ` — ${tarefas}` : ' — vazio, o maestro espera um pedido';
        const pedido = poraoPrecisaDeVoce(getWorld(), this.projectId) ? '\n❗ O porão precisa de você: permissão pedida ou cartão do maestro esperando' : '';
        return `Alçapão — porão do maestro, trabalho paralelo de sessões${resumo}${pedido}`;
      },
      () => this.descer(),
    );

    // Porta do quarto (21/11/2026) na parede direita, entre as mesas e a sala de estar: quem dorme fica lá.
    const porta = this.add.image(W - 4, loungeTop + 4, 'bedroomDoor').setOrigin(0.5, 1).setDepth(loungeTop + 4);
    makeInteractive(
      porta,
      () => {
        const n = noQuarto(getWorld(), this.projectId).length;
        return `Quarto — ${n ? `${n} sessão(ões) dormindo` : 'ninguém dormindo'}; mande dormir pela escrivaninha — clique para entrar`;
      },
      () => this.entrarNoQuarto(),
    );

    // Escada dos andares (WT-1, 30/11/2026) na parede esquerda: no térreo sobe a um andar (worktree), no andar desce.
    this.escadaAviso = undefined;
    const casaPrincipal = project.casaPrincipal;
    if (casaPrincipal || andaresDa(getWorld(), this.projectId).length) {
      const escada = this.add.image(STAIRS_X, loungeTop + 4, 'stairs').setOrigin(0.5, 1).setDepth(loungeTop + 4);
      if (casaPrincipal) {
        makeInteractive(
          escada,
          () => `Escada — você está no andar ${nomeDoAndar(project)} (worktree); clique para descer ao térreo`,
          () => this.irPara(casaPrincipal),
        );
      } else {
        this.escadaAviso = this.add.image(STAIRS_X + 4, loungeTop - 36, 'alert').setDepth(100000).setVisible(false);
        this.tweens.add({ targets: this.escadaAviso, y: loungeTop - 38, yoyo: true, repeat: -1, duration: 400 });
        makeInteractive(
          escada,
          () => {
            const w = getWorld();
            const andares = andaresDa(w, this.projectId);
            const pede = andares.some((a) => andarPedeVoce(w, a.id)) ? '\n❗ Alguém de um andar pede permissão' : '';
            return `Escada — ${andares.length} andar(es): ${andares.map(nomeDoAndar).join(', ')} — clique para subir${pede}`;
          },
          () => ui.openAndares(this.project(getWorld()) ?? project, (id) => this.irPara(id)),
        );
      }
    }

    // ---- mesas de trabalho ----
    placement.desks.forEach((session, i) => {
      const col = i % DESK_COLS;
      const row = Math.floor(i / DESK_COLS);
      const rowCount = Math.min(DESK_COLS, placement.desks.length - row * DESK_COLS);
      const cx = W / 2 + (col - (rowCount - 1) / 2) * DESK_SPACING_X;
      const y = FIRST_DESK_Y + row * DESK_SPACING_Y;
      this.prop('desk', cx, y);
      const monitor = this.add.image(cx - 6, y - 13, session ? 'monitorOn' : 'monitorOff').setOrigin(0.5, 1).setDepth(y + 0.5);
      this.add.image(cx, y + 12, 'chair').setOrigin(0.5, 1).setDepth(y + 15);
      if (!session) return;
      this.monitors.set(session.id, monitor);
      const v = this.addVillager(session, cx, y + 14);
      v.sit('up');
      // digitando: pequeno balanço enquanto a sessão trabalha
      this.time.addEvent({
        delay: 180,
        loop: true,
        callback: () => {
          if (!v.sprite.active || this.visitas.has(v.session.id)) return;
          const typing = v.sprite.getData('typing');
          v.sprite.y = y + 14 + (typing && Math.random() < 0.5 ? 1 : 0);
          v.place();
        },
      });
    });

    // ---- sala de estar ----
    const sofaY = loungeTop + 34;
    // planta no canto esquerdo da sala (o canto de cima à direita é da lareira)
    this.prop('plant', 16, sofaY);
    // Lareira (PD-7), encostada no canto de cima à direita: só para projeto com a tabela "Subir" com algum comando.
    this.fireplace = undefined;
    if (project.lareira) {
      this.fireplace = this.prop('fireplace-apagada', FIREPLACE_X, FIREPLACE_Y);
      makeInteractive(
        this.fireplace,
        () => {
          const l = this.project(getWorld())?.lareira;
          return l ? `Lareira — ${LAREIRA_TEXTO[estadoLareira(l)]}` : 'Lareira';
        },
        () => ui.openLareira(this.project(getWorld()) ?? project),
      );
      // fogo aceso tremendo: alterna os dois quadros
      this.time.addEvent({
        delay: 260,
        loop: true,
        callback: () => {
          const key = this.fireplace?.texture.key;
          if (key === 'fireplace-acesa' || key === 'fireplace-acesa2') this.fireplace!.setTexture(key === 'fireplace-acesa' ? 'fireplace-acesa2' : 'fireplace-acesa');
        },
      });
    }
    this.add.image(W / 2, loungeTop + 58, 'rug').setDepth(-15);
    this.prop('sofa', W / 2, sofaY).setDepth(sofaY - 12);
    this.add.image(W / 2, sofaY, 'sofaFront').setOrigin(0.5, 1).setDepth(sofaY + 1);
    placement.sofa.forEach((s, i) => {
      const v = this.addVillager(s, W / 2 + (i - 1) * 16, sofaY - 3);
      v.sit('down');
    });
    placement.agents.forEach((agent, i) => {
      const x = AGENT_TABLE_X[i];
      new AgentNpc(this, agent, `projeto ${project.name}`, x, sofaY - 3).sit();
      this.add.image(x, sofaY + 4, 'agentTable').setOrigin(0.5, 1).setDepth(sofaY + 1);
    });
    // Artifact "Sprints" (30/11/2026): quadrinho no cavalete ao lado da mesinha do agente de sprint, para fora da sala.
    const iSprint = placement.agents.findIndex((a) => /sprint/i.test(a.name));
    const linkSprints = project.painelSprints;
    if (iSprint >= 0 && linkSprints) {
      const quadro = this.prop('sprintBoard', AGENT_TABLE_X[iSprint] + AGENT_BOARD_DX[iSprint], sofaY + 4);
      makeInteractive(
        quadro,
        () => 'Sprints — roteiro, estudo e apresentação (abre o artifact no claude.ai)',
        () => window.open(linkSprints, '_blank', 'noopener'),
      );
    }

    const area = { x: 24, y: loungeTop + 48, w: W - 48, h: 40 };
    this.wanderArea = area;
    placement.wanderers.forEach((s, i) => {
      const v = this.addVillager(s, area.x + ((i * 53) % area.w), area.y + ((i * 17) % area.h));
      this.wander(v, area);
    });

    this.roomHeight = H + 8;
    this.frameCamera();
  }

  private roomHeight = 0;

  /** Troca a textura da lareira pelo estado; acesa mantém o quadro atual (o timer do `buildRoom` faz o fogo tremer). */
  private lightFireplace(project: Project) {
    if (!this.fireplace || !project.lareira) return;
    const estado = estadoLareira(project.lareira);
    const key = this.fireplace.texture.key;
    if (estado === 'acesa' && (key === 'fireplace-acesa' || key === 'fireplace-acesa2')) return;
    this.fireplace.setTexture(`fireplace-${estado}`);
  }

  /** Um pacote por plano em `a-codar/` (até 6), saindo da caixa por trás da frente; só redesenha quando muda. */
  private fillSeedBox(project: Project) {
    const n = Math.min(project.sementes?.length ?? 0, SEED_COLORS.length);
    const key = project.sementes ? String(n) : '';
    if (key === this.packetsKey) return;
    this.packetsKey = key;
    for (const p of this.packets) p.destroy();
    this.packets = Array.from({ length: n }, (_, i) =>
      this.add
        .image(SEEDS_X - 9 + i * 3.6, SEEDS_Y - 6 - (i % 2), `seedPacket${i}`)
        .setOrigin(0.5, 1)
        .setDepth(SEEDS_Y - 0.5),
    );
  }

  /** Uma bolinha de papel por retrabalho (até 9: cinco dentro, o resto no chão); só redesenha quando muda. */
  private fillTrash(project: Project) {
    const slots = [...TRASH_IN, ...TRASH_FLOOR];
    const n = Math.min(project.retrabalho?.rows.length ?? 0, slots.length);
    const key = project.retrabalho ? String(n) : '';
    if (key === this.ballsKey) return;
    this.ballsKey = key;
    for (const b of this.balls) b.destroy();
    this.balls = slots.slice(0, n).map(([dx, dy], i) => {
      const dentro = i < TRASH_IN.length;
      const ball = this.add
        .image(TRASH_X + dx, this.trashY + dy, 'paperBall')
        .setOrigin(0.5, 1)
        .setDepth(dentro ? this.trashY - 0.5 + i * 0.01 : this.trashY + dy);
      makeInteractive(
        ball,
        () => `Lixeira do retrabalho — ${this.project(getWorld())?.retrabalho?.rows.length ?? 0} registro(s) no RETRABALHO.md — clique para ver`,
        () => ui.openRetrabalho(this.project(getWorld()) ?? project),
      );
      return ball;
    });
  }

  /** Um livro por documento de `docs-dev/context/` (mais do que cabe = estante cheia); só redesenha quando muda. */
  private fillShelf(project: Project) {
    const n = Math.min(project.estante?.length ?? 0, SHELF_BOOKS.length);
    if (String(n) === this.booksKey) return;
    this.booksKey = String(n);
    for (const b of this.books) b.destroy();
    const left = SHELF_X - 17;
    const top = SHELF_Y - 44;
    this.books = SHELF_BOOKS.slice(0, n).map((slot, i) =>
      this.add.image(left + slot.x, top + slot.bottom, `shelfBook${i}`).setOrigin(0, 1).setDepth(SHELF_Y + 0.5),
    );
  }

  /** Um bilhete por pendência, as mais graves primeiro; só redesenha quando a lista muda. */
  private pinNotes(project: Project) {
    const list = [...(project.pendencias ?? [])].sort((a, b) => a.priority - b.priority).slice(0, MAX_NOTES);
    const key = list.map((p) => p.priority).join('');
    if (key === this.notesKey) return;
    this.notesKey = key;
    for (const n of this.notes) n.destroy();
    const left = BOARD_X - 23 + 3;
    const top = BOARD_Y - 30 + 3;
    // leve desalinho fixo por posição, para parecer pregado à mão
    const jitter = [0, 1, 0, -1, 1, -1, 0, 1, 0, 0, 1, -1, 0, 1, -1];
    this.notes = list.map((p, i) =>
      this.add
        .image(left + (i % NOTE_COLS) * 8, top + Math.floor(i / NOTE_COLS) * 8 + jitter[i], `note${p.priority}`)
        .setOrigin(0)
        .setDepth(BOARD_Y + 0.5),
    );
  }

  /** Enquadra a sala inteira, centralizada, no tamanho atual da janela. */
  private frameCamera() {
    const { width, height } = this.scale.gameSize;
    const cam = this.cameras.main;
    cam.setSize(width, height);
    cam.setZoom(Phaser.Math.Clamp(Math.min(width / (W + 48), (height - 40) / (this.roomHeight + 48)), 1.5, 4));
    cam.centerOn(W / 2, this.roomHeight / 2);
  }

  private prop(key: string, x: number, y: number) {
    return this.add.image(Math.round(x), Math.round(y), key).setOrigin(0.5, 1).setDepth(y);
  }

  private addVillager(session: Session, x: number, y: number) {
    const v = new VillagerView(this, session, x, y);
    this.villagers.set(session.id, v);
    return v;
  }

  private wander(v: VillagerView, area: { x: number; y: number; w: number; h: number }) {
    this.time.delayedCall(1500 + Math.random() * 4000, () => {
      if (!v.sprite.active || this.visitas.has(v.session.id)) return;
      const tx = Math.round(area.x + Math.random() * area.w);
      const dist = Math.abs(tx - v.sprite.x);
      v.walk('side', tx < v.sprite.x);
      this.tweens.add({
        targets: v.sprite,
        x: tx,
        duration: dist * 45,
        onUpdate: () => v.place(),
        onComplete: () => {
          if (!v.sprite.active) return;
          v.stand();
          v.face('down');
          this.wander(v, area);
        },
      });
    });
  }
  /** Só quando os dois moram nesta casa e aparecem na sala; quem citou vai até o primeiro citado daqui. */
  private syncConversas(world: World) {
    const quer = new Map<string, string>();
    for (const { de, para } of world.conversas) {
      if (!quer.has(de) && this.villagers.has(de) && this.villagers.has(para)) quer.set(de, para);
    }
    for (const [de, v] of this.visitas) if (quer.get(de) !== v.para) this.endVisit(de);
    for (const [de, para] of quer) if (!this.visitas.has(de)) this.startVisit(de, para);
  }

  /** Anda em linha reta numa só direção, como na vila. */
  private walkStraight(v: VillagerView, axis: 'x' | 'y', target: number, done: () => void) {
    const from = v.sprite[axis];
    const dist = Math.abs(target - from);
    if (dist < 2) return done();
    if (axis === 'x') v.walk('side', target < from);
    else v.walk(target > from ? 'down' : 'up');
    this.tweens.add({ targets: v.sprite, [axis]: target, duration: dist * 45, onUpdate: () => v.place(), onComplete: done });
  }

  private startVisit(de: string, para: string) {
    const v = this.villagers.get(de)!;
    const host = this.villagers.get(para)!;
    const visita: Visita = { para, volta: { x: v.sprite.x, y: v.sprite.y, sentado: v.isSeated ? v.facing : null }, hostOlhava: host.facing };
    this.visitas.set(de, visita);
    this.tweens.killTweensOf(v.sprite);
    v.standUp();
    // Para ao lado de quem foi visitar, chegando pelo lado de onde vem; quem recebe fica onde está (sentado ou não).
    const { x: hx, y: hy } = host.sprite;
    const lado = v.sprite.x <= hx ? -1 : 1;
    this.walkStraight(v, 'y', hy, () =>
      this.walkStraight(v, 'x', hx + lado * CONVERSA_DX, () => {
        if (!v.sprite.active || this.visitas.get(de) !== visita) return;
        v.stand();
        v.face('side', lado > 0);
        host.face('side', lado < 0);
        const balao = this.add.image(hx + (lado * CONVERSA_DX) / 2, hy - TALK_Y, 'talk').setDepth(100001);
        this.tweens.add({ targets: balao, y: balao.y - 2, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.inOut' });
        visita.balao = balao;
      }),
    );
  }

  private endVisit(de: string) {
    const visita = this.visitas.get(de);
    if (!visita) return;
    this.visitas.delete(de);
    if (visita.balao) {
      this.tweens.killTweensOf(visita.balao);
      visita.balao.destroy();
    }
    // Quem recebeu volta a olhar para onde olhava: o monitor (mesa) ou a sala (sofá e passeio).
    const host = this.villagers.get(visita.para);
    if (host && !this.visitas.has(visita.para)) host.face(visita.hostOlhava);
    const v = this.villagers.get(de);
    if (!v) return;
    this.tweens.killTweensOf(v.sprite);
    const { x, y, sentado } = visita.volta;
    this.walkStraight(v, 'x', x, () =>
      this.walkStraight(v, 'y', y, () => {
        if (!v.sprite.active || this.visitas.has(de)) return;
        v.stand();
        if (sentado) v.sit(sentado);
        else this.wander(v, this.wanderArea);
      }),
    );
  }
}
