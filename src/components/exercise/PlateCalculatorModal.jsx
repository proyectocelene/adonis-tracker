import React, { useState, useMemo, useEffect } from 'react';
import { X, Check, Layers, Disc, Dumbbell, Settings2, RotateCcw } from 'lucide-react';

/**
 * Calculadora Compacta de Carga (Fase 6D)
 * - 1 pantalla intuitiva sin listas largas.
 * - Modo oscuro nativo con tokens CSS del tema (`var(--bg-surface)`, `var(--bg-card)`, `var(--text-main)`).
 * - Soporta Torre de Placas (grid 1-toque), Discos por Lado (botones táctiles) y Mancuernas (por lado).
 */
export default function PlateCalculatorModal({
  isOpen,
  onClose,
  initialWeight = 0,
  initialExerciseType = '',
  exerciseName = '',
  machineConfig = null,
  onApplyWeight,
  onOpenMachineConfig
}) {
  const lowerName = (exerciseName || '').toLowerCase();
  const inferredMode = useMemo(() => {
    if (machineConfig?.type === 'plates') return 'plates';
    if (machineConfig?.type === 'dumbbells' || initialExerciseType === 'mancuerna') return 'dumbbells';
    if (machineConfig?.type === 'stack') return 'stack';
    if (initialExerciseType === 'prensa' || initialExerciseType === 'hack' || initialExerciseType === 'barra' || initialExerciseType === 'smith') {
      return 'plates';
    }
    if (/prensa|leg press|hack|smith|barra|rumano|deadlift/i.test(lowerName)) return 'plates';
    if (/mancuerna|dumbbell/i.test(lowerName)) return 'dumbbells';
    return 'stack';
  }, [machineConfig?.type, initialExerciseType, lowerName]);

  const [mode, setMode] = useState(inferredMode);
  const [unit, setUnit] = useState('lbs');
  const [baseWeight, setBaseWeight] = useState(() => {
    if (machineConfig?.baseWeight !== undefined) return Number(machineConfig.baseWeight) || 0;
    if (lowerName.includes('prensa') || lowerName.includes('leg press')) return 100;
    if (lowerName.includes('hack')) return 75;
    if (lowerName.includes('smith')) return 20;
    if (lowerName.includes('barra')) return 45;
    return 0;
  });
  const [targetWeight, setTargetWeight] = useState(() => parseFloat(initialWeight) || 0);
  const [useMicro, setUseMicro] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setMode(inferredMode);
    setTargetWeight(parseFloat(initialWeight) || 0);
    setUseMicro(false);
    if (machineConfig?.baseWeight !== undefined) {
      setBaseWeight(Number(machineConfig.baseWeight) || 0);
    }
  }, [isOpen, inferredMode, initialWeight, machineConfig?.baseWeight]);

  // Pesos reales de torre de placas
  const stackWeights = useMemo(() => {
    if (Array.isArray(machineConfig?.availableWeights) && machineConfig.availableWeights.length > 0) {
      return Array.from(new Set(machineConfig.availableWeights.map(Number).filter(n => !isNaN(n) && n > 0))).sort((a, b) => a - b);
    }
    if (machineConfig?.stackPreset === 'two_tens_then_twenty') {
      return [10, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240];
    }
    const fp = parseFloat(machineConfig?.firstPlate) || (unit === 'kg' ? 5 : 10);
    const step = parseFloat(machineConfig?.plateStep) || (unit === 'kg' ? 5 : 10);
    return Array.from({ length: 16 }, (_, i) => Math.round((fp + i * step) * 10) / 10);
  }, [machineConfig, unit]);

  const microStep = parseFloat(machineConfig?.microWeight) || 0;
  const availablePlates = useMemo(() => {
    if (unit === 'kg') return [25, 20, 15, 10, 5, 2.5, 1.25];
    if (Array.isArray(machineConfig?.availablePlates) && machineConfig.availablePlates.length > 0) {
      return [...machineConfig.availablePlates].sort((a, b) => b - a);
    }
    return [45, 35, 25, 10, 5, 2.5];
  }, [unit, machineConfig?.availablePlates]);

  const plateBreakdown = useMemo(() => {
    const net = Math.max(0, (parseFloat(targetWeight) || 0) - (parseFloat(baseWeight) || 0));
    let rem = net / 2;
    const parts = [];
    for (const p of availablePlates) {
      if (rem >= p) {
        const count = Math.floor(rem / p);
        parts.push({ plate: p, count });
        rem = Math.round((rem - count * p) * 100) / 100;
      }
    }
    return { perSide: Math.round((net / 2) * 10) / 10, parts, remainder: rem };
  }, [targetWeight, baseWeight, availablePlates]);

  const dumbbellOptionsPerSide = useMemo(() => {
    const maxPerSide = parseFloat(machineConfig?.maxWeightPerSide) || 50;
    const step = (parseFloat(machineConfig?.dumbbellStep) || 10) / 2;
    const list = [];
    for (let w = 10; w <= maxPerSide; w += Math.max(2.5, step)) {
      list.push(w);
    }
    return list;
  }, [machineConfig?.maxWeightPerSide, machineConfig?.dumbbellStep]);

  if (!isOpen) return null;

  const finalWeight = mode === 'stack'
    ? Math.round(((parseFloat(targetWeight) || 0) + (useMicro ? microStep : 0)) * 10) / 10
    : Math.round((parseFloat(targetWeight) || 0) * 10) / 10;
  const lbsToApply = unit === 'kg' ? Math.round(finalWeight * 2.20462) : finalWeight;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: 'var(--bg-surface)',
          color: 'var(--text-main)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '18px',
          padding: '14px',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '900', color: 'var(--text-main)' }}>
              🧮 Calculadora Rápida de Carga
            </h3>
            {exerciseName && (
              <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {exerciseName}
              </p>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setUnit(u => (u === 'lbs' ? 'kg' : 'lbs'))}
              className="font-mono-tech"
              style={{
                padding: '4px 8px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-card)',
                color: 'var(--accent-blue)',
                fontSize: '11px',
                fontWeight: '900',
                cursor: 'pointer'
              }}
            >
              {unit.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar calculadora"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-card)',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* TABS DE APARATO */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px', background: 'var(--bg-surface-secondary)', padding: '4px', borderRadius: '11px', border: '1px solid var(--border-subtle)' }}>
          {[
            { id: 'stack', label: 'Placas', Icon: Layers },
            { id: 'plates', label: 'Discos', Icon: Disc },
            { id: 'dumbbells', label: 'Mancuernas', Icon: Dumbbell }
          ].map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                style={{
                  padding: '7px 4px',
                  borderRadius: '8px',
                  border: 'none',
                  background: active ? 'var(--accent-blue)' : 'transparent',
                  color: active ? '#ffffff' : 'var(--text-muted)',
                  fontSize: '11px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px'
                }}
              >
                <Icon size={13} /> {label}
              </button>
            );
          })}
        </div>

        {/* RESULTADO CENTRAL */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '12px',
          padding: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div>
            <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted)', display: 'block' }}>
              PESO TOTAL SELECCIONADO
            </span>
            <strong className="font-mono-tech" style={{ fontSize: '24px', fontWeight: '900', color: 'var(--accent-emerald)' }}>
              {finalWeight} <span style={{ fontSize: '13px' }}>{unit}</span>
            </strong>
            {unit === 'kg' && (
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginLeft: '6px' }}>
                (≈ {lbsToApply} lbs)
              </span>
            )}
          </div>
          {mode === 'plates' && (
            <button
              type="button"
              onClick={() => setTargetWeight(baseWeight)}
              style={{
                padding: '6px 9px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface-secondary)',
                color: 'var(--text-muted)',
                fontSize: '10.5px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <RotateCcw size={12} /> Vaciar
            </button>
          )}
        </div>

        {/* MODO 1: TORRE DE PLACAS (GRID 1-TOQUE) */}
        {mode === 'stack' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {microStep > 0 && (
              <button
                type="button"
                onClick={() => setUseMicro(v => !v)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '9px',
                  border: useMicro ? '1.5px solid var(--accent-amber)' : '1px solid var(--border-subtle)',
                  background: useMicro ? 'var(--accent-amber-subtle)' : 'var(--bg-card)',
                  color: useMicro ? 'var(--accent-amber)' : 'var(--text-secondary)',
                  fontSize: '11px',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                {useMicro ? `✓ Micro-pesa activa (+${microStep} ${unit})` : `+ Agregar micro-pesa (+${microStep} ${unit})`}
              </button>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
              {stackWeights.map(w => {
                const selected = Math.abs((parseFloat(targetWeight) || 0) - w) < 0.1;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setTargetWeight(w)}
                    className="font-mono-tech"
                    style={{
                      minHeight: '40px',
                      borderRadius: '9px',
                      border: selected ? '1.5px solid var(--accent-blue)' : '1px solid var(--border-subtle)',
                      background: selected ? 'var(--accent-blue-light)' : 'var(--bg-card)',
                      color: selected ? 'var(--accent-blue)' : 'var(--text-main)',
                      fontSize: '12.5px',
                      fontWeight: '900',
                      cursor: 'pointer'
                    }}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* MODO 2: DISCOS POR LADO */}
        {mode === 'plates' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <span style={{ fontSize: '10.5px', fontWeight: '800', color: 'var(--text-muted)' }}>Base / Trineo:</span>
              <div style={{ display: 'flex', gap: '4px' }}>
                {[0, 20, 45, 75, 100].map(b => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBaseWeight(b)}
                    className="font-mono-tech"
                    style={{
                      padding: '4px 7px',
                      borderRadius: '7px',
                      border: baseWeight === b ? '1.5px solid var(--accent-blue)' : '1px solid var(--border-subtle)',
                      background: baseWeight === b ? 'var(--accent-blue-light)' : 'var(--bg-card)',
                      color: baseWeight === b ? 'var(--accent-blue)' : 'var(--text-muted)',
                      fontSize: '10.5px',
                      fontWeight: '800',
                      cursor: 'pointer'
                    }}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
              {availablePlates.map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setTargetWeight(prev => Math.max(baseWeight, (parseFloat(prev) || baseWeight) + p * 2))}
                  className="font-mono-tech"
                  style={{
                    minHeight: '42px',
                    borderRadius: '9px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-main)',
                    fontSize: '12px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  +{p} <span style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>(×2)</span>
                </button>
              ))}
            </div>

            <div style={{
              background: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '8px 10px',
              fontSize: '11px',
              color: 'var(--text-secondary)'
            }}>
              <strong style={{ color: 'var(--text-main)' }}>Por lado ({plateBreakdown.perSide} {unit}):</strong>{' '}
              {plateBreakdown.parts.length > 0
                ? plateBreakdown.parts.map(x => `${x.count}×${x.plate}`).join(' + ')
                : 'Solo base / trineo'}
            </div>
          </div>
        )}

        {/* MODO 3: MANCUERNAS */}
        {mode === 'dumbbells' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
            {dumbbellOptionsPerSide.map(perSide => {
              const total = perSide * 2;
              const selected = Math.abs((parseFloat(targetWeight) || 0) - total) < 0.1;
              return (
                <button
                  key={perSide}
                  type="button"
                  onClick={() => setTargetWeight(total)}
                  className="font-mono-tech"
                  style={{
                    minHeight: '42px',
                    borderRadius: '9px',
                    border: selected ? '1.5px solid var(--accent-blue)' : '1px solid var(--border-subtle)',
                    background: selected ? 'var(--accent-blue-light)' : 'var(--bg-card)',
                    color: selected ? 'var(--accent-blue)' : 'var(--text-main)',
                    fontSize: '11.5px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  {perSide}×2 <span style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>({total})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* ACCIONES */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
          {onOpenMachineConfig && (
            <button
              type="button"
              onClick={onOpenMachineConfig}
              style={{
                padding: '10px 12px',
                borderRadius: '11px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-card)',
                color: 'var(--text-secondary)',
                fontSize: '11.5px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <Settings2 size={14} /> Calibrar
            </button>
          )}
          <button
            type="button"
            onClick={() => onApplyWeight && onApplyWeight(lbsToApply)}
            style={{
              flex: 1,
              minHeight: '44px',
              borderRadius: '11px',
              border: 'none',
              background: 'var(--accent-emerald)',
              color: '#000000',
              fontSize: '13px',
              fontWeight: '900',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <Check size={16} strokeWidth={3} /> Aplicar {lbsToApply} lbs
          </button>
        </div>
      </div>
    </div>
  );
}
