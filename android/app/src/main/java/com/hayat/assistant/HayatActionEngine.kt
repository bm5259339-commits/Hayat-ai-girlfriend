package com.hayat.assistant

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings
import android.util.Log
import org.json.JSONObject

object PackageResolver {
    private val knownPackages = mapOf(
        "whatsapp" to "com.whatsapp",
        "whatsapp business" to "com.whatsapp.w4b",
        "instagram" to "com.instagram.android",
        "youtube" to "com.google.android.youtube",
        "chrome" to "com.android.chrome",
        "browser" to "com.android.chrome",
        "gmail" to "com.google.android.gm",
        "spotify" to "com.spotify.music",
        "maps" to "com.google.android.apps.maps",
        "google maps" to "com.google.android.apps.maps",
        "camera" to "com.android.camera",
        "phone" to "com.android.dialer",
        "dialer" to "com.android.dialer",
        "settings" to "com.android.settings",
        "telegram" to "org.telegram.messenger",
        "facebook" to "com.facebook.katana",
        "snapchat" to "com.snapchat.android",
        "paytm" to "net.one97.paytm",
        "phonepe" to "com.phonepe.app",
        "google pay" to "com.google.android.apps.nbu.paisa.user",
        "gpay" to "com.google.android.apps.nbu.paisa.user"
    )

    fun resolve(ctx: Context, appName: String): String? {
        val normalized = appName.lowercase().trim()
        if (normalized.isEmpty()) return null

        knownPackages[normalized]?.let { pkg ->
            if (isInstalled(ctx.packageManager, pkg)) return pkg
        }

        return try {
            val apps = ctx.packageManager.getInstalledApplications(PackageManager.GET_META_DATA)
            val exact = apps.firstOrNull { app ->
                ctx.packageManager.getApplicationLabel(app).toString().lowercase().trim() == normalized
            }
            if (exact != null) return exact.packageName

            val partial = apps.firstOrNull { app ->
                ctx.packageManager.getApplicationLabel(app).toString().lowercase().contains(normalized)
            }
            partial?.packageName
        } catch (e: Exception) {
            Log.e("HAYAT", "PackageResolver error for $appName: ${e.message}", e)
            null
        }
    }

    private fun isInstalled(pm: PackageManager, pkg: String): Boolean {
        return try {
            pm.getPackageInfo(pkg, 0)
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        }
    }
}

object HayatActionEngine {

    fun launchApp(ctx: Context, appName: String): JSONObject {
        Log.d("HAYAT", "Executing open_app: $appName")
        val normalized = appName.lowercase().trim()

        // Special intent launchers for system apps whose package names vary across OEMs
        val specialIntent: Intent? = when (normalized) {
            "camera" -> Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)
            "settings" -> Intent(Settings.ACTION_SETTINGS)
            "phone", "dialer" -> Intent(Intent.ACTION_DIAL)
            "browser" -> Intent(Intent.ACTION_VIEW, Uri.parse("https://google.com"))
            else -> null
        }

        if (specialIntent != null) {
            specialIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try {
                ctx.startActivity(specialIntent)
                Log.d("HAYAT", "Launched special intent for $appName")
                return JSONObject().apply {
                    put("ok", true)
                    put("packageName", normalized)
                    put("method", "special_intent")
                }
            } catch (e: Exception) {
                Log.w("HAYAT", "Special intent failed for $appName, falling back: ${e.message}")
            }
        }

        val pkg = PackageResolver.resolve(ctx, appName)
        if (pkg == null) {
            Log.e("HAYAT", "App not found or blocked by package visibility: $appName")
            return JSONObject().apply {
                put("ok", false)
                put("packageName", JSONObject.NULL)
                put("error", "App not found: $appName (verify installed or <queries>)")
            }
        }

