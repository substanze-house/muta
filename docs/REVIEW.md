# Muta — revisión para empresas

> Estado: **v1.0.0-review**. Repositorio público para evaluación técnica y de producto.
> Muta es una webapp independiente de **Substanze House**.

## Qué es Muta

Muta es una webapp local-first con dos tipos de agente:

- **Tuki**: asistente personal de cada usuario.
- **Mut**: agente de empresa para casos, evidencia y aprobación humana.

Los dos se crean desde la interfaz. No hay agentes de fábrica.

## Qué puede revisar una empresa

| Área | Estado | Dónde |
|---|---|---|
| Crear Tuki | Implementado | Primer arranque / rail |
| Crear Mut | Implementado | Muta empresa / Agentes |
| Mi día de Tuki | Implementado | Tareas y avisos locales |
| Casos de Mut | Implementado | Evidencia, propuesta, riesgo, aprobación |
| Correo `.eml` | Implementado | Conectores |
| Calendario `.ics` | Implementado | Conectores |
| Google OAuth | Implementado; requiere credenciales | `server/index.mjs` |
| Microsoft OAuth | Implementado; requiere credenciales | `server/index.mjs` |
| iCloud IMAP/CalDAV | Implementado; requiere contraseña de aplicación | `server/index.mjs` |
| WhatsApp / voz | Roadmap | — |
| LLM local redactando | Implementado; Qwen2.5-7B Q5 opcional | `server/index.mjs` |

## Arquitectura

```
Muta (React + Vite)
├── Tuki          agente personal
│   ├── tareas y avisos
│   └── conectores (.eml / .ics)
└── Mut           agente de empresa
    ├── casos
    └── aprobación humana
```

- Persistencia local en `localStorage`.
- Backend local solo para conectores; sin servicio en la nube.
- Sin telemetría.
- Sin claves ni secretos en el repositorio.

## Seguridad y datos

- No hay datos de empresa reales; las capturas usan ejemplos.
- No hay `service account` ni acceso directo a ERP/DB.
- Tuki no ve datos de empresa en el diseño.
- Las notificaciones dependen del permiso del navegador.
- OAuth está implementado, pero sin credenciales no se activa. No se simula una conexión.

Ver [SECURITY.md](../SECURITY.md).

## Cómo probar

```bash
pnpm install
pnpm dev        # http://127.0.0.1:4400
pnpm build
pnpm preview
```

1. Crear Tuki.
2. Crear Mut.
3. Crear un caso.
4. Importar un `.eml` y un `.ics` en Conectores.

## Límites conocidos

- Webapp local; no Tauri.
- Sin conectores en la nube activos.
- Sin envío de correo/WhatsApp.
- Sin LLM en el análisis; el caso se rellena manualmente.
- Sin autenticación multiusuario.

## Preguntas para el revisor

1. ¿El modelo “Tuki personal / Mut empresa” es comprensible sin explicación?
2. ¿La separación de datos es suficiente para un piloto?
3. ¿Qué conector falta para una prueba real?
4. ¿Qué exigiría seguridad antes de conectar correo corporativo?
5. ¿La aprobación humana está en el lugar correcto?

## Licencia

Publicado para **evaluación**. No se concede permiso de uso, copia, modificación,
distribución ni despliegue sin autorización escrita. Ver [LICENSE](../LICENSE).
