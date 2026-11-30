# Gemini nas casas pessoais (Antigravity CLI)

> Estudo e decisões de 30/11/2026. Código em andamento: ver `PROGRESS.md` e o item GM-1 do `PENDENCIAS.md`.

## Por quê

O usuário deixou de comprar créditos da DeepSeek e assinou o **Google AI Pro**. As casas pessoais passam a abrir só
sessões Gemini. O Claude Code não fala com o Gemini do jeito que falava com a DeepSeek (API compatível com a da
Anthropic), então a sessão Gemini é **outro programa no terminal da vila**.

## Decisões do usuário

| # | Data | Decisão |
|---|---|---|
| G1 | 30/11/2026 | A conta **DeepSeek pessoal** sai de vez (sem esconder nem deixar reversível): não haverá mais crédito nela. |
| G2 | 30/11/2026 | Casa pessoal abre **só** sessões Gemini. |
| G3 | 30/11/2026 | Sessão Gemini tem paleta própria: **verde**. |
| G4 | 30/11/2026 | O Gemini precisa conversar com a vila e ter acesso ao que o Claude já tem (regras, `@Nome`, estado do morador, gasto). |
| G5 | 30/11/2026 | Ferramenta: **Antigravity CLI** (`agy`), não o IDE nem o Gemini CLI. Instalado em `~/.local/bin/agy` (1.5.20) com login Google OAuth da conta AI Pro. |
| G6 | 30/11/2026 | Nomes das contas na tela: **DeepSeek** e **Gemini**, sem "pessoal"/"trabalho": só há uma de cada, e a finalidade fica no config. |

A **DeepSeek** (a antiga "DeepSeek trabalho") fica como está: é a conta dos agentes da vila (`agentes.conta`) e uma opção nas casas de trabalho.

## O que a pesquisa achou (30/11/2026)

- O **Gemini CLI deixou de atender assinantes AI Pro em 18/06/2026**; o substituto oficial é o Antigravity CLI (`agy`),
  um programa de terminal (TUI), que roda no terminal da vila no lugar do `claude`.
- Docs: <https://antigravity.google/docs/overview?tab=cli>, `/docs/hooks/`, `/docs/cli/conversations/`,
  `/docs/cli/reference/`, `/docs/settings/`, `/docs/rules/`, `/docs/skills/`.

| A vila precisa | Claude Code | `agy` |
|---|---|---|
| Sessão nasceu | hook `SessionStart` | `SessionStart` (stdin: `conversationId`, `workspacePaths`, `transcriptPath`) |
| `@Nome` no prompt | `UserPromptSubmit` | `PreInvocation` (traz `lastUserInput`) |
| Trabalhando / parado | `PreToolUse`, `Stop` | `PreToolUse` (`toolCall.name`), `Stop` (`fullyIdle`) |
| Pedindo permissão | `Notification` | **não existe** |
| Abrir com id escolhido | `--session-id` | **não existe** (o `agy` cria o id) |
| Retomar | `--resume <id>` | `--conversation <id>` (`-c` = a última da pasta) |
| Conversa no disco | `<conta>/projects/.../<id>.jsonl` | `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl` |
| Pasta de config trocável | `CLAUDE_CONFIG_DIR` | **não existe** (fixa em `~/.gemini`); uma conta Google só, sem problema |
| Instruções | `CLAUDE.md` com `@import` | `AGENTS.md`/`GEMINI.md` (pasta e pais até a raiz do repo), global `~/.gemini/GEMINI.md` ou `~/.gemini/config/GEMINI.md`, import `@[rótulo](caminho)`; teto 24 KB por arquivo e 20 mil tokens para os globais |
| Hooks | `settings.json` / mod | `~/.gemini/config/hooks.json` (global) ou `.agents/hooks.json` |
| MCP | `.mcp.json` | `~/.gemini/config/mcp_config.json` |
| Skills | `~/.claude/skills` | `~/.gemini/config/skills/<skill>/SKILL.md` |

Conferido na máquina do usuário depois do login (30/11/2026):

- O login fica em **arquivo** (`~/.gemini/antigravity-cli/antigravity-oauth-token`, modo 600), não no chaveiro: o WSL
  sem `gnome-keyring` não atrapalha.
