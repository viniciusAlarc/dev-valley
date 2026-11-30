import Phaser from 'phaser';
import { add, disc, makeCanvas, mulberry32, outline, rect } from './textures';

/** Móveis e acabamentos do interior das casas — mesma técnica de pixel art gerada em código. */

function floor(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 16);
  const rnd = mulberry32(11);
  rect(ctx, 0, 0, 16, 16, '#c8935a');
  for (let y = 0; y < 16; y += 4) {
    rect(ctx, 0, y + 3, 16, 1, '#9f6c38');
    const seam = y % 8 === 0 ? 5 : 12;
    rect(ctx, seam, y, 1, 3, '#a8743f');
    rect(ctx, 0, y, 16, 1, '#d6a46a');
  }
  for (let i = 0; i < 6; i++) rect(ctx, Math.floor(rnd() * 16), Math.floor(rnd() * 16), 2, 1, '#b8834c');
  add(scene, 'floor', c);
}

function wall(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 40);
  // papel de parede listrado
  rect(ctx, 0, 0, 16, 26, '#e9d6a9');
  for (let x = 1; x < 16; x += 4) rect(ctx, x, 0, 2, 26, '#dfc690');
  for (let y = 4; y < 26; y += 8) rect(ctx, 3, y, 1, 1, '#c9a76a'), rect(ctx, 11, y + 4, 1, 1, '#c9a76a');
  // moldura e lambri
  rect(ctx, 0, 26, 16, 2, '#b9854a');
  rect(ctx, 0, 28, 16, 10, '#8f5f30');
  rect(ctx, 2, 30, 5, 6, '#9d6b3a');
  rect(ctx, 9, 30, 5, 6, '#9d6b3a');
  rect(ctx, 0, 38, 16, 2, '#5e3a1c');
  add(scene, 'wall', c);
}

function wallWindow(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(30, 24);
  rect(ctx, 3, 2, 24, 18, '#6b4220');
  rect(ctx, 5, 4, 20, 14, '#9fd6ec');
  rect(ctx, 5, 4, 8, 5, '#d3eef7');
  rect(ctx, 14, 4, 2, 14, '#6b4220');
  rect(ctx, 5, 10, 20, 2, '#6b4220');
  // cortinas
  rect(ctx, 0, 0, 30, 3, '#8c2c20');
  rect(ctx, 0, 3, 5, 19, '#c0392b');
  rect(ctx, 25, 3, 5, 19, '#c0392b');
  rect(ctx, 1, 3, 1, 19, '#e05a4a');
  rect(ctx, 26, 3, 1, 19, '#e05a4a');
  outline(ctx, 30, 24);
  add(scene, 'wallWindow', c);
}

function desk(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(34, 22);
  rect(ctx, 1, 4, 32, 5, '#b9854a');
  rect(ctx, 1, 4, 32, 1, '#d6a46a');
  rect(ctx, 1, 9, 32, 11, '#8f5f30');
  rect(ctx, 3, 11, 12, 7, '#9d6b3a');
  rect(ctx, 8, 14, 3, 1, '#e8c252');
  rect(ctx, 19, 11, 12, 7, '#9d6b3a');
  rect(ctx, 24, 14, 3, 1, '#e8c252');
  rect(ctx, 1, 20, 3, 2, '#5e3a1c');
  rect(ctx, 30, 20, 3, 2, '#5e3a1c');
  // teclado e caneca
  rect(ctx, 11, 5, 12, 3, '#d8d2c4');
  rect(ctx, 12, 6, 10, 1, '#a9a294');
  rect(ctx, 27, 2, 4, 5, '#e8e2d2');
  rect(ctx, 31, 3, 1, 2, '#e8e2d2');
  rect(ctx, 28, 2, 2, 1, '#6b3f1f');
  outline(ctx, 34, 22);
  add(scene, 'desk', c);
}

function monitor(scene: Phaser.Scene, key: string, screen: 'off' | 'on' | 'alert') {
  const { c, ctx } = makeCanvas(18, 16);
  rect(ctx, 1, 0, 16, 12, '#3a3f47');
  rect(ctx, 2, 1, 14, 10, screen === 'off' ? '#1f2a33' : screen === 'alert' ? '#3a2a10' : '#14302a');
  if (screen === 'on') {
    const rnd = mulberry32(5);
    for (let y = 2; y < 10; y += 2) rect(ctx, 3 + Math.floor(rnd() * 2), y, 4 + Math.floor(rnd() * 8), 1, rnd() > 0.4 ? '#5fd3a0' : '#e8c252');
  }
  if (screen === 'alert') {
    rect(ctx, 8, 3, 2, 4, '#f7d046');
    rect(ctx, 8, 8, 2, 1, '#f7d046');
  }
  if (screen === 'off') rect(ctx, 3, 2, 3, 1, '#2f3d48');
  rect(ctx, 7, 12, 4, 2, '#2c3036');
  rect(ctx, 5, 14, 8, 2, '#3a3f47');
  outline(ctx, 18, 16);
  add(scene, key, c);
}

function chair(scene: Phaser.Scene) {
  // vista por trás: o encosto cobre as pernas de quem está sentado
  const { c, ctx } = makeCanvas(14, 12);
  rect(ctx, 1, 0, 12, 8, '#8f5f30');
  rect(ctx, 2, 1, 10, 6, '#a8743c');
  rect(ctx, 3, 2, 8, 1, '#c9955a');
  rect(ctx, 2, 8, 2, 4, '#5e3a1c');
  rect(ctx, 10, 8, 2, 4, '#5e3a1c');
  outline(ctx, 14, 12);
  add(scene, 'chair', c);
}

/** Escrivaninha do dono da casa: papéis, luminária e tinteiro. Abre o painel do projeto. */
function study(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(40, 30);
  rect(ctx, 1, 12, 38, 5, '#7a4b20');
  rect(ctx, 1, 12, 38, 1, '#a8743c');
  rect(ctx, 1, 17, 38, 11, '#5e3a1c');
  rect(ctx, 4, 19, 14, 7, '#6b4423');
  rect(ctx, 22, 19, 14, 7, '#6b4423');
  rect(ctx, 10, 22, 3, 1, '#e8c252');
  rect(ctx, 28, 22, 3, 1, '#e8c252');
  // papéis e pergaminho
  rect(ctx, 5, 9, 10, 5, '#f4ead2');
  rect(ctx, 6, 10, 7, 1, '#b9a985');
  rect(ctx, 6, 12, 5, 1, '#b9a985');
  rect(ctx, 16, 10, 8, 4, '#fbf3df');
  rect(ctx, 17, 11, 6, 1, '#c9b991');
  // tinteiro com pena
  rect(ctx, 26, 10, 3, 3, '#2b2b45');
  rect(ctx, 28, 4, 1, 7, '#f2f2f2');
  rect(ctx, 29, 3, 1, 3, '#f2f2f2');
  // luminária
  rect(ctx, 33, 4, 1, 9, '#c9a227');
  rect(ctx, 30, 1, 7, 4, '#2f8f5a');
  rect(ctx, 31, 5, 5, 1, '#fff1a8');
  outline(ctx, 40, 30);
  add(scene, 'study', c);
}

