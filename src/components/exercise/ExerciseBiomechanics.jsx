import React, { useState, lazy, Suspense } from 'react';
import { Search, Video, Info, Zap, Sparkles, Brain, Clock, TrendingUp } from 'lucide-react';
import ExerciseNotes from './ExerciseNotes';
import ExerciseStrengthProgressModal from './ExerciseStrengthProgressModal';

const ExerciseProgressionChart = lazy(() => import('./ExerciseProgressionChart'));

// Generador de claves atencionales (Internal & External Focus) basado en ciencia motora (Wulf & Schoenfeld)
function getMindMuscleCues(exercise) {
  if (exercise && exercise.mindMuscle && exercise.mindMuscle.title) {
    return exercise.mindMuscle;
  }

  const name = (exercise.name || '').toLowerCase();
  const mg = (exercise.muscleGroup || '').toLowerCase();

  if (name.includes('jalón') || name.includes('lat pulldown') || name.includes('dominada') || name.includes('pull down') || (mg.includes('espalda') && name.includes('vertical'))) {
    return {
      title: "Dorsal Ancho & Espalda Superior",
      internalCue: "Visualiza tus manos como meros ganchos sin apretar en exceso los antebrazos. Inicia la tracción tirando exclusivamente de los codos hacia tus bolsillos traseros.",
      externalCue: "Imagina que intentas doblar la barra sobre tus hombros y expandir el pecho hacia el techo al descender.",
      eccentricCue: "Deja que el peso estire los dorsales hacia arriba en 2 a 3 segundos sintiendo la tracción desde la axila hasta la cadera."
    };
  }

  if (name.includes('remo') || name.includes('row') || mg.includes('espalda')) {
    return {
      title: "Espalda Media, Romboides & Densidad",
      internalCue: "Guía el movimiento con los codos pegados a 45° del torso. Siente cómo se juntan las escápulas atrás sin rotar los hombros hacia adelante.",
      externalCue: "Piensa en clavar los codos contra una pared detrás de ti.",
      eccentricCue: "Frena la vuelta permitiendo que las escápulas se abran suavemente hacia adelante antes de la siguiente repetición."
    };
  }

  if (name.includes('press') && (mg.includes('pecho') || name.includes('banca') || name.includes('inclinado') || name.includes('pecho') || name.includes('mancuernas'))) {
    return {
      title: "Pectoral Mayor (Fibras Esternales & Claviculares)",
      internalCue: "En el punto más alto, no pienses en empujar hacia arriba: piensa en intentar juntar ambos bíceps contra el esternón.",
      externalCue: "Imagina comprimir la barra o las mancuernas hacia adentro mientras mantienes las escápulas retraídas y clavadas al banco.",
      eccentricCue: "Desciende en 3 segundos sintiendo cómo las fibras del pecho se abren y estiran profundamente con la caja torácica elevada."
    };
  }

  if (name.includes('pec deck') || name.includes('apertura') || name.includes('cruce') || name.includes('fly')) {
    return {
      title: "Aislamiento Pectoral & Tensión Continua",
      internalCue: "Mantén un ligero ángulo fijo en los codos e imagina que abrazas un cilindro gigante de árbol.",
      externalCue: "Junta la cara interna de los codos al cerrar, no solo las muñecas.",
      eccentricCue: "Siente el estiramiento máximo de las fibras pectorales antes de iniciar la contracción."
    };
  }

  if (name.includes('prensa') || name.includes('hack') || name.includes('sentadilla') || name.includes('squat') || name.includes('extensión') || mg.includes('cuádriceps') || mg.includes('pierna')) {
    return {
      title: "Cuádriceps & Cadena Anterior",
      internalCue: "Presiona la plataforma empujando a través del tercio medio del pie. Siente la tensión constante en el vasto externo y recto femoral.",
      externalCue: "Imagina que empujas el piso o la plataforma lejos de ti, extendiendo las rodillas con fuerza controlada.",
      eccentricCue: "Baja profundo manteniendo la pelvis neutra y los cuádriceps cargados de tensión sin rebotar al fondo."
    };
  }

  if (name.includes('femoral') || (name.includes('curl') && mg.includes('isquios')) || name.includes('peso muerto') || name.includes('rumano') || mg.includes('isquio')) {
    return {
      title: "Isquiotibiales & Cadena Posterior",
      internalCue: "Mantén los tobillos en ángulo neutro (dorsiflexión) y piensa en llevar los talones directamente hacia los glúteos.",
      externalCue: "En peso muerto o bisagras: Empuja las caderas hacia la pared de atrás como si intentaras cerrar una puerta con los glúteos.",
      eccentricCue: "Frena la bajada resistiendo con la parte posterior del muslo sin arquear la zona lumbar."
    };
  }

  if (name.includes('lateral') || name.includes('hombro') || name.includes('deltoides') || name.includes('elevación') || mg.includes('hombro')) {
    return {
      title: "Deltoides Lateral (Hombro 3D & Parciales Elongadas)",
      internalCue: "Lidera la elevación empujando desde los codos con el torso inclinado 10° adelante. Al fallar en la horizontal, ¡NO sueltes el peso! Saca de 4 a 6 repeticiones parciales en el tercio inferior (0° a 45°, Pedrosa 2022 / Kassiano 2023).",
      externalCue: "Empuja las mancuernas, poleas o almohadillas hacia las paredes laterales lejanas (hacia afuera, no hacia el techo).",
      eccentricCue: "Frena la bajada en 2 a 3 segundos resistiendo el peso; en las parciales finales, controla cada descenso en la zona elongada."
    };
  }

  if (name.includes('bíceps') || name.includes('biceps') || name.includes('curl')) {
    return {
      title: "Bíceps Braquial (Supinación Estricta & Estiramiento)",
      internalCue: "Estira completamente el brazo hacia atrás antes de contraer. Al subir, gira activamente la muñeca llevando el dedo meñique hacia afuera y arriba (supinación máxima para reclutar el 100% de las unidades motoras).",
      externalCue: "Fija los codos como bisagras inmóviles pegadas a las costillas y piensa en aplastar el antebrazo contra el pico del bíceps.",
      eccentricCue: "Desciende en 3 segundos continuos sintiendo la tracción excéntrica en el vientre muscular sin rebotar abajo."
    };
  }

  if (name.includes('tríceps') || name.includes('triceps') || name.includes('copa') || name.includes('fondos') || name.includes('frances') || name.includes('pushdown')) {
    return {
      title: "Tríceps (60-65% del Brazo - Cabeza Larga & Lateral)",
      internalCue: "El tríceps compone el 60-65% del volumen del brazo. En copa/tras nuca, flexiona profundamente el codo por detrás de la cabeza para estirar la cabeza larga en el tubérculo infraglenoideo. En polea, aprieta 1 segundo entero con codos bloqueados.",
      externalCue: "Imagina partir la barra o abrir los cabos de la cuerda hacia los lados al final del recorrido con los codos anclados al torso.",
      eccentricCue: "Controla la fase excéntrica en 3 segundos sintiendo el estiramiento profundo antes de iniciar la siguiente repetición."
    };
  }

  // Fallback general inteligente
  return {
    title: `Conexión Neuromuscular: ${exercise.muscleGroup || 'Grupo Muscular'}`,
    internalCue: "Enfócate en la contracción voluntaria del músculo objetivo durante cada repetición sin recurrir a balanceos o inercia.",
    externalCue: "Mantén una trayectoria suave y constante empujando o tirando contra la resistencia con aceleración uniforme.",
    eccentricCue: "Tarda de 2 a 3 segundos en la fase excéntrica (bajada) para maximizar el estímulo mecánico de hipertrofia."
  };
}

