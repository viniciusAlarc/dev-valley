import Phaser from 'phaser';
import { andarAceso, andaresDa, andarPedeVoce, bellCount, casasDoMapa, contaPadraoDaCasa, contasDoGasto, daCasa, naSala, nomeDoAndar, estadoLareira, poraoPrecisaDeVoce, gasto, jornal, type GastoView, type JornalView, tomarEnvio, urgentPendencias, yardResidents, type EstadoLareira, type Project, type Session, type World } from '../api';
import { ui } from '../ui/actions';
import { AgentNpc, CONVERSA_DX, label, makeInteractive, TALK_Y, TEXT_STYLE, VillagerView } from './common';
import { computeLayout, inRects, isPath, TILE, type Layout, type Plot, type Rect } from './layout';
import { CLINIC, generateTextures, hash, mulberry32, NEWSSTAND, ROOFS, WINDMILL } from './textures';
import { comparacao, fatia, voltaDasPas } from '../ui/gasto-texto';
import { decorrido } from '../ui/gasto';
import { estadoDosLimites, textoDaClinica } from './limites';
import { villagerTexture } from './villager';

const ROOF_NAMES = Object.keys(ROOFS).filter((r) => r !== 'grey');
/** Horta à esquerda da casa: um canteiro por fase do `painel.json`, 3 colunas x 3 linhas. */
const GARDEN_COLS = 3;
const GARDEN_MAX = 9;
/** A data do arquivo é o último dia do prazo; vence no dia seguinte (comparação pela data local). */
function auditoriaVencida(due: string | null): boolean {
  if (!due) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return due < today;
}

/**
 * Pombal no quintal, colado à direita da casa (a casa vai até x+32 e o lote até x+96). Antes ficava em x+76, empurrado
 * pelas ervas do retrabalho, que viraram a lixeira de dentro da casa (decisão do usuário, 31/10/2026).
 */
const POMBAL_DX = 50;
/**
 * Cartas espalhadas no chão em volta do pombal, uma por arquivo que só você tem (até 12): [dx, dy, ângulo] a partir do
 * pé do pombal. Lugares fixos, para as cartas não pularem quando a contagem muda; à esquerda do poste só abaixo da linha
 * da casa (dy > 0), para nenhuma ficar escondida atrás da parede.
 */
const POMBAL_LETTER_SLOTS: [number, number, number][] = [
  [-14, 4, -12], [16, 3, 8], [-24, 8, 15], [26, -2, 3], [8, 9, -20], [-6, 12, -6],
  [34, 6, 12], [20, -8, -10], [-30, 3, 22], [40, 0, -15], [24, 11, 6], [-18, 13, 18],
];

function pombalTooltip(project: Project): string {
  const p = project.pombal!;
  if (p.erro) return `Pombal — a última viagem não completou: ${p.erro}`;
  const partes = [
    p.aReceber && `📥 ${p.aReceber} carta(s) chegando do time`,
    p.locais && `✉️ ${p.locais} arquivo(s) só seus, por enviar`,
  ].filter(Boolean);
  const emDia = p.upstream ? `em dia com ${p.upstream}` : 'tudo guardado (branch sem upstream)';
  const busca = p.falhaBusca ? ' (sem conseguir buscar o remoto agora)' : '';
  return `Pombal — ${partes.length ? partes.join(' · ') : emDia}${busca} — clique para abrir`;
}

const CROP_TEXTURE = { feito: 'crop-done', andamento: 'crop-growing', 'a fazer': 'crop-todo' } as const;
const PHASE_TEXT = { feito: 'feito', andamento: 'em andamento', 'a fazer': 'a fazer' } as const;
/** NPCs ✦ em volta da Fábrica (os demais agentes ficam só no painel). */
const MAX_AGENT_NPCS = 8;

interface Resident {
  view: VillagerView;
  area: Rect;
  timer?: Phaser.Time.TimerEvent;
  /** Numa conversa (visitando ou recebendo visita): não passeia. */
  ocupado?: boolean;
}


interface HouseView {
  plot: Plot;
  glows: Phaser.GameObjects.Image[];
  /** "!" sobre o telhado quando há pendência P1 aberta. */
  alert: Phaser.GameObjects.Container;
  /** Andaime: falta estrutura de acompanhamento (casa em obra). */
  scaffold: Phaser.GameObjects.Image;
  /** Placa de vistoria (data da auditoria das regras); amarela quando vencida. */
  plaque: Phaser.GameObjects.Image;
  crops: Phaser.GameObjects.Image[];
  cropsKey: string;
  /** Estado da lareira (fumaça na chaminé); null = casa sem lareira. Tempo desde a última baforada. */
  smoke: EstadoLareira | null;
  smokeAcc: number;
  /** Pombal (casinha de passarinho no quintal): a única peça de git da casa; casa sem git não tem. */
  pombal?: PombalView;
  /** Janelinhas de mansarda no telhado, uma por andar (worktree); a última junta os andares que passam do teto. */
  andares: JanelinhaView[];
}

/** Janelinha de um andar no telhado (WT-1): acesa com sessão rodando nele, ❗ quando alguém de lá pede permissão. */
interface JanelinhaView {
  /** Ids dos andares que ela representa: um, ou o resto quando a casa passa de `MAX_JANELINHAS`. */
  ids: string[];
  img: Phaser.GameObjects.Image;
  alert: Phaser.GameObjects.Image;
}

/** Teto de janelinhas no telhado (decisão do usuário, 30/11/2026): acima disso, a última mostra "+n". */
const MAX_JANELINHAS = 3;
/** Deslocamento x de cada janelinha a partir do centro da casa, conforme quantas são (a chaminé fica à direita). */
const JANELINHA_DX: Record<number, number[]> = { 1: [-10], 2: [-15, -1], 3: [-20, -8, 4] };

interface PombalView {
  box: Phaser.GameObjects.Image;
  pigeon: Phaser.GameObjects.Image;
  alert: Phaser.GameObjects.Container;
  letters: Phaser.GameObjects.Image[];
  lettersKey: string;
  /**
   * Envio feito pela vila: `esperando` = as cartas ficam no chão até o painel fechar (ele tapa o quintal); `voando` = o
   * pombo está recolhendo e levando. Nos dois, a atualização do mundo não redesenha as cartas.
   */
  voo?: { estado: 'esperando' | 'voando'; projectId: string; parar?: () => void };
  /**
   * Chegou coisa do time: o pombo vem da direita com a carta e pousa no telhado (`chegarPombo`). `esperando` = painel
   * aberto, chega quando fechar. `pigeonVisto` = a vila já viu o pombal uma vez: no primeiro estado (abrir ou recarregar
   * a vila, ou casa nova) ele já está pousado, sem animação.
   */
  chegada?: { estado: 'esperando' | 'voando'; parar?: () => void };
  pigeonVisto?: boolean;
}

