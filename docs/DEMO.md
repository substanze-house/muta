# Demo de Mut — cierre de nómina

> Un solo caso confirmado: **Marta Ruiz**. No se añaden empleados ni incidencias sin datos acordados.

## Datos

`public/demo/nomina.csv`:

```csv
empleado,horas_contrato,horas_registradas,horas_pagadas,tarifa_hora,complemento_pagado,complemento_anterior
Marta Ruiz,160,168,164,18,240,240
```

## Reglas

1. `horas_pagadas < horas_registradas` → falta pago.
2. `horas_pagadas > horas_registradas` → pago de más.
3. `complemento_pagado > 0 && complemento_anterior > 0` → posible duplicado.

En este caso se activan la 1 y la 3.

## Resultado

- **Horas:** 168 registradas / 164 pagadas → faltan 4 h × 18 € = **72 €**.
- **Complemento:** 240 € este mes y 240 € el anterior → posible duplicado de **240 €**.
- **Total:** **312 €**.
- **Incidencias:** 2 en 1 empleada.
- **Riesgo:** Medio · 48/100.
- **Estado:** pendiente de aprobación humana.

## Cómo se ve

1. **Muta empresa → Ejecutar demo.**
2. Mut prepara el caso con evidencia.
3. El aprobador revisa y pulsa **Aprobar** o **Rechazar**.
4. La decisión queda en auditoría.
5. **Cómo se construyó** explica reglas, arquitectura y límites.

## Cómo se construyó

- `src/demo.ts`: parser CSV + reglas + cálculo.
- `src/App.tsx`: ejecuta la demo y crea el caso.
- `public/demo/nomina.csv`: datos de ejemplo.
- Sin backend para la demo; todo local.
- Sin LLM; el resultado es reproducible y auditable.

## Límites

- Es un proceso de nómina simplificado.
- No sustituye al sistema de nómina.
- No envía ni modifica datos.
- No usa datos reales de empleados.
- Las reglas se pueden ampliar, pero cada nueva regla debe ser explícita.

## Para añadir otro caso

Necesito los datos exactos y el resultado esperado:

- empleado,
- horas de contrato, registradas y pagadas,
- tarifa,
- complemento actual y anterior,
- qué debería detectar Mut,
- importe esperado.

Sin eso, no se añade.
