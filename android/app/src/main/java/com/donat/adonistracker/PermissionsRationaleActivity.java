package com.donat.adonistracker;

import android.app.AlertDialog;
import android.os.Bundle;
import androidx.appcompat.app.AppCompatActivity;

/**
 * Muestra la explicación de privacidad requerida por Android Health Connect
 * cuando el usuario toca "Política de privacidad" en la pantalla de permisos.
 */
public class PermissionsRationaleActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        new AlertDialog.Builder(this)
            .setTitle("Adonis Tracker y Health Connect")
            .setMessage(
                "Adonis Tracker utiliza Health Connect únicamente para:\n\n" +
                "• Leer peso y composición corporal de tu báscula inteligente.\n" +
                "• Leer sueño, frecuencia cardíaca en reposo y pasos de tu reloj (Mi Fitness).\n" +
                "• Guardar tus sesiones de entrenamiento de fuerza.\n\n" +
                "Tus datos se sincronizan exclusivamente con tu cuenta personal."
            )
            .setPositiveButton("Entendido", (dialog, which) -> finish())
            .setOnCancelListener(dialog -> finish())
            .show();
    }
}