export class TownScene extends Phaser.Scene {
  private layout!: Layout;
  private plazaWalkArea!: Rect;
  private projectKey = '';
  private houses = new Map<string, HouseView>();
  private smokeTimer?: Phaser.Time.TimerEvent;
  private residents = new Map<string, Resident>();
  /** NPCs conversando (decisão do usuário, 30/10/2026): quem citou com `@Nome` → quem ele foi visitar. */
  private visitas = new Map<string, { para: string; balao?: Phaser.GameObjects.Image }>();
  private agentNpcs = new Map<string, { npc: AgentNpc; timer?: Phaser.Time.TimerEvent }>();
  private agentArea!: Rect;
  private world: World = { projects: [], sessions: [], agents: [], skills: [], usage: null, restart: { server: false, web: false }, guardrails: null, conversas: [], pedidosPorao: [], maestroChamando: {}, rodadasPorao: [], contas: [] };
  private ready = false;
  /** Outdoor dos guardrails: some sem configuração; o estado muda a cada atualização do mundo. */
  private billboard?: { board: Phaser.GameObjects.Image; title: Phaser.GameObjects.Text; status: Phaser.GameObjects.Text };
  /** Sino da praça: balança de tempos em tempos enquanto há algo para conferir. */
  private bell?: Phaser.GameObjects.Image;
  private stand?: { pile: Phaser.GameObjects.Image; view: JornalView | null };
  private mill?: { blades: Phaser.GameObjects.Image; spin?: Phaser.Tweens.Tween; volta: number; view: GastoView | null };
  private clinica?: { body: Phaser.GameObjects.Image; cross: Phaser.GameObjects.Image };
  private pendingWorld: World | null = null;
  private keys?: Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT', Phaser.Input.Keyboard.Key>;

  constructor() {
    super('town');
  }

