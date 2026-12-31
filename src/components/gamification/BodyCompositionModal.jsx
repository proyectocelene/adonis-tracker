import React, { useState, useEffect } from 'react';
import { Scale, X, Check, Activity, Target, Sparkles, Ruler, Flame } from 'lucide-react';

export default function BodyCompositionModal({
  isOpen,
  onClose,
  initialData = {},
  initialGoals = {},
  onSave
}) {
  const [activeTab, setActiveTab] = useState('scale'); // 'scale' | 'tape' | 'goals'

  // Estado de Datos de BÃ¡scula (Sin datos falsos prellenados)
  const [formData, setFormData] = useState({
    weightKg: initialData.weightKg || initialData.weight || '',
    heightCm: initialData.heightCm || initialData.height || '',
    bodyFatPct: initialData.bodyFatPct || '',
    fatMassKg: initialData.fatMassKg || '',
    skeletalMusclePct: initialData.skeletalMusclePct || '',
    skeletalMuscleKg: initialData.skeletalMuscleKg || '',
    fatFreeMassKg: initialData.fatFreeMassKg || '',
    waterPct: initialData.waterPct || '',
    waterKg: initialData.waterKg || '',
    visceralFat: initialData.visceralFat || '',
    boneMassKg: initialData.boneMassKg || '',
    bmr: initialData.bmr || '',
    proteinPct: initialData.proteinPct || '',
    obesityDegreePct: initialData.obesityDegreePct || '',
    metabolicAge: initialData.metabolicAge || '',
    realAge: initialData.realAge || '',
    // Medidas con cinta mÃ©trica (Opcionales, vacÃ­as si el usuario no las midiÃ³)
    waistCm: initialData.waistCm || '',
    shouldersCm: initialData.shouldersCm || '',
    chestCm: initialData.chestCm || '',
    armsCm: initialData.armsCm || ''
  });

  // Estado de Metas
  const [goalData, setGoalData] = useState({
    targetWeightKg: initialGoals.targetWeightKg || '66.5',
    targetFatPct: initialGoals.targetFatPct || '12.0',
    muscleGainTargetKg: initialGoals.muscleGainTargetKg || '2.0',
    goalType: initialGoals.goalType || 'recomposition'
  });

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleGoalChange = (field, value) => {
    setGoalData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData, goalData);
    onClose();
  };

  useEffect(() => {
    if (isOpen) {
      setFormData({
        weightKg: initialData.weightKg || initialData.weight || '',
        heightCm: initialData.heightCm || initialData.height || '',
        bodyFatPct: initialData.bodyFatPct || '',
        fatMassKg: initialData.fatMassKg || '',
        skeletalMusclePct: initialData.skeletalMusclePct || '',
        skeletalMuscleKg: initialData.skeletalMuscleKg || '',
        fatFreeMassKg: initialData.fatFreeMassKg || '',
        waterPct: initialData.waterPct || '',
        waterKg: initialData.waterKg || '',
        visceralFat: initialData.visceralFat || '',
        boneMassKg: initialData.boneMassKg || '',
        bmr: initialData.bmr || '',
        proteinPct: initialData.proteinPct || '',
        obesityDegreePct: initialData.obesityDegreePct || '',
        metabolicAge: initialData.metabolicAge || '',
        realAge: initialData.realAge || '',
        waistCm: initialData.waistCm || '',
        shouldersCm: initialData.shouldersCm || '',
        chestCm: initialData.chestCm || '',
        armsCm: initialData.armsCm || ''
      });
      setGoalData({
        targetWeightKg: initialGoals.targetWeightKg || '66.5',
        targetFatPct: initialGoals.targetFatPct || '12.0',
        muscleGainTargetKg: initialGoals.muscleGainTargetKg || '2.0',
        goalType: initialGoals.goalType || 'recomposition'
      });
    }
  }, [isOpen, initialData, initialGoals]);

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(5px)',
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'center',
      zIndex: 99999,
      padding: '16px',
      overflowY: 'auto'
    }}>
      <div style={{
        background: 'var(--bg-surface)',
        borderRadius: '24px',
        width: '100%',
        maxWidth: '520px',
        margin: '20px auto',
        padding: '20px',
        boxShadow: 'var(--shadow-ios-lg)',
        border: '1px solid var(--border-subtle)'
      }}>
        {/* CABECERA */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: 'var(--accent-blue-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-blue)'
            }}>
              <Scale size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '900', color: 'var(--text-main)' }}>
                ComposiciÃ³n Corporal & BÃ¡scula
              </h3>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '700' }}>
                Datos bioimpedancia y medidas para tiempos verdaderos
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={18} color="var(--text-muted)" />
          </button>
        </div>

        {/* SELECTOR DE PESTAÃ‘AS DEL FORMULARIO */}
        <div style={{ display: 'flex', background: 'var(--bg-surface-secondary)', padding: '3px', borderRadius: '14px', marginBottom: '16px', border: '1px solid var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => setActiveTab('scale')}
            style={{
              flex: 1,
              padding: '8px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'scale' ? 'var(--accent-blue)' : 'transparent',
              color: activeTab === 'scale' ? '#ffffff' : 'var(--text-muted)',
              fontWeight: '900',
              fontSize: '11.5px',
              cursor: 'pointer',
              boxShadow: activeTab === 'scale' ? '0 2px 6px rgba(0,0,0,0.3)' : 'none'
            }}
          >
            âš–ï¸ BÃ¡scula
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tape')}
            style={{
              flex: 1,
              padding: '8px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'tape' ? 'var(--accent-blue)' : 'transparent',
              color: activeTab === 'tape' ? '#ffffff' : 'var(--text-muted)',
              fontWeight: '900',
              fontSize: '11.5px',
              cursor: 'pointer',
              boxShadow: activeTab === 'tape' ? '0 2px 6px rgba(0,0,0,0.3)' : 'none'
            }}
          >
            ðŸ“ Medidas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('goals')}
            style={{
              flex: 1,
              padding: '8px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'goals' ? 'var(--accent-blue)' : 'transparent',
              color: activeTab === 'goals' ? '#ffffff' : 'var(--text-muted)',
              fontWeight: '900',
              fontSize: '11.5px',
              cursor: 'pointer',
              boxShadow: activeTab === 'goals' ? '0 2px 6px rgba(0,0,0,0.3)' : 'none'
            }}
          >
            ðŸŽ¯ Metas
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* PESTAÃ‘A 1: DATOS DE LA BÃSCULA */}
          {activeTab === 'scale' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '55dvh', overflowY: 'auto', paddingRight: '4px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Peso Total (kg):
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 78.5"
                    value={formData.weightKg}
                    onChange={(e) => handleChange('weightKg', e.target.value)}
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Estatura / Altura (cm):
                  </label>
                  <input
                    type="number"
                    step="1"
                    placeholder="Ej. 175"
                    value={formData.heightCm}
                    onChange={(e) => handleChange('heightCm', e.target.value)}
                    style={inputStyle}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    % Grasa Corporal:
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 18.2"
                    value={formData.bodyFatPct}
                    onChange={(e) => handleChange('bodyFatPct', e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Peso Grasa (kg):
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Opcional (se calcula)"
                    value={formData.fatMassKg}
                    onChange={(e) => handleChange('fatMassKg', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    % MÃºsculo EsquelÃ©tico:
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 42.5"
                    value={formData.skeletalMusclePct}
                    onChange={(e) => handleChange('skeletalMusclePct', e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    MÃºsculo EsquelÃ©tico (kg):
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 33.4"
                    value={formData.skeletalMuscleKg}
                    onChange={(e) => handleChange('skeletalMuscleKg', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Masa sin grasa / Magra (kg):
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 64.2"
                    value={formData.fatFreeMassKg}
                    onChange={(e) => handleChange('fatFreeMassKg', e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    % Agua Corporal:
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 56.5"
                    value={formData.waterPct}
                    onChange={(e) => handleChange('waterPct', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Grasa Visceral (Nivel 1-15):
                  </label>
                  <input
                    type="number"
                    step="1"
                    placeholder="Ej. 6"
                    value={formData.visceralFat}
                    onChange={(e) => handleChange('visceralFat', e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Metabolismo Basal BMR (kcal):
                  </label>
                  <input
                    type="number"
                    step="10"
                    placeholder="Ej. 1750"
                    value={formData.bmr}
                    onChange={(e) => handleChange('bmr', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Edad Real (AÃ±os):
                  </label>
                  <input
                    type="number"
                    value={formData.realAge}
                    onChange={(e) => handleChange('realAge', e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Edad MetabÃ³lica (AÃ±os):
                  </label>
                  <input
                    type="number"
                    value={formData.metabolicAge}
                    onChange={(e) => handleChange('metabolicAge', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Masa Ã“sea / Hueso (kg):
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 3.2"
                    value={formData.boneMassKg}
                    onChange={(e) => handleChange('boneMassKg', e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    % ProteÃ­na:
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 18.0"
                    value={formData.proteinPct}
                    onChange={(e) => handleChange('proteinPct', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          )}

          {/* PESTAÃ‘A 2: MEDIDAS CORPORALES (V-TAPER DE ADONIS) */}
          {activeTab === 'tape' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{
                background: 'var(--accent-blue-light)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                borderRadius: '12px',
                padding: '10px',
                fontSize: '11px',
                color: 'var(--text-main)',
                lineHeight: 1.4
              }}>
                ðŸ“ <strong>ProporciÃ³n Ãurea Adonis (1.618):</strong> Mide tu circunferencia de hombros en el punto mÃ¡s ancho y cintura en el ombligo.
                <div style={{ marginTop: '4px', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                  ðŸ’¡ <em>Opcional: Si no tienes cinta mÃ©trica a la mano, dÃ©jalos en blanco. La app NO inventarÃ¡ medidas genÃ©ricas.</em>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Cintura Umbilical (cm):
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Opcional (Ej. 82)"
                    value={formData.waistCm}
                    onChange={(e) => handleChange('waistCm', e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Hombros Clavicular (cm):
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Opcional (Ej. 122)"
                    value={formData.shouldersCm}
                    onChange={(e) => handleChange('shouldersCm', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Pecho / Pectoral (cm):
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Opcional (Ej. 102)"
                    value={formData.chestCm}
                    onChange={(e) => handleChange('chestCm', e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '3px' }}>
                    Brazo Flexionado (cm):
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Opcional (Ej. 37.5)"
                    value={formData.armsCm}
                    onChange={(e) => handleChange('armsCm', e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          )}

          {/* PESTAÃ‘A 3: OBJETIVOS FISIOLÃ“GICOS */}
          {activeTab === 'goals' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              
              {/* PRESETS BASADOS EN CIENCIA DEPORTIVA */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>
                  ðŸŽ¯ Presets CientÃ­ficos para tu Estatura ({formData.heightCm || 174} cm):
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      handleGoalChange('targetWeightKg', '66.5');
                      handleGoalChange('targetFatPct', '12.0');
                      handleGoalChange('goalType', 'recomposition');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '8px 12px',
                      borderRadius: '12px',
                      border: goalData.targetWeightKg === '66.5' ? '1px solid var(--accent-blue)' : '1px solid var(--border-subtle)',
                      background: goalData.targetWeightKg === '66.5' ? 'var(--accent-blue-light)' : 'var(--bg-surface-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: '900', color: 'var(--accent-blue)' }}>
                      â­ 66.5 kg al 12% Grasa (Diana Adonis Recomendada)
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      Basado en tu masa magra actual (~58.2 kg LBM): mÃ¡xima definiciÃ³n estÃ©tica, cintura comprimida y V-Taper 1.618.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleGoalChange('targetWeightKg', '71.0');
                      handleGoalChange('targetFatPct', '15.0');
                      handleGoalChange('goalType', 'cut');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '8px 12px',
                      borderRadius: '12px',
                      border: goalData.targetWeightKg === '71.0' ? '1px solid var(--accent-amber)' : '1px solid var(--border-subtle)',
                      background: goalData.targetWeightKg === '71.0' ? 'var(--accent-amber-subtle)' : 'var(--bg-surface-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: '900', color: 'var(--accent-amber)' }}>
                      âš¡ 71.0 kg al 15% Grasa (Meta Intermedia Fase 1)
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      Hito intermedio para normalizar grasa visceral (&lt; 7) y consolidar tono muscular antes de afinar al 12%.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleGoalChange('targetWeightKg', '72.0');
                      handleGoalChange('targetFatPct', '13.5');
                      handleGoalChange('goalType', 'recomposition');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '8px 12px',
                      borderRadius: '12px',
                      border: goalData.targetWeightKg === '72.0' ? '1px solid var(--accent-emerald)' : '1px solid var(--border-subtle)',
                      background: goalData.targetWeightKg === '72.0' ? 'var(--accent-emerald-subtle)' : 'var(--bg-surface-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: '900', color: 'var(--accent-emerald)' }}>
                      ðŸ’ª 72.0 kg al 13.5% Grasa (AtlÃ©tico Denso)
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      Mayor porte y fuerza manteniendo abdomen firme y control calÃ³rico sostenible.
                    </div>
                  </button>
                </div>
              </div>

              {/* INPUTS DE PESO Y % GRASA META */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
                    Peso Meta Deseado (kg):
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Ej. 66.5"
                    value={goalData.targetWeightKg || ''}
                    onChange={(e) => handleGoalChange('targetWeightKg', e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <span style={{ fontSize: '9.5px', color: '#64748b' }}>Rango sugerido: 66.5 - 72.0 kg</span>
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
                    % Grasa Meta (%):
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Ej. 12.0"
                    value={goalData.targetFatPct}
                    onChange={(e) => handleGoalChange('targetFatPct', e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <span style={{ fontSize: '9.5px', color: '#64748b' }}>Recomendado: 10% a 13%</span>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
                  Fase EstratÃ©gica:
                </label>
                <select
                  value={goalData.goalType}
                  onChange={(e) => handleGoalChange('goalType', e.target.value)}
                  style={inputStyle}
                >
                  <option value="recomposition">RecomposiciÃ³n Corporal (Priorizar PÃ©rdida de Grasa y Preservar MÃºsculo)</option>
                  <option value="cut">DefiniciÃ³n Estricta (DÃ©ficit directo para quemar grasa visceral)</option>
                  <option value="bulk">Volumen Limpio HipertrÃ³fico (Ganar masa magra controlada)</option>
                </select>
              </div>

              {/* ANÃLISIS EN VIVO DE LA META */}
              {formData.weightKg && (
                <div style={{
                  background: 'var(--bg-surface-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '14px',
                  padding: '10px 12px',
                  fontSize: '11.5px',
                  lineHeight: 1.4
                }}>
                  <div style={{ fontWeight: '900', color: 'var(--text-main)', marginBottom: '2px' }}>
                    ðŸ“Š Resumen FisiolÃ³gico de tu Meta:
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>
                    â€¢ Peso Actual: <strong>{formData.weightKg} kg</strong> ({formData.bodyFatPct || 24.5}% grasa) âž” Meta: <strong>{goalData.targetWeightKg || 72} kg</strong> ({goalData.targetFatPct}% grasa)
                  </div>
                  <div style={{ color: 'var(--accent-emerald)', fontWeight: '800', marginTop: '2px' }}>
                    â€¢ Fase 1 (ReducciÃ³n Visceral): ~14 a 18 semanas de dÃ©ficit moderado para normalizar tu grasa visceral (de 11.5 a &lt; 6) y recuperar tu edad metabÃ³lica real.
                  </div>
                </div>
              )}

            </div>
          )}

          {/* BOTÃ“N DE GUARDADO */}
          <div style={{ marginTop: '16px', display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: '12px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface-secondary)',
                color: 'var(--text-muted)',
                fontWeight: '800',
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              style={{
                flex: 2,
                padding: '10px',
                borderRadius: '12px',
                border: 'none',
                background: 'var(--accent-blue)',
                color: '#ffffff',
                fontWeight: '900',
                fontSize: '13px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: '0 4px 12px rgba(0,102,255,0.3)'
              }}
            >
              <Check size={16} strokeWidth={3} /> Guardar & Calcular Tiempos
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const inputStyle = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '10px',
  border: '1px solid var(--border-subtle)',
  fontSize: '13px',
  fontWeight: '800',
  color: 'var(--text-main)',
  background: 'var(--bg-surface-secondary)'
};