function sofa(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(56, 26);
  const base = '#3f7a5a';
  const dark = '#2c5a41';
  const light = '#5a9a76';
  rect(ctx, 4, 0, 48, 12, base);
  rect(ctx, 4, 0, 48, 2, light);
  for (const x of [19, 35]) rect(ctx, x, 2, 1, 10, dark);
  rect(ctx, 0, 6, 7, 16, dark);
  rect(ctx, 49, 6, 7, 16, dark);
  rect(ctx, 1, 6, 5, 2, base);
  rect(ctx, 50, 6, 5, 2, base);
  rect(ctx, 6, 12, 44, 8, light);
  rect(ctx, 6, 18, 44, 4, base);
  for (const x of [20, 36]) rect(ctx, x, 12, 1, 8, base);
  rect(ctx, 2, 22, 3, 3, '#5e3a1c');
  rect(ctx, 51, 22, 3, 3, '#5e3a1c');
  outline(ctx, 56, 26);
  add(scene, 'sofa', c);
}

/** Frente do sofá (assento e braços), desenhada por cima de quem está sentado. */
function sofaFront(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(56, 26);
  rect(ctx, 0, 6, 7, 16, '#2c5a41');
  rect(ctx, 49, 6, 7, 16, '#2c5a41');
  rect(ctx, 1, 6, 5, 2, '#3f7a5a');
  rect(ctx, 50, 6, 5, 2, '#3f7a5a');
  rect(ctx, 6, 18, 44, 4, '#3f7a5a');
  rect(ctx, 6, 18, 44, 1, '#5a9a76');
  rect(ctx, 2, 22, 3, 3, '#5e3a1c');
  rect(ctx, 51, 22, 3, 3, '#5e3a1c');
  outline(ctx, 56, 26);
  add(scene, 'sofaFront', c);
}

/** Lugares dos livros na estante (coordenadas da textura), de cima para baixo e da esquerda para a direita. */
export const SHELF_BOOKS = (() => {
  const colors = ['#c0392b', '#2e86c1', '#27ae60', '#d4ac0d', '#8e44ad', '#e67e22', '#ecf0f1'];
  const rnd = mulberry32(3);
  const slots: { x: number; bottom: number; w: number; h: number; color: string }[] = [];
  for (const y of [3, 16, 29]) {
    let x = 4;
    while (x < 29) {
      const w = 2 + Math.floor(rnd() * 2);
      const h = 7 + Math.floor(rnd() * 4);
      if (x + w <= 31) slots.push({ x, bottom: y + 11, w, h, color: colors[Math.floor(rnd() * colors.length)] });
      x += w + (rnd() < 0.2 ? 2 : 0);
    }
  }
  return slots;
})();

/** Estante (`docs-dev/context/`): só a moldura e as prateleiras; os livros são sprites, um por documento. */
function bookshelf(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(34, 44);
  rect(ctx, 1, 1, 32, 42, '#6b4220');
  rect(ctx, 3, 3, 28, 38, '#4a2c14');
  for (const y of [3, 16, 29]) rect(ctx, 3, y + 11, 28, 2, '#8f5f30');
  outline(ctx, 34, 44);
  add(scene, 'bookshelf', c);
  SHELF_BOOKS.forEach(({ w, h, color }, i) => {
    const b = makeCanvas(w, h);
    rect(b.ctx, 0, 0, w, h, color);
    rect(b.ctx, 0, 2, w, 1, '#00000033');
    add(scene, `shelfBook${i}`, b.c);
  });
}

function plant(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(18, 26);
  disc(ctx, 9, 8, 7, '#2f6e30');
  disc(ctx, 5, 11, 4, '#3f8a3a');
  disc(ctx, 13, 11, 4, '#3f8a3a');
  disc(ctx, 8, 6, 3, '#58a84a');
  rect(ctx, 4, 16, 10, 9, '#b8573a');
  rect(ctx, 3, 15, 12, 2, '#d06a48');
  rect(ctx, 11, 17, 2, 8, '#94452d');
  outline(ctx, 18, 26);
  add(scene, 'plant', c);
}

/** Mesinha do agente do projeto, vista de frente: o tampo cobre as pernas de quem senta atrás; dossiê e caneca em cima. */
function agentTable(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(26, 16);
  rect(ctx, 0, 4, 26, 4, '#8f5f30');
  rect(ctx, 0, 4, 26, 1, '#c9955a');
  rect(ctx, 1, 8, 24, 3, '#6e4522');
  rect(ctx, 2, 11, 3, 5, '#5e3a1c');
  rect(ctx, 21, 11, 3, 5, '#5e3a1c');
  // dossiê fechado com a etiqueta e a caneca
  rect(ctx, 4, 2, 10, 3, '#2a2d34');
  rect(ctx, 4, 2, 10, 1, '#3d414b');
  rect(ctx, 7, 3, 4, 1, '#e8c252');
  rect(ctx, 18, 0, 4, 5, '#e8e2d2');
  rect(ctx, 22, 1, 1, 2, '#e8e2d2');
  rect(ctx, 19, 0, 2, 1, '#6b3f1f');
  outline(ctx, 26, 16);
  add(scene, 'agentTable', c);
}

/**
 * Quadrinho da sprint num cavalete, ao lado da mesinha do agente de sprint: abre o artifact "Sprints" (roteiro, estudo
 * e guia). Faixa verde no topo e três linhas, a de baixo marcada.
 */
function sprintBoard(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(14, 20);
  // pernas do cavalete
  rect(ctx, 3, 12, 2, 8, '#6e4522');
  rect(ctx, 9, 12, 2, 8, '#6e4522');
  rect(ctx, 6, 13, 2, 6, '#5e3a1c');
  // moldura, papel e faixa
  rect(ctx, 1, 1, 12, 12, '#8f5f30');
  rect(ctx, 2, 2, 10, 10, '#f3eedf');
  rect(ctx, 2, 2, 10, 3, '#2e7d32');
  rect(ctx, 3, 6, 5, 1, '#8a8478');
  rect(ctx, 3, 8, 6, 1, '#8a8478');
  rect(ctx, 3, 10, 4, 1, '#8a8478');
  rect(ctx, 9, 9, 1, 1, '#2e7d32');
  rect(ctx, 10, 10, 1, 1, '#2e7d32');
  rect(ctx, 11, 8, 1, 2, '#2e7d32');
  outline(ctx, 14, 20);
  add(scene, 'sprintBoard', c);
}

function rug(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(72, 40);
  rect(ctx, 2, 0, 68, 40, '#8c3a3a');
  rect(ctx, 0, 2, 72, 36, '#8c3a3a');
  rect(ctx, 5, 4, 62, 32, '#b85450');
  rect(ctx, 9, 8, 54, 24, '#d8a35a');
  rect(ctx, 12, 11, 48, 18, '#b85450');
  for (let x = 16; x < 58; x += 8) rect(ctx, x, 19, 4, 2, '#e9c88f');
  add(scene, 'rug', c);
}

function doormat(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(32, 12);
  rect(ctx, 0, 0, 32, 12, '#6b4a2a');
  rect(ctx, 2, 2, 28, 8, '#9a7448');
  for (let x = 4; x < 28; x += 3) rect(ctx, x, 3, 1, 6, '#7d5b36');
  outline(ctx, 32, 12);
  add(scene, 'doormat', c);
}

/** Cor do bilhete por prioridade (P1..P6) — as mesmas do painel de pendências (`.pend-prio` no style.css). */
export const NOTE_COLORS = ['#d6402f', '#e8892b', '#e8c252', '#f2e6c4', '#8fb3d9', '#c4b5d9'];

