# Muta v1.0\n\n<img src="brand/icon-wordmark-1024.png" alt="Icono de Muta" width="96" />

> **Estado:** `v1.0.0-review` · repositorio público para revisión de empresas.
>
> La webapp. Dentro viven dos agentes: **Tuki** (personal) y **Mut** (empresa).
>
> Muta es un producto separado de **Substanze House**, el harness integral. Cada uno tiene su repositorio.

**Diseño v2:** [blueprint](docs/BLUEPRINT.md) · [wireframes](design/wireframe-home.png)`n`n**Revisores:** empezad por [docs/REVIEW.md](docs/REVIEW.md) · [SECURITY.md](SECURITY.md).

**Demo de Mut:** Muta empresa → **Ejecutar demo** (cierre de nómina). Ver [docs/DEMO.md](docs/DEMO.md).

![Mi día](shot-day.png)

## Ejecutar

```bash
pnpm install
pnpm dev        # http://127.0.0.1:4400
pnpm build
pnpm preview
```

## Qué hay

- **Muta** como shell única; no hay apps separadas.
- **Crea tu Tuki** desde el rail o el primer arranque.
- **Crea tu Mut** desde Muta empresa o Agentes.
- **Mi día**: tareas, horas y aviso de prueba con la Notification API.
- **Casos**: crear caso, evidencia, propuesta, riesgo, aprobar o rechazar.
- **Agentes**: Tuki y Muts en una sola lista, con sus retratos.\n- **Conectores**: correo y calendario reales con Google/Microsoft OAuth, iCloud IMAP/CalDAV y archivos .eml/.ics.\n- **Diseño de Mut**: render canónico de cerámica, sonrisa y núcleo celeste; no un icono “M”.
- Persistencia local en `localStorage` (`muta-v1`).
- Sin agentes de fábrica: si no hay Tuki/Mut, la app pide crearlos.

![Caso preparado](shot-case.png)

## Conectores reales

```bash
pnpm build
pnpm start        # app + servicio de conectores en http://127.0.0.1:4400
```

- Google y Microsoft: rellena `.env` con Client ID/Secret y reinicia. Ver `docs/OAUTH-SETUP.md`.
- iCloud: Apple ID + contraseña de aplicación en la propia UI. No se guarda en el navegador.
- Si faltan credenciales, los botones quedan desactivados. No se simula una conexión.
- Solo lectura: no envía correo ni modifica calendarios.

## Tauri\n\n- Shell de escritorio en `src-tauri`.\n- Desarrollo completo: `pnpm desktop` (arranca servicio local + Tauri).\n- Build: `pnpm desktop:build`.\n- Instalador: `src-tauri/target/release/bundle/nsis/Muta_1.0.0_x64-setup.exe`.\n- El `.exe` incluye **sidecar**: Node + servidor bundleado + UI. No requiere Node instalado.\n- El modelo Qwen2.5-7B sigue aparte en Ollama (~5,4 GB). Ver [docs/TAURI.md](docs/TAURI.md).\n\n## IA local

- Modelo residente: **Qwen2.5-7B-Instruct Q5_K_M** en Ollama.
- `LOCAL_MODEL` configurable en `.env`.
- Solo **redacta** la explicación del caso; las reglas y las cifras siguen siendo deterministas.
- El servidor valida que el texto no introduzca cifras que no estén en el caso; si lo hace, no lo muestra.
- Arranque: `ollama serve` + `pnpm start`.

## Verificado

- Crear Tuki “Ana” y tarea “llamar a Luis” a las 16:00.
- Crear Mut “Cierre de nómina” con “Marta Ruiz · RRHH”.
- Crear caso “Cierre de septiembre” por 72,00 €.
- `{ tuki: 'Ana', muts: 1, cases: 1, status: 'pending' }`.
- Importar un .eml y un .ics reales: 1 correo y 2 eventos en el digest.\n- `pnpm build` OK; preview en `http://127.0.0.1:4400/`.

## Límites honestos

- Webapp local; no Tauri todavía.
- Sin conectores reales de correo, WhatsApp, calendario ni ERP.
- El análisis es manual/determinista; el LLM aún no redacta.
- Notificaciones sujetas al permiso del navegador.
- Es una base limpia, no el producto completo.

## Relación con `muta/`

`C:\SubstanzeHouse\muta\` queda archivado. Esta es la implementación nueva, sin parches de v0.1/v0.2.