package com.donat.adonistracker

import android.content.Intent
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.LeanBodyMassRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset

@CapacitorPlugin(name = "HealthConnectBridge")
class HealthConnectPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val requiredPermissions = setOf(
        HealthPermission.getReadPermission(WeightRecord::class),
        HealthPermission.getReadPermission(BodyFatRecord::class),
        HealthPermission.getReadPermission(LeanBodyMassRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(RestingHeartRateRecord::class),
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getWritePermission(ExerciseSessionRecord::class)
    )

    @PluginMethod
    fun checkAvailability(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context)
        val result = JSObject()
        result.put("status", status)
        result.put("available", status == HealthConnectClient.SDK_AVAILABLE)
        call.resolve(result)
    }

    @PluginMethod
    fun getPermissionStatus(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            val res = JSObject()
            res.put("available", false)
            res.put("grantedCount", 0)
            res.put("requiredCount", requiredPermissions.size)
            res.put("allGranted", false)
            call.resolve(res)
            return
        }
        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val res = JSObject()
                res.put("available", true)
                res.put("grantedCount", granted.size)
                res.put("requiredCount", requiredPermissions.size)
                res.put("allGranted", granted.containsAll(requiredPermissions))
                call.resolve(res)
            } catch (e: Exception) {
                val res = JSObject()
                res.put("available", true)
                res.put("grantedCount", 0)
                res.put("requiredCount", requiredPermissions.size)
                res.put("allGranted", false)
                res.put("error", e.message ?: "error_reading_permissions")
                call.resolve(res)
            }
        }
    }

    @PluginMethod
    fun openHealthConnectSettings(call: PluginCall) {
        try {
            val intent = Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            val res = JSObject()
            res.put("opened", true)
            call.resolve(res)
        } catch (e: Exception) {
            val res = JSObject()
            res.put("opened", false)
            res.put("error", e.message ?: "cannot_open_settings")
            call.resolve(res)
        }
    }

    @PluginMethod
    fun requestHealthPermissions(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            val res = JSObject()
            res.put("granted", false)
            res.put("reason", "health_connect_unavailable")
            call.resolve(res)
            return
        }

        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val alreadyGranted = client.permissionController.getGrantedPermissions()
                if (alreadyGranted.containsAll(requiredPermissions)) {
                    val res = JSObject()
                    res.put("granted", true)
                    res.put("grantedCount", alreadyGranted.size)
                    res.put("requiredCount", requiredPermissions.size)
                    call.resolve(res)
                    return@launch
                }

                val contract = PermissionController.createRequestPermissionResultContract()
                val intent: Intent = contract.createIntent(context, requiredPermissions)
                startActivityForResult(call, intent, "onPermissionsResult")
            } catch (e: Exception) {
                val res = JSObject()
                res.put("granted", false)
                res.put("error", e.message ?: "error_requesting_permissions")
                call.resolve(res)
            }
        }
    }

    @ActivityCallback
    private fun onPermissionsResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val res = JSObject()
                res.put("granted", granted.isNotEmpty())
                res.put("allGranted", granted.containsAll(requiredPermissions))
                res.put("grantedCount", granted.size)
                res.put("requiredCount", requiredPermissions.size)
                call.resolve(res)
            } catch (e: Exception) {
                val res = JSObject()
                res.put("granted", false)
                res.put("error", e.message ?: "error_checking_permissions")
                call.resolve(res)
            }
        }
    }

    @PluginMethod
    fun readRecentSummary(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect no está disponible en este dispositivo")
            return
        }

        val days = (call.getInt("days") ?: 14).coerceIn(1, 30)
        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val now = Instant.now()
                val startRange = now.minus(Duration.ofDays(days.toLong()))
                val startOfToday = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant()

                val out = JSObject()
                out.put("syncedAt", now.toString())

                // 1. Último peso (báscula inteligente)
                if (granted.contains(HealthPermission.getReadPermission(WeightRecord::class))) {
                    val weights = client.readRecords(
                        ReadRecordsRequest(WeightRecord::class, TimeRangeFilter.between(startRange, now))
                    ).records
                    val latest = weights.maxByOrNull { it.time }
                    if (latest != null) {
                        out.put("weightKg", Math.round(latest.weight.inKilograms * 100.0) / 100.0)
                        out.put("weightTime", latest.time.toString())
                    }
                }

                // 2. Último % de grasa corporal
                if (granted.contains(HealthPermission.getReadPermission(BodyFatRecord::class))) {
                    val fats = client.readRecords(
                        ReadRecordsRequest(BodyFatRecord::class, TimeRangeFilter.between(startRange, now))
                    ).records
                    val latestFat = fats.maxByOrNull { it.time }
                    if (latestFat != null) {
                        out.put("bodyFatPct", Math.round(latestFat.percentage.value * 10.0) / 10.0)
                        out.put("bodyFatTime", latestFat.time.toString())
                    }
                }

                // 3. Masa magra (si la báscula la escribe)
                if (granted.contains(HealthPermission.getReadPermission(LeanBodyMassRecord::class))) {
                    val leans = client.readRecords(
                        ReadRecordsRequest(LeanBodyMassRecord::class, TimeRangeFilter.between(startRange, now))
                    ).records
                    val latestLean = leans.maxByOrNull { it.time }
                    if (latestLean != null) {
                        out.put("leanBodyMassKg", Math.round(latestLean.mass.inKilograms * 100.0) / 100.0)
                    }
                }

                // 4. Última sesión de sueño (Redmi Watch / Mi Fitness)
                if (granted.contains(HealthPermission.getReadPermission(SleepSessionRecord::class))) {
                    val sleepStart = now.minus(Duration.ofHours(36))
                    val sleeps = client.readRecords(
                        ReadRecordsRequest(SleepSessionRecord::class, TimeRangeFilter.between(sleepStart, now))
                    ).records
                    val latestSleep = sleeps.maxByOrNull { it.endTime }
                    if (latestSleep != null) {
                        val minutes = Duration.between(latestSleep.startTime, latestSleep.endTime).toMinutes()
                        out.put("sleepMinutes", minutes)
                        out.put("sleepEndTime", latestSleep.endTime.toString())
                    }
                }

                // 5. Última FC en reposo
                if (granted.contains(HealthPermission.getReadPermission(RestingHeartRateRecord::class))) {
                    val hrs = client.readRecords(
                        ReadRecordsRequest(RestingHeartRateRecord::class, TimeRangeFilter.between(startRange, now))
                    ).records
                    val latestHr = hrs.maxByOrNull { it.time }
                    if (latestHr != null) {
                        out.put("restingHrBpm", latestHr.beatsPerMinute)
                        out.put("restingHrTime", latestHr.time.toString())
                    }
                }

                // 6. Pasos acumulados de hoy
                if (granted.contains(HealthPermission.getReadPermission(StepsRecord::class))) {
                    val steps = client.readRecords(
                        ReadRecordsRequest(StepsRecord::class, TimeRangeFilter.between(startOfToday, now))
                    ).records
                    val totalSteps = steps.sumOf { it.count }
                    out.put("stepsToday", totalSteps)
                }

                out.put("grantedPermissionsCount", granted.size)
                call.resolve(out)
            } catch (e: Exception) {
                call.reject("Error leyendo Health Connect: ${e.message}")
            }
        }
    }

    @PluginMethod
    fun writeWorkoutSession(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            val res = JSObject()
            res.put("saved", false)
            res.put("reason", "health_connect_unavailable")
            call.resolve(res)
            return
        }

        val title = call.getString("title") ?: "Adonis Tracker — Fuerza"
        val endMs = call.getLong("endTimeMs") ?: System.currentTimeMillis()
        val startMs = call.getLong("startTimeMs") ?: (endMs - 45L * 60L * 1000L)

        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                if (!granted.contains(HealthPermission.getWritePermission(ExerciseSessionRecord::class))) {
                    val res = JSObject()
                    res.put("saved", false)
                    res.put("reason", "missing_write_permission")
                    call.resolve(res)
                    return@launch
                }

                val zoneOffset: ZoneOffset = ZoneId.systemDefault().rules.getOffset(Instant.now())
                val record = ExerciseSessionRecord(
                    startTime = Instant.ofEpochMilli(startMs),
                    startZoneOffset = zoneOffset,
                    endTime = Instant.ofEpochMilli(endMs),
                    endZoneOffset = zoneOffset,
                    exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING,
                    title = title
                )
                client.insertRecords(listOf(record))
                val res = JSObject()
                res.put("saved", true)
                call.resolve(res)
            } catch (e: Exception) {
                val res = JSObject()
                res.put("saved", false)
                res.put("error", e.message ?: "error_writing_workout")
                call.resolve(res)
            }
        }
    }
}
