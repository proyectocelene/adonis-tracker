import React, { useState } from 'react';
import { Check, X, Sparkles } from 'lucide-react';
import { useSyncedStore } from '../../../hooks/useSyncedStore';
import { buildMachineInboxEntry } from '../../../utils/machineNotesHelper';

export default function QuickMachineNoteBar({
  exercise,
  exerciseData = {},
  machineConfig = null,
  onUpdateExerciseMeta,
  onClose
}) {
  const [machineInbox, setMachineInbox] = useSyncedStore('coachv2_machine_inbox', []);
  const [noteText, setNoteText] = useState(exerciseData?.machineFieldNote || '');
  const [floor, setFloor] = useState(machineConfig?.floor || '');
  const [machineCount, setMachineCount] = useState(machineConfig?.machineCount || '');
  const [weightsInput, setWeightsInput] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  const handleSaveNote = () => {
    const cleanText = noteText.trim();
    if (!cleanText && !weightsInput.trim()) return;

    const entry = buildMachineInboxEntry({
      exercise,
      text: cleanText || `Placas: ${weightsInput.trim()}`,
      floor,
      machineCount,
      availableWeightsInput: weightsInput
    });

    // 1. Guardar referencia en la sesión actual del ejercicio
    if (onUpdateExerciseMeta) {
      const summaryParts = [
        entry.text,
        entry.floor ? `[${entry.floor}]` : '',
        entry.machineCount ? `(${entry.machineCount})` : '',
        entry.parsedWeights.length > 0 ? `Placas: ${entry.parsedWeights.join(', ')}` : ''
      ].filter(Boolean);
      onUpdateExerciseMeta({
        machineFieldNote: summaryParts.join(' · '),
        machineFieldNoteUpdatedAt: entry.createdAt
      });
    }

    // 2. Encolar en Firestore (`coachv2_machine_inbox`) para organización inteligente por IA/MCP
    setMachineInbox(prev => {
      const list = Array.isArray(prev) ? prev : [];
      return [entry, ...list].slice(0, 200);
    });

    setSavedBanner(true);
    setTimeout(() => {
      setSavedBanner(false);
      if (onClose) onClose();
    }, 900);
  };

  const pendingForThisEx = Array.isArray(machineInbox)
    ? machineInbox.filter(n => n && !n.processedByAI && (n.unifiedCode === exercise?.unifiedCode || n.exerciseName === exercise?.name)).length
    : 0;

  return (
    <div style={{
      background: 'var(--bg-surface-secondary)',
      border: '1px solid var(--accent-blue)',
      borderRadius: '10px',
      padding: '8px 10px',
      marginBottom: '8px',
      display: 'flex',
      flexDirection: 'column',
      gap: '6px'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
        <span style={{ fontSize: '10.5px', fontWeight: '900', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <Sparkles size={12} /> Nota rápida de máquina (IA)
          {pendingForThisEx > 0 && (
            <span style={{ fontSize: '9px', background: 'var(--accent-blue-light)', padding: '1px 5px', borderRadius: '6px' }}>
              {pendingForThisEx} pendiente{pendingForThisEx > 1 ? 's' : ''}
            </span>
          )}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px', display: 'flex' }}
            aria-label="Cerrar nota rápida de máquina"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <textarea
        rows={2}
        value={noteText}
        onChange={(e) => setNoteText(e.target.value)}
        placeholder="Ej. Remo sentado sin apoyo en pecho, placas 10, 30, 50, 70, planta baja, es la única máquina..."
        style={{
          width: '100%',
          boxSizing: 'border-box',
          borderRadius: '8px',
          border: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)',
          color: 'var(--text-main)',
          padding: '6px 8px',
          fontSize: '11.5px',
          fontWeight: '600',
          resize: 'vertical'
        }}
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
        {['Planta Baja', 'Planta Alta'].map(fl => (
          <button
            key={fl}
            type="button"
            onClick={() => setFloor(prev => (prev === fl ? '' : fl))}
            style={{
              padding: '3px 7px',
              borderRadius: '6px',
              fontSize: '9.5px',
              fontWeight: '800',
              cursor: 'pointer',
              border: floor === fl ? '1px solid var(--accent-blue)' : '1px solid var(--border-subtle)',
              background: floor === fl ? 'var(--accent-blue-light)' : 'var(--bg-card)',
              color: floor === fl ? 'var(--accent-blue)' : 'var(--text-muted)'
            }}
          >
            📍 {fl}
          </button>
        ))}

        {[
          { id: 'única', label: '1 sola máquina' },
          { id: 'múltiples', label: 'Varias' }
        ].map(opt => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setMachineCount(prev => (prev === opt.id ? '' : opt.id))}
            style={{
              padding: '3px 7px',
              borderRadius: '6px',
              fontSize: '9.5px',
              fontWeight: '800',
              cursor: 'pointer',
              border: machineCount === opt.id ? '1px solid var(--accent-emerald)' : '1px solid var(--border-subtle)',
              background: machineCount === opt.id ? 'var(--accent-emerald-subtle)' : 'var(--bg-card)',
              color: machineCount === opt.id ? 'var(--accent-emerald)' : 'var(--text-muted)'
            }}
          >
            {opt.label}
          </button>
        ))}

        <input
          type="text"
          value={weightsInput}
          onChange={(e) => setWeightsInput(e.target.value)}
          placeholder="Placas (ej. 10, 30, 50, 70)"
          className="font-mono-tech"
          style={{
            flex: 1,
            minWidth: '130px',
            padding: '4px 7px',
            borderRadius: '6px',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            color: 'var(--text-main)',
            fontSize: '10px',
            fontWeight: '700'
          }}
        />

        <button
          type="button"
          onClick={handleSaveNote}
          style={{
            padding: '4px 10px',
            borderRadius: '7px',
            border: 'none',
            background: savedBanner ? 'var(--accent-emerald)' : 'var(--accent-blue)',
            color: '#ffffff',
            fontSize: '10.5px',
            fontWeight: '900',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px'
          }}
        >
          <Check size={12} strokeWidth={3} />
          {savedBanner ? 'Guardada ✓' : 'Guardar'}
        </button>
      </div>
    </div>
  );
}
