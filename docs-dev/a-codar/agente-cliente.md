# Agente cliente: testa no navegador antes de você

> Decidido em 01/12/2026 (vídeo sobre "client agent validation": quem escreveu o código não é bom QA do próprio código).
> Pendência AC-1 no `PENDENCIAS.md`. **Começa pela fase 0 (prova de conceito, sem código na vila).**

## O que é

Um agente de contexto limpo, que não escreveu a entrega, abre o sistema num navegador e executa um roteiro de testes
**robusto** passo a passo, como um usuário. Devolve Ok, Falhou ou Não consegui em cada passo, com o que viu na tela
e um print das falhas. Você executa outro roteiro, **direto, só de navegação e visual**, e lê o relatório dele.

```
entrega pronta
  → /roteiro-testes gera DOIS roteiros
      ├─ roteiro do cliente (robusto)  → ✦ cliente executa no navegador → relatório com prints
      └─ roteiro do usuário (direto)   → você executa
  → você lê o relatório do cliente e decide o que vai para correção
```

## Decisões do usuário (01/12/2026)

| Pergunta | Decisão |
|---|---|
| Onde testa primeiro | Projetos web da CNR (telas Angular) |
| O que segue | Uma versão **mais robusta e completa** do roteiro de testes; o usuário segue uma **bem direta, de navegação** |
| Quando um passo falha | **Só relata.** Nada volta sozinho para correção; o usuário decide |
| Conta | **DeepSeek** (`agentes.conta`, como os agentes que só leem) |

## Divisão entre os dois roteiros

| Roteiro do cliente (robusto) | Roteiro do usuário (direto) |
|---|---|
| Cada funcionalidade nova ou alterada, ponta a ponta | Chegar a cada tela mexida pelo caminho real |
| Caso de erro de cada regra nova: mensagem com o **texto exato da spec** (MSG-xx) | Fluxo principal de cada coisa nova, 1 a 3 passos por tela |
| Permissões e outro tenant, quando a entrega mexeu nelas | Conferência visual: espaçamento, alinhamento, quebra, cor |
| Variações que mudam o resultado (campo vazio, limite, duplicado) | Sem caso de erro, sem permissões |
| Navegação rápida nas telas vizinhas (regressão) | |

O cliente navega pelo **texto da página** (árvore de acessibilidade do Playwright), que é mais barato e mais exato
para texto, estado e fluxo. O DeepSeek também lê print (testado em 01/12/2026), então conferir o visual por imagem é
possível; se entra no roteiro do cliente é decisão pendente (ver "Pontos em aberto").

## Como (a confirmar na fase 0)

1. **Navegador:** Playwright MCP (`@playwright/mcp`, versão fixa), Chromium headless. Configurado **só na chamada**
   do agente (`--mcp-config`), nunca no `settings.json` do usuário (regra 4).
2. **Chamada:** `claude -p --no-session-persistence` pela base de `server/src/consulta.ts` (regra 5), agente
   `server/agents/cliente.md`, conta DeepSeek (entra em `AGENTES_NA_CONTA`), modo estrito.
3. **Ferramentas liberadas:** as `browser_*` do MCP e `Write` só no arquivo de resultado. Nada de `Bash`, `Edit` nem
   leitura do código: o cliente só conhece o sistema pela tela e pelo roteiro.
4. **Só ambiente local:** o navegador aceita apenas as origens da tabela "Subir" do `OPERACAO.md` do projeto
   (`localhost`). Nunca produção nem homologação (G3).
5. **Login sem senha no prompt (G13):** a vila faz o login do usuário de teste por script e entrega ao MCP só o
   estado da sessão (cookies/token num arquivo fora do git). A senha nunca chega ao modelo, que é externo.
6. **Massa:** continua sendo preparada pela sessão do roteiro, pela API do sistema (§2 da skill). O cliente não cria
   massa fora da tela nem toca no banco.
7. **Resultado:** JSON com `n`, `st` (`ok`, `falha`, `nao_consegui`), `viu` (o texto que estava na tela) e `print`
   (caminho, só nas falhas). Vira o roteiro do cliente com as marcas já preenchidas e o selo "marcado pelo cliente".
8. **Onde a skill muda:** `/roteiro-testes` (em `~/Documents/IA`, branch `vinicius`) passa a gerar os dois roteiros
   e a chamar o cliente. Na vila, o cartão "Roteiro de testes" do porão continua abrindo a mesma sessão.

## Fases

| Fase | O que entrega | Critério de pronto |
|---|---|---|
| **0. Prova de conceito** | Um roteiro robusto de uma entrega real já conferida, executado à mão pelo terminal (`claude -p` na DeepSeek + Playwright MCP). Sem código na vila | Medidos: quantos passos ele conclui, quantos "falhou" são falsos, tokens e tempo por passo, se o login por estado funciona e se a trava de origem funciona |
| **1. Skill com dois roteiros** | `/roteiro-testes` gera o robusto e o direto; formato do resultado do cliente | Os dois roteiros de uma entrega real aprovados pelo usuário |
| **2. Cliente na vila** | `server/src/cliente.ts`, `server/agents/cliente.md`, rota, relatório com prints | Rodada real: relatório do cliente chega antes de o usuário abrir o roteiro dele |
| **3. Presença na vila** | NPC ✦ (traje de agente, regra 8) ou só botão: decisão pendente | Conferido na vila |

## Suposições e como conferi

| Suposição | Como conferi |
|---|---|
| A base das consultas já roda na conta DeepSeek com ferramentas travadas | Lida em `server/src/consulta.ts` (`AGENTES_NA_CONTA`, `argsDaConsulta`, modo estrito) |
| Navegador do Playwright na máquina | Instalado em 01/12/2026 com o ok do usuário: Chrome Headless Shell 158 (`playwright-core@1.66.0-alpha-2026-11-09`, o do `@playwright/mcp@0.0.85`), 288 MB em `~/.cache/ms-playwright`; as bibliotecas `libnss3`, `libnspr4` e `libasound2t64` vieram pelo `apt`, rodado pelo usuário. Testado: abre e tira print |
| O DeepSeek pelo Claude Code lê imagem | **Testada em 01/12/2026, lê:** transcreveu um número que só existia no print e descreveu cor, posição e sobreposição de dois retângulos (`claude -p` com `CLAUDE_CONFIG_DIR` da conta DeepSeek, modelo `deepseek-flash`) |
| O Playwright MCP aceita lista de origens permitidas e arquivo de estado de login | Lida na ajuda do `@playwright/mcp@0.0.85`: `--allowed-origins` (padrão: tudo liberado), `--storage-state` com `--isolated`, `--caps vision`, `--image-responses`, `--output-dir`. Se a trava de origem segura de fato, a fase 0 testa |
| A árvore de acessibilidade de uma tela Angular cabe num custo aceitável por passo | Não conferida. Fase 0 mede |

## Pontos em aberto

- 👤 Como o DeepSeek enxerga, o cliente **pode** também conferir o visual por print. Decidir se entra no roteiro
  robusto ou se o visual continua só com o usuário (decisão de 01/12/2026).
- 👤 Teto por execução (passos, tempo ou tokens), definido com os números da fase 0.
- 👤 Aparecer como NPC ✦ ou só como botão (fase 3).
- Fase 0 na última sprint do projeto de trabalho (escolha do usuário, 01/12/2026); precisa do sistema de pé na
  lareira e de um usuário de teste local.

Desfazer a instalação: `rm -rf ~/.cache/ms-playwright` e `sudo apt remove libnss3 libnspr4 libasound2t64`.
