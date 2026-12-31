import React, { useState, useMemo, useEffect } from 'react';
import { useSyncedStore } from '../hooks/useSyncedStore';
import { Scale } from 'lucide-react';
import { useModal } from './common/UIComponents';
import { getLocalTodayKey } from '../utils/uiSessionPersistence';
import { TIME_FRAMES } from './bodyweight/constants';
import WeightMetricsSummary from './bodyweight/WeightMetricsSummary';
import WeightEntryModal from './bodyweight/WeightEntryModal';
import WeightChartSection from './bodyweight/WeightChartSection';
import WeightHistoryList from './bodyweight/WeightHistoryList';
import BodyCompositionCard from './bodyweight/BodyCompositionCard';
import HealthConnectSyncCard from './bodyweight/HealthConnectSyncCard';
import BodyCompositionModal from './gamification/BodyCompositionModal';
import { normalizeBodyComposition } from '@adonis/engine/utils/gamificationCalculations.js';
import { useWorkoutHistory } from '../hooks/useWorkoutHistory';
import { updateNativeHomeWidget } from '../services/healthConnectService';

export default function BodyWeightView() {
  const [bodyMetrics, setBodyMetrics] = useSyncedStore('coachv2_body_metrics_history', []);
  const [preferredUnit, setPreferredUnit] = useSyncedStore('coachv2_weight_preferred_unit', 'kg');
  const [selectedTimeframe, setSelectedTimeframe] = useState('1m');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [showScaleModal, setShowScaleModal] = useState(false);

  // Estados sincronizados de báscula de bioimpedancia y metas Adonis
  const [bodyComposition, setBodyComposition] = useSyncedStore('coachv2_body_composition_data', {
    weightKg: 75.55,
    heightCm: 174,
    bodyFatPct: 23.0,
    fatMassKg: 17.38,
    skeletalMusclePct: 39.1,
    skeletalMuscleKg: 29.5,
    fatFreeMassKg: 58.17,
    waterPct: 53.7,
    waterKg: 40.6,
    visceralFat: 10,
    boneMassKg: 3.0,
    bmr: 1665,
    proteinPct: 18.7,
    obesityDegreePct: 15.5,
    metabolicAge: 34,
    realAge: 26,
    waistCm: null,
    shouldersCm: null,
    chestCm: null,
    armsCm: null
  });

  const [physiqueGoal, setPhysiqueGoal] = useSyncedStore('coachv2_physique_goal', {
    targetWeightKg: 66.5,
    targetFatPct: 12.0,
    muscleGainTargetKg: 2.0,
    goalType: 'recomposition'
  });

  const [workoutHistory] = useWorkoutHistory();

  // Form State
  const now = new Date();
  const defaultDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const defaultTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const [formWeight, setFormWeight] = useState('');
  const [formDate, setFormDate] = useState(defaultDateStr);
  const [formTime, setFormTime] = useState(defaultTimeStr);
  const [formMoment, setFormMoment] = useState('ayunas');
  const [formComment, setFormComment] = useState('');
  const [formUnit, setFormUnit] = useState(preferredUnit);

  // Campos opcionales de bioimpedancia para el pesaje
  const [formFatPct, setFormFatPct] = useState('');
  const [formMusclePct, setFormMusclePct] = useState('');
  const [formWaistCm, setFormWaistCm] = useState('');
  const [formShouldersCm, setFormShouldersCm] = useState('');

  const modal = useModal();

  // Reset Form
  const resetForm = () => {
    const freshDate = new Date();
    setFormWeight('');
    setFormDate(`${freshDate.getFullYear()}-${String(freshDate.getMonth() + 1).padStart(2, '0')}-${String(freshDate.getDate()).padStart(2, '0')}`);
    setFormTime(`${String(freshDate.getHours()).padStart(2, '0')}:${String(freshDate.getMinutes()).padStart(2, '0')}`);
    setFormMoment('ayunas');
    setFormComment('');
    setFormUnit(preferredUnit);
    setFormFatPct('');
    setFormMusclePct('');
    setFormWaistCm('');
    setFormShouldersCm('');
    setEditingEntryId(null);
    setShowAddForm(false);
  };

  // Open Edit Form
  const handleStartEdit = (entry) => {
    setEditingEntryId(entry.id);
    setFormWeight(entry.weight.toString());
    setFormDate(entry.date || entry.dateString || defaultDateStr);
    setFormTime(entry.time || '12:00');
    setFormMoment(entry.moment || 'general');
    setFormComment(entry.comment || '');
    setFormUnit(entry.unit || preferredUnit);
    setFormFatPct(entry.bodyFatPct != null ? entry.bodyFatPct.toString() : '');
    setFormMusclePct(entry.skeletalMusclePct != null ? entry.skeletalMusclePct.toString() : '');
    setFormWaistCm(entry.waistCm != null ? entry.waistCm.toString() : '');
    setFormShouldersCm(entry.shouldersCm != null ? entry.shouldersCm.toString() : '');
    setShowAddForm(true);
  };

  // Handle Submit Form
  const handleSaveWeight = (e) => {
    e.preventDefault();
    const parsedWeight = parseFloat(formWeight);
    if (isNaN(parsedWeight) || parsedWeight <= 0) {
      modal.showAlert({ title: "Peso inválido", message: "Por favor ingresa un peso numérico válido.", variant: "warning" });
      return;
    }

    const timestamp = new Date(`${formDate}T${formTime}:00`).toISOString();
    const dateFormatted = new Date(`${formDate}T${formTime}:00`).toLocaleDateString('es-ES', { 
      day: 'numeric', 
      month: 'short', 
      year: 'numeric' 
    });

    const parsedFat = parseFloat(formFatPct);
    const parsedMuscle = parseFloat(formMusclePct);
    const parsedWaist = parseFloat(formWaistCm);
    const parsedShoulders = parseFloat(formShouldersCm);

    const entryData = {
      id: editingEntryId || Date.now(),
      weight: parsedWeight,
      unit: formUnit,
      date: formDate,
      time: formTime,
      dateString: dateFormatted,
      timestamp,
      moment: formMoment,
      comment: formComment.trim(),
      ...(!isNaN(parsedFat) && parsedFat > 0 ? { bodyFatPct: parsedFat } : {}),
      ...(!isNaN(parsedMuscle) && parsedMuscle > 0 ? { skeletalMusclePct: parsedMuscle } : {}),
      ...(!isNaN(parsedWaist) && parsedWaist > 0 ? { waistCm: parsedWaist } : {}),
      ...(!isNaN(parsedShoulders) && parsedShoulders > 0 ? { shouldersCm: parsedShoulders } : {})
    };

    setBodyMetrics(prev => {
      const currentList = Array.isArray(prev) ? prev : [];
      let updated;
      if (editingEntryId) {
        updated = currentList.map(item => item.id === editingEntryId ? entryData : item);
      } else {
        updated = [entryData, ...currentList];
      }
      return updated.sort((a, b) => {
        const timeA = new Date(a.timestamp || a.date || a.id).getTime();
        const timeB = new Date(b.timestamp || b.date || b.id).getTime();
        return timeB - timeA;
      });
    });

    // Sincronizar automáticamente en bodyComposition
    const weightInKg = formUnit === 'lbs' ? parseFloat((parsedWeight / 2.20462).toFixed(2)) : parsedWeight;
    setBodyComposition(prev => normalizeBodyComposition({
      ...prev,
      weightKg: weightInKg,
      ...(!isNaN(parsedFat) && parsedFat > 0 ? { bodyFatPct: parsedFat } : {}),
      ...(!isNaN(parsedMuscle) && parsedMuscle > 0 ? { skeletalMusclePct: parsedMuscle } : {}),
      ...(!isNaN(parsedWaist) && parsedWaist > 0 ? { waistCm: parsedWaist } : {}),
      ...(!isNaN(parsedShoulders) && parsedShoulders > 0 ? { shouldersCm: parsedShoulders } : {})
    }));

    modal.showAlert({
      title: editingEntryId ? "✅ Registro Actualizado" : "✅ Peso Registrado",
      message: `${entryData.weight} ${entryData.unit} guardado (${entryData.date} a las ${entryData.time}).`,
      variant: "success"
    });

    resetForm();
  };

  // Guardar datos desde el modal completo de Báscula Bioimpedancia
  const handleSaveScaleData = (scaleFormData, scaleGoalData) => {
    const normalized = normalizeBodyComposition(scaleFormData);
    setBodyComposition(normalized);
    if (scaleGoalData) setPhysiqueGoal(scaleGoalData);

    // Sincronizar en la bitácora de pesajes para que la gráfica y lista se actualicen de inmediato
    const newWeight = parseFloat(normalized.weightKg);
    if (!isNaN(newWeight) && newWeight > 0) {
      const todayDateStr = new Date().toISOString().split('T')[0];
      const dateFormatted = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
      const nowTimeStr = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
      
      const scaleEntry = {
        id: Date.now(),
        weight: preferredUnit === 'lbs' ? parseFloat((newWeight * 2.20462).toFixed(1)) : newWeight,
        unit: preferredUnit,
        date: todayDateStr,
        time: nowTimeStr,
        dateString: dateFormatted,
        timestamp: new Date().toISOString(),
        moment: 'ayunas',
        comment: 'Sincronizado desde Báscula Bioimpedancia',
        bodyFatPct: normalized.bodyFatPct,
        skeletalMusclePct: normalized.skeletalMusclePct,
        waistCm: normalized.waistCm,
        shouldersCm: normalized.shouldersCm
      };

      setBodyMetrics(prev => {
        const currentList = Array.isArray(prev) ? prev : [];
        const existingIndex = currentList.findIndex(e => e.date === todayDateStr && e.comment?.includes('Báscula'));
        let updated;
        if (existingIndex >= 0) {
          updated = [...currentList];
          updated[existingIndex] = { ...updated[existingIndex], ...scaleEntry, id: updated[existingIndex].id };
        } else {
          updated = [scaleEntry, ...currentList];
        }
        return updated.sort((a, b) => new Date(b.timestamp || b.date).getTime() - new Date(a.timestamp || a.date).getTime());
      });
    }

    modal.showAlert({
      title: "✅ Báscula Sincronizada",
      message: "Todos los datos de bioimpedancia y medidas fueron guardados exitosamente.",
      variant: "success"
    });
  };

  const handleDelete = (id) => {
    modal.showConfirm({
      title: "¿Eliminar Registro?",
      message: "Este pesaje se borrará permanentemente de tu historial.",
      confirmText: "Eliminar",
      cancelText: "Cancelar",
      variant: "warning",
      onConfirm: () => {
        setBodyMetrics(prev => prev.filter(item => item.id !== id));
      }
    });
  };

  // Normalizar y ordenar todos los registros cronológicamente ascendente para análisis
  const normalizedHistoryAsc = useMemo(() => {
    if (!bodyMetrics || !Array.isArray(bodyMetrics)) return [];
    return [...bodyMetrics]
      .map(item => {
        let weightInPreferred = item.weight;
        if (item.unit && item.unit !== preferredUnit) {
          if (preferredUnit === 'kg' && item.unit === 'lbs') weightInPreferred = (item.weight / 2.20462);
          if (preferredUnit === 'lbs' && item.unit === 'kg') weightInPreferred = (item.weight * 2.20462);
        }
        const timeObj = new Date(item.timestamp || `${item.date || '2026-01-01'}T${item.time || '12:00'}:00`);
        return {
          ...item,
          convertedWeight: parseFloat(weightInPreferred.toFixed(2)),
          timestampNum: timeObj.getTime(),
          timeLabel: item.time || timeObj.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
          displayDate: item.dateString || item.date
        };
      })
      .sort((a, b) => a.timestampNum - b.timestampNum);
  }, [bodyMetrics, preferredUnit]);

  // Filtrar según el Timeframe seleccionado
  const filteredData = useMemo(() => {
    if (normalizedHistoryAsc.length === 0) return [];
    if (selectedTimeframe === 'all') return normalizedHistoryAsc;

    const nowTime = new Date().getTime();
    const timeframeObj = TIME_FRAMES.find(tf => tf.id === selectedTimeframe) || TIME_FRAMES[3];

    if (selectedTimeframe === 'day') {
      const todayStr = getLocalTodayKey();
      const todayData = normalizedHistoryAsc.filter(item => (item.date === todayStr) || (item.timestamp && item.timestamp.startsWith(todayStr)));
      if (todayData.length > 0) return todayData;
      const twentyFourHoursAgo = nowTime - (24 * 60 * 60 * 1000);
      return normalizedHistoryAsc.filter(item => item.timestampNum >= twentyFourHoursAgo);
    }

    const cutoffTime = nowTime - (timeframeObj.days * 24 * 60 * 60 * 1000);
    const result = normalizedHistoryAsc.filter(item => item.timestampNum >= cutoffTime);
    return result.length > 0 ? result : normalizedHistoryAsc.slice(-10);
  }, [normalizedHistoryAsc, selectedTimeframe]);

  // Métricas analíticas científicas avanzadas
  const stats = useMemo(() => {
    if (filteredData.length === 0) {
      return {
        current: '--',
        start: '--',
        min: '--',
        max: '--',
        diff: 0,
        diffPercent: 0,
        average: 0,
        weeklyRate: 0,
        weeklyRatePercent: 0,
        diagnostic: 'Sin datos suficientes',
        diagColor: '#64748b',
        count: 0
      };
    }

    const weights = filteredData.map(d => d.convertedWeight);
    const current = weights[weights.length - 1];
    const start = weights[0];
    const min = Math.min(...weights);
    const max = Math.max(...weights);
    const sum = weights.reduce((acc, w) => acc + w, 0);
    const average = parseFloat((sum / weights.length).toFixed(2));
    const diff = parseFloat((current - start).toFixed(2));
    const diffPercent = start > 0 ? parseFloat(((diff / start) * 100).toFixed(1)) : 0;

    const firstTime = filteredData[0]?.timestampNum || Date.now();
    const lastTime = filteredData[filteredData.length - 1]?.timestampNum || Date.now();
    const elapsedDays = Math.max(1, (lastTime - firstTime) / (1000 * 60 * 60 * 24));
    const elapsedWeeks = Math.max(0.2, elapsedDays / 7);
    const weeklyRate = parseFloat((diff / elapsedWeeks).toFixed(2));
    const weeklyRatePercent = start > 0 ? parseFloat(((weeklyRate / start) * 100).toFixed(2)) : 0;

    let diagnostic = "⚖️ Mantenimiento / Estabilidad Fisiológica";
    let diagColor = "#0284c7";
    if (weeklyRatePercent > 0.5) {
      diagnostic = "⚡ Superávit Energético Rápido (Posible ganancia de agua/glucógeno)";
      diagColor = "#d97706";
    } else if (weeklyRatePercent > 0.15) {
      diagnostic = "💪 Hipertrofia / Volumen Limpio Óptimo (+0.25% a +0.50% peso/sem)";
      diagColor = "#059669";
    } else if (weeklyRatePercent < -1.0) {
      diagnostic = "⚠️ Déficit Muy Agresivo (Riesgo de catabolismo muscular)";
      diagColor = "#dc2626";
    } else if (weeklyRatePercent < -0.2) {
      diagnostic = "🔥 Definición / Pérdida de Grasa Óptima (-0.5% a -1.0% peso/sem)";
      diagColor = "#16a34a";
    }

    return {
      current,
      start,
      min,
      max,
      diff,
      diffPercent,
      average,
      weeklyRate,
      weeklyRatePercent,
      diagnostic,
      diagColor,
      count: filteredData.length
    };
  }, [filteredData]);

  // Datos para Recharts con Media Móvil Científica (SMA-5/7)
  const chartData = useMemo(() => {
    return filteredData.map((item, idx, arr) => {
      const windowSlice = arr.slice(Math.max(0, idx - 4), idx + 1);
      const movingAvg = parseFloat((windowSlice.reduce((s, x) => s + x.convertedWeight, 0) / windowSlice.length).toFixed(2));

      return {
        id: item.id,
        peso: item.convertedWeight,
        promedioMovil: movingAvg,
        label: selectedTimeframe === 'day' ? item.timeLabel : `${item.displayDate.split(',')[0]} ${item.timeLabel || ''}`,
        date: item.displayDate,
        time: item.timeLabel,
        moment: item.moment,
        isFasting: item.moment === 'ayunas',
        comment: item.comment,
        unit: preferredUnit
      };
    });
  }, [filteredData, selectedTimeframe, preferredUnit]);

  // Sincronizar último peso con el Widget nativo de Android
  useEffect(() => {
    if (stats?.current && stats.current !== '--') {
      updateNativeHomeWidget({ weightLabel: `${stats.current} ${preferredUnit}` });
    }
  }, [stats?.current, preferredUnit]);

  const handleImportHealthConnectScale = (summary) => {
    if (!summary || summary.weightKg == null) return;
    const val = preferredUnit === 'lbs'
      ? (summary.weightKg * 2.20462).toFixed(1)
      : String(summary.weightKg);
    setEditingEntryId(null);
    setFormWeight(val);
    setFormUnit(preferredUnit);
    if (summary.bodyFatPct != null) setFormFatPct(String(summary.bodyFatPct));
    setFormComment('Importado desde Health Connect');
    setShowAddForm(true);
  };

  return (
    <div className="container animate-fade" style={{ paddingBottom: '110px' }}>
      
      {/* 1. ENCABEZADO Y SELECTOR DE UNIDAD */}
      <div className="flex-between" style={{ marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h1 style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 2px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Scale size={22} color="var(--accent-blue)" /> Composición Corporal
          </h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '12px', fontWeight: '600' }}>
            Monitoreo científico de peso, retención hídrica y velocidad de cambio.
          </p>
        </div>

        {/* Toggle de Unidad (kg vs lbs) */}
        <div style={{ display: 'flex', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '2px' }}>
          <button
            type="button"
            onClick={() => setPreferredUnit('kg')}
            className="font-mono-tech"
            style={{
              padding: '5px 10px',
              border: preferredUnit === 'kg' ? '1px solid var(--border-subtle)' : 'none',
              borderRadius: '8px',
              background: preferredUnit === 'kg' ? 'var(--bg-surface)' : 'transparent',
              color: preferredUnit === 'kg' ? 'var(--accent-blue)' : 'var(--text-muted)',
              fontWeight: '800',
              fontSize: '11px',
              cursor: 'pointer'
            }}
          >
            kg
          </button>
          <button
            type="button"
            onClick={() => setPreferredUnit('lbs')}
            className="font-mono-tech"
            style={{
              padding: '5px 10px',
              border: preferredUnit === 'lbs' ? '1px solid var(--border-subtle)' : 'none',
              borderRadius: '8px',
              background: preferredUnit === 'lbs' ? 'var(--bg-surface)' : 'transparent',
              color: preferredUnit === 'lbs' ? 'var(--accent-blue)' : 'var(--text-muted)',
              fontWeight: '800',
              fontSize: '11px',
              cursor: 'pointer'
            }}
          >
            lbs
          </button>
        </div>
      </div>

      {/* 2. DIAGNÓSTICO Y KPIS */}
      <HealthConnectSyncCard onImportScaleData={handleImportHealthConnectScale} />

      <WeightMetricsSummary
        stats={stats}
        preferredUnit={preferredUnit}
        selectedTimeframe={selectedTimeframe}
      />

      {/* 3. BÁSCULA INTELIGENTE & COMPOSICIÓN CORPORAL (BIOIMPEDANCIA & PREDICTOR FISIOLÓGICO) */}
      <BodyCompositionCard
        bodyComposition={bodyComposition}
        physiqueGoal={physiqueGoal}
        workoutHistory={workoutHistory}
        bodyMetrics={bodyMetrics}
        preferredUnit={preferredUnit}
        onOpenScaleModal={() => setShowScaleModal(true)}
      />

      {/* 4. GRÁFICA INTERACTIVA */}
      <WeightChartSection
        chartData={chartData}
        stats={stats}
        selectedTimeframe={selectedTimeframe}
        setSelectedTimeframe={setSelectedTimeframe}
        targetWeight={preferredUnit === 'lbs' ? Math.round((physiqueGoal?.targetWeightKg || 70.0) * 2.20462 * 10) / 10 : (physiqueGoal?.targetWeightKg || 70.0)}
        preferredUnit={preferredUnit}
      />

      {/* 5. FORMULARIO MODAL DE NUEVO PESAJE / EDICIÓN */}
      <WeightEntryModal
        showAddForm={showAddForm}
        setShowAddForm={setShowAddForm}
        editingEntryId={editingEntryId}
        formWeight={formWeight}
        setFormWeight={setFormWeight}
        formUnit={formUnit}
        setFormUnit={setFormUnit}
        formDate={formDate}
        setFormDate={setFormDate}
        formTime={formTime}
        setFormTime={setFormTime}
        formMoment={formMoment}
        setFormMoment={setFormMoment}
        formComment={formComment}
        setFormComment={setFormComment}
        formFatPct={formFatPct}
        setFormFatPct={setFormFatPct}
        formMusclePct={formMusclePct}
        setFormMusclePct={setFormMusclePct}
        formWaistCm={formWaistCm}
        setFormWaistCm={setFormWaistCm}
        formShouldersCm={formShouldersCm}
        setFormShouldersCm={setFormShouldersCm}
        onOpenScaleModal={() => setShowScaleModal(true)}
        handleSaveWeight={handleSaveWeight}
        resetForm={resetForm}
      />

      {/* 6. HISTORIAL Y BITÁCORA */}
      <WeightHistoryList
        bodyMetrics={bodyMetrics}
        preferredUnit={preferredUnit}
        handleStartEdit={handleStartEdit}
        handleDelete={handleDelete}
      />

      {/* 7. MODAL DE BÁSCULA INTELIGENTE Y BIOIMPEDANCIA */}
      <BodyCompositionModal
        isOpen={showScaleModal}
        onClose={() => setShowScaleModal(false)}
        initialData={bodyComposition}
        initialGoals={physiqueGoal}
        onSave={handleSaveScaleData}
      />

    </div>
  );
}
