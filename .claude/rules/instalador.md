---
paths:
  - "server/src/install-hooks.ts"
  - "server/src/claude-commands.ts"
  - "server/agents/**"
  - "server/src/gemini-hooks.ts"
---

# Regra 4 do CLAUDE.md, por inteiro: o que o `hooks:install` pode tocar

- `npm run hooks:install` instala o mod (`claude plugin install`) e mexe em `~/.claude/settings.json` de cada conta
  (global, **com backup**) **só nas entradas do Dev Valley**: os hooks de shell de `PermissionRequest` e
  `Notification`, porque o mod não vê quando o diálogo de permissão abre.
- Nunca sobrescreve agente do usuário com o mesmo nome (agente sem a marca `<!-- dev-valley:` fica intocado).
- Dos agentes da vila, só a bibliotecária vai para `<conta>/agents`; os outros rodam pela vila (24/11/2026).
- Na conta Gemini (Antigravity CLI, 30/11/2026) mexe só na entrada `dev-valley` de `<configDir>/config/hooks.json`,
  com backup (`hooks.json.bak-dev-valley`); os outros hooks do `agy` ficam. Mod, `settings.json` e agentes do Claude
  Code não vão para ela.
- O uninstall remove só o que é do Dev Valley.
