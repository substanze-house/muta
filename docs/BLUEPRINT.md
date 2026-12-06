# Muta — blueprint v2

> Base para reconstruir la app. Sustituye al diseño de bandeja de casos.
> Empresa de demo: **Aurora Suministros** (ficticia).

## 1. Tesis

**Muta** es la app donde viven los agentes.

- **Mut** es un asistente administrativo de empresa.
- **Tuki** es un asistente personal con memoria.
- No son el mismo tipo de agente.
- Los casos no son el centro: son una consecuencia del trabajo de Mut.

## 2. Agentes

### Mut de triaje (central)

Recibe todas las incidencias de la infraestructura:

- ERP, HRIS, WMS, ticketing, correo operativo.
- Normaliza, detecta departamento y procedimiento.
- No ejecuta acciones de departamento.
- Solo ve metadatos y la biblioteca de procedimientos.
- Si duda, manda a revisión humana.

### Mut de departamento

Uno por departamento:

- RRHH
- IT
- ATC
- Logística

Cada uno:

- recibe incidencias enrutadas;
- aplica su procedimiento;
- prepara evidencia y propuesta;
- pide aprobación;
- registra el resultado.

### Tuki

- Asistente personal del usuario.
- Memoria propia.
- Correo, WhatsApp y calendario personales.
- No ve la infraestructura ni los datos de Mut.
- Presencia permanente: orbe + atajo.
- Se abre encima de Muta, nunca dentro de la consola de Mut.

## 3. Flujo

```
Infraestructura
  → Mut de triaje
  → incidencia clasificada
  → Mut del departamento
  → procedimiento + evidencia
  → propuesta
  → aprobación humana
  → auditoría
  → aprendizaje del procedimiento
```

## 4. Entidades

| Entidad | Campos clave |
|---|---|
| **Departamento** | id, nombre, sistemas, aprobadores, SLA |
| **Mut** | id, tipo (`triaje`/`departamento`), departamento, permisos, procedimientos |
| **Incidencia** | id, origen, sistema, título, descripción, datos, fecha |
| **Procedimiento** | id, departamento, versión, dueño, disparadores, pasos, excepciones, SLA |
| **Disparador** | tipo (`evento`/`dato`/`texto`/`tiempo`/`manual`), condición |
| **Clasificación** | departamento, procedimiento, confianza, motivo, alternativas |
| **Caso** | incidencia, procedimiento, evidencia, propuesta, riesgo, estado |
| **Aprobación** | quién, cuándo, decisión, comentario |
| **Norma** | documento, versión, fragmento citado |

## 5. Cómo clasifica el Mut de triaje

1. **Metadatos**: sistema, cola, formulario, usuario.
2. **Reglas**: matriz de enrutamiento.
3. **Búsqueda semántica**: procedimientos candidatos.
4. **LLM estructurado**: departamento, procedimiento, confianza, motivo, datos faltantes.
5. **Validación**: el departamento y procedimiento deben existir y estar activos.
6. **Umbral**:
   - ≥ 0,80 y un único departamento → enruta.
   - 0,50–0,80 o varios → revisión humana.
   - < 0,50 → sin clasificar.

El LLM no elige un departamento fuera del catálogo.

## 6. Pantallas

### A. Muta Home

No es un dashboard de métricas. Es un **mapa de agentes**:

- Mut de triaje.
- Muts por departamento.
- Estado: observando, clasificando, esperando OK, bloqueado.
- Lo que necesita el usuario.
- Tuki como orbe personal.

### B. Consola de Mut

Una **sala de operaciones** del departamento:

- incidencias enrutadas;
- detalle de la incidencia;
- procedimiento y versión;
- evidencia;
- propuesta;
- aprobación;
- auditoría.

### C. Tuki

Una **capa personal**:

- orbe persistente;
- conversación;
- memoria;
- canales personales;
- nunca datos de empresa.

## 7. Permisos

| | Mut triaje | Mut departamento | Tuki |
|---|---|---|---|
| Incidencias | Todas, metadatos | Solo su departamento | Ninguna |
| Procedimientos | Catálogo | Los suyos | Ninguno |
| Datos personales | No | No | Sí |
| Aprobaciones | No | Prepara | No |
| Acciones | No | Con OK | Personales |

## 8. Demo inicial: IT

Incidencia:

> “Marta Ruiz cambió de puesto y no puede entrar al ERP.”

- **Triaje:** IT 0,92 · RRHH 0,41.
- **Procedimiento:** `alta_cambio_puesto` v3.
- **Mut IT:** prepara alta de acceso y equipo.
- **RRHH:** confirma el cambio.
- **Aprobación:** Iván Castro, IT.
- **Acción:** no se ejecuta hasta el OK.

Esto demuestra triaje, cruce de departamentos, normativa y aprobación.

## 9. Lo que no se construye

- Un dashboard de métricas.
- Un chat general.
- Un Mut que lo hace todo.
- Tuki dentro de la consola de Mut.
- Casos como pantalla principal.
- Clasificación sin confianza ni revisión.

## 10. Criterio de aceptación

Una empresa debe poder entender en 30 segundos:

- qué agentes tiene;
- qué está haciendo cada uno;
- qué procedimiento aplica;
- qué necesita aprobación;
- dónde está Tuki y por qué no ve la empresa.
