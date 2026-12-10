import { describe, it, expect } from 'vitest';
import {
  parseAvailableWeightsInput,
  formatAvailableWeightsInput,
  inferStackWeightsFromFirstPlates,
  buildMachineInboxEntry
} from '../src/utils/machineNotesHelper.js';

describe('Fase C: machineNotesHelper (notas rápidas de máquina para IA)', () => {
  it('parseAvailableWeightsInput extrae, ordena y deduplica pesos desde texto libre', () => {
    expect(parseAvailableWeightsInput('10, 30, 50, 70')).toEqual([10, 30, 50, 70]);
    expect(parseAvailableWeightsInput('70 30 10 50 30')).toEqual([10, 30, 50, 70]);
    expect(parseAvailableWeightsInput('12.5, 25, 37.5')).toEqual([12.5, 25, 37.5]);
    expect(parseAvailableWeightsInput('')).toEqual([]);
  });

  it('formatAvailableWeightsInput formatea un arreglo numérico en lista separada por comas', () => {
    expect(formatAvailableWeightsInput([10, 30, 50, 70])).toBe('10, 30, 50, 70');
    expect(formatAvailableWeightsInput([])).toBe('');
  });

  it('buildMachineInboxEntry genera una entrada lista para coachv2_machine_inbox con unifiedCode y pesos parseados', () => {
    const entry = buildMachineInboxEntry({
      exercise: { id: 'd3_e2', name: 'Remo Sentado en Polea Baja (Agarre Neutro Gironda)' },
      text: 'Remo sentado sin apoyo en el pecho, es la única máquina en planta baja',
      floor: 'Planta Baja',
      machineCount: 'única',
      availableWeightsInput: '10, 30, 50, 70',
      dateKey: '2026-12-09'
    });

    expect(entry.id).toMatch(/^mnote_/);
    expect(entry.date).toBe('2026-12-09');
    expect(entry.floor).toBe('Planta Baja');
    expect(entry.machineCount).toBe('única');
    expect(entry.parsedWeights).toEqual([10, 30, 50, 70]);
    expect(entry.processedByAI).toBe(false);
    expect(entry.unifiedCode).toBe('[ESPA-SEATED_ROW-GIRONDA_01]');
  });

  it('inferStackWeightsFromFirstPlates intuye torres no lineales desde los primeros 3-4 cabezales', () => {
    const stack5_15 = inferStackWeightsFromFirstPlates('5, 15, 30, 45', 8);
    expect(stack5_15).toEqual([5, 15, 30, 45, 60, 75, 90, 105]);

    const stack5_20 = inferStackWeightsFromFirstPlates('5, 25, 45', 6);
    expect(stack5_20).toEqual([5, 25, 45, 65, 85, 105]);
  });
});