  create() {
    generateTextures(this);
    this.input.keyboard!.disableGlobalCapture();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT', false) as any;

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const cam = this.cameras.main;
      cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
      cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main;
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), 1.5, 6));
    });
    // Voltando de dentro de uma casa.
    this.events.on(Phaser.Scenes.Events.WAKE, () => this.cameras.main.fadeIn(250));

    this.ready = true;
    if (this.pendingWorld) this.applyWorld(this.pendingWorld);
  }

  update(_t: number, dt: number) {
    if (!this.keys || ui.isPanelOpen()) return;
    for (const view of this.houses.values()) {
      if (view.pombal?.chegada?.estado === 'esperando') this.chegarPombo(view.pombal);
      const voo = view.pombal?.voo;
      if (voo?.estado !== 'esperando') continue;
      const project = this.world.projects.find((p) => p.id === voo.projectId);
      if (project) this.voarPombo(view.pombal!, project);
      else view.pombal!.voo = undefined;
    }
    const k = this.keys;
    const speed = (dt * 0.4) / this.cameras.main.zoom;
    const cam = this.cameras.main;
    if (k.A.isDown || k.LEFT.isDown) cam.scrollX -= speed;
    if (k.D.isDown || k.RIGHT.isDown) cam.scrollX += speed;
    if (k.W.isDown || k.UP.isDown) cam.scrollY -= speed;
    if (k.S.isDown || k.DOWN.isDown) cam.scrollY += speed;
  }

  applyWorld(world: World) {
    // O mundo pode chegar pelo WebSocket antes de o Phaser terminar de iniciar a cena.
    if (!this.ready) {
      this.pendingWorld = world;
      return;
    }
    this.world = world;
    // A casa de quem é andar (worktree) entra na chave: um andar novo ou removido redesenha o telhado.
    const projectKey = world.projects.map((p) => `${p.id}:${p.isGit}:${p.casaPrincipal ?? ''}`).join('|');
    if (projectKey !== this.projectKey) {
      const firstBuild = !this.projectKey;
      this.projectKey = projectKey;
      this.buildTown(casasDoMapa(world.projects));
      // Link direto para dentro de uma casa: http://localhost:4777/?casa=<nome> (ou #casa=<nome>)
      const params = new URLSearchParams(location.search || location.hash.slice(1));
      const target = params.get('casa');
      const project = firstBuild && world.projects.find((p) => p.name === target);
      if (project) this.enterHouse(project, true);
      else if (firstBuild && target === 'biblioteca') this.enter('library', {}, true);
      else if (firstBuild && target === 'clinica') this.enter('clinica', {}, true);
    }
    for (const view of this.houses.values()) {
      const project = world.projects.find((p) => p.id === view.plot.project.id);
      if (project) this.updateHouse(view, project);
    }
    this.syncResidents();
    this.syncConversas();
    this.syncAgents();
    this.updateBillboard();
    this.updateClinica();
  }

  private buildBillboard(layout: Layout) {
    const { x, y } = layout.billboard;
    const board = this.addSprite('billboard', x, y);
    const depth = board.depth + 1;
    const title = this.add.text(x, y - 33, 'Guardrails', { ...TEXT_STYLE, fontSize: '9px' }).setOrigin(0.5).setDepth(depth);
    const status = this.add.text(x, y - 24, '', { ...TEXT_STYLE }).setOrigin(0.5).setDepth(depth);
    makeInteractive(
      board,
      () => {
        const g = this.world.guardrails;
        if (!g) return '';
        return `Guardrails — ${g.items.length} regra(s) · plugin ${g.plugin} ${g.enabled ? 'ligado' : 'desligado'} no settings.json — clique para ver a lista`;
      },
      () => this.world.guardrails && ui.openGuardrails(this.world.guardrails),
    );
    this.billboard = { board, title, status };
    this.updateBillboard();
  }

  private updateBillboard() {
    if (!this.billboard) return;
    const g = this.world.guardrails;
    const { board, title, status } = this.billboard;
    for (const o of [board, title, status]) o.setVisible(!!g);
    if (g) status.setText(g.enabled ? '✓ ligado' : '✗ desligado').setColor(g.enabled ? '#2f6e30' : '#b8241c');
  }

  /**
   * Clínica (09/11/2026), no lote da antiga torre do relógio: o clique entra (maca de triagem, armário e a médica).
   * A cruz da placa tem a cor do pior limite do plano, como o sino da torre, e pulsa no vermelho. Estado em `limites.ts`.
   */
  private buildClinica(layout: Layout) {
    if (this.clinica) this.tweens.killTweensOf(this.clinica.cross);
    const { x, y } = layout.clinica;
    const body = this.addSprite('clinic', x, y);
    const cross = this.add
      .image(Math.round(x) - CLINIC.w / 2 + CLINIC.sign.x, Math.round(y) - CLINIC.h + CLINIC.sign.y, 'clinic-cross-normal')
      .setDepth(body.depth + 1);
    makeInteractive(body, () => textoDaClinica(this.world.usage), () => this.enter('clinica', {}));
    label(this, x, y + 10, 'Clínica', y + 10);
    this.clinica = { body, cross };
    this.updateClinica();
    this.tweens.add({ targets: cross, alpha: { from: 1, to: 0.35 }, duration: 500, yoyo: true, repeat: -1, paused: true });
  }

  private updateClinica() {
    const c = this.clinica;
    if (!c || !this.world) return;
    const { severidade } = estadoDosLimites(this.world.usage);
    c.cross.setTexture(`clinic-cross-${severidade}`);
    // Pisca só no vermelho (limite perto de acabar), como o sino da torre balançava.
    for (const t of this.tweens.getTweensOf(c.cross)) {
      if (severidade === 'critical') t.resume();
      else (t.pause(), c.cross.setAlpha(1));
    }
  }

  /**
   * Moinho (02/11/2026): gasto por projeto na semana do plano. As pás giram no ritmo da semana comparado com o da
   * passada (paradas sem gasto). Lê `/api/gasto` ao montar e a cada 5 minutos; o servidor guarda o cálculo por 2.
   */
  private buildWindmill(layout: Layout) {
    const { x, y } = layout.windmill;
    const body = this.addSprite('windmill', x, y);
    const hubX = Math.round(x) - WINDMILL.w / 2 + WINDMILL.hub.x;
    const hubY = Math.round(y) - WINDMILL.h + WINDMILL.hub.y;
    const blades = this.add.image(hubX, hubY, 'windmill-blades').setDepth(body.depth + 1);
    this.mill = { blades, volta: 0, view: null };
    const texto = () => {
      const v = this.mill?.view;
      const listadas = v ? contasDoGasto(v) : [];
      const p = listadas.find((x) => x.conta.provedor === 'claude') ?? listadas[0];
      if (!v || !p) return 'Moinho — com o que a vila gastou nesta semana — clique para ver';
      const top = p.projetos[0];
      const lider = top ? `${top.nome} ficou com ${fatia(top.peso, p.total)} do gasto. ` : '';
      return `Moinho — gasto da semana\n${lider}${comparacao(p.total, p.anterior, decorrido(v))} — clique para ver`;
    };
    // O clique busca de novo (30/11/2026): a vila reiniciada com conta nova (o Gemini) não esperava os 5 minutos.
    const abrir = () => {
      const guardado = this.mill?.view ?? null;
      void ler().then((v) => ui.openGasto(v ?? guardado));
    };
    makeInteractive(body, texto, abrir);
    makeInteractive(blades, texto, abrir);
    label(this, x, y + 10, 'Moinho', y + 10);
    const ler = (): Promise<GastoView | null> =>
      gasto
        .resumo()
        .then((v) => {
          if (!this.mill) return v;
          this.mill.view = v;
          const contas = contasDoGasto(v);
          const total = contas.reduce((a, p) => a + p.total, 0);
          const anterior = contas.reduce((a, p) => a + p.anterior, 0);
          this.girar(voltaDasPas(total, anterior, decorrido(v)));
          return v;
        })
        .catch(() => null);
    void ler();
    this.time.addEvent({ delay: 5 * 60_000, loop: true, callback: ler });
  }

  /**
   * Banca de jornal (02/11/2026): pilha no balcão = a edição de hoje já saiu. O jornaleiro ✦ (agente da vila, traje de
   * agente secreto, regra 8) fica ao lado; a banca e ele abrem o jornal. Lê `/api/jornal` ao montar e a cada 5 minutos.
   */
  private buildNewsstand(layout: Layout) {
    const { x, y } = layout.newsstand;
    const body = this.addSprite('newsstand', x, y);
    const left = Math.round(x) - NEWSSTAND.w / 2;
    const top = Math.round(y) - NEWSSTAND.h;
    const pile = this.add
      .image(left + NEWSSTAND.pile.x, top + NEWSSTAND.pile.y, 'newspaper-pile')
      .setOrigin(0.5, 1)
      .setDepth(body.depth + 1)
      .setVisible(false);
    this.stand = { pile, view: null };
    const hoje = () => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const atualizar = (v: JornalView) => {
      if (!this.stand) return;
      this.stand.view = v;
      pile.setVisible(v.edicao?.data === hoje());
    };
    const texto = () => {
      const e = this.stand?.view?.edicao;
      return e?.data === hoje() ? `Banca de jornal — ${e.manchete}\nclique para ler` : 'Banca de jornal — a edição de hoje ainda não saiu — clique para imprimir';
    };
    const abrir = () => ui.openJornal(atualizar);
    makeInteractive(body, texto, abrir);
    label(this, x, y + 10, 'Banca', y + 10);

    // ✦ Jornaleiro, do lado esquerdo do balcão.
    const npcX = left - 6;
    const npcY = Math.round(y);
    const npc = this.add.sprite(npcX, npcY, villagerTexture(this, 'jornaleiro-dev-valley', true), 0).setOrigin(0.5, 1).setDepth(npcY);
    makeInteractive(npc, () => '✦ Jornaleiro — agente da vila\n"Quer saber o que mudou nos projetos? Pergunte para mim."', () => ui.openJornaleiro());
    const star = this.add.text(npcX + 7, npcY - 34, '✦', { fontFamily: 'serif', fontSize: '10px', color: '#f7d046', resolution: 4 }).setOrigin(0.5).setDepth(100000);
    star.setStroke('#5e3a1c', 2);
    this.tweens.add({ targets: star, y: star.y - 3, alpha: 0.6, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.inOut' });

    const ler = () => void jornal.ver().then(atualizar).catch(() => {});
    ler();
    this.time.addEvent({ delay: 5 * 60_000, loop: true, callback: ler });
  }

  /** Troca a velocidade das pás sem dar tranco: continua do ângulo em que estão. 0 = paradas. */
  private girar(volta: number) {
    const m = this.mill;
    if (!m || m.volta === volta) return;
    m.volta = volta;
    m.spin?.stop();
    m.spin = undefined;
    if (!volta) return;
    const from = m.blades.angle;
    m.spin = this.tweens.add({ targets: m.blades, angle: { from, to: from + 360 }, duration: volta, repeat: -1 });
  }

  /** Três balanços curtos a cada poucos segundos, só enquanto há entrega a conferir ou reinício pendente. */
  private ringBell() {
    if (!this.bell || !this.world || !bellCount(this.world) || this.tweens.isTweening(this.bell)) return;
    this.tweens.add({ targets: this.bell, angle: { from: -14, to: 14 }, duration: 180, yoyo: true, repeat: 2, onComplete: () => this.bell?.setAngle(0) });
  }

  private enterHouse(project: Project, instant = false) {
    this.enter('interior', { projectId: project.id }, instant);
  }

  private enter(sceneKey: 'interior' | 'library' | 'factory' | 'clinica', data: object, instant = false) {
    ui.hideTooltip();
    const go = () => {
      this.scene.sleep();
      this.scene.launch(sceneKey, { ...data, instant });
    };
    if (instant) return go();
    this.cameras.main.fadeOut(250);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, go);
  }

  // ---------------- construção do mapa ----------------

  private buildTown(projects: Project[]) {
    for (const r of this.residents.values()) r.timer?.remove();
    this.residents.clear();
    // Os balões somem junto com os outros objetos logo abaixo; a próxima atualização do mundo recomeça as visitas.
    this.visitas.clear();
    for (const a of this.agentNpcs.values()) a.timer?.remove();
    this.agentNpcs.clear();
    for (const view of this.houses.values()) {
      view.pombal?.voo?.parar?.();
      view.pombal?.chegada?.parar?.();
    }
    this.houses.clear();
    this.children.removeAll(true);

    const layout = (this.layout = computeLayout(projects, { w: this.scale.width, h: this.scale.height }));
    // Faixa da praça na frente do chafariz, entre os postes dos cantos, para ninguém andar por cima deles.
    const plazaTop = layout.fountain.y + 30;
    this.plazaWalkArea = {
      x: layout.plaza.x + 22,
      y: plazaTop,
      w: layout.plaza.w - 44,
      h: layout.plaza.y + layout.plaza.h - plazaTop - 4,
    };
    const rnd = mulberry32(42);
    const wT = layout.width / TILE;
    const hT = layout.height / TILE;

    const ground = this.add.renderTexture(0, 0, layout.width, layout.height).setOrigin(0).setDepth(-10);
    ground.beginDraw();
    for (let y = 0; y < hT; y++)
      for (let x = 0; x < wT; x++) {
        const k = `${x},${y}`;
        const tex = layout.stone.has(k) ? 'stone' : layout.dirt.has(k) ? 'dirt' : `grass${Math.floor(rnd() * 3)}`;
        ground.batchDraw(tex, x * TILE, y * TILE);
      }
    ground.endDraw();

    // floresta na borda + algumas árvores e flores soltas
    for (let y = -1; y < hT + 1; y++)
      for (let x = -1; x < wT + 1; x++) {
        // Floresta densa na borda da vila e em toda a faixa extra que completa a tela (layout.village).
        const v = layout.village;
        const border = x < v.x + 3 || y < v.y + 3 || x > v.x + v.w - 4 || y > v.y + v.h - 3;
        if (isPath(layout, x, y) || inRects(x, y, layout.reserved)) continue;
        if (border && rnd() < 0.55) this.addSprite(`tree${rnd() < 0.5 ? 0 : 1}`, x * TILE + 8 + (rnd() - 0.5) * 6, y * TILE + 14);
        else if (!border && rnd() < 0.05) this.addSprite(['flowerR', 'flowerY', 'flowerB'][Math.floor(rnd() * 3)], x * TILE + rnd() * 10, y * TILE + 10, -5);
      }

    this.buildCivic(layout);
    for (const plot of layout.plots) this.buildHouse(plot, rnd);
    this.smokeTimer?.remove();
    this.smokeTimer = this.time.addEvent({ delay: 120, loop: true, callback: () => this.puffSmoke(120) });

    const cam = this.cameras.main;
    cam.setBounds(-TILE, -TILE, layout.width + TILE * 2, layout.height + TILE * 2);
    // Na primeira vez enquadra a vila inteira (sem a floresta da borda): o zoom vem do layout, que montou a vila para
    // esta tela.
    if (cam.zoom === 1) cam.setZoom(layout.zoom);
    cam.centerOn(layout.width / 2, layout.height / 2);
  }

  private addSprite(key: string, x: number, y: number, depth?: number) {
    return this.add
      .image(Math.round(x), Math.round(y), key)
      .setOrigin(0.5, 1)
      .setDepth(depth ?? y);
  }

  private buildCivic(layout: Layout) {
    const lib = this.addSprite('library', layout.library.x, layout.library.y);
    makeInteractive(lib, () => 'Biblioteca — instruções, memórias e docs — clique para entrar', () => this.enter('library', {}));
    label(this, layout.library.x, layout.library.y + 10, 'Biblioteca', layout.library.y + 10);

    const fac = this.addSprite('factory', layout.factory.x, layout.factory.y);
    makeInteractive(fac, () => 'Fábrica — agentes e skills — clique para entrar', () => this.enter('factory', {}));
    label(this, layout.factory.x, layout.factory.y + 10, 'Fábrica', layout.factory.y + 10);
    // Pátio da Fábrica, entre a placa e a rua: onde os agentes passeiam.
    this.agentArea = { x: layout.factory.x - 56, y: layout.factory.y + 18, w: 112, h: 10 };
    this.time.addEvent({
      delay: 900,
      loop: true,
      callback: () => {
        const puff = this.add.circle(layout.factory.x + 30, layout.factory.y - 96, 3, 0xd8d8d8, 0.8).setDepth(9999);
        this.tweens.add({
          targets: puff,
          y: puff.y - 30,
          x: puff.x + 10,
          scale: 2.5,
          alpha: 0,
          duration: 3000,
          onComplete: () => puff.destroy(),
        });
      },
    });

    this.buildPlaza(layout);
    this.buildBillboard(layout);
    this.buildClinica(layout);
    this.buildWindmill(layout);
    this.buildNewsstand(layout);
    label(this, layout.fountain.x, layout.plaza.y + layout.plaza.h - 4, 'Praça', layout.plaza.y + layout.plaza.h);
  }

  /**
   * Chafariz no centro; árvores, quadro de avisos, banco, canteiro e arbustos nas duas fileiras de cima,
   * postes nos cantos de baixo. A faixa de baixo fica livre para os moradores andarem.
   */
  private buildPlaza(layout: Layout) {
    const { fountain, plaza } = layout;
    // Meio-fio, aberto embaixo onde a estrada central encontra a praça.
    const curb = this.add.graphics().setDepth(-9).fillStyle(0x958c7c);
    const bottom = plaza.y + plaza.h - 2;
    const roadL = fountain.x - TILE;
    curb.fillRect(plaza.x, plaza.y, plaza.w, 2).fillRect(plaza.x, plaza.y, 2, plaza.h).fillRect(plaza.x + plaza.w - 2, plaza.y, 2, plaza.h);
    curb.fillRect(plaza.x, bottom, roadL - plaza.x, 2).fillRect(roadL + TILE * 2, bottom, plaza.x + plaza.w - roadL - TILE * 2, 2);
    this.add.image(fountain.x, fountain.y + 12, 'plaza-ring').setDepth(-9);

    this.addSprite('fountain', fountain.x, fountain.y + 20);
    const board = this.addSprite('noticeboard', fountain.x - 40, plaza.y + 30);
    makeInteractive(
      board,
      () => {
        const n = ui.notasNoQuadro();
        return n === null ? 'Quadro de avisos — suas notas' : n ? `Quadro de avisos — ${n} nota(s)` : 'Quadro de avisos — nenhuma nota';
      },
      () => ui.openQuadroDeNotas(),
    );
    ui.carregarContagemDeNotas();
    this.addSprite('planter', fountain.x + 34, plaza.y + 28);
    // Sino entre o canteiro e a árvore do canto (poste de 10px, sobra folga dos dois lados).
    const post = this.addSprite('bell-post', fountain.x + 52, plaza.y + 30);
    this.bell = this.add.image(Math.round(fountain.x + 52), plaza.y + 5, 'bell').setOrigin(0.5, 0).setDepth(post.depth + 1);
    makeInteractive(
      this.bell,
      () => {
        const n = bellCount(this.world);
        return n ? `Sino — ${n} item(ns) esperando você conferir na vila` : 'Sino — nada esperando conferência';
      },
      () => ui.openConferir(this.world),
    );
    this.time.addEvent({ delay: 6000, loop: true, callback: () => this.ringBell() });

    // ✦ Administrador da praça (agente permanente), entre o quadro de avisos e o chafariz: explica o sino e registra o
    // que o usuário conferiu. Mesmos fundamentos da bibliotecária (consulta curta, não vira morador).
    const adminX = fountain.x - 20;
    const adminY = plaza.y + 34;
    const admin = this.add.sprite(adminX, adminY, villagerTexture(this, 'administrador-dev-valley', true), 0).setOrigin(0.5, 1).setDepth(adminY);
    makeInteractive(
      admin,
      () => '✦ Administrador da praça — agente permanente\n"Dúvida sobre o sino ou o quadro? Já conferiu algo? Fale comigo."',
      () => ui.openAdministrador(),
    );
    const star = this.add.text(adminX + 7, adminY - 34, '✦', { fontFamily: 'serif', fontSize: '10px', color: '#f7d046', resolution: 4 }).setOrigin(0.5).setDepth(100000);
    star.setStroke('#5e3a1c', 2);
    this.tweens.add({ targets: star, y: star.y - 3, alpha: 0.6, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.inOut' });
    // Um banco só, à esquerda, e os arbustos juntos à direita: a praça não fica espelhada.
    const bench = this.addSprite('bench', fountain.x - 64, fountain.y + 16);
    makeInteractive(bench, () => 'Banco da praça — criar um morador novo (sessão avulsa, na home) e escolher o modelo', () => void ui.newAvulsa());
    this.addSprite('bush', fountain.x + 72, fountain.y + 12);
    this.addSprite('bush', fountain.x + 58, fountain.y + 17);
    for (const side of [-1, 1]) {
      this.addSprite(side < 0 ? 'tree0' : 'tree1', fountain.x + side * 78, plaza.y + 30);
      this.addSprite('lamppost', fountain.x + side * 86, plaza.y + plaza.h - 6);
    }

    // Gotas saindo do jato do chafariz.
    const jetY = fountain.y - 18;
    this.time.addEvent({
      delay: 220,
      loop: true,
      callback: () => {
        const dir = Math.random() < 0.5 ? -1 : 1;
        const drop = this.add.rectangle(fountain.x + dir, jetY, 1, 1, 0xc6e8f2).setDepth(fountain.y + 21);
        this.tweens.add({
          targets: drop,
          x: drop.x + dir * (4 + Math.random() * 6),
          y: jetY + 8,
          alpha: 0,
          duration: 500,
          ease: 'Quad.in',
          onComplete: () => drop.destroy(),
        });
      },
    });
  }

  private buildHouse(plot: Plot, rnd: () => number) {
    const p = plot.project;
    const roof = p.isGit ? ROOF_NAMES[hash(p.name) % ROOF_NAMES.length] : 'grey';
    const house = this.addSprite(`house-${roof}`, plot.house.x, plot.house.y);
    makeInteractive(
      house,
      () => {
        const cur = this.currentProject(p.id);
        const n = this.world.sessions.filter((s) => s.projectId === p.id && naSala(s)).length;
        const urgent = urgentPendencias(cur).length;
        const porao = poraoPrecisaDeVoce(this.world, p.id) ? ' · ❗ o porão precisa de você' : '';
        const andares = andaresDa(this.world, p.id).length;
        const sobrado = andares ? ` · ${andares} andar(es)` : '';
        return `${cur.name}${cur.branch ? ` — ${cur.branch}` : ''}${cur.isGit ? '' : ' (sem git)'} · ${n} morador(es)${sobrado}${urgent ? ` · ❗ ${urgent} pendência(s) crítica(s)` : ''}${porao} — clique para entrar`;
      },
      () => this.enterHouse(this.currentProject(p.id)),
    );
    const glows = [-21, 11].map((dx) =>
      this.add
        .image(plot.house.x + dx, plot.house.y - 27, 'glow')
        .setOrigin(0)
        .setDepth(plot.house.y + 1)
        .setAlpha(0)
        .setBlendMode(Phaser.BlendModes.ADD),
    );

    this.addSprite('bush', plot.house.x - 40, plot.house.y + 2);
    if (rnd() < 0.6) this.addSprite('bush', plot.house.x + 40, plot.house.y + 2);
    label(this, plot.house.x, plot.house.y + 26, contaPadraoDaCasa(p).finalidade === 'pessoal' ? `${p.name} · pessoal` : p.name, plot.house.y + 26);

    const alertBg = this.add.graphics();
    alertBg.fillStyle(0x2b1a0e).fillRoundedRect(-5, -8, 10, 15, 3);
    alertBg.fillStyle(0xd6402f).fillRoundedRect(-4, -7, 8, 13, 2);
    const alertText = this.add.text(0, 0, '!', { ...TEXT_STYLE, color: '#ffffff', fontSize: '9px' }).setOrigin(0.5, 0.55);
    const alert = this.add
      .container(plot.house.x - 14, plot.house.y - 80, [alertBg, alertText])
      .setDepth(plot.house.y + 2)
      .setVisible(false);
    this.tweens.add({ targets: alert, y: alert.y - 3, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });

    // Andaime na frente da metade direita da fachada (por cima da janela, por baixo do "!").
    const scaffold = this.add.image(plot.house.x + 17, plot.house.y - 1, 'scaffold').setOrigin(0.5, 1).setDepth(plot.house.y + 1.5).setVisible(false);
    makeInteractive(
      scaffold,
      () => `Em obra — falta: ${this.currentProject(p.id).missingStructure.join(', ')} — clique para ver como resolver`,
      () => ui.openObra(this.currentProject(p.id)),
    );

    // Placa de vistoria fincada no quintal da frente, à esquerda do caminho da porta (fora da fachada, para a casa
    // aparecer inteira); acima do letreiro com o nome e na frente da moita.
    const plaque = this.add.image(plot.house.x - 26, plot.house.y + 15, 'plaque-ok').setOrigin(0.5, 1).setDepth(plot.house.y + 15).setVisible(false);
    makeInteractive(
      plaque,
      () => {
        const due = this.currentProject(p.id).auditoria ?? '';
        const [y, m, d] = due.split('-');
        return auditoriaVencida(due)
          ? `Vistoria das regras vencida desde ${d}/${m}/${y} — numa sessão desta casa, rode /auditar-regras`
          : `Vistoria das regras em dia — próxima até ${d}/${m}/${y} (/auditar-regras)`;
      },
      // A placa é da casa: o clique continua entrando nela.
      () => this.enterHouse(this.currentProject(p.id)),
    );

    const view: HouseView = { plot, glows, alert, scaffold, plaque, crops: [], cropsKey: '', smoke: null, smokeAcc: 0, andares: this.buildJanelinhas(plot) };
    if (p.isGit) view.pombal = this.buildPombal(plot);
    this.houses.set(p.id, view);
  }

  /**
   * Janelinhas de mansarda no telhado, uma por andar (WT-1, decisões do usuário, 30/11/2026): até `MAX_JANELINHAS`; com
   * mais andares, a última junta o resto e mostra "+n". O mouse mostra o andar; o clique entra na casa, como a placa
   * (a subida é pela escada lá dentro).
   */
  private buildJanelinhas(plot: Plot): JanelinhaView[] {
    const andares = andaresDa(this.world, plot.project.id);
    if (!andares.length) return [];
    const grupos = andares.length <= MAX_JANELINHAS ? andares.map((a) => [a]) : [...andares.slice(0, MAX_JANELINHAS - 1).map((a) => [a]), andares.slice(MAX_JANELINHAS - 1)];
    const { x, y } = plot.house;
    return grupos.map((grupo, i) => {
      const jx = x + JANELINHA_DX[grupos.length][i];
      const img = this.addSprite('dormer', jx, y - 44, y + 1);
      const ids = grupo.map((a) => a.id);
      makeInteractive(
        img,
        () =>
          ids
            .map((id) => {
              const andar = this.world.projects.find((p) => p.id === id);
              if (!andar) return '';
              const rodando = this.world.sessions.filter((s) => s.projectId === id && s.live && daCasa(s)).length;
              const pede = andarPedeVoce(this.world, id) ? ' · ❗ alguém pede permissão' : '';
              return `Andar ${nomeDoAndar(andar)} — ${rodando ? `${rodando} sessão(ões) rodando` : 'ninguém rodando'}${pede}`;
            })
            .filter(Boolean)
            .join('\n') + '\nSuba pela escada dentro da casa — clique para entrar',
        () => this.enterHouse(this.currentProject(plot.project.id)),
      );
      if (grupo.length > 1) label(this, jx + 9, y - 50, `+${grupo.length}`, y + 2);
      const alert = this.add.image(jx, y - 60, 'alert').setDepth(y + 3).setVisible(false);
      this.tweens.add({ targets: alert, y: alert.y - 2, yoyo: true, repeat: -1, duration: 500, ease: 'Sine.inOut' });
      return { ids, img, alert };
    });
  }

  /** Pombal: casinha de passarinho num poste à direita da casa; o pombo com carta pousa no telhado dela. */
  private buildPombal(plot: Plot) {
    const { x, y } = plot.house;
    const id = plot.project.id;
    const box = this.addSprite('dovecote-sleep', x + POMBAL_DX, y - 1);
    const pigeon = this.add.image(box.x, box.y - 42, 'pigeon-letter').setOrigin(0.5, 1).setDepth(box.depth + 0.2).setVisible(false);
    this.tweens.add({ targets: pigeon, y: pigeon.y - 2, yoyo: true, repeat: -1, duration: 500, ease: 'Sine.inOut' });
    const bg = this.add.graphics();
    bg.fillStyle(0x2b1a0e).fillRoundedRect(-4, -6, 8, 11, 2);
    bg.fillStyle(0xf5d142).fillRoundedRect(-3, -5, 6, 9, 2);
    const mark = this.add.text(0, 0, '!', { ...TEXT_STYLE, color: '#2b1a0e', fontSize: '8px' }).setOrigin(0.5, 0.55);
    const alert = this.add.container(box.x + 12, box.y - 52, [bg, mark]).setDepth(box.depth + 0.3).setVisible(false);
    this.tweens.add({ targets: alert, y: alert.y - 2, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });
    for (const target of [box, pigeon]) {
      makeInteractive(
        target,
        () => pombalTooltip(this.currentProject(id)),
        () => ui.openPombal(this.currentProject(id)),
      );
    }
    return { box, pigeon, alert, letters: [], lettersKey: '' };
  }

  /**
   * Dois estágios (decisão de 28/10/2026): local = cartas espalhadas no chão, uma por arquivo que só você tem, e o pombo
   * acordado; enviado = chão limpo e pombo dormindo. Pombo com carta no telhado = chegou coisa do time; "!" = a última
   * viagem que você disparou não completou. Sem branch (repositório sem commit), sem pombal. Push feito pela vila: as
   * cartas que foram não somem, o pombo as recolhe e voa para a direita (`voarPombo`).
   */
  private updatePombal(view: PombalView, project: Project) {
    const p = project.pombal;
    const travado = !!p?.erro;
    view.box.setVisible(!!p);
    view.alert.setVisible(!!p && travado);
    this.pousarPombo(view, !!p && !travado && p.aReceber > 0);
    if (p) view.box.setTexture(view.voo?.estado === 'voando' || travado || p.aReceber > 0 ? 'dovecote-empty' : p.locais > 0 ? 'dovecote-awake' : 'dovecote-sleep');
    if (view.voo) return;
    const n = Math.min(p?.locais ?? 0, POMBAL_LETTER_SLOTS.length);
    if (String(n) === view.lettersKey) return;
    // Só o push feito pela vila vira voo (decisão do usuário, 31/10/2026): descarte e push pelo terminal seguem sumindo.
    if (n < view.letters.length && p?.upstream && tomarEnvio(project.id)) {
      view.voo = { estado: 'esperando', projectId: project.id };
      if (!ui.isPanelOpen()) this.voarPombo(view, project);
      return;
    }
    view.lettersKey = String(n);
    for (const l of view.letters) l.destroy();
    view.letters = POMBAL_LETTER_SLOTS.slice(0, n).map(([dx, dy, angle]) => {
      const letter = this.addSprite('letter', view.box.x + dx, view.box.y + dy).setAngle(angle);
      makeInteractive(
        letter,
        () => pombalTooltip(this.currentProject(project.id)),
        () => ui.openPombal(this.currentProject(project.id)),
      );
      return letter;
    });
  }

  /**
   * Pombo com carta no telhado (decisões do usuário, 31/10/2026): no primeiro estado que a vila vê, já pousado; quando
   * passa a haver coisa a receber, ele chega voando; com ele já pousado, commit novo não repete a chegada.
   */
  private pousarPombo(view: PombalView, quer: boolean) {
    if (!view.pigeonVisto) {
      view.pigeonVisto = true;
      view.pigeon.setVisible(quer);
    } else if (!quer) {
      view.chegada?.parar?.();
      view.chegada = undefined;
      view.pigeon.setVisible(false);
    } else if (!view.pigeon.visible && !view.chegada) {
      view.chegada = { estado: 'esperando' };
      if (!ui.isPanelOpen()) this.chegarPombo(view);
    }
  }

  /** O pombo entra pela direita, de cima, batendo asa, e desce até o telhado; lá vira o pombo parado de sempre. */
  private chegarPombo(view: PombalView) {
    const destinoX = view.box.x;
    const destinoY = view.box.y - 42;
    const inicioX = Math.max(this.cameras.main.worldView.right, destinoX) + 40;
    const bird = this.add.image(inicioX, destinoY - 60, 'pigeon-letter').setOrigin(0.5, 1).setFlipX(true).setDepth(100000);
    const bater = this.baterAsa(bird);
    const tween = this.tweens.add({
      targets: bird,
      x: destinoX,
      y: destinoY,
      duration: Math.max(1200, (inicioX - destinoX) * 7),
      ease: 'Sine.out',
      onComplete: () => {
        bater.remove();
        bird.destroy();
        view.chegada = undefined;
        view.pigeon.setVisible(true);
      },
    });
    view.chegada = {
      estado: 'voando',
      parar: () => {
        tween.stop();
        bater.remove();
        bird.destroy();
      },
    };
  }

  /** Alterna o quadro de asa levantada com o normal do pombo com carta. */
  private baterAsa(bird: Phaser.GameObjects.Image) {
    return this.time.addEvent({
      delay: 110,
      loop: true,
      callback: () => void bird.setTexture(bird.texture.key === 'pigeon-letter' ? 'pigeon-letter-fly' : 'pigeon-letter'),
    });
  }

  /**
   * O pombo sai do pombal, pula de carta em carta recolhendo as que foram no push (as do fim da lista: os lugares são
   * fixos e as que ficam são sempre as primeiras) e voa para a direita batendo asa até sair da tela. No fim, as cartas
   * e o pombal voltam a seguir o mundo.
   */
  private voarPombo(view: PombalView, project: Project) {
    const n = Math.min(project.pombal?.locais ?? 0, view.letters.length);
    const levar = view.letters.slice(n);
    const terminar = () => {
      view.voo = undefined;
      view.lettersKey = '';
      this.updatePombal(view, this.currentProject(project.id));
    };
    if (!levar.length) return terminar();
    view.letters = view.letters.slice(0, n);
    view.voo = { estado: 'voando', projectId: project.id };
    view.box.setTexture('dovecote-empty');

    const bird = this.add.image(view.box.x, view.box.y - 24, 'pigeon').setOrigin(0.5, 1).setDepth(view.box.depth + 0.2);
    let x = bird.x;
    const passos: Phaser.Types.Tweens.TweenBuilderConfig[] = levar.map((letter) => {
      // Para do lado de onde vem, com o bico virado para a carta.
      const esquerda = letter.x < x;
      const alvoX = letter.x + (esquerda ? 7 : -7);
      x = alvoX;
      return {
        targets: bird,
        x: alvoX,
        y: letter.y + 1,
        duration: 280,
        ease: 'Quad.inOut',
        completeDelay: 120,
        onStart: () => void bird.setFlipX(esquerda).setDepth(Math.max(letter.depth, view.box.depth) + 0.2),
        onComplete: () => {
          bird.setTexture('pigeon-letter');
          this.tweens.add({ targets: letter, scale: 0, duration: 150, onComplete: () => letter.destroy() });
        },
      };
    });
    const cam = this.cameras.main;
    const saida = Math.max(cam.worldView.right, x) + 40;
    let bater: Phaser.Time.TimerEvent | undefined;
    passos.push({
      targets: bird,
      x: saida,
      y: bird.y - 60,
      duration: Math.max(1200, (saida - x) * 7),
      ease: 'Sine.in',
      onStart: () => {
        bird.setFlipX(false).setDepth(100000);
        bater = this.baterAsa(bird);
      },
    });
    const chain = this.tweens.chain({
      tweens: passos,
      onComplete: () => {
        bater?.remove();
        bird.destroy();
        terminar();
      },
    });
    view.voo.parar = () => {
      chain.stop();
      bater?.remove();
    };
  }

  private currentProject(id: string): Project {
    return this.world.projects.find((p) => p.id === id)!;
  }

  /** Replanta a horta só quando as fases mudam; sem plano no `painel.json`, sem horta. */
  private plantGarden(view: HouseView, project: Project) {
    const plano = project.painel?.plano;
    const fases = (plano?.fases ?? []).slice(0, GARDEN_MAX);
    const key = JSON.stringify(fases);
    if (key === view.cropsKey) return;
    view.cropsKey = key;
    for (const c of view.crops) c.destroy();
    const { x, y } = view.plot.house;
    view.crops = fases.map((f, i) => {
      const crop = this.addSprite(CROP_TEXTURE[f.estado], x - 72 + (i % GARDEN_COLS) * 14, y - 42 + Math.floor(i / GARDEN_COLS) * 14);
      makeInteractive(
        crop,
        () => `Horta — ${plano!.nome}: ${f.nome} (${PHASE_TEXT[f.estado]}) — clique para ver o plano`,
        () => ui.openPainel(this.currentProject(project.id)),
      );
      return crop;
    });
  }

  private updateHouse(view: HouseView, project: Project) {
    // ❗ no telhado: pendência crítica, ou o porão precisa de você (permissão ou cartão do maestro, MA-1 fase 4).
    view.alert.setVisible(urgentPendencias(project).length > 0 || poraoPrecisaDeVoce(this.world, project.id));
    view.scaffold.setVisible(project.missingStructure.length > 0);
    view.smoke = project.lareira ? estadoLareira(project.lareira) : null;
    view.plaque.setVisible(!!project.auditoria).setTexture(auditoriaVencida(project.auditoria) ? 'plaque-due' : 'plaque-ok');
    this.plantGarden(view, project);
    if (view.pombal) this.updatePombal(view.pombal, project);
    const lit = this.world.sessions.some((s) => s.projectId === project.id && s.live && daCasa(s));
    for (const g of view.glows) {
      this.tweens.killTweensOf(g);
      this.tweens.add({ targets: g, alpha: lit ? 0.85 : 0, duration: 500 });
    }
    // Janelinhas dos andares: a janela e o ❗ da casa continuam só do térreo (decisão do usuário, 30/11/2026).
    for (const j of view.andares) {
      j.img.setTexture(j.ids.some((id) => andarAceso(this.world, id)) ? 'dormer-lit' : 'dormer');
      j.alert.setVisible(j.ids.some((id) => andarPedeVoce(this.world, id)));
    }
  }

  /**
   * Fumaça na chaminé (passo 4 da lareira): um timer da cena para todas as casas. Apagada não solta nada; acendendo,
   * baforada fina e espaçada; acesa, contínua; erro, fumaça escura. A boca da chaminé fica em (x+15, y-72) do pé da casa.
   */
  private puffSmoke(dt: number) {
    for (const view of this.houses.values()) {
      const estado = view.smoke;
      if (!estado || estado === 'apagada') continue;
      const every = estado === 'acendendo' ? 1100 : 480;
      view.smokeAcc += dt;
      if (view.smokeAcc < every) continue;
      view.smokeAcc = 0;
      const { x, y } = view.plot.house;
      const puff = this.add
        .image(x + 15 + Math.round(Math.random() * 2 - 1), y - 72, estado === 'erro' ? 'smoke-dark' : 'smoke')
        .setDepth(y + 2)
        .setAlpha(estado === 'acendendo' ? 0.5 : 0.85)
        .setScale(estado === 'acendendo' ? 0.6 : 0.8);
      this.tweens.add({
        targets: puff,
        y: y - 72 - 16 - Math.random() * 6,
        x: puff.x + 3 + Math.random() * 4,
        scale: estado === 'acendendo' ? 1 : 1.5,
        alpha: 0,
        duration: 1800,
        ease: 'Sine.out',
        onComplete: () => puff.destroy(),
      });
    }
  }

  // ---------------- moradores ----------------

  /** Do lado de fora só ficam os moradores mais relevantes; o resto está dentro de casa. */
  /**
   * Um NPC ✦ por agente global (menos os do Dev Valley, como a bibliotecária, que mora na biblioteca). Agente de
   * projeto fica sentado na sala da casa dele (`InteriorScene`).
   */
  private syncAgents() {
    if (!this.agentArea) return;
    const shown = this.world.agents.filter((a) => !a.managed && a.projectId === null).slice(0, MAX_AGENT_NPCS);
    const byPath = new Map(shown.map((a) => [a.path, a]));
    for (const [path, a] of this.agentNpcs) {
      if (byPath.has(path)) continue;
      a.timer?.remove();
      a.npc.destroy();
      this.agentNpcs.delete(path);
    }
    for (const agent of shown) {
      const existing = this.agentNpcs.get(agent.path);
      if (existing) {
        existing.npc.agent = agent;
        continue;
      }
      const rnd = mulberry32(hash(agent.path));
      const area = this.agentArea;
      const entry: { npc: AgentNpc; timer?: Phaser.Time.TimerEvent } = {
        npc: new AgentNpc(this, agent, 'global', area.x + rnd() * area.w, area.y + rnd() * area.h),
      };
      this.agentNpcs.set(agent.path, entry);
      this.wanderAgent(entry, 800 + rnd() * 3000);
    }
  }

  /** Passeio do agente: só na horizontal, pelo pátio da Fábrica. */
  private wanderAgent(entry: { npc: AgentNpc; timer?: Phaser.Time.TimerEvent }, delay: number) {
    entry.timer = this.time.delayedCall(delay, () => {
      const { npc } = entry;
      if (!npc.sprite.active) return;
      const tx = Math.round(this.agentArea.x + Math.random() * this.agentArea.w);
      const dist = Math.abs(tx - npc.sprite.x);
      npc.walk('side', tx < npc.sprite.x);
      this.tweens.add({
        targets: npc.sprite,
        x: tx,
        duration: Math.max(1, dist) * 50,
        onUpdate: () => npc.place(),
        onComplete: () => {
          if (!npc.sprite.active) return;
          npc.stand();
          if (Math.random() < 0.7) npc.face('down');
          this.wanderAgent(entry, 2500 + Math.random() * 5000);
        },
      });
    });
  }

  private visibleSessions(): Session[] {
    // Quem trabalha num andar (worktree) fica só dentro dele, fora do mapa (decisão do usuário, 30/11/2026).
    const owners = [null, ...casasDoMapa(this.world.projects).map((p) => p.id)];
    return owners.flatMap((id) => yardResidents(this.world, id));
  }

  private syncResidents() {
    const visible = this.visibleSessions();
    const byId = new Map(visible.map((s) => [s.id, s]));
    for (const [id, r] of this.residents) {
      const s = byId.get(id);
      if (!s || this.areaFor(s) !== r.area) {
        r.timer?.remove();
        r.view.destroy();
        this.residents.delete(id);
      }
    }
    for (const s of visible) {
      const existing = this.residents.get(s.id);
      if (existing) existing.view.update(s);
      else this.spawnResident(s);
    }
  }

  private areaFor(s: Session): Rect | undefined {
    if (!this.layout) return undefined;
    if (!s.projectId) return this.plazaWalkArea;
    return this.layout.plots.find((p) => p.project.id === s.projectId)?.yard;
  }

  private spawnResident(session: Session) {
    const area = this.areaFor(session);
    if (!area) return;
    const rnd = mulberry32(hash(session.id));
    const view = new VillagerView(this, session, area.x + rnd() * area.w, area.y + rnd() * area.h);
    const r: Resident = { view, area };
    this.residents.set(session.id, r);
    this.scheduleWander(r, 500 + rnd() * 3000);
  }

  /** Anda em linha reta numa só direção, como no Stardew (nada de diagonal). */
  private walkStraight(r: Resident, axis: 'x' | 'y', target: number, done: () => void) {
    const sprite = r.view.sprite;
    const from = sprite[axis];
    const dist = Math.abs(target - from);
    if (dist < 2) return done();
    if (axis === 'x') r.view.walk('side', target < from);
    else r.view.walk(target > from ? 'down' : 'up');
    this.tweens.add({
      targets: sprite,
      [axis]: target,
      duration: dist * 45,
      onUpdate: () => r.view.place(),
      onComplete: done,
    });
  }

  private scheduleWander(r: Resident, delay: number) {
    r.timer = this.time.delayedCall(delay, () => {
      if (!r.view.sprite.active || r.ocupado) return;
      // Quem precisa de você fica parado olhando para a tela, com o "!" na cabeça.
      if (r.view.session.status === 'permission') {
        r.view.stand();
        r.view.face('down');
        return this.scheduleWander(r, 1500);
      }
      const tx = Math.round(r.area.x + Math.random() * r.area.w);
      const ty = Math.round(r.area.y + Math.random() * r.area.h);
      const xFirst = Math.random() < 0.5;
      const [a1, t1, a2, t2] = xFirst ? (['x', tx, 'y', ty] as const) : (['y', ty, 'x', tx] as const);
      this.walkStraight(r, a1, t1, () =>
        this.walkStraight(r, a2, t2, () => {
          if (!r.view.sprite.active) return;
          r.view.stand();
          // Ao parar, quase sempre se vira para a frente, como quem olha para o jogador.
          if (Math.random() < 0.7) r.view.face('down');
          // Sessões ativas ficam mais agitadas.
          this.scheduleWander(r, (r.view.session.live ? 1500 : 4000) + Math.random() * 4000);
        }),
      );
    });
  }
  /**
   * Uma visita por morador: quem citou vai até o primeiro citado que está andando pela vila. Citado que não está na vila
   * (dentro da casa, fora do limite da praça) não recebe visita aqui.
   */
  private syncConversas() {
    const quer = new Map<string, string>();
    for (const { de, para } of this.world.conversas) {
      if (!quer.has(de) && this.residents.has(de) && this.residents.has(para)) quer.set(de, para);
    }
    for (const [de, v] of this.visitas) if (quer.get(de) !== v.para) this.endVisit(de);
    for (const [de, para] of quer) if (!this.visitas.has(de)) this.startVisit(de, para);
  }

  private startVisit(de: string, para: string) {
    const r = this.residents.get(de)!;
    const host = this.residents.get(para)!;
    const visita: { para: string; balao?: Phaser.GameObjects.Image } = { para };
    this.visitas.set(de, visita);
    for (const x of [r, host]) {
      x.ocupado = true;
      x.timer?.remove();
      this.tweens.killTweensOf(x.view.sprite);
      x.view.stand();
    }
    // Chega pelo lado de onde vem e para ao lado de quem foi visitar.
    const { x: hx, y: hy } = host.view.sprite;
    const lado = r.view.sprite.x <= hx ? -1 : 1;
    this.walkStraight(r, 'y', hy, () =>
      this.walkStraight(r, 'x', hx + lado * CONVERSA_DX, () => {
        if (!r.view.sprite.active || this.visitas.get(de) !== visita) return;
        r.view.stand();
        // flipX = olhando para a esquerda: os dois se viram um para o outro.
        r.view.face('side', lado > 0);
        host.view.face('side', lado < 0);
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
    // Quem recebeu volta a passear, se não estiver em outra conversa.
    const host = this.residents.get(visita.para);
    const hostOcupado = this.visitas.has(visita.para) || [...this.visitas.values()].some((v) => v.para === visita.para);
    if (host && !hostOcupado) {
      host.ocupado = false;
      this.scheduleWander(host, 1500);
    }
    // Quem visitou volta para um ponto do quintal dele (ou da praça) e retoma o passeio.
    const r = this.residents.get(de);
    if (!r || [...this.visitas.values()].some((v) => v.para === de)) return;
    r.ocupado = false;
    r.timer?.remove();
    this.tweens.killTweensOf(r.view.sprite);
    const tx = Math.round(r.area.x + Math.random() * r.area.w);
    const ty = Math.round(r.area.y + Math.random() * r.area.h);
    this.walkStraight(r, 'x', tx, () =>
      this.walkStraight(r, 'y', ty, () => {
        if (!r.view.sprite.active || r.ocupado) return;
        r.view.stand();
        this.scheduleWander(r, 2000 + Math.random() * 3000);
      }),
    );
  }
}