/** Quadro de cortiça da parede: os bilhetes (pendências) são pregados por cima, um sprite cada. */
function corkBoard(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(46, 30);
  rect(ctx, 0, 0, 46, 30, '#7a4b20');
  rect(ctx, 0, 0, 46, 1, '#a8743c');
  rect(ctx, 2, 2, 42, 26, '#c79a5e');
  const rnd = mulberry32(17);
  for (let i = 0; i < 24; i++) rect(ctx, 2 + Math.floor(rnd() * 42), 2 + Math.floor(rnd() * 26), 1, 1, rnd() > 0.5 ? '#b5864a' : '#d6ab70');
  outline(ctx, 46, 30);
  add(scene, 'corkBoard', c);
}

function note(scene: Phaser.Scene, priority: number) {
  const { c, ctx } = makeCanvas(7, 8);
  rect(ctx, 0, 1, 7, 7, NOTE_COLORS[priority - 1]);
  rect(ctx, 1, 4, 5, 1, '#00000033');
  rect(ctx, 1, 6, 3, 1, '#00000033');
  rect(ctx, 3, 0, 1, 2, '#3a3f47');
  add(scene, `note${priority}`, c);
}

/** Quadro negro da parede (plano de ação da fase em andamento): `written` = com giz, `false` = limpo, sem plano. */
function chalkboard(scene: Phaser.Scene, key: string, written: boolean) {
  const { c, ctx } = makeCanvas(40, 28);
  rect(ctx, 0, 0, 40, 25, '#7a4b20');
  rect(ctx, 0, 0, 40, 1, '#a8743c');
  rect(ctx, 2, 2, 36, 21, '#2f4a3a');
  rect(ctx, 2, 2, 36, 1, '#3c5a48');
  // bandeja do giz
  rect(ctx, 1, 25, 38, 2, '#5e3a1c');
  rect(ctx, 6, 24, 4, 1, '#f4f1e6');
  if (written) {
    // título, três itens com marcação e um "visto"
    rect(ctx, 5, 5, 16, 1, '#e6ece4');
    for (const [y, w] of [[10, 22], [14, 18], [18, 24]] as const) {
      rect(ctx, 5, y, 2, 2, '#e6ece4');
      rect(ctx, 9, y + 1, w, 1, '#c9d3c8');
    }
    rect(ctx, 31, 5, 1, 1, '#e8c252');
    rect(ctx, 32, 6, 1, 1, '#e8c252');
    rect(ctx, 33, 5, 1, 1, '#e8c252');
    rect(ctx, 34, 4, 1, 1, '#e8c252');
  } else {
    // restos de giz apagado
    rect(ctx, 8, 9, 10, 1, '#3e5a49');
    rect(ctx, 20, 15, 12, 1, '#3e5a49');
  }
  outline(ctx, 40, 28);
  add(scene, key, c);
}

/**
 * Lareira da sala (PD-7), uma textura por estado: `apagada` (só lenha), `acendendo` (fogo pequeno), `acesa` (dois
 * quadros, para o fogo tremer) e `erro` (brasa apagando e fumaça escura).
 */
function fireplace(scene: Phaser.Scene, key: string, fogo: 'apagada' | 'acendendo' | 'acesa' | 'acesa2' | 'erro') {
  const { c, ctx } = makeCanvas(32, 30);
  // pedra
  rect(ctx, 0, 4, 32, 26, '#8d8a84');
  for (const [x, y] of [[2, 6], [12, 6], [22, 6], [6, 12], [24, 14], [2, 20], [26, 22]]) rect(ctx, x, y, 6, 3, '#a19e97');
  // console de madeira
  rect(ctx, 0, 1, 32, 4, '#7a4b20');
  rect(ctx, 0, 1, 32, 1, '#a8743c');
  // boca
  rect(ctx, 7, 11, 18, 19, '#2a1d14');
  rect(ctx, 7, 11, 18, 2, '#1a120b');
  // lenha
  rect(ctx, 9, 26, 14, 2, '#6b4220');
  rect(ctx, 11, 24, 10, 2, '#8f5f30');
  if (fogo === 'acendendo') {
    rect(ctx, 14, 21, 4, 3, '#e8892b');
    rect(ctx, 15, 20, 2, 2, '#f5d142');
  } else if (fogo === 'acesa' || fogo === 'acesa2') {
    const alt = fogo === 'acesa2';
    rect(ctx, 10, 18, 12, 6, '#d6402f');
    rect(ctx, alt ? 11 : 12, alt ? 14 : 15, 4, 5, '#e8892b');
    rect(ctx, alt ? 17 : 16, alt ? 15 : 14, 4, 5, '#e8892b');
    rect(ctx, 13, 18, 6, 5, '#f5d142');
    rect(ctx, alt ? 15 : 14, alt ? 16 : 17, 2, 2, '#fff3b0');
  } else if (fogo === 'erro') {
    for (const [x, y] of [[12, 23], [16, 24], [19, 23]]) rect(ctx, x, y, 2, 1, '#c0392b');
    rect(ctx, 13, 15, 3, 3, '#4a4a4a');
    rect(ctx, 16, 12, 3, 3, '#3a3a3a');
  }
  outline(ctx, 32, 30);
  add(scene, key, c);
}

/** Atril com o diário aberto (o `PROGRESS.md` do projeto). */
function lectern(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(18, 24);
  // pé e base
  rect(ctx, 8, 10, 3, 12, '#6b4220');
  rect(ctx, 3, 21, 13, 2, '#5e3a1c');
  // tampo inclinado
  rect(ctx, 1, 6, 16, 5, '#8f5f30');
  rect(ctx, 1, 6, 16, 1, '#b9854a');
  // livro aberto, com fita marcadora
  rect(ctx, 2, 2, 7, 6, '#f4ead2');
  rect(ctx, 10, 2, 7, 6, '#fbf3df');
  rect(ctx, 9, 2, 1, 6, '#b9a985');
  for (const y of [3, 5]) rect(ctx, 3, y, 5, 1, '#b9a985'), rect(ctx, 11, y, 5, 1, '#c9b991');
  rect(ctx, 13, 8, 1, 3, '#c0392b');
  outline(ctx, 18, 24);
  add(scene, 'lectern', c);
}

/** Caixa de sementes (planos em `docs-dev/a-codar/`): só a frente, para os pacotes aparecerem saindo por trás dela. */
function seedBox(scene: Phaser.Scene) {
  const W = 24;
  const H = 16;
  const { c, ctx } = makeCanvas(W, H);
  // frente de ripas
  rect(ctx, 0, 6, W, 10, '#a0703a');
  rect(ctx, 0, 6, W, 1, '#c79a5e');
  rect(ctx, 0, 10, W, 1, '#7a4b20');
  for (const x of [0, W - 2]) rect(ctx, x, 6, 2, 10, '#7a4b20');
  // etiqueta
  rect(ctx, 8, 11, 8, 3, '#f2e6c4');
  rect(ctx, 9, 12, 6, 1, '#958c7c');
  outline(ctx, W, H);
  add(scene, 'seedBox', c);
}

