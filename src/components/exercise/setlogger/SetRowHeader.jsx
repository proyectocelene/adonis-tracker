import React from 'react';
import { safeVibrate } from '@adonis/engine/utils/setLoggerHelpers.js';

const SET_TYPE_CYCLE = ['normal', 'dropset', 'superset'];

export default function SetRowHeader({
  setNum,
  setType = 'normal',
  isDone,
  prevVal = {},
  isUnilateral,
  prevLocation,
  overloadTarget,
  completedBadge,
  handleSanitizedChange,
  handleSetChange
}) {
  const handleCycleSetType = () => {
    if (typeof handleSetChange !== 'function') return;
    safeVibrate(12);
    const idx = SET_TYPE_CYCLE.indexOf(setType);
    const nextType = SET_TYPE_CYCLE[(idx + 1) % SET_TYPE_CYCLE.length];
    handleSetChange(setNum, 'setType', nextType);
  };

  const badgeLabel = setType === 'dropset' ? `D${setNum}` : setType === 'superset' ? `SS${setNum}` : `S${setNum}`;
  const badgeBg = isDone
    ? 'var(--accent-emerald)'
    : setType === 'dropset'
      ? 'var(--accent-amber-subtle)'
      : setType === 'superset'
        ? 'rgba(167, 139, 250, 0.2)'
        : 'var(--bg-surface-elevated)';
  const badgeColor = isDone
    ? '#000000'
    : setType === 'dropset'
      ? 'var(--accent-amber)'
      : setType === 'superset'
        ? '#c4b5fd'
        : 'var(--text-main)';
  const badgeBorder = setType === 'dropset'
    ? '1px solid var(--accent-amber)'
    : setType === 'superset'
      ? '1px solid #a78bfa'
      : '1px solid transparent';
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottom: '1px solid var(--border-subtle)',
      paddingBottom: '3px',
      gap: '5px'
    }}>
      {/* GUÍA PASADA (CLICKABLE AUTO-FILL TÁCTIL) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
        <button
          type="button"
          onClick={handleCycleSetType}
          title="Toca para alternar: Normal (S) → Drop Set (D) → Superserie (SS)"
          className="font-mono-tech tactile-btn"
          style={{
            background: badgeBg,
            color: badgeColor,
            border: badgeBorder,
            borderRadius: '5px',
            padding: '1px 6px',
            fontSize: '9.5px',
            fontWeight: '900',
            cursor: 'pointer'
          }}
        >
          {badgeLabel}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!prevVal.weight && !prevVal.reps && !prevVal.repsL && !prevVal.repsR) return;
            safeVibrate(15);
            const updates = {};
            if (prevVal.weight) updates.weight = String(prevVal.weight);
            if (isUnilateral) {
              if (prevVal.repsL) updates.repsL = String(prevVal.repsL);
              if (prevVal.repsR) updates.repsR = String(prevVal.repsR);
              updates.reps = String(prevVal.reps || prevVal.repsR || prevVal.repsL || '10');
            } else {
              if (prevVal.reps) updates.reps = String(prevVal.reps);
            }
            if (prevVal.rpe) updates.rpe = String(prevVal.rpe);
            handleSanitizedChange(setNum, updates);
          }}
          className="font-mono-tech tactile-btn"
          title={prevVal.weight ? "Toca para autollenar con la carga y reps de la sesión anterior" : "Sin registro anterior"}
          style={{
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '5px',
            padding: '1px 6px',
            color: 'var(--text-muted)',
            fontSize: '10px',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            cursor: prevVal.weight ? 'pointer' : 'default',
            transition: 'all 0.15s ease'
          }}
        >
          <span style={{ fontSize: '9px', opacity: 0.8 }}>Prev:</span>
          <strong style={{ color: 'var(--text-main)', fontWeight: '700' }}>
            {prevVal.weight 
              ? `${prevVal.weight}# × ${
                  isUnilateral && ((prevVal.repsL && prevVal.repsL !== 'null') || (prevVal.repsR && prevVal.repsR !== 'null'))
                    ? `I:${prevVal.repsL || prevVal.reps} D:${prevVal.repsR || prevVal.reps}`
                    : `${prevVal.reps || prevVal.repsR || prevVal.repsL || '—'}r`
                }` 
              : '—'}
          </strong>
          {prevVal.weight && <span style={{ fontSize: '8.5px', color: 'var(--accent-blue)', opacity: 0.9 }}>⚡</span>}
          {prevLocation && (
            <span style={{
              fontSize: '8.5px',
              background: 'var(--bg-surface)',
              color: 'var(--accent-cyan)',
              padding: '0 3px',
              borderRadius: '3px',
              fontWeight: '700'
            }} title={`Sesión pasada hecha en: ${prevLocation}`}>
              ({prevLocation.includes('Planta') ? prevLocation.replace('Planta ', 'P.') : prevLocation})
            </span>
          )}
        </button>
      </div>

      {/* META O PR (CLICKABLE AUTO-FILL TÁCTIL) */}
      {overloadTarget && !isDone && (
        <button
          type="button"
          onClick={() => {
            safeVibrate(15);
            const updates = {};
            const targetW = overloadTarget.suggestedWeight ?? overloadTarget.targetWeight;
            const targetR = overloadTarget.suggestedReps ?? overloadTarget.targetReps;
            if (targetW) updates.weight = String(targetW);
            if (targetR) {
              updates.reps = String(targetR);
              if (isUnilateral) {
                updates.repsL = String(targetR);
                updates.repsR = String(targetR);
              }
            }
            handleSanitizedChange(setNum, updates);
          }}
          className="font-mono-tech tactile-btn"
          title="Toca para aplicar la meta científica de sobrecarga"
          style={{ 
            color: overloadTarget.isLoadAdjustment ? 'var(--accent-amber)' : 'var(--accent-cyan)', 
            fontSize: '9.5px', 
            fontWeight: '800', 
            whiteSpace: 'nowrap',
            background: overloadTarget.isLoadAdjustment ? 'var(--accent-amber-subtle)' : 'var(--accent-cyan-subtle)',
            padding: '1px 6px',
            borderRadius: '5px',
            border: `1px solid ${overloadTarget.isLoadAdjustment ? 'var(--accent-amber)' : 'var(--accent-cyan)'}`,
            flexShrink: 0,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px'
          }}
        >
          <span>🎯 {overloadTarget.shortText}</span>
          <span style={{ fontSize: '8px', opacity: 0.8 }}>⚡</span>
        </button>
      )}
      {isDone && completedBadge && (
        <span className="font-mono-tech" style={{ 
          color: completedBadge.color,
          background: 'var(--bg-surface)',
          border: `1px solid ${completedBadge.border}`,
          fontSize: '9.5px', 
          fontWeight: '800', 
          whiteSpace: 'nowrap', 
          padding: '1px 5px',
          borderRadius: '5px',
          flexShrink: 0 
        }}>
          {completedBadge.text}
        </span>
      )}
    </div>
  );
}
