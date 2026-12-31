import React from 'react';
import { BookOpen, X, ShieldAlert, Activity, Flame, Dumbbell, Award, HelpCircle } from 'lucide-react';

export default function GlosarioModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(15, 23, 42, 0.85)',
      backdropFilter: 'blur(8px)',
      zIndex: 99999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px'
    }}>
      <div className="card animate-scale" style={{
        maxWidth: '560px',
        width: '100%',
        maxHeight: '90dvh',
        background: 'var(--bg-surface)',
        borderRadius: '24px',
        padding: '22px',
        overflowY: 'auto',
        border: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-ios-lg)'
      }}>
        {/* CABECERA */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '14px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '14px', background: 'var(--accent-blue-light)', color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BookOpen size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '900', color: 'var(--text-main)' }}>
                ðŸ“– Glosario & GuÃ­a TÃ©cnica
              </h3>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '700' }}>
                ExplicaciÃ³n de tÃ©rminos del Protocolo Adonis
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle)', padding: '8px', borderRadius: '12px', cursor: 'pointer', color: 'var(--text-muted)' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* CONTENIDO EXPLICATIVO */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          
          {/* RPE */}
          <div style={{ background: 'var(--accent-blue-light)', border: '1px solid rgba(56, 189, 248, 0.25)', padding: '14px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Award size={18} color="var(--accent-blue)" />
              <strong style={{ fontSize: '14px', color: 'var(--accent-blue)', fontWeight: '900' }}>
                RPE (Rating of Perceived Exertion / Esfuerzo Percibido)
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5', fontWeight: '600' }}>
              Escala de esfuerzo del 1 al 10 para medir quÃ© tan cerca estuviste del fallo muscular:
            </p>
            <ul style={{ margin: '8px 0 0 0', paddingLeft: '18px', fontSize: '12px', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '4px', fontWeight: '500' }}>
              <li><strong style={{ color: 'var(--text-main)' }}>RPE 7:</strong> Pudiste haber hecho 3 repeticiones mÃ¡s.</li>
              <li><strong style={{ color: 'var(--accent-emerald)' }}>RPE 8 (Recomendado):</strong> Te quedaron 2 repeticiones en la recÃ¡mara. EstÃ­mulo de hipertrofia Ã³ptimo.</li>
              <li><strong style={{ color: 'var(--accent-amber)' }}>RPE 9:</strong> Solo podrÃ­as haber hecho 1 repeticiÃ³n mÃ¡s con buena tÃ©cnica.</li>
              <li><strong style={{ color: 'var(--accent-red)' }}>RPE 10:</strong> Fallo muscular total. No podrÃ­as hacer ninguna repeticiÃ³n adicional.</li>
            </ul>
          </div>

          {/* IAP Y HERNIA */}
          <div style={{ background: 'var(--accent-red-subtle)', border: '1px solid rgba(239, 68, 68, 0.25)', padding: '14px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <ShieldAlert size={18} color="var(--accent-red)" />
              <strong style={{ fontSize: '14px', color: 'var(--accent-red)', fontWeight: '900' }}>
                Regla Anti-Hernia (IAP / PresiÃ³n Intraabdominal)
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5', fontWeight: '600' }}>
              TÃ©cnica de respiraciÃ³n obligatoria para proteger la pared abdominal:
            </p>
            <ul style={{ margin: '8px 0 0 0', paddingLeft: '18px', fontSize: '12px', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '4px', fontWeight: '500' }}>
              <li><strong style={{ color: 'var(--accent-red)' }}>EXHALA CON FUERZA</strong> por la boca en la fase concÃ©ntrica (al levantar el peso).</li>
              <li>NUNCA aguantes el aire (Valsalva cerrado) bajo cargas pesadas para evitar picos de presiÃ³n abdominal.</li>
            </ul>
          </div>

          {/* SOBRECARGA PROGRESIVA & DOBLE PROGRESIÃ“N */}
          <div style={{ background: 'var(--accent-emerald-subtle)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '14px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Dumbbell size={18} color="var(--accent-emerald)" />
              <strong style={{ fontSize: '14px', color: 'var(--accent-emerald)', fontWeight: '900' }}>
                Sobrecarga Progresiva & Doble ProgresiÃ³n
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5', fontWeight: '600' }}>
              MÃ©todo cientÃ­fico para aumentar fuerza y volumen muscular gradualmente:
            </p>
            <ul style={{ margin: '8px 0 0 0', paddingLeft: '18px', fontSize: '12px', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '4px', fontWeight: '500' }}>
              <li><strong>Pasos:</strong> Si un ejercicio indica "8 a 10 reps" con 80 lbs, inicia con 8 reps.</li>
              <li>La semana siguiente intenta hacer 9 reps, y luego 10 reps con el mismo peso.</li>
              <li>Cuando logres hacer 10 reps en TODAS tus series con excelente forma, ese es el indicador exacto para subir +5 lbs.</li>
            </ul>
          </div>

          {/* ZONA 2 CARDIO */}
          <div style={{ background: 'var(--accent-amber-subtle)', border: '1px solid rgba(245, 158, 11, 0.25)', padding: '14px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Flame size={18} color="var(--accent-amber)" />
              <strong style={{ fontSize: '14px', color: 'var(--accent-amber)', fontWeight: '900' }}>
                Cardio Diario en Zona 2 & NutriciÃ³n
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5', fontWeight: '600' }}>
              Puedes realizar 30-40 minutos diarios de bicicleta estÃ¡tica, elÃ­ptica o caminadora inclinada en Zona 2 (esfuerzo conversacional que utiliza Ã¡cidos grasos sin acumular lactato ni fatigar el SNC).
            </p>
            <ul style={{ margin: '8px 0 0 0', paddingLeft: '18px', fontSize: '12px', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '4px', fontWeight: '500' }}>
              <li><strong>Bajo Impacto:</strong> Evita correr en asfalto para prevenir microtraumatismos excÃ©ntricos en las piernas.</li>
              <li><strong>NutriciÃ³n:</strong> MantÃ©n un dÃ©ficit calÃ³rico moderado (200-500 kcal/dÃ­a) con 1.6 g/kg de proteÃ­na para retener mÃºsculo.</li>
              <li><strong>Monitoreo:</strong> Si tu fuerza en pesas cae, reduce el cardio a 3-4 dÃ­as por semana.</li>
            </ul>
          </div>

          {/* TONELAJE / 1RM */}
          <div style={{ background: 'rgba(168, 85, 247, 0.1)', border: '1px solid rgba(168, 85, 247, 0.25)', padding: '14px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Activity size={18} color="#c084fc" />
              <strong style={{ fontSize: '14px', color: '#c084fc', fontWeight: '900' }}>
                Tonelaje Acumulado (lbs-reps)
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5', fontWeight: '600' }}>
              MÃ©trica de volumen de trabajo total en la sesiÃ³n (`Peso Ã— Repeticiones Ã— Series`). Sirve para medir el trabajo biomecÃ¡nico efectivo producido en el mesociclo.
            </p>
          </div>
        </div>

        {/* BOTÃ“N CERRAR */}
        <button
          type="button"
          onClick={onClose}
          style={{
            width: '100%',
            background: 'var(--accent-blue)',
            color: '#ffffff',
            border: 'none',
            padding: '14px',
            borderRadius: '16px',
            fontSize: '14px',
            fontWeight: '900',
            marginTop: '20px',
            cursor: 'pointer'
          }}
        >
          Entendido, Volver a la App
        </button>
      </div>
    </div>
  );
}