/** Pacotinho de semente: um plano decidido e não codado. */
function seedPacket(scene: Phaser.Scene, key: string, color: string) {
  const { c, ctx } = makeCanvas(5, 8);
  rect(ctx, 0, 0, 5, 8, '#f2e6c4');
  rect(ctx, 0, 2, 5, 3, color);
  rect(ctx, 1, 0, 3, 1, '#d6cebd');
  outline(ctx, 5, 8);
  add(scene, key, c);
}

/**
 * Lixeira de vime do canto da sala: o `RETRABALHO.md` (G17). Boca aberta e escura em cima, onde as bolinhas de papel
 * (uma por retrabalho) aparecem; a frente é desenhada separada para cobrir a metade de baixo delas.
 */
function trashCan(scene: Phaser.Scene) {
  const W = 16;
  const H = 18;
  const { c, ctx } = makeCanvas(W, H);
  rect(ctx, 0, 0, W, 4, '#6b4a2a');
  rect(ctx, 1, 1, W - 2, 2, '#2b1a0e');
  outline(ctx, W, H);
  add(scene, 'trashCanBack', c);
  const f = makeCanvas(W, H);
  // corpo afinando para baixo, com as tiras do vime alternadas
  for (let y = 3; y < H - 1; y++) {
    const inset = Math.floor((y - 3) / 6);
    rect(f.ctx, inset, y, W - inset * 2, 1, y % 3 === 0 ? '#8f6a3c' : '#b08850');
    for (let x = inset + (y % 2 ? 1 : 3); x < W - inset - 1; x += 4) rect(f.ctx, x, y, 1, 1, '#7a5630');
  }
  rect(f.ctx, 0, 3, W, 2, '#c99f62');
  rect(f.ctx, 2, H - 1, W - 4, 1, '#6b4a2a');
  outline(f.ctx, W, H);
  add(scene, 'trashCan', f.c);
}

/** Bolinha de papel amassado: um retrabalho. Dentro da lixeira, ou no chão quando ela transborda. */
function paperBall(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(6, 6);
  disc(ctx, 3, 3, 2, '#ece4d0');
  rect(ctx, 2, 2, 1, 1, '#c9bfa8');
  rect(ctx, 3, 4, 2, 1, '#c9bfa8');
  rect(ctx, 4, 2, 1, 1, '#ffffff');
  outline(ctx, 6, 6);
  add(scene, 'paperBall', c);
}

export const SEED_COLORS = ['#3f8a3a', '#e05a6a', '#f5d142', '#7aa8f0', '#e67e22', '#8e44ad'];

export function generateInteriorTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('floor')) return;
  floor(scene);
  wall(scene);
  wallWindow(scene);
  desk(scene);
  monitor(scene, 'monitorOff', 'off');
  monitor(scene, 'monitorOn', 'on');
  monitor(scene, 'monitorAlert', 'alert');
  chair(scene);
  study(scene);
  sofa(scene);
  sofaFront(scene);
  bookshelf(scene);
  plant(scene);
  agentTable(scene);
  sprintBoard(scene);
  rug(scene);
  doormat(scene);
  corkBoard(scene);
  lectern(scene);
  chalkboard(scene, 'chalkboard', false);
  for (const f of ['apagada', 'acendendo', 'acesa', 'acesa2', 'erro'] as const) fireplace(scene, `fireplace-${f}`, f);
  chalkboard(scene, 'chalkboardWritten', true);
  for (let p = 1; p <= NOTE_COLORS.length; p++) note(scene, p);
  seedBox(scene);
  SEED_COLORS.forEach((color, i) => seedPacket(scene, `seedPacket${i}`, color));
  trashCan(scene);
  paperBall(scene);
  stairs(scene);
}

// ---------------- biblioteca ----------------

const BOOK_COLORS = ['#c0392b', '#2e86c1', '#27ae60', '#d4ac0d', '#8e44ad', '#e67e22', '#ecf0f1', '#16a085', '#7d5b36'];

/** Estante alta com moldura na cor da seção; `fill` (0..1) decide quantos livros aparecem. */
export function libraryShelf(scene: Phaser.Scene, key: string, trim: string, fill: number, seed: number) {
  if (scene.textures.exists(key)) return key;
  const { c, ctx } = makeCanvas(38, 56);
  rect(ctx, 1, 2, 36, 53, '#5e3a1c');
  rect(ctx, 3, 4, 32, 49, '#3a2412');
  rect(ctx, 0, 0, 38, 4, trim);
  rect(ctx, 0, 3, 38, 1, '#2b1a0e');
  const rnd = mulberry32(seed);
  const shelves = [4, 16, 28, 40];
  const capacity = shelves.length * 10;
  let books = Math.round(fill * capacity);
  for (const y of shelves) {
    let x = 4;
    while (x < 33 && books > 0) {
      const w = 2 + Math.floor(rnd() * 2);
      const h = 7 + Math.floor(rnd() * 4);
      if (x + w > 34) break;
      // de vez em quando um livro tombado
      if (rnd() < 0.08 && x + 7 < 34) {
        rect(ctx, x, y + 9, 7, 2, BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)]);
        x += 8;
      } else {
        rect(ctx, x, y + 11 - h, w, h, BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)]);
        rect(ctx, x, y + 11 - h + 2, w, 1, 'rgba(255,255,255,0.25)');
        x += w;
      }
      books--;
    }
    rect(ctx, 3, y + 11, 32, 2, '#7a4b20');
  }
  rect(ctx, 1, 53, 36, 3, trim);
  outline(ctx, 38, 56);
  add(scene, key, c);
  return key;
}

function libFloor(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 16);
  rect(ctx, 0, 0, 16, 16, '#a8744a');
  rect(ctx, 0, 0, 8, 8, '#9a6a42');
  rect(ctx, 8, 8, 8, 8, '#9a6a42');
  rect(ctx, 0, 7, 16, 1, '#7d5434');
  rect(ctx, 7, 0, 1, 16, '#7d5434');
  rect(ctx, 1, 1, 3, 1, '#b8845a');
  rect(ctx, 9, 9, 3, 1, '#b07c50');
  add(scene, 'libFloor', c);
}

function libWall(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 40);
  rect(ctx, 0, 0, 16, 26, '#3f5e4a');
  for (let x = 0; x < 16; x += 8) rect(ctx, x + 3, 0, 2, 26, '#476a54');
  for (let y = 5; y < 26; y += 10) rect(ctx, 7, y, 2, 2, '#c9a227');
  rect(ctx, 0, 26, 16, 2, '#c9a227');
  rect(ctx, 0, 28, 16, 10, '#5e3a1c');
  rect(ctx, 2, 30, 12, 6, '#6b4423');
  rect(ctx, 0, 38, 16, 2, '#3a2412');
  add(scene, 'libWall', c);
}

function counter(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(72, 28);
  rect(ctx, 0, 6, 72, 6, '#8f5f30');
  rect(ctx, 0, 6, 72, 1, '#c9955a');
  rect(ctx, 2, 12, 68, 15, '#6b4423');
  for (let x = 6; x < 68; x += 16) rect(ctx, x, 14, 12, 11, '#7a4f2a');
  // pilha de livros, sineta e carimbo
  rect(ctx, 6, 1, 12, 2, '#2e86c1');
  rect(ctx, 7, 3, 11, 2, '#c0392b');
  rect(ctx, 5, 5, 13, 2, '#27ae60');
  disc(ctx, 56, 4, 3, '#e8c252');
  rect(ctx, 55, 0, 2, 2, '#e8c252');
  rect(ctx, 40, 3, 4, 4, '#5e3a1c');
  rect(ctx, 39, 2, 6, 2, '#c0392b');
  outline(ctx, 72, 28);
  add(scene, 'counter', c);
}

