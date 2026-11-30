# Escada e andares — worktree vira andar da casa

> Decidido em 30/11/2026 e **codado no mesmo dia** (saiu de `docs-dev/a-codar/`; registro no `PROGRESS.md`). Falta
> conferir na vila: pendência WT-1 no `PENDENCIAS.md`.

## O problema

A vila vira casa toda pasta de `projectRoots`. Uma worktree (`git worktree add ../repo-tarefa`) é outra pasta, então
aparece como uma casa à parte, ao lado da casa do repositório, e o mapa enche de casas que são o mesmo repositório.

## Decisões do usuário (30/11/2026)

1. **Metáfora: sobrado.** O mapa mostra só a casa do repositório principal. Cada worktree é um **andar** dela.
2. **Escada dentro da casa** leva aos andares. O andar é uma sala completa (mesas, escrivaninha, lareira, pombal da
   branch, alçapão, quarto), com a placa "Andar `<branch>`" e a escada para descer.
3. **Janelinha no telhado (mansarda), uma por andar**, sem a casa ficar mais alta (as duas linhas do mapa não mudam).
   Ela acende com sessão rodando no andar e mostra ❗ quando alguém de lá pede permissão. A janela do térreo e o ❗ do
   telhado continuam valendo só para o térreo.
4. **Moradores do andar ficam só dentro do andar**: não andam no quintal do mapa, como os do porão e do quarto.

## Como (a confirmar ao codar)

Servidor:

1. `server/src/git.ts`: `repositorioPrincipal(cwd)` devolve a pasta do repositório principal (a pasta acima do
   `--git-common-dir`) quando `cwd` é worktree ligada; senão `null`. Mesma consulta de `isWorktree`.
2. `server/src/world.ts`: `Project` ganha `casaPrincipal: string | null`, o id da casa do repositório principal. Só é
   preenchido quando essa casa também está na vila; se o repositório principal estiver fora de `projectRoots`, fica
   `null` e a worktree continua casa própria.
3. Sessões não mudam: quem trabalha na worktree continua com o `projectId` dela (as pastas são irmãs, não aninhadas,
   então `ownerOf` já acerta).

Front:

4. `web/src/game/TownScene.ts` (`buildTown`, `visibleSessions`): o mapa só desenha projetos com `casaPrincipal` nulo.
   Como os donos do quintal saem da mesma lista, os moradores do andar somem do mapa sozinhos (decisão 4).
5. Janelinhas na mansarda do telhado (textura em código, regra 7), uma por andar, com tooltip "Andar `<branch>` —
   n sessão(ões) rodando". Acesa = sessão viva no andar; ❗ = permissão pedida lá.
6. `web/src/game/InteriorScene.ts`: escada num canto livre do térreo. Clique: lista dos andares (branch, moradores,
   ❗), escolha abre a mesma `InteriorScene` com o `projectId` da worktree. No andar, a placa com a branch e a escada
   que desce ao térreo. ❗ na escada do térreo quando algum andar pede permissão (como o alçapão faz com o porão).
7. `README.md`: linha "Escada e andares" no mapa e a linha "Casa" dizendo que worktree vira andar.

## Fora do escopo

Biblioteca, sino, moinho, Fábrica e clínica continuam listando a worktree pelo nome da pasta; só o mapa e a casa mudam.
O jornal já deixa worktree de fora (`server/src/jornal.ts`, decisão de 21/11/2026).

## Testes

- `server/tests/`: projeto de mentira por `projeto()` com `git worktree add` numa pasta irmã: a worktree sai com
  `casaPrincipal` igual ao id do principal; com o principal fora das raízes, `null`; repositório comum, `null`.
- Front: typecheck, build e conferência na vila (reinício do usuário, regra 6).

## Suposições e como conferi

- A vila já sabe dizer se a pasta é worktree: **lido** em `server/src/git.ts` (`isWorktree`), usado pelo jornal.
- A sessão da worktree fica com o `projectId` da worktree: **lido** em `ownerOf` (`server/src/world.ts`).
- Tirar o projeto da lista de donos tira os moradores do mapa: **lido** em `visibleSessions` e `areaFor`
  (`TownScene.ts`).
- A `InteriorScene` serve para o andar só trocando o `projectId`: **lido** em `init` (`InteriorScene.ts`).
- Há canto livre no térreo para a escada e espaço no telhado para as janelinhas: **não conferido** (ver na prévia ao
  codar).

## Pontos que estavam em aberto (fechados pelo usuário em 30/11/2026, seguindo a recomendação)

- Janelinha do telhado: o mouse mostra o andar; o clique entra na casa (no térreo), como a placa de vistoria. A
  subida é pela escada.
- Teto de 3 janelinhas; com mais andares, a terceira junta o resto e mostra "+n".
