import type { Evidence } from './types';

export type PayrollRow = {
  empleado: string;
  horasContrato: number;
  horasRegistradas: number;
  horasPagadas: number;
  tarifa: number;
  complemento: number;
  complementoAnterior: number;
};

export type DemoResult = {
  title: string;
  summary: string;
  evidence: Evidence[];
  proposal: string;
  risk: string;
  amount: number;
  rows: number;
  rules: string[];
};

export function parsePayrollCsv(text: string): PayrollRow[] {
  const lines = text.replace(/\r/g, '').split('\n').filter(line => line.trim());
  if (lines.length < 2) throw new Error('El CSV no tiene filas de datos.');
  const header = lines[0].split(',').map(value => value.trim());
  const required = ['empleado', 'horas_contrato', 'horas_registradas', 'horas_pagadas', 'tarifa_hora', 'complemento_pagado', 'complemento_anterior'];
  for (const name of required) if (!header.includes(name)) throw new Error(`Falta la columna ${name}.`);
  const index = (name: string) => header.indexOf(name);
  const number = (value: string) => Number(String(value).replace(',', '.')) || 0;
  return lines.slice(1).map(line => {
    const cells = line.split(',');
    return {
      empleado: (cells[index('empleado')] ?? '').trim(),
      horasContrato: number(cells[index('horas_contrato')]),
      horasRegistradas: number(cells[index('horas_registradas')]),
      horasPagadas: number(cells[index('horas_pagadas')]),
      tarifa: number(cells[index('tarifa_hora')]),
      complemento: number(cells[index('complemento_pagado')]),
      complementoAnterior: number(cells[index('complemento_anterior')]),
    };
  }).filter(row => row.empleado);
}

export function analyzePayroll(rows: PayrollRow[]): DemoResult {
  const evidence: Evidence[] = [];
  let amount = 0;
  const affected = new Set<string>();

  for (const row of rows) {
    const missing = row.horasRegistradas - row.horasPagadas;
    if (missing > 0.01) {
      const cost = missing * row.tarifa;
      affected.add(row.empleado);
      amount += cost;
      evidence.push({
        label: row.empleado,
        detail: `Horas: ${row.horasRegistradas} registradas / ${row.horasPagadas} pagadas. Faltan ${missing} h × ${row.tarifa} € = ${cost.toFixed(2)} €.`,
      });
    }
    if (missing < -0.01) {
      const cost = Math.abs(missing) * row.tarifa;
      affected.add(row.empleado);
      amount += cost;
      evidence.push({
        label: row.empleado,
        detail: `Horas: ${row.horasPagadas} pagadas / ${row.horasRegistradas} registradas. Hay ${Math.abs(missing)} h pagadas de más = ${cost.toFixed(2)} €.`,
      });
    }
    if (row.complemento > 0 && row.complementoAnterior > 0) {
      affected.add(row.empleado);
      amount += row.complemento;
      evidence.push({
        label: row.empleado,
        detail: `Complemento: ${row.complemento.toFixed(2)} € este mes y ${row.complementoAnterior.toFixed(2)} € el anterior. Posible duplicado de ${row.complemento.toFixed(2)} €.`,
      });
    }
  }

  const employees = [...affected];
  const riskScore = Math.min(90, 20 + evidence.length * 8 + (amount > 300 ? 20 : 0));
  const level = riskScore >= 65 ? 'Alto' : riskScore >= 40 ? 'Medio' : 'Bajo';

  return {
    title: 'Cierre de nómina · septiembre 2026',
    summary: evidence.length
      ? `${evidence.length} incidencias en ${employees.length} ${employees.length === 1 ? 'empleado' : 'empleados'}: ${employees.join(', ')}.`
      : 'Sin incidencias con las reglas actuales.',
    evidence,
    proposal: evidence.length
      ? `Revisar y regularizar ${amount.toFixed(2)} € antes del cierre. No se modifica la nómina hasta la aprobación.`
      : 'Cerrar la nómina sin cambios.',
    risk: `${level} · ${riskScore}/100`,
    amount,
    rows: rows.length,
    rules: [
      'Horas pagadas < horas registradas: falta pago.',
      'Horas pagadas > horas registradas: pago de más.',
      'Complemento pagado dos meses seguidos: posible duplicado.',
    ],
  };
}

export function runPayrollDemo(csv: string): DemoResult {
  return analyzePayroll(parsePayrollCsv(csv));
}