function catalog(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(32, 36);
  rect(ctx, 1, 2, 30, 32, '#7a4b20');
  rect(ctx, 0, 0, 32, 3, '#a8743c');
  for (let y = 5; y < 32; y += 7)
    for (let x = 3; x < 29; x += 9) {
      rect(ctx, x, y, 8, 6, '#a8743c');
      rect(ctx, x + 3, y + 3, 2, 1, '#e8c252');
      rect(ctx, x + 2, y + 1, 4, 1, '#f4ead2');
    }
  outline(ctx, 32, 36);
  add(scene, 'catalog', c);
}

function readingTable(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(50, 26);
  rect(ctx, 0, 8, 50, 6, '#8f5f30');
  rect(ctx, 0, 8, 50, 1, '#c9955a');
  rect(ctx, 3, 14, 4, 11, '#5e3a1c');
  rect(ctx, 43, 14, 4, 11, '#5e3a1c');
  // livro aberto
  rect(ctx, 12, 5, 9, 5, '#fbf3df');
  rect(ctx, 21, 5, 9, 5, '#f4ead2');
  rect(ctx, 20, 5, 2, 5, '#c9b991');
  rect(ctx, 13, 6, 6, 1, '#b9a985');
  rect(ctx, 23, 7, 5, 1, '#b9a985');
  // vela
  rect(ctx, 38, 2, 3, 7, '#f4efe3');
  rect(ctx, 39, 0, 1, 2, '#f7a400');
  outline(ctx, 50, 26);
  add(scene, 'readingTable', c);
}

function globe(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(18, 28);
  disc(ctx, 9, 8, 7, '#3a6ea8');
  rect(ctx, 5, 4, 4, 3, '#4f9a32');
  rect(ctx, 10, 9, 4, 4, '#4f9a32');
  rect(ctx, 6, 11, 2, 2, '#4f9a32');
  rect(ctx, 8, 16, 2, 8, '#6b4423');
  rect(ctx, 4, 24, 10, 3, '#5e3a1c');
  outline(ctx, 18, 28);
  add(scene, 'globe', c);
}

export function generateLibraryTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('libFloor')) return;
  libFloor(scene);
  libWall(scene);
  counter(scene);
  catalog(scene);
  readingTable(scene);
  globe(scene);
}

// ---------------- fábrica ----------------
// Mesma paleta da fachada (textures.ts, `factory`): tijolo #a24e37 com rejunte #83402c, aço #3f464c/#4c545c/#66717b.

/** Parede de tijolo aparente, com viga de aço no rodapé (a faixa cinza da fachada). */
function factoryWall(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 40);
  rect(ctx, 0, 0, 16, 34, '#a24e37');
  for (let y = 0; y < 34; y += 5) {
    rect(ctx, 0, y + 4, 16, 1, '#83402c');
    // juntas verticais desencontradas linha a linha
    for (const x of (y / 5) % 2 ? [3, 11] : [7, 15]) rect(ctx, x, y, 1, 4, '#83402c');
    rect(ctx, (y / 5) % 2 ? 5 : 1, y + 1, 2, 1, '#b45e45');
  }
  rect(ctx, 0, 34, 16, 2, '#66717b');
  rect(ctx, 0, 36, 16, 4, '#3f464c');
  for (const x of [3, 11]) rect(ctx, x, 37, 1, 1, '#66717b');
  add(scene, 'factoryWall', c);
}

/** Piso de chapa de aço com rebites, nos tons do portão. */
function factoryFloor(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 16);
  rect(ctx, 0, 0, 16, 16, '#66717b');
  rect(ctx, 0, 0, 16, 1, '#7d8790');
  rect(ctx, 0, 15, 16, 1, '#4c545c');
  rect(ctx, 15, 0, 1, 16, '#4c545c');
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) rect(ctx, x, y, 1, 1, '#9aa3ab');
  // desenho antiderrapante
  for (let y = 4; y < 12; y += 4) for (let x = 4; x < 12; x += 4) rect(ctx, x, y, 2, 1, '#5b656e');
  add(scene, 'factoryFloor', c);
}

/** Bancada dos agentes: tampo, pés, uma planta (projeto do agente) e uma engrenagem. */
function workbench(scene: Phaser.Scene) {
  const W = 56;
  const H = 30;
  const { c, ctx } = makeCanvas(W, H);
  // pés e travessa de aço, como a fachada
  for (const x of [3, W - 7]) rect(ctx, x, 14, 4, 16, '#4c545c');
  rect(ctx, 5, 24, W - 10, 2, '#3f464c');
  rect(ctx, 0, 10, W, 5, '#a0703a');
  rect(ctx, 0, 10, W, 1, '#c79a5e');
  rect(ctx, 0, 14, W, 1, '#7a4b20');
  // planta azul enrolada e a engrenagem em cima do tampo
  rect(ctx, 6, 4, 22, 7, '#3a6ea8');
  rect(ctx, 6, 4, 22, 1, '#7fb0e0');
  for (const y of [6, 8]) rect(ctx, 9, y, 14, 1, '#c6e8f2');
  disc(ctx, 41, 6, 4, '#7d7f84');
  disc(ctx, 41, 6, 1, '#3f464c');
  for (const [dx, dy] of [[0, -5], [0, 5], [-5, 0], [5, 0]]) rect(ctx, 40 + dx, 5 + dy, 2, 2, '#7d7f84');
  outline(ctx, W, H);
  add(scene, 'workbench', c);
}

/** Parede de ferramentas das skills: painel furado com martelo, chave inglesa, chave de fenda e serrote. */
function pegboard(scene: Phaser.Scene) {
  const W = 56;
  const H = 30;
  const { c, ctx } = makeCanvas(W, H);
  // moldura de aço
  rect(ctx, 0, 0, W, H, '#4c545c');
  rect(ctx, 0, 0, W, 1, '#66717b');
  rect(ctx, 2, 2, W - 4, H - 4, '#c9a87a');
  for (let y = 5; y < H - 3; y += 4) for (let x = 5; x < W - 3; x += 4) rect(ctx, x, y, 1, 1, '#9a7d55');
  // martelo
  rect(ctx, 8, 6, 2, 16, '#8d5f30');
  rect(ctx, 5, 5, 8, 4, '#5a636b');
  // chave inglesa
  rect(ctx, 19, 8, 2, 14, '#9aa3ab');
  rect(ctx, 17, 5, 6, 4, '#9aa3ab');
  rect(ctx, 19, 5, 2, 2, '#c9a87a');
  // chave de fenda
  rect(ctx, 29, 5, 3, 7, '#d64545');
  rect(ctx, 30, 12, 1, 10, '#9aa3ab');
  // serrote
  rect(ctx, 37, 6, 5, 5, '#8d5f30');
  rect(ctx, 38, 11, 12, 6, '#9aa3ab');
  for (let x = 38; x < 50; x += 2) rect(ctx, x, 17, 1, 1, '#9aa3ab');
  outline(ctx, W, H);
  add(scene, 'pegboard', c);
}

/**
 * Quadro de força (plugins, 02/11/2026): caixa de aço com cinco fendas. As alavancas são desenhadas pela cena, uma
 * por plugin, para cima (ligado) ou para baixo (desligado). Fendas em x = 5, 10, 15, 20, 25; de y = 9 a 21.
 */
