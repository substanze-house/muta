# Demo de Mut — cierre de nómina

> Proceso real, datos de ejemplo etiquetados y reglas deterministas. Sin LLM decidiendo.

## Qué demuestra

Una empresa puede ver el ciclo completo de un agente Mut:

```
CSV de nómina
  → reglas
  → evidencia
  → propuesta
  → aprobación humana
  → auditoría
```

## Datos de la demo

`public/demo/nomina.csv`:

```csv
empleado,horas_contrato,horas_registradas,horas_pagadas,tarifa_hora,complemento_pagado,complemento_anterior
Marta Ruiz,160,168,164,18,240,240
Ana López,160,160,160,16,80,0
Carlos Pérez,160,160,164,20,0,0
```

## Reglas

1. `horas_pagadas < horas_registradas` → falta pago.
2. `horas_pagadas > horas_registradas` → pago de más.
3. `complemento_pagado > 0 && complemento_anterior > 0` → posible duplicado.

## Resultado

- **Marta:** faltan 4 h × 18 € = **72 €**; complemento duplicado = **240 €**.
- **Carlos:** 4 h pagadas de más × 20 € = **80 €**.
- **Total:** **392 €**.
- **Incidencias:** 3 en 2 empleados.
- **Riesgo:** Medio · 64/100.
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