export default function ExerciseBiomechanics({
  exercise,
  totalSets,
  targetReps,
  restPrescribed,
  googleImagesUrl,
  youtubeTutorialUrl,
  machineSetupInput,
  setMachineSetupInput,
  handleSaveMachineSetup,
  allNotesList = [],
  exerciseNotesInput = '',
  setExerciseNotesInput,
  handleSaveNotes,
  handleDeleteNote,
  workoutHistory = [],
  todayWorkoutData = {},
  machineConfig = null
}) {
  const [showProgressModal, setShowProgressModal] = useState(false);
  const mindMuscle = getMindMuscleCues(exercise);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
      
      {/* 0. BOTÓN PROMINENTE DE ANALÍTICA DE FUERZA Y PROYECCIONES */}
      <button
        type="button"
        onClick={() => setShowProgressModal(true)}
        style={{
          width: '100%',
          padding: '13px 16px',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
          color: '#ffffff',
          border: 'none',
          fontWeight: '900',
          fontSize: '13px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)',
          transition: 'all 0.2s ease'
        }}
      >
        <TrendingUp size={18} /> 📈 Ver Diagnóstico Completo & Historial
      </button>

      {/* 0.1 GRÁFICA INTERACTIVA DE SOBRECARGA, HIPERTROFIA & PROYECCIONES (Lazy-loaded) */}
      <Suspense fallback={<div style={{ height: '260px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', color: 'var(--text-muted)' }}>Cargando gráfica...</div>}>
        <ExerciseProgressionChart
          exercise={exercise}
          workoutHistory={workoutHistory}
          todayWorkoutData={todayWorkoutData}
          machineConfig={machineConfig}
          height={260}
        />
      </Suspense>

      {/* 1. TARJETA DE PRESCRIPCIÓN & OBJETIVO CIENTÍFICO ÓPTIMO */}
      <div style={{
        background: 'var(--accent-blue-light)',
        border: '1.5px solid var(--accent-blue)',
        borderRadius: '16px',
        padding: '12px 14px',
        boxShadow: 'var(--shadow-ios-sm)'
      }}>
        <div className="flex-between" style={{ alignItems: 'flex-start', marginBottom: '8px' }}>
          <div>
            <span style={{ fontSize: '10px', color: 'var(--accent-blue)', textTransform: 'uppercase', fontWeight: '900', letterSpacing: '0.5px', display: 'block' }}>
              🎯 Prescripción Científica Oficial
            </span>
            <strong style={{ fontSize: '14px', color: 'var(--text-main)', fontWeight: '900' }}>
              Realizar {totalSets} Series Efectivas de Trabajo
            </strong>
          </div>
          <span style={{ fontSize: '11px', background: 'var(--accent-blue)', color: '#ffffff', padding: '3px 10px', borderRadius: '10px', fontWeight: '900' }}>
            Meta: {targetReps} reps
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', background: 'var(--bg-card)', padding: '8px 10px', borderRadius: '12px', border: '1px solid var(--border-subtle)', marginBottom: '8px' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Clock size={13} color="var(--accent-blue)" /> Descanso: <strong style={{ color: 'var(--accent-blue)' }}>{restPrescribed}</strong>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            🔥 Esfuerzo: <strong style={{ color: 'var(--accent-amber)' }}>RPE 8-9 (RIR 1-2)</strong>
          </div>
        </div>

        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.4', fontWeight: '600' }}>
          💡 <strong>Estrategia Óptima:</strong> Completa tus {totalSets} series efectivas manteniendo técnica estricta en {targetReps} reps. Si en tu última serie logras el tope superior con RPE &le; 8, aumenta carga (+5 lbs) la próxima sesión.
        </div>
      </div>

      {/* 2. NUEVA SECCIÓN: CONEXIÓN MENTE-MÚSCULO & ACTIVACIÓN NEUROMUSCULAR (WULF & SCHOENFELD) */}
      <div style={{
        background: 'rgba(124, 58, 237, 0.08)',
        border: '1.5px solid rgba(168, 85, 247, 0.25)',
        borderRadius: '16px',
        padding: '12px 14px',
        boxShadow: 'var(--shadow-ios-sm)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
          <Brain size={16} color="#a855f7" />
          <span style={{ fontSize: '11px', color: '#c084fc', textTransform: 'uppercase', fontWeight: '900', letterSpacing: '0.5px' }}>
            Conexión Mente-MÚsculo ({mindMuscle.title})
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* Enfoque Interno */}
          <div style={{ background: 'var(--bg-card)', padding: '8px 10px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: '900', color: '#c084fc', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span>🧠</span> Enfoque Interno (Siente el Músculo):
            </div>
            <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.4', fontWeight: '600' }}>
              {mindMuscle.internalCue}
            </p>
          </div>

          {/* Enfoque Externo */}
          <div style={{ background: 'var(--bg-card)', padding: '8px 10px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: '900', color: '#c084fc', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span>🎯</span> Enfoque Externo (Vector de Fuerza):
            </div>
            <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.4', fontWeight: '600' }}>
              {mindMuscle.externalCue}
            </p>
          </div>

          {/* Control Excéntrico */}
          <div style={{ background: 'var(--bg-card)', padding: '8px 10px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: '900', color: '#c084fc', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span>⏳</span> Tensión Excéntrica (2-3s):
            </div>
            <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.4', fontWeight: '600' }}>
              {mindMuscle.eccentricCue}
            </p>
          </div>
        </div>
      </div>

      {/* 3. ENLACES EXTERNOS A IMÁGENES Y YOUTUBE */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', width: '100%' }}>
        <a
          href={googleImagesUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            background: 'var(--bg-surface-secondary)',
            color: 'var(--text-main)',
            border: '1px solid var(--border-subtle)',
            padding: '8px 10px',
            borderRadius: '12px',
            fontSize: '11px',
            fontWeight: '800',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            textDecoration: 'none'
          }}
        >
          <Search size={14} color="var(--accent-blue)" /> Google Imágenes
        </a>
        <a
          href={youtubeTutorialUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            background: 'var(--accent-red-subtle)',
            color: 'var(--accent-red)',
            border: '1px solid var(--accent-red)',
            padding: '8px 10px',
            borderRadius: '12px',
            fontSize: '11px',
            fontWeight: '800',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            textDecoration: 'none'
          }}
        >
          <Video size={14} color="var(--accent-red)" /> Video Tutorial
        </a>
      </div>

      {exercise.warmup && (
        <div style={{ background: 'var(--accent-amber-subtle)', border: '1.5px solid var(--accent-amber)', padding: '10px 12px', borderRadius: '14px', fontSize: '12px', color: 'var(--accent-amber)', fontWeight: '600', width: '100%' }}>
          <strong style={{ color: 'var(--accent-amber)', display: 'block', marginBottom: '2px', fontWeight: '900' }}>
            Guía de Calentamiento:
          </strong>
          {exercise.warmup}
        </div>
      )}

      {/* 4. BIOMECÁNICA E IAP */}
      <div style={{ background: 'var(--bg-card)', padding: '10px 12px', borderRadius: '14px', border: '1px solid var(--border-subtle)', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
          <Info size={14} color="#a855f7" />
          <strong style={{ fontSize: '12px', color: '#c084fc', fontWeight: '900' }}>Biomecánica & IAP:</strong>
        </div>
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5', fontWeight: '600' }}>
          {exercise.biomechanics || 'Control de la fase excéntrica con respiración rítmica anti-hernia.'}
        </p>
      </div>

      {/* 5. CALIBRACIÓN DE MÁQUINA */}
      <div style={{ background: 'var(--bg-card)', padding: '10px', borderRadius: '14px', border: '1px solid var(--border-subtle)', width: '100%' }}>
        <label className="input-label" style={{ display: 'block', marginBottom: '4px', fontSize: '11px', color: 'var(--text-main)', fontWeight: '900' }}>
          ⚙️ Calibración de Máquina:
        </label>
        <div style={{ display: 'flex', gap: '6px' }}>
          <input
            type="text"
            placeholder="Ej. Asiento en hoyo 4, polea baja..."
            value={machineSetupInput}
            onChange={(e) => setMachineSetupInput(e.target.value)}
            style={{ flex: 1, padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface-secondary)', color: 'var(--text-main)', fontSize: '12px', fontWeight: '700' }}
          />
          <button
            type="button"
            onClick={handleSaveMachineSetup}
            style={{ background: '#7c3aed', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px 14px', fontSize: '12px', fontWeight: '900', cursor: 'pointer' }}
          >
            Guardar
          </button>
        </div>
      </div>

      {/* 6. HISTORIAL Y REGISTRO DE NOTAS TÉCNICAS (REUBICADO AQUÍ) */}
      <ExerciseNotes
        allNotesList={allNotesList}
        exerciseNotesInput={exerciseNotesInput}
        setExerciseNotesInput={setExerciseNotesInput}
        handleSaveNotes={handleSaveNotes}
        handleDeleteNote={handleDeleteNote}
      />

      {/* POPUP INTELIGENTE DE PROGRESO DE FUERZA, TENDENCIAS Y PREVISIONES */}
      <ExerciseStrengthProgressModal
        isOpen={showProgressModal}
        onClose={() => setShowProgressModal(false)}
        exercise={exercise}
        workoutHistory={workoutHistory}
        todayWorkoutData={todayWorkoutData}
        machineConfig={machineConfig}
      />
    </div>
  );
}