export const SWITCHBOARD = { w: 32, h: 30, slots: [5, 10, 15, 20, 25], top: 9, bottom: 21 };

function switchboard(scene: Phaser.Scene) {
  const { w: W, h: H, slots, top, bottom } = SWITCHBOARD;
  const { c, ctx } = makeCanvas(W, H);
  rect(ctx, 0, 0, W, H, '#4c545c');
  rect(ctx, 0, 0, W, 1, '#66717b');
  rect(ctx, 2, 2, W - 4, H - 4, '#7c868f');
  rect(ctx, 2, 2, W - 4, 1, '#98a2ab');
  // raio na plaquinha do alto
  rect(ctx, 11, 3, 10, 4, '#e8d9a8');
  rect(ctx, 16, 3, 2, 2, '#e0a800');
  rect(ctx, 15, 5, 2, 1, '#e0a800');
  rect(ctx, 14, 6, 2, 1, '#e0a800');
  for (const x of slots) rect(ctx, x, top, 2, bottom - top, '#2b3035');
  // parafusos
  for (const [x, y] of [[3, 3], [W - 4, 3], [3, H - 4], [W - 4, H - 4]]) rect(ctx, x, y, 1, 1, '#c9d1d8');
  // cabo descendo para o chão
  rect(ctx, W / 2 - 1, H - 2, 2, 2, '#2b3035');
  outline(ctx, W, H);
  add(scene, 'switchboard', c);
}

export function generateFactoryTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('switchboard')) return;
  factoryWall(scene);
  factoryFloor(scene);
  workbench(scene);
  pegboard(scene);
  switchboard(scene);
}

// ---------------- porão (MA-1) ----------------
// Pedra e madeira escura: o porão é onde o maestro coordena as sessões em paralelo, separado da casa.

/** Alçapão no chão da casa: tábuas com dobradiças e argola de ferro. Fica rente ao piso (quem passeia pisa nele). */
function trapdoor(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(26, 16);
  rect(ctx, 0, 0, 26, 16, '#5e3a1c');
  rect(ctx, 2, 2, 22, 12, '#8f5f30');
  for (const x of [7, 13, 19]) rect(ctx, x, 2, 1, 12, '#6b4220');
  rect(ctx, 2, 2, 22, 1, '#b9854a');
  // dobradiças e argola
  rect(ctx, 4, 4, 4, 2, '#3f464c');
  rect(ctx, 4, 10, 4, 2, '#3f464c');
  disc(ctx, 18, 8, 2, '#3f464c');
  rect(ctx, 18, 8, 1, 1, '#8f5f30');
  rect(ctx, 17, 6, 1, 1, '#66717b');
  outline(ctx, 26, 16);
  add(scene, 'trapdoor', c);
}

/** Alçapão com rodada em andamento: a luz do porão escapa pelas frestas das tábuas. */
function trapdoorLit(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(26, 16);
  rect(ctx, 0, 0, 26, 16, '#5e3a1c');
  rect(ctx, 2, 2, 22, 12, '#8f5f30');
  for (const x of [7, 13, 19]) rect(ctx, x, 2, 1, 12, '#f7d046');
  rect(ctx, 1, 1, 24, 1, '#f7d046');
  rect(ctx, 1, 14, 24, 1, '#e8a83a');
  rect(ctx, 2, 2, 22, 1, '#b9854a');
  rect(ctx, 4, 4, 4, 2, '#3f464c');
  rect(ctx, 4, 10, 4, 2, '#3f464c');
  disc(ctx, 18, 8, 2, '#3f464c');
  rect(ctx, 18, 8, 1, 1, '#8f5f30');
  rect(ctx, 17, 6, 1, 1, '#66717b');
  outline(ctx, 26, 16);
  add(scene, 'trapdoorLit', c);
}

/** Gongo de "Encerrar rodada": disco de bronze pendurado numa armação de madeira, com a baqueta encostada. */
function poraoGongo(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(24, 30);
  rect(ctx, 2, 2, 2, 27, '#6b4220');
  rect(ctx, 20, 2, 2, 27, '#6b4220');
  rect(ctx, 1, 1, 22, 3, '#8f5f30');
  rect(ctx, 1, 1, 22, 1, '#b9854a');
  rect(ctx, 11, 4, 2, 3, '#3f464c');
  disc(ctx, 12, 15, 7, '#b8862b');
  disc(ctx, 12, 15, 5, '#d9a83e');
  disc(ctx, 12, 15, 2, '#f0c860');
  rect(ctx, 9, 12, 2, 1, '#fbe3a0');
  rect(ctx, 0, 27, 24, 2, '#5e3a1c');
  // baqueta
  rect(ctx, 21, 18, 1, 9, '#9d6b3a');
  disc(ctx, 21, 17, 1, '#efe6d2');
  outline(ctx, 24, 30);
  add(scene, 'poraoGongo', c);
}

function poraoFloor(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 16);
  const rnd = mulberry32(23);
  rect(ctx, 0, 0, 16, 16, '#4a4139');
  // lajes de pedra, com rejunte escuro desencontrado
  rect(ctx, 0, 7, 16, 1, '#342d27');
  rect(ctx, 0, 15, 16, 1, '#342d27');
  rect(ctx, 9, 0, 1, 7, '#342d27');
  rect(ctx, 3, 8, 1, 7, '#342d27');
  rect(ctx, 0, 0, 9, 1, '#574d43');
  rect(ctx, 10, 0, 6, 1, '#574d43');
  rect(ctx, 4, 8, 12, 1, '#574d43');
  for (let i = 0; i < 5; i++) rect(ctx, Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1, '#3f3730');
  add(scene, 'poraoFloor', c);
}

function poraoWall(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 40);
  rect(ctx, 0, 0, 16, 38, '#5a5148');
  // blocos de pedra em fiadas
  for (let y = 0; y < 36; y += 6) {
    rect(ctx, 0, y + 5, 16, 1, '#3d3731');
    const off = (y / 6) % 2 ? 4 : 11;
    rect(ctx, off, y, 1, 5, '#3d3731');
    rect(ctx, 0, y, 16, 1, '#6b6157');
  }
  rect(ctx, 0, 36, 16, 2, '#3d3731');
  rect(ctx, 0, 38, 16, 2, '#2a2520');
  add(scene, 'poraoWall', c);
}

/** Escada de mão que sobe para a casa: no alto, a luz do alçapão aberto. */
function ladder(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(20, 52);
  rect(ctx, 0, 0, 20, 7, '#2a1a0d');
  rect(ctx, 2, 1, 16, 5, '#e9c88f');
  rect(ctx, 2, 1, 16, 1, '#f7e2b4');
  rect(ctx, 3, 6, 2, 46, '#8f5f30');
  rect(ctx, 15, 6, 2, 46, '#8f5f30');
  rect(ctx, 3, 6, 1, 46, '#b9854a');
  rect(ctx, 15, 6, 1, 46, '#b9854a');
  for (let y = 11; y < 50; y += 7) rect(ctx, 5, y, 10, 2, '#9d6b3a');
  outline(ctx, 20, 52);
  add(scene, 'ladder', c);
}

