## Flujo de trabajo

- `main` es producción: Vercel despliega cada push a `main`. Nunca se trabaja directamente en `main`.
- `dev` es la rama de integración. Cada cambio va en su propia rama creada desde `dev` (`chore/…`, `feat/…`, `fix/…`), con una PR contra `dev`.
- Una PR por área de trabajo, pequeña y revisable.
- Las PRs se abren usando la skill `/mattpocock-skills:pr` para escribir el cuerpo.
- Tras mergear una PR en `dev`, se borra su rama, en local y en el remoto.
- Cuando `dev` tiene el visto bueno, se hace la release: PR de `dev` a `main`.
- Solo hay dos ramas permanentes, `main` y `dev`.

## Antes de dar algo por terminado

- Todo cambio visual se enseña con capturas (claro y oscuro, escritorio y móvil si le afecta) y espera la aprobación del usuario antes de abrir o mergear la PR.
- Antes de cerrar cada issue, hay que correr los tests que existan (`pnpm check`, `pnpm test`, `pnpm test:e2e`, `pnpm build`) y que pasen.

## Agent skills

### Issue tracker

Issues locales en Markdown bajo `.scratch/` (ignorado por git). See `docs/agents/issue-tracker.md`.

### Triage labels

Etiquetas por defecto: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` en la raíz. See `docs/agents/domain.md`.