- Cada linha do `transcript.jsonl` tem `step_index`, `source`, `type` (`USER_INPUT`, `PLANNER_RESPONSE`...), `status`,
  `created_at`, `content`; as do modelo trazem `model`, `input_tokens`, `output_tokens`, `cache_read_tokens` (dá o
  moinho de gasto).
- `~/.gemini/antigravity-cli/cache/last_conversations.json` liga **pasta → id da última conversa**.
- O id da conversa é um UUID (cabe no `^[0-9a-f-]{36}$` da vila).
- Na primeira abertura o `agy` pede modo de tela (escolher **Inline**) e confiança na pasta.
- A tela do `agy` funcionou no terminal do VS Code, que é o mesmo xterm.js da vila.
- O instalador acrescentou `export PATH="$HOME/.local/bin:$PATH"` (repetido, inofensivo) no `~/.bashrc` e no
  `~/.profile`. Desfazer: apagar essas linhas, `~/.local/bin/agy`, `~/.gemini` e `~/.cache/antigravity`.

## Como a vila liga o terminal à conversa

O `agy` não aceita id escolhido. A vila abre o terminal com um id provisório e a variável `DEV_VALLEY_TERMINAL=<id
provisório>`; o hook `SessionStart` do `agy` herda o ambiente e avisa a vila "o terminal X é a conversa Y". A partir
daí a sessão passa a ter o id da conversa.

```
1. Clique em "Nova sessão" na casa pessoal → id provisório P
2. Terminal: `agy` com DEV_VALLEY_TERMINAL=P
3. Hook SessionStart → vila: { terminal: P, session_id: Y, cwd }
4. Vila troca P por Y (terminal, morador); retomar = `agy --conversation Y`
```

Pelo que manda à vila, o hook segue a regra 3: só ids, evento, `cwd` e categoria da ferramenta; o `@Nome` é lido
localmente no `lastUserInput`.

## Fases

1. **Fase 0 (feita, 30/11/2026):** instalar, logar, testar a tela no xterm.js.
2. **Fase 1 (codada, 30/11/2026; falta conferir na vila):** provedor `gemini`; conta "Gemini" no lugar da DeepSeek pessoal; terminal abre `agy`; trava
   (sem `agy` ou sem login, não abre); paleta verde.
3. **Fase 2 (codada, 30/11/2026; falta conferir na vila):** hook do `agy` (instalado pelo `hooks:install` em `~/.gemini/config/hooks.json`, com backup), troca do id
   provisório pelo da conversa, estado do morador e `@Nome`.
4. **Fase 3 (codada, 30/11/2026; falta conferir na vila):** a vila lê as conversas do `agy` (lista, título, retomar, moinho de gasto, biblioteca).
5. **Fase 4 (feita, 30/11/2026; falta conferir na vila):** o `instalar.sh` do repositório de regras (branch
   `vinicius`) gera `~/.gemini/GEMINI.md` do modelo `gemini/GEMINI.md.template` (mesmos imports do Claude, sintaxe
   `@[rótulo](caminho)`, ~3.500 tokens contra o teto de 20 mil) e linka as skills do time em `~/.gemini/config/skills/`.
   O `GEMINI.md` manda ler o `CLAUDE.md` do projeto (o `agy` lê só `AGENTS.md`/`GEMINI.md`) e avisa que G9/G10/G19
   não carregam sozinhas e que o mod `guardrails` não existe no `agy`. O terminal Gemini enxerga também o repositório de
   regras (`--add-dir`, tirado de `guardrails.core` do config local). Sem MCP a levar: o Claude não tem servidor MCP
   local.

## Riscos em aberto

- A sandbox do `agy` só enxerga a pasta do projeto: o terminal Gemini nasce com `--add-dir` do mapa de moradores e
  das conversas do Claude Code, para o `@Nome` ler o citado (30/11/2026). Conversa de citado Gemini (`~/.gemini/...`)
  ainda não entra no contexto (fase 3).

- Sem evento de permissão: o morador Gemini nunca mostra ❗ "pedindo permissão".
- Hook do `agy` é processo por evento (`command`), não módulo em memória como o mod do Claude: precisa ser rápido.
- O `agy` se atualiza sozinho em segundo plano: formato de transcript e hooks podem mudar sem aviso.
