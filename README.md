# Tablero

Dashboard de GitHub con login de GitHub y tres tabs, pensado para autohospedarlo y adaptarlo a tu equipo:

- **Mis PRs**: tus PRs abiertas con CI, qué falta para mergear (conflictos, approves, checks, borrador) y,
  según la [configuración](#configuración-del-equipo), el veredicto de un bot de review, columnas por grupo de
  reviewers, demo y comparison de la descripción y builds de iOS/Android.
- **A Revisar**: PRs que piden tu review personalmente, con autor, CI, tamaño (+/−) y edad.
- **Tareas pendientes**: issues abiertos asignados a vos, con sus labels, la PR que los cierra y la antigüedad.

Qué repos se ven lo elegís en **Proyectos** (un repo, `org/repo`, o toda una org con `org/*`): las tres tabs
arrancan vacías hasta que elegís al menos uno y se separan por repo. Cuando el CI falla hay un link a la pestaña
de checks de la PR en GitHub. Está en español e inglés (switch ES / EN, por defecto el del navegador).

- Backend: Node 22 sin dependencias (`src/server.js`). Sesión en cookie cifrada (AES-GCM, 7 días).
- Preferencias por usuario en `DATA_DIR/prefs/<github-id>.json`; configuración del equipo en `DATA_DIR/config.json`.
- Frontend estático en `public/`.
- No guarda tokens en el servidor: el token de GitHub vive solo en la cookie de sesión del usuario.

## Configuración del equipo

Es opcional. Sin `DATA_DIR/config.json` el tablero es genérico (solo CI, estado de merge y las tres tabs).
Copiá [`config.example.json`](config.example.json) a `DATA_DIR/config.json` y ajustalo:

| Clave | Qué activa |
|---|---|
| `bot` | `{ "login", "name" }` de un bot de review: columna con su veredicto y sus hallazgos P0–P4 sin resolver. |
| `reviewers` | Una columna por grupo: `"Etiqueta": ["login", ...]`. Muestra quién aprobó el último commit. |
| `artifacts` | Columnas Demo y Comparison, leídas de un bloque `<!-- artifact-links -->` en la descripción de la PR. |
| `builds` | Chips iOS y Android, leídos de un comentario del bot con `<!-- mobile-build-card:state {...} -->`. |
| `uiPaths`, `appPaths` | Prefijos de archivos que dejan *desactualizada* una comparison (`uiPaths`) o una demo/build (`appPaths`). Vacío: cualquier archivo. |
| `notShipped` | Regex de archivos que nunca dejan nada desactualizado (tests, docs...). |

Reiniciá el servicio para que tome los cambios. El formato del bloque `artifact-links` y de la card de builds
está en `src/github.js` (`artifactLinks`, `buildCard`): si tu equipo usa otro formato, ahí se adapta.

## Crear tu propia versión

1. **Forkeá** el repo.
2. **Creá tu GitHub App** (acceso solo a los repos donde se instala, permisos de solo lectura): Settings →
   Developer settings → GitHub Apps → New GitHub App.
   - Callback URL `https://TU-DOMINIO/auth/callback` (en local `http://localhost:3400/auth/callback`). Webhook: desmarcar *Active*.
   - Marcar *Expire user authorization tokens* (tokens de 8 h; el tablero los renueva solo).
   - Repository permissions, todas *Read-only*: Contents, Issues, Pull requests, Checks, Commit statuses
     (Metadata viene sola). Organization permissions: *Members* → Read-only.
   - *Where can this app be installed?*: *Any account* si lo va a usar más gente.
   - Generá un *client secret*.
3. **Instalá la app** (*Install App*) en los repos u orgs que quieras ver. Los repos públicos se ven sin instalar;
   los privados solo si la app está instalada ahí (en orgs ajenas, un admin tiene que instalarla o aprobarla).
4. `cp .env.example .env` y completá `BASE_URL`, `GITHUB_CLIENT_ID` (el *Client ID* `Iv…` de la app),
   `GITHUB_CLIENT_SECRET`, `GITHUB_APP_SLUG` (el nombre en `github.com/apps/<slug>`) y `SESSION_SECRET`
   (`openssl rand -base64 32`).
5. `npm run dev` y abrir http://localhost:3400.

También funciona con una **OAuth App** clásica (sin `GITHUB_APP_SLUG`): pide los scopes `repo` y `read:org`.
`repo` da lectura *y escritura* en todos los repos del usuario, por eso la GitHub App es lo recomendado.

## Desplegar

Cualquier servidor con Node 22 sirve. Un ejemplo con systemd y un proxy con HTTPS:

- Código en `/opt/tablero`, servicio `deploy/tablero.service` (escucha en `127.0.0.1:3400`; ajustá `BASE_URL`).
- Secretos en `/etc/tablero.env` (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_SLUG`, `SESSION_SECRET`).
- Un proxy con HTTPS delante, por ejemplo Caddy (`deploy/Caddyfile.snippet`).
- A mano: `./deploy.sh usuario@servidor` (rsync + reinicio).
- Autodeploy en cada push a `main` con `.github/workflows/deploy.yml`: entra por SSH con una clave dedicada
  cuyo `authorized_keys` fuerza `deploy/tablero-deploy` (instalado en `/usr/local/bin/`), que solo puede
  sincronizar `/opt/tablero` y reiniciar el servicio. Secrets del repo: `DEPLOY_SSH_KEY`,
  `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`, `DEPLOY_PORT`. En un fork sin esos secrets el workflow simplemente falla;
  borralo si no lo usás.

## Licencia

MIT, ver [LICENSE](LICENSE).
