import React, { useMemo, useState } from 'react';
import Model from 'react-body-highlighter';
import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import {
  buildWeeklyMuscleFatigueMap,
  classifyMuscleFatigue,
  getMuscleLabel
} from '../../utils/muscleFatigueMap';

/**
 * Mapa Muscular Visual de Fatiga y Recuperación (últimos 7 días),
 * construido sobre `react-body-highlighter` (MIT) con estética OLED Cyber-Clinical.
 */
export default function MuscleRecoveryMapCard({ workoutHistory = [] }) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [selectedSlug, setSelectedSlug] = useState(null);

  const mapData = useMemo(
    () => buildWeeklyMuscleFatigueMap(workoutHistory, { windowDays: 7 }),
    [workoutHistory]
  );

  const selectedInfo = useMemo(() => {
    if (!selectedSlug) return null;
    const sets = mapData.setsBySlug[selectedSlug] || 0;
    const status = classifyMuscleFatigue(sets);
    return {
      slug: selectedSlug,
      muscleName: getMuscleLabel(selectedSlug),
      sets,
      statusLabel: status.label,
      color: status.color
    };
  }, [selectedSlug, mapData.setsBySlug]);

  const handleMuscleClick = ({ muscle }) => {
    if (muscle) setSelectedSlug(muscle);
  };

  return (
    <div
      className="card"
      style={{
        padding: '14px 16px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '18px'
      }}
    >
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        style={{
          width: '100%',
          background: 'transparent',
          border: 'none',
          padding: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          textAlign: 'left'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Activity size={16} color="var(--accent-emerald)" />
          <div>
            <h3 style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-main)', fontWeight: '800' }}>
              Mapa Muscular de Fatiga (7 días)
            </h3>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>
              Toca cualquier músculo para ver series efectivas y estado
            </span>
          </div>
        </div>
        {isExpanded ? <ChevronUp size={16} color="var(--text-muted)" /> : <ChevronDown size={16} color="var(--text-muted)" />}
      </button>

      {isExpanded && (
        <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Leyenda de intensidad */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '10.5px', fontWeight: '700', color: 'var(--text-secondary)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#1e293b', display: 'inline-block' }} /> Fresco
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#38bdf8', display: 'inline-block' }} /> Activo (1–9s)
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#00e676', display: 'inline-block' }} /> Óptimo (10–16s)
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#ffb300', display: 'inline-block' }} /> Alto (17+s)
            </span>
          </div>

          {/* Siluetas Frontal y Posterior lado a lado */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Model
                type="anterior"
                data={mapData.highlighterData}
                bodyColor="#1e293b"
                highlightedColors={['#38bdf8', '#00e676', '#ffb300']}
                onClick={handleMuscleClick}
                style={{ width: '100%', maxWidth: '155px', padding: '4px' }}
              />
              <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: '700' }}>Frontal</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Model
                type="posterior"
                data={mapData.highlighterData}
                bodyColor="#1e293b"
                highlightedColors={['#38bdf8', '#00e676', '#ffb300']}
                onClick={handleMuscleClick}
                style={{ width: '100%', maxWidth: '155px', padding: '4px' }}
              />
              <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: '700' }}>Posterior</span>
            </div>
          </div>

          {/* Detalle del músculo seleccionado */}
          {selectedInfo && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                background: 'var(--bg-surface-secondary)',
                border: `1px solid ${selectedInfo.color}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px'
              }}
            >
              <div>
                <div style={{ fontSize: '12px', fontWeight: '800', color: 'var(--text-main)' }}>
                  {selectedInfo.muscleName}
                </div>
                <div style={{ fontSize: '10.5px', fontWeight: '700', color: selectedInfo.color }}>
                  {selectedInfo.statusLabel}
                </div>
              </div>
              <span className="font-mono-tech" style={{ fontSize: '13px', fontWeight: '900', color: selectedInfo.color }}>
                {selectedInfo.sets} series
              </span>
            </div>
          )}

          {/* Top chips de volumen semanal */}
          {mapData.breakdown.length > 0 && (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {mapData.breakdown.slice(0, 6).map((m) => (
                <button
                  key={m.slug}
                  type="button"
                  onClick={() => setSelectedSlug(m.slug)}
                  className="font-mono-tech"
                  style={{
                    padding: '4px 8px',
                    borderRadius: '8px',
                    border: `1px solid ${m.color}`,
                    background: 'var(--bg-surface-secondary)',
                    color: m.color,
                    fontSize: '10.5px',
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  {m.label}: {m.sets}s
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
