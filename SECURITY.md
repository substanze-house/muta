# Security

## Estado

Muta v1.0 es un prototipo local para evaluación. No está desplegado en producción
y no procesa datos reales de empresa en este repositorio.

## Qué no hay en el repositorio

- Credenciales, tokens ni `.env`.
- Claves de Google, Microsoft o iCloud.
- Datos de empleados o clientes.
- Telemetría.

## Reportar un problema

Usa **GitHub Security Advisories** del repositorio:

<https://github.com/substanze-house/muta/security/advisories/new>

No abras un issue público con detalles explotables.

## Antes de un piloto

- Backend OAuth con tokens fuera del navegador.
- HTTPS y cookies `HttpOnly`, `SameSite`.
- Cifrado en reposo para tokens y caché.
- Permisos por tarea y revocación.
- Auditoría de accesos.
- Revisión de dependencies y supply chain.
- DPA y política de retención.

## Alcance

La versión actual no envía correo, no escribe en calendarios, no accede a ERP
y no aprueba casos de empresa por sí sola.