        // Method 1: Direct getLaunchIntentForPackage
        val launchIntent = ctx.packageManager.getLaunchIntentForPackage(pkg)
        if (launchIntent != null) {
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
            try {
                ctx.startActivity(launchIntent)
                Log.d("HAYAT", "Launched $pkg via getLaunchIntentForPackage")
                return JSONObject().apply {
                    put("ok", true)
                    put("packageName", pkg)
                    put("method", "launch_intent")
                }
            } catch (e: Exception) {
                Log.e("HAYAT", "Direct launch failed for $pkg: ${e.message}", e)
            }
        }

        // Method 2: MAIN / LAUNCHER fallback
        val fallback = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
            setPackage(pkg)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            ctx.startActivity(fallback)
            Log.d("HAYAT", "Launched $pkg via MAIN/LAUNCHER fallback")
            JSONObject().apply {
                put("ok", true)
                put("packageName", pkg)
                put("method", "main_launcher_fallback")
            }
        } catch (e: ActivityNotFoundException) {
            Log.e("HAYAT", "App not launchable: $pkg", e)
            // Method 3: Full-screen intent notification fallback if launched from background restriction
            postFullScreenLaunchNotification(ctx, appName, fallback)
            JSONObject().apply {
                put("ok", false)
                put("packageName", pkg)
                put("error", "ActivityNotFoundException for $pkg; posted launch notification.")
            }
        }
    }

    private fun postFullScreenLaunchNotification(ctx: Context, appName: String, targetIntent: Intent) {
        try {
            val channelId = "hayat_launch"
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    channelId,
                    "HAYAT App Launch",
                    NotificationManager.IMPORTANCE_HIGH
                )
                nm.createNotificationChannel(channel)
            }
            val pi = PendingIntent.getActivity(
                ctx,
                appName.hashCode(),
                targetIntent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Notification.Builder(ctx, channelId)
            } else {
                @Suppress("DEPRECATION")
                Notification.Builder(ctx)
            }
            val notif = builder
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("HAYAT")
                .setContentText("$appName khol rahi hoon...")
                .setFullScreenIntent(pi, true)
                .setAutoCancel(true)
                .build()
            nm.notify(appName.hashCode(), notif)
        } catch (e: Exception) {
            Log.e("HAYAT", "FullScreen launch notification failed: ${e.message}")
        }
    }

    fun dialTarget(ctx: Context, target: String): Boolean {
        return try {
            val digits = target.filter { it.isDigit() || it == '+' }
            val uri = if (digits.isNotEmpty()) Uri.parse("tel:$digits") else Uri.parse("tel:")
            val intent = Intent(Intent.ACTION_DIAL, uri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            ctx.startActivity(intent)
            true
        } catch (e: Exception) {
            Log.e("HAYAT", "Dial failed: ${e.message}", e)
            false
        }
    }

    fun setAlarm(ctx: Context, alarmTime: String): Boolean {
        return try {
            val parts = alarmTime.split(":")
            val hour = parts.getOrNull(0)?.trim()?.toIntOrNull() ?: 7
            val minute = parts.getOrNull(1)?.trim()?.toIntOrNull() ?: 0
            val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
                putExtra(AlarmClock.EXTRA_HOUR, hour)
                putExtra(AlarmClock.EXTRA_MINUTES, minute)
                putExtra(AlarmClock.EXTRA_MESSAGE, "HAYAT Reminder")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            ctx.startActivity(intent)
            true
        } catch (e: Exception) {
            Log.e("HAYAT", "Set alarm failed: ${e.message}", e)
            false
        }
    }

    fun getDiagnosticsJson(ctx: Context): String {
        val visibleAppsCount = try {
            ctx.packageManager.getInstalledApplications(0).size
        } catch (_: Exception) {
            0
        }
        val whatsappPkg = PackageResolver.resolve(ctx, "WhatsApp")
        return JSONObject().apply {
            put("visibleAppsCount", visibleAppsCount)
            put("whatsappPackage", whatsappPkg ?: JSONObject.NULL)
            put("queriesConfigured", visibleAppsCount > 5)
            put("canDrawOverlays", Settings.canDrawOverlays(ctx))
        }.toString()
    }
}