/** Estante de partitura do maestro: pé fino e a folha com pauta e notas. */
function podium(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(18, 26);
  rect(ctx, 8, 11, 2, 13, '#3f464c');
  rect(ctx, 4, 23, 10, 2, '#3f464c');
  rect(ctx, 1, 8, 16, 4, '#4c545c');
  rect(ctx, 2, 1, 14, 9, '#fbf6ea');
  for (const y of [3, 5, 7]) rect(ctx, 3, y, 12, 1, '#b9b1a0');
  for (const [x, y] of [[4, 4], [7, 2], [10, 6], [13, 4]] as const) rect(ctx, x, y, 2, 2, '#1d1a16');
  outline(ctx, 18, 26);
  add(scene, 'podium', c);
}

/** Batuta do maestro (04/11/2026): vareta clara com o cabo escuro; gira em volta do cabo (origem à esquerda). */
function batuta(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(10, 3);
  rect(ctx, 0, 0, 3, 3, '#3a2a1c');
  rect(ctx, 3, 1, 7, 1, '#f4efe2');
  add(scene, 'batuta', c);
}

/** Banco de madeira (encosto e assento) para quem já terminou; a frente vem por cima, como no sofá. */
function bench(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(52, 22);
  rect(ctx, 2, 0, 48, 9, '#7a5230');
  rect(ctx, 2, 0, 48, 1, '#9d6b3a');
  rect(ctx, 2, 4, 48, 1, '#5e3a1c');
  rect(ctx, 0, 9, 52, 7, '#8f5f30');
  rect(ctx, 0, 9, 52, 1, '#b9854a');
  rect(ctx, 3, 16, 3, 5, '#5e3a1c');
  rect(ctx, 46, 16, 3, 5, '#5e3a1c');
  outline(ctx, 52, 22);
  add(scene, 'poraoBench', c);
}

function benchFront(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(52, 22);
  rect(ctx, 0, 13, 52, 3, '#8f5f30');
  rect(ctx, 0, 13, 52, 1, '#b9854a');
  rect(ctx, 3, 16, 3, 5, '#5e3a1c');
  rect(ctx, 46, 16, 3, 5, '#5e3a1c');
  outline(ctx, 52, 22);
  add(scene, 'poraoBenchFront', c);
}

function barrel(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 20);
  rect(ctx, 2, 1, 12, 18, '#8f5f30');
  rect(ctx, 1, 4, 14, 12, '#8f5f30');
  for (const x of [5, 8, 11]) rect(ctx, x, 1, 1, 18, '#6b4220');
  rect(ctx, 3, 1, 1, 18, '#b9854a');
  for (const y of [4, 15]) rect(ctx, 1, y, 14, 1, '#3f464c');
  rect(ctx, 3, 0, 10, 2, '#5e3a1c');
  outline(ctx, 16, 20);
  add(scene, 'barrel', c);
}

export function generatePoraoTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('trapdoor')) return;
  trapdoor(scene);
  trapdoorLit(scene);
  poraoGongo(scene);
  poraoFloor(scene);
  poraoWall(scene);
  ladder(scene);
  podium(scene);
  batuta(scene);
  bench(scene);
  benchFront(scene);
  barrel(scene);
}

// ---------------- clínica (09/11/2026) ----------------
// Mesma paleta da fachada (textures.ts, `clinic`): reboco #eef0ea, verde #5fae8f/#3f8a6c, vidro #a8d8ea.

/** Piso de ladrilho claro em xadrez, como de consultório. */
function clinicFloor(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 16);
  rect(ctx, 0, 0, 16, 16, '#e4e9e4');
  rect(ctx, 0, 0, 8, 8, '#d3ddd6');
  rect(ctx, 8, 8, 8, 8, '#d3ddd6');
  rect(ctx, 0, 7, 16, 1, '#bfcac2');
  rect(ctx, 7, 0, 1, 16, '#bfcac2');
  rect(ctx, 1, 1, 2, 1, '#f4f7f4');
  add(scene, 'clinicFloor', c);
}

/** Parede verde-clara com faixa e rodapé verdes. */
function clinicWall(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(16, 40);
  rect(ctx, 0, 0, 16, 26, '#dcebe2');
  rect(ctx, 0, 0, 16, 1, '#c6d9cd');
  rect(ctx, 0, 26, 16, 2, '#5fae8f');
  rect(ctx, 0, 28, 16, 10, '#eef0ea');
  rect(ctx, 0, 33, 16, 1, '#d5dad2');
  rect(ctx, 0, 38, 16, 2, '#3f8a6c');
  add(scene, 'clinicWall', c);
}

/** Maca de exame: colchonete verde, lençol de papel e travesseiro, pés de metal. */
function maca(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(56, 26);
  rect(ctx, 2, 8, 52, 7, '#5fae8f');
  rect(ctx, 2, 8, 52, 1, '#8fd0b4');
  rect(ctx, 2, 14, 52, 1, '#3f8a6c');
  rect(ctx, 14, 9, 38, 4, '#f7f7f2'); // lençol de papel
  rect(ctx, 3, 5, 11, 5, '#ffffff'); // travesseiro
  rect(ctx, 3, 9, 11, 1, '#d5dad2');
  rect(ctx, 4, 15, 48, 2, '#8a8f98');
  for (const x of [5, 48]) rect(ctx, x, 17, 3, 8, '#8a8f98'), rect(ctx, x, 24, 3, 1, '#4c545c');
  outline(ctx, 56, 26);
  add(scene, 'maca', c);
}

/** Mesa da médica: tampo claro, prontuários e o porta-canetas. */
function mesaMedica(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(56, 26);
  rect(ctx, 0, 8, 56, 5, '#d9d3c4');
  rect(ctx, 0, 8, 56, 1, '#f1ece0');
  rect(ctx, 2, 13, 52, 12, '#b9b19f');
  rect(ctx, 34, 15, 18, 8, '#a59d8a');
  rect(ctx, 42, 18, 3, 1, '#e8c252');
  // prontuários em prancheta e porta-canetas
  rect(ctx, 6, 3, 10, 7, '#8a5a2b');
  rect(ctx, 7, 4, 8, 5, '#fbfbf7');
  rect(ctx, 8, 5, 6, 1, '#a8b0a8');
  rect(ctx, 8, 7, 4, 1, '#a8b0a8');
  rect(ctx, 9, 2, 4, 2, '#8a8f98');
  rect(ctx, 44, 3, 4, 6, '#5fae8f');
  rect(ctx, 44, 1, 1, 2, '#c0392b');
  rect(ctx, 46, 0, 1, 3, '#2e86c1');
  outline(ctx, 56, 26);
  add(scene, 'mesaMedica', c);
}

