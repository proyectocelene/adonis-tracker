import React, { useState, useMemo, useEffect } from 'react';
import { X, Check, Layers, Disc, Dumbbell, Settings2, RotateCcw } from 'lucide-react';

const PLATE_COLORS = {
  45: { bg: '#2563eb', height: 48, label: '45' },
  35: { bg: '#eab308', height: 42, label: '35' },
  25: { bg: '#16a34a', height: 36, label: '25' },
  20: { bg: '#2563eb', height: 44, label: '20' },
  15: { bg: '#eab308', height: 38, label: '15' },
  10: { bg: '#94a3b8', height: 30, label: '10' },
  5: { bg: '#ef4444', height: 24, label: '5' },
  2.5: { bg: '#cbd5e1', height: 18, label: '2.5' },
  1.25: { bg: '#64748b', height: 15, label: '1.25' }
};

/**
 * Calculadora SkeuomÃ³rfica de Carga (Fase 6D)
 * - Torre de placas visual numerada (#1, #2, #3, #4...) con pin selector para contar barras fÃ¡cilmente.
 * - Visualizador de barra/trineo con discos de colores por lado.
 * - Visualizador de par de mancuernas.
 * - 100% compatible con modo oscuro nativo.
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
    if (['prensa', 'hack', 'barra', 'smith'].includes(initialExerciseType)) return 'plates';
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

  // Torres de placas ordenadas de arriba (#1) hacia abajo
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

  const selectedBase = parseFloat(targetWeight) || 0;
  const activeStackIdx = stackWeights.findIndex(w => Math.abs(w - selectedBase) < 0.1);
  const finalWeight = mode === 'stack'
    ? Math.round((selectedBase + (useMicro ? microStep : 0)) * 10) / 10
    : Math.round(selectedBase * 10) / 10;
  const lbsToApply = unit === 'kg' ? Math.round(finalWeight * 2.20462) : finalWeight;

  // Lista plana de discos por lado para el visualizador skeuomÃ³rfico
  const visualPlatesPerSide = [];
  plateBreakdown.parts.forEach(({ plate, count }) => {
    for (let i = 0; i < count; i++) visualPlatesPerSide.push(plate);
  });

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.74)',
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
          maxWidth: '430px',
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: 'var(--bg-surface)',
          color: 'var(--text-main)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '18px',
          padding: '14px',
          boxShadow: '0 20px 44px rgba(0, 0, 0, 0.5)',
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
              ðŸ‹ï¸ Selector Visual de Carga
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

        {/* TABS */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px', background: 'var(--bg-surface-secondary)', padding: '4px', borderRadius: '11px', border: '1px solid var(--border-subtle)' }}>
          {[
            { id: 'stack', label: 'Torre Placas', Icon: Layers },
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

        {/* DISPLAY PRINCIPAL */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '12px',
          padding: '10px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div>
            <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted)', display: 'block' }}>
              {mode === 'stack' && activeStackIdx >= 0
                ? `BARRA #${activeStackIdx + 1}${useMicro && microStep > 0 ? ` + MICRO ${microStep}` : ''}`
                : 'CARGA SELECCIONADA'}
            </span>
            <strong className="font-mono-tech" style={{ fontSize: '24px', fontWeight: '900', color: 'var(--accent-emerald)' }}>
              {finalWeight} <span style={{ fontSize: '13px' }}>{unit}</span>
            </strong>
            {unit === 'kg' && (
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginLeft: '6px' }}>
                (â‰ˆ {lbsToApply} lbs)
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

        {/* MODO 1: TORRE DE PLACAS SKEUOMÃ“RFICA (BARRAS NUMERADAS #1, #2, #3...) */}
        {mode === 'stack' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
                {useMicro ? `ðŸŸ¡ Pesa adicional montada (+${microStep} ${unit})` : `+ Montar pesa adicional (+${microStep} ${unit})`}
              </button>
            )}

            <div style={{
              background: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '8px',
              maxHeight: '260px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}>
              {stackWeights.map((w, idx) => {
                const isSelected = activeStackIdx === idx;
                const isEngaged = activeStackIdx >= 0 && idx <= activeStackIdx;
                return (
                  <button
                    key={`${idx}_${w}`}
                    type="button"
                    onClick={() => setTargetWeight(w)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      borderRadius: '7px',
                      border: isSelected
                        ? '1.5px solid var(--accent-amber)'
                        : '1px solid var(--border-subtle)',
                      background: isSelected
                        ? 'linear-gradient(90deg, rgba(245, 158, 11, 0.25) 0%, var(--bg-card) 100%)'
                        : (isEngaged ? 'rgba(59, 130, 246, 0.14)' : 'var(--bg-card)'),
                      cursor: 'pointer',
                      transition: 'all 0.12s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="font-mono-tech" style={{
                        minWidth: '26px',
                        fontSize: '10px',
                        fontWeight: '900',
                        color: isSelected ? 'var(--accent-amber)' : 'var(--text-muted)',
                        textAlign: 'left'
                      }}>
                        #{idx + 1}
                      </span>
                      {/* Orificio / Pin visual */}
                      <span style={{
                        width: isSelected ? '18px' : '8px',
                        height: '8px',
                        borderRadius: '999px',
                        background: isSelected ? 'var(--accent-amber)' : 'var(--bg-surface-secondary)',
                        border: isSelected ? '1px solid #fbbf24' : '1px solid var(--border-strong)',
                        boxShadow: isSelected ? '0 0 8px rgba(245, 158, 11, 0.65)' : 'none',
                        transition: 'all 0.12s ease'
                      }} />
                    </div>
                    <span className="font-mono-tech" style={{
                      fontSize: '13px',
                      fontWeight: '900',
                      color: isSelected ? 'var(--accent-amber)' : (isEngaged ? 'var(--text-main)' : 'var(--text-secondary)')
                    }}>
                      {w} {unit}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* MODO 2: BARRA / TRINEO SKEUOMÃ“RFICO CON DISCOS DE COLORES */}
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

            {/* VISUALIZADOR SKEUOMÃ“RFICO DE BARRA + DISCOS */}
            <div style={{
              background: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '12px 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: '68px',
              gap: '2px',
              overflowX: 'auto'
            }}>
              {/* Lado Izquierdo */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexDirection: 'row-reverse' }}>
                {visualPlatesPerSide.slice(0, 7).map((p, idx) => {
                  const cfg = PLATE_COLORS[p] || { bg: '#64748b', height: 28, label: String(p) };
                  return (
                    <div
                      key={`L_${idx}`}
                      title={`${p} ${unit}`}
                      style={{
                        width: '12px',
                        height: `${cfg.height}px`,
                        borderRadius: '3px',
                        background: cfg.bg,
                        border: '1px solid rgba(255,255,255,0.25)'
                      }}
                    />
                  );
                })}
              </div>
              {/* Barra Central */}
              <div style={{
                width: '56px',
                height: '8px',
                borderRadius: '4px',
                background: 'linear-gradient(180deg, #cbd5e1 0%, #64748b 100%)',
                margin: '0 3px',
                flexShrink: 0
              }} />
              {/* Lado Derecho */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                {visualPlatesPerSide.slice(0, 7).map((p, idx) => {
                  const cfg = PLATE_COLORS[p] || { bg: '#64748b', height: 28, label: String(p) };
                  return (
                    <div
                      key={`R_${idx}`}
                      title={`${p} ${unit}`}
                      style={{
                        width: '12px',
                        height: `${cfg.height}px`,
                        borderRadius: '3px',
                        background: cfg.bg,
                        border: '1px solid rgba(255,255,255,0.25)'
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
              {availablePlates.map(p => {
                const cfg = PLATE_COLORS[p] || { bg: '#64748b' };
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setTargetWeight(prev => Math.max(baseWeight, (parseFloat(prev) || baseWeight) + p * 2))}
                    className="font-mono-tech"
                    style={{
                      minHeight: '40px',
                      borderRadius: '9px',
                      border: '1px solid var(--border-subtle)',
                      borderLeft: `4px solid ${cfg.bg}`,
                      background: 'var(--bg-card)',
                      color: 'var(--text-main)',
                      fontSize: '12px',
                      fontWeight: '900',
                      cursor: 'pointer'
                    }}
                  >
                    +{p} <span style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>c/lado</span>
                  </button>
                );
              })}
            </div>

            <div style={{
              background: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '7px 10px',
              fontSize: '11px',
              color: 'var(--text-secondary)'
            }}>
              <strong style={{ color: 'var(--text-main)' }}>Por lado ({plateBreakdown.perSide} {unit}):</strong>{' '}
              {plateBreakdown.parts.length > 0
                ? plateBreakdown.parts.map(x => `${x.count}Ã—${x.plate}`).join(' + ')
                : 'Solo base / trineo'}
            </div>
          </div>
        )}

        {/* MODO 3: PAR DE MANCUERNAS SKEUOMÃ“RFICO */}
        {mode === 'dumbbells' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
            {dumbbellOptionsPerSide.map(perSide => {
              const total = perSide * 2;
              const selected = Math.abs(selectedBase - total) < 0.1;
              return (
                <button
                  key={perSide}
                  type="button"
                  onClick={() => setTargetWeight(total)}
                  className="font-mono-tech"
                  style={{
                    minHeight: '46px',
                    borderRadius: '10px',
                    border: selected ? '1.5px solid var(--accent-blue)' : '1px solid var(--border-subtle)',
                    background: selected ? 'var(--accent-blue-light)' : 'var(--bg-card)',
                    color: selected ? 'var(--accent-blue)' : 'var(--text-main)',
                    fontSize: '11.5px',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '1px'
                  }}
                >
                  <span>ðŸ‹ï¸ {perSide} c/u</span>
                  <span style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>Total {total}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* ACCIONES */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '2px' }}>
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
