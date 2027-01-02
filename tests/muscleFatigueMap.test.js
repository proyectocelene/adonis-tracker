import { describe, it, expect } from 'vitest';
import {
  mapMuscleGroupToSlugs,
  classifyMuscleFatigue,
  buildWeeklyMuscleFatigueMap
} from '../src/utils/muscleFatigueMap.js';

describe('muscleFatigueMap', () => {
  it('mapea grupos musculares en español a slugs de react-body-highlighter', () => {
    expect(mapMuscleGroupToSlugs('Pecho Esternal')).toContain('chest');
    expect(mapMuscleGroupToSlugs('Isquiotibiales (Máximo Estiramiento)')).toContain('hamstring');
    expect(mapMuscleGroupToSlugs('Espalda Alta / Dorsal')).toContain('upper-back');
    expect(mapMuscleGroupToSlugs('Glúteos y Cadera')).toContain('gluteal');
  });

  it('clasifica volumen semanal en niveles de fatiga/recuperación', () => {
    expect(classifyMuscleFatigue(0).tier).toBe('fresh');
    expect(classifyMuscleFatigue(6).tier).toBe('active');
    expect(classifyMuscleFatigue(12).tier).toBe('optimal');
    expect(classifyMuscleFatigue(18).tier).toBe('fatigued');
  });

  it('agrega series efectivas de los últimos 7 días ignorando calentamientos y sesiones viejas', () => {
    const nowMs = new Date('2027-01-02T12:00:00Z').getTime();
    const history = [
      {
        id: 'recent_1',
        timestamp: '2027-01-01T10:00:00Z',
        exercises: {
          ex1: {
            name: 'Press de Pecho',
            muscleGroup: 'Pecho',
            w1: { weight: '60', reps: '12', isWarmup: true, completed: true },
            1: { weight: '100', reps: '10', completed: true },
            2: { weight: '100', reps: '10', completed: true },
            3: { weight: '100', reps: '9', completed: true }
          }
        }
      },
      {
        id: 'old_1',
        timestamp: '2026-12-10T10:00:00Z',
        exercises: {
          ex1: {
            muscleGroup: 'Pecho',
            sets: { 1: { weight: '100', reps: '10', completed: true } }
          }
        }
      }
    ];

    const res = buildWeeklyMuscleFatigueMap(history, { windowDays: 7, nowMs });
    expect(res.setsBySlug.chest).toBe(3);
    expect(res.highlighterData.length).toBe(1);
    expect(res.highlighterData[0].muscles).toEqual(['chest']);
  });
});