/** Armário de remédios: branco, portas de vidro com frascos e a cruz verde no alto. */
function armario(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(28, 44);
  rect(ctx, 1, 2, 26, 41, '#eef0ea');
  rect(ctx, 22, 2, 5, 41, '#d5dad2');
  rect(ctx, 0, 0, 28, 3, '#c9cfc8');
  // cruz verde no alto
  rect(ctx, 12, 4, 4, 9, '#3fae6a');
  rect(ctx, 9, 7, 10, 3, '#3fae6a');
  // portas de vidro com prateleiras e frascos
  for (const x of [3, 14]) {
    rect(ctx, x, 15, 11, 22, '#3f8a6c');
    rect(ctx, x + 1, 16, 9, 20, '#bfe6f0');
    rect(ctx, x + 1, 25, 9, 1, '#8a8f98');
  }
  const frascos: [number, number, string][] = [[5, 21, '#c0392b'], [8, 22, '#e8a33a'], [16, 21, '#2e86c1'], [19, 20, '#7a4aa0'], [6, 31, '#27ae60'], [17, 31, '#e86fa0'], [20, 32, '#c0392b']];
  for (const [x, y, cor] of frascos) rect(ctx, x, y, 2, 4, cor), rect(ctx, x, y - 1, 2, 1, '#f4f1ea');
  rect(ctx, 12, 26, 1, 2, '#e8c252');
  rect(ctx, 15, 26, 1, 2, '#e8c252');
  rect(ctx, 2, 38, 24, 4, '#c9cfc8');
  outline(ctx, 28, 44);
  add(scene, 'armarioRemedios', c);
}

export function generateClinicTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('clinicFloor')) return;
  armario(scene);
  clinicFloor(scene);
  clinicWall(scene);
  maca(scene);
  mesaMedica(scene);
}

// ---------------- quarto (21/11/2026) ----------------
// Mesma madeira da sala; colcha azul-noite e a janela com lua: quem está aqui dorme (processo encerrado).

/** Cama vista de cima, cabeceira no alto: o morador deita a cabeça no travesseiro e a colcha (`bedBlanket`) vem por cima. */
function bed(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(26, 38);
  rect(ctx, 0, 0, 26, 8, '#6b4220');
  rect(ctx, 1, 1, 24, 2, '#8f5f30');
  rect(ctx, 0, 7, 26, 31, '#5e3a1c');
  rect(ctx, 2, 7, 22, 29, '#efe6d2');
  rect(ctx, 2, 7, 22, 1, '#fbf6ea');
  // travesseiro
  rect(ctx, 4, 8, 18, 8, '#fbf6ea');
  rect(ctx, 4, 15, 18, 1, '#d9cfb8');
  rect(ctx, 0, 36, 3, 2, '#3a2412');
  rect(ctx, 23, 36, 3, 2, '#3a2412');
  outline(ctx, 26, 38);
  add(scene, 'bed', c);
}

/** Colcha, desenhada por cima de quem dorme: a barra dobrada fica logo abaixo do queixo. */
function bedBlanket(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(26, 21);
  rect(ctx, 1, 0, 24, 19, '#34507a');
  rect(ctx, 1, 0, 24, 3, '#efe6d2');
  rect(ctx, 1, 3, 24, 1, '#d9cfb8');
  for (let x = 4; x < 24; x += 6) for (let y = 7; y < 18; y += 5) rect(ctx, x + ((y / 5) % 2) * 3, y, 1, 1, '#5a78a8');
  rect(ctx, 1, 17, 24, 2, '#26405f');
  rect(ctx, 0, 19, 26, 2, '#5e3a1c');
  outline(ctx, 26, 21);
  add(scene, 'bedBlanket', c);
}

/** Cama feita, sem ninguém: a colcha cobre também o travesseiro de baixo. */
function bedMade(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(26, 38);
  ctx.drawImage(scene.textures.get('bed').getSourceImage() as HTMLCanvasElement, 0, 0);
  ctx.drawImage(scene.textures.get('bedBlanket').getSourceImage() as HTMLCanvasElement, 0, 17);
  add(scene, 'bedMade', c);
}

/** Criado-mudo com abajur aceso, entre as camas. */
function nightstand(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(14, 22);
  rect(ctx, 4, 0, 6, 5, '#f5d142');
  rect(ctx, 5, 0, 4, 1, '#fbe8b8');
  rect(ctx, 6, 5, 2, 4, '#3f464c');
  rect(ctx, 0, 9, 14, 13, '#8f5f30');
  rect(ctx, 0, 9, 14, 2, '#b9854a');
  rect(ctx, 2, 13, 10, 6, '#9d6b3a');
  rect(ctx, 6, 15, 2, 1, '#e8c252');
  outline(ctx, 14, 22);
  add(scene, 'nightstand', c);
}

/** Janela do quarto: céu de noite com lua e estrelas. */
function nightWindow(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(30, 24);
  rect(ctx, 3, 2, 24, 18, '#6b4220');
  rect(ctx, 5, 4, 20, 14, '#1d2b4a');
  disc(ctx, 20, 8, 2, '#f2e6c4');
  rect(ctx, 21, 7, 1, 1, '#1d2b4a');
  for (const [x, y] of [[7, 6], [10, 13], [17, 15], [8, 10]]) rect(ctx, x, y, 1, 1, '#e9c88f');
  rect(ctx, 14, 4, 2, 14, '#6b4220');
  rect(ctx, 5, 10, 20, 2, '#6b4220');
  rect(ctx, 0, 0, 30, 3, '#26405f');
  rect(ctx, 0, 3, 5, 19, '#34507a');
  rect(ctx, 25, 3, 5, 19, '#34507a');
  outline(ctx, 30, 24);
  add(scene, 'nightWindow', c);
}

/** Porta do quarto na parede direita da sala, vista de lado: estreita, com maçaneta e a plaquinha de lua. */
function bedroomDoor(scene: Phaser.Scene) {
  const { c, ctx } = makeCanvas(10, 32);
  rect(ctx, 0, 0, 10, 32, '#3a2412');
  rect(ctx, 2, 2, 7, 30, '#8f5f30');
  rect(ctx, 2, 2, 1, 30, '#b9854a');
  rect(ctx, 4, 5, 4, 9, '#9d6b3a');
  rect(ctx, 4, 17, 4, 11, '#9d6b3a');
  rect(ctx, 3, 18, 1, 2, '#e8c252');
  // plaquinha com a lua
  rect(ctx, 4, 7, 4, 4, '#1d2b4a');
  rect(ctx, 5, 8, 2, 2, '#f2e6c4');
  rect(ctx, 6, 8, 1, 1, '#1d2b4a');
  add(scene, 'bedroomDoor', c);
}

/**
 * Escada dos andares (WT-1, 30/11/2026) encostada na parede esquerda da sala, espelhando a porta do quarto: degraus de
 * madeira subindo da direita para a esquerda, com o corrimão por cima.
 */
function stairs(scene: Phaser.Scene) {
  const W = 20;
  const H = 34;
  const STEPS = 6;
  const { c, ctx } = makeCanvas(W, H);
  rect(ctx, 0, 0, 4, H, '#3a2412');
  for (let i = 0; i < STEPS; i++) {
    const y = H - 5 - i * 5;
    const x = 2;
    const w = W - 2 - i * 2;
    rect(ctx, x, y, w, 5, '#8f5f30');
    rect(ctx, x, y, w, 1, '#b9854a');
    rect(ctx, x + w - 1, y, 1, 5, '#6b4220');
  }
  // corrimão em diagonal, com o pilar no pé da escada
  for (let t = 0; t <= 10; t++) rect(ctx, W - 2 - t, 22 - Math.round(t * 2.2), 1, 2, '#5e3a1c');
  rect(ctx, W - 3, 22, 2, 8, '#5e3a1c');
  rect(ctx, W - 3, 21, 2, 1, '#e8c252');
  add(scene, 'stairs', c);
}

export function generateQuartoTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('bedMade')) return;
  bed(scene);
  bedBlanket(scene);
  bedMade(scene);
  nightstand(scene);
  nightWindow(scene);
  bedroomDoor(scene);
}
