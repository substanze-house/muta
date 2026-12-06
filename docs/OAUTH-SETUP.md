# Conectores de Tuki — Google, Microsoft e iCloud

> El navegador no habla directamente con Gmail/Outlook. Habla con un servicio local de Muta,
> que guarda los tokens y llama a las APIs. Así no hay secretos en el frontend.

## Arquitectura

```
Muta webapp (React)
   │  /api/mail, /api/calendar
   ▼
Servicio de conectores (Node, 127.0.0.1)
   │  OAuth + tokens en servidor
   ▼
Google Gmail/Calendar  ·  Microsoft Graph
```

## Paso 1 — Google

1. Entra en <https://console.cloud.google.com/>.
2. Crea un proyecto: `Muta Tuki`.
3. Activa **Gmail API** y **Google Calendar API**.
4. Pantalla de consentimiento:
   - Tipo: **External**.
   - Modo: **Testing** mientras desarrollas.
   - Añade tu cuenta como **test user**.
   - Scopes:
     - `https://www.googleapis.com/auth/gmail.readonly`
     - `https://www.googleapis.com/auth/calendar.readonly`
5. Credenciales → **Crear credenciales → ID de cliente OAuth**:
   - Tipo: **Aplicación web**.
   - Redirect URI:
     `http://127.0.0.1:4400/auth/google/callback`
6. Copia **Client ID** y **Client Secret**.

## Paso 2 — Microsoft

1. Entra en <https://entra.microsoft.com/> → **App registrations** → **New registration**.
2. Nombre: `Muta Tuki`.
3. Supported account types: **Accounts in any organizational directory and personal Microsoft accounts**.
4. Redirect URI (Web):
   `http://127.0.0.1:4400/auth/microsoft/callback`
5. API permissions → Microsoft Graph → Delegated:
   - `Mail.Read`
   - `Calendars.Read`
   - `offline_access`
   - `User.Read`
6. Grant admin consent si tu tenant lo exige.
7. Certificates & secrets → **New client secret**; copia el valor.
8. Copia **Application (client) ID** y el secreto.

'## Paso 3 — iCloud (sin OAuth)

Apple no ofrece OAuth para Mail/Calendar. Se usa una **contraseña de aplicación**:

1. Activa la verificación en dos pasos en <https://appleid.apple.com>.
2. En **Iniciar sesión y seguridad → Contraseñas de aplicación**, crea una para `Muta Tuki`.
3. Correo: IMAP `imap.mail.me.com`, puerto `993`, SSL/TLS, usuario = Apple ID completo.
4. Calendario: CalDAV `https://caldav.icloud.com`, mismo usuario y contraseña de aplicación.
5. La contraseña se introduce en el servicio local de Muta; nunca en el navegador ni en `localStorage`.
6. Solo lectura en la fase 1: no enviar, borrar ni modificar eventos.

No me pases la contraseña por chat. Se introduce en la app local cuando el servicio esté listo.

## Paso 4 — Configuración local'

Crea `muta-v1/.env`:

```env
PORT=4400
PUBLIC_URL=http://127.0.0.1:4400
SESSION_SECRET=cambia-esto-por-una-cadena-larga

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
```

`.env` no se versiona. Ver `.env.example`.

## Paso 5 — Arranque

```bash
pnpm build
node server/index.mjs
```

La app y el servicio comparten `http://127.0.0.1:4400`.

## Alcance de la primera versión

Solo **lectura**:

- Gmail: últimos correos, remitente, asunto, fecha, extracto.
- Google Calendar: próximos eventos.
- Outlook: últimos correos y eventos.
- Nada de enviar, borrar ni modificar.

El envío llegará después, con confirmación por acción.

## Más opciones para usuarios

| Proveedor | Correo | Calendario | Cómo |
|---|---|---|---|
| Google | Gmail | Google Calendar | OAuth |
| Microsoft | Outlook | Outlook Calendar | OAuth |
| Yahoo | IMAP | CalDAV | App password |
| iCloud | IMAP | CalDAV | App-specific password (fase 1) |
| Fastmail | IMAP | CalDAV | App password |
| Zoho | IMAP | CalDAV | App password |
| Nextcloud | IMAP | CalDAV | App password |
| Custom | IMAP | CalDAV | Configuración manual |

En la fase 2, el servicio añade IMAP/CalDAV para los proveedores sin OAuth moderno.

## Seguridad

- Tokens en el servidor, nunca en `localStorage`.
- Sesión con cookie `HttpOnly`, `SameSite=Lax`.
- Scopes mínimos de lectura.
- Sin entrenamiento con datos del usuario.
- Revocar el acceso desde Google/Microsoft invalida el conector.
- El servicio escucha solo en `127.0.0.1`.
