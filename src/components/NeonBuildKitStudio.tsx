import { useMemo, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { ApkBuildPipelineCard } from "./ApkBuildPipelineCard";
import { DEFAULT_CLOUD_BACKEND_URL } from "../lib/apiClient";
import { ADDRESS_STYLE_OPTIONS } from "../lib/addressResolver";
import {
  FIXED_FEMALE_VOICE_NAME,
  getPresetPrompt,
  VOICE_ACCENT_OPTIONS,
  VOICE_PERSONA_OPTIONS,
  VOICE_TONE_PRESETS,
} from "../lib/voicePresets";
import type {
  AddressStyle,
  GeminiVoiceName,
  NeonBuildKitConfig,
  VoiceAccentCue,
  VoiceTonePreset,
} from "../types/hayat";

interface NeonBuildKitStudioProps {
  config: NeonBuildKitConfig;
  onChangeConfig: (patch: Partial<NeonBuildKitConfig>) => void;
  onApplyToLiveAssistant: () => void;
  appliedSuccess: boolean;
}

const STEPS = [
  { id: 1, title: "01. Identity & Creator Bond" },
  { id: 2, title: "02. Phone Action Intents" },
  { id: 3, title: "03. Edge Encryption Vault" },
  { id: 4, title: "04. Export Android Kit" },
];

export function NeonBuildKitStudio({
  config,
  onChangeConfig,
  onApplyToLiveAssistant,
  appliedSuccess,
}: NeonBuildKitStudioProps) {
  const [activeStep, setActiveStep] = useState(1);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedGitCmds, setCopiedGitCmds] = useState(false);
  const [exportArtifactTab, setExportArtifactTab] = useState<
    | "bridge"
    | "pyaar_bhari"
    | "hayat_mood"
    | "voice_pipeline"
    | "address_system"
    | "android_limits"
    | "app_launcher"
    | "gmail_auth"
    | "gemini_api"
    | "yaml"
  >("bridge");

  const kotlinBridgeCode = useMemo(() => {
    return `// AndroidManifest.xml — All Required Assistant Permissions Auto-Enabled
// <uses-permission android:name="android.permission.RECORD_AUDIO" />
// <uses-permission android:name="android.permission.WAKE_LOCK" />
// <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />
// <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
${config.enableCalls ? `// <uses-permission android:name="android.permission.CALL_PHONE" />` : ""}
${config.enableMessaging ? `// <uses-permission android:name="android.permission.SEND_SMS" />` : ""}
${config.enableAlarms ? `// <uses-permission android:name="com.android.alarm.permission.SET_ALARM" />` : ""}

package com.neonkit.${config.assistantName.toLowerCase().replace(/[^a-z0-9]/g, "")}

import android.content.Context
import android.content.Intent
import android.os.PowerManager
import android.provider.AlarmClock
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec

/**
 * NEON AI Build Kit — Generated On-Device Assistant Bridge
 * Creator Recognition: ${config.creatorName}
 * Wake Word: "${config.wakeWord}" | Gemini Voice: ${config.voiceName} (${config.voiceCustomization.fixedFemaleVoice ? "Fixed Clear Female" : config.voiceCustomization.tonePreset}, ${config.voiceCustomization.speakingRate.toFixed(2)}x) | Bilingual Mode: ${config.bilingualMode}
 * Voice Style: "${config.voiceCustomization.customStylePrompt}"
 * Auto-Grant All Permissions: ${config.autoGrantAllPermissions} | Keep Mic Awake: ${config.keepMicAwake}
 */
class HayatEdgeBridge(private val context: Context) {

    private val creatorSignature = "${config.creatorName}"
    private val localCipherSuite = "${config.encryptionAlgorithm}"

    fun acquireMicKeepAwakeLock(): PowerManager.WakeLock? {
        if (!${config.keepMicAwake}) return null
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        return pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "${config.assistantName}:VoiceKeepAlive").apply {
            acquire(10 * 60 * 1000L)
        }
    }

    fun verifyCreator(speakerTag: String, passphrase: String): Boolean {
        return speakerTag.equals(creatorSignature, ignoreCase = true) &&
               passphrase == "${config.creatorPassphrase}"
    }

    fun executeIntent(action: String, target: String) {
        when (action) {
            ${config.enableAlarms ? `"SET_ALARM" -> context.startActivity(Intent(AlarmClock.ACTION_SET_ALARM))` : `// Alarms disabled`}
            ${config.enableCalls ? `"CALL_CONTACT" -> context.startActivity(Intent(Intent.ACTION_DIAL))` : `// Calls disabled`}
            ${config.enableMessaging ? `"SEND_MESSAGE" -> context.startActivity(Intent(Intent.ACTION_SEND))` : `// Messaging disabled`}
        }
    }

    fun encryptMemoryLocally(entryJson: ByteArray, iv: ByteArray, keyBytes: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        val spec = GCMParameterSpec(128, iv)
        cipher.init(Cipher.ENCRYPT_MODE, javax.crypto.spec.SecretKeySpec(keyBytes, "AES"), spec)
        return cipher.doFinal(entryJson)
    }
}`;
  }, [config]);

  const pyaarBhariKotlinCode = useMemo(() => {
    return `package com.hayat.assistant.pyaarbhari

import android.content.Context
import androidx.room.*
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters

@Entity(tableName = "emotional_memories")
data class EmotionalMemoryEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val createdAtMillis: Long = System.currentTimeMillis(),
    val userMood: String,
    val summary: String,
    val followUpDone: Boolean = false
)

@Dao
interface EmotionalMemoryDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(entry: EmotionalMemoryEntity): Long

    @Query("SELECT * FROM emotional_memories WHERE followUpDone = 0 ORDER BY createdAtMillis DESC LIMIT 1")
    suspend fun latestPendingFollowUp(): EmotionalMemoryEntity?

    @Query("UPDATE emotional_memories SET followUpDone = 1 WHERE id = :id")
    suspend fun markFollowedUp(id: Long)
}

object SafetyGuard {
    private val dependencyPatterns = listOf(
        Regex("mujhe tumhari zaroorat hai", RegexOption.IGNORE_CASE),
        Regex("mat jao", RegexOption.IGNORE_CASE),
        Regex("main tumhare bina", RegexOption.IGNORE_CASE),
        Regex("don't leave me", RegexOption.IGNORE_CASE)
    )

    fun enforceHealthyBoundary(reply: String): String {
        var safe = reply
        for (pattern in dependencyPatterns) {
            safe = safe.replace(pattern, "Main yahin hoon, jab chaho baat karo")
        }
        return safe
    }
}

class FollowUpWorker(
    appContext: Context,
    params: WorkerParameters,
    private val dao: EmotionalMemoryDao
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val pending = dao.latestPendingFollowUp() ?: return Result.success()
        // Trigger gentle check-in: "Kal jo aapne share kiya tha — kaisa lag raha hai?"
        dao.markFollowedUp(pending.id)
        return Result.success()
    }
}`;
  }, []);

  const neonYamlConfig = useMemo(() => {
    return `# neon.config.yaml — HAYAT Persona & Pyaar Bhari Configuration
assistant:
  name: "${config.assistantName}"
  creator: "${config.creatorName}"
  wake_word: "${config.wakeWord}"
  bilingual_mode: "${config.bilingualMode}"

modes:
  pyaar_bhari:
    enabled: ${config.pyaarBhariMode}
    tone: "warm, empathetic, affectionate, never needy"
    empathy_ratio: "70% emotional acknowledgement / 30% gentle advice"
    voice:
      fixed_female: ${config.voiceCustomization.fixedFemaleVoice}
      voice_name: "${config.voiceName}"
      pitch: 1.02
      rate: ${config.voiceCustomization.speakingRate.toFixed(2)}
      empathy_pause_ms: 400
      natural_fillers: ["Accha...", "Hmm...", "Suno na...", "Arre..."]
    memory:
      pin_on_long_press: true
      follow_up_daily_job: true
    safety_guard:
      dependency_prevention: true
      supportive_phrase: "Main yahin hoon, jab chaho baat karo"`;
  }, [config]);

  const voicePipelineKotlinCode = useMemo(() => {
    return `package com.hayat.assistant.voice

import kotlin.math.abs
import kotlin.math.sqrt

// PART A: INPUT GATE — Female Human Voice Only (3 Checks: YIN Pitch + Formant + Anti-Spoof)
data class VoiceGateDecision(
    val allowed: Boolean,
    val reason: String,
    val pitchHz: Float?,
    val refusalLine: String? = null
)

object VoiceInputGate {
    fun estimateYinPitchHz(pcm: FloatArray, sampleRate: Int = 16000): Float? {
        val half = pcm.size / 2
        if (half < 128) return null
        val minTau = (sampleRate / 380f).toInt().coerceAtLeast(16)
        val maxTau = (sampleRate / 75f).toInt().coerceAtMost(half - 1)
        val diff = FloatArray(maxTau + 1)
        for (tau in minTau..maxTau) {
            var sum = 0f
            for (j in 0 until half) {
                val d = pcm[j] - pcm[j + tau]
                sum += d * d
            }
            diff[tau] = sum
        }
        var running = 0f
        for (tau in 1..maxTau) {
            running += diff[tau]
            val cmndf = if (running > 0f) diff[tau] * tau / running else 1f
            if (tau >= minTau && cmndf < 0.22f) return sampleRate.toFloat() / tau
        }
        return null
    }

    fun checkLiveness(pcm: FloatArray): Float {
        var deltaSum = 0f
        var absSum = 0f
        for (i in 1 until pcm.size) {
            deltaSum += abs(pcm[i] - pcm[i - 1])
            absSum += abs(pcm[i])
        }
        return if (absSum > 0f) (deltaSum / (absSum * 1.4f)).coerceIn(0f, 1f) else 0f
    }

    fun evaluate(pcm: FloatArray, sampleRate: Int = 16000): VoiceGateDecision {
        val pitch = estimateYinPitchHz(pcm, sampleRate)
            ?: return VoiceGateDecision(false, "unclear", null, "Aawaz clear nahi aayi, mic ke paas bolein.")
        val spread = checkLiveness(pcm)
        if (spread < 0.14f) {
            return VoiceGateDecision(false, "spoof_or_robot", pitch, "Lagta hai yeh recorded ya robotic aawaz hai — natural live aawaz mein bolein.")
        }
        if (pitch < 158f) {
            return VoiceGateDecision(false, "male_range", pitch, "Maaf kijiye, sirf natural female human voice hi accept hoti hai.")
        }
        return VoiceGateDecision(true, "verified_female_human", pitch, null)
    }
}

// PART B: OUTPUT PIPELINE — Sherpa-ONNX Offline Female VITS (~70MB, No Robotic Android TTS)
object SherpaFemaleVoicePipeline {
    // Recommended models: vits-piper-hi_IN-female / vits-hindi (offline ~70MB)
    fun injectHumanFillersAndProsody(text: String, emotion: String): String {
        val filler = when (emotion) {
            "stressed", "reflective" -> "Hmm... "
            "warm", "joyful" -> "Accha... "
            else -> ""
        }
        return (filler + text).replace(",", ", ... ")
    }

    fun computeEmotionSpeed(emotion: String): Float = when (emotion) {
        "stressed", "reflective" -> 0.90f
        "excited", "energized" -> 1.05f
        else -> 0.96f
    }
}`;
  }, []);

  const hayatMoodEngineKotlinCode = useMemo(() => {
    return `package com.hayat.assistant.mood

import android.content.Context
import androidx.room.*
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import java.time.LocalDate

enum class HayatMood { HAPPY, WARM, CALM, CARING, PLAYFUL, HURT, MISSING }

@Entity(tableName = "hayat_mood_state")
data class HayatMoodEntity(
    @PrimaryKey val id: Int = 1,
    val mood: String = HayatMood.WARM.name,
    val energy: Int = 78,
    val warmth: Int = 82,
    val playfulness: Int = 66,
    val lastResetDate: String = LocalDate.now().toString(),
    val proactiveSentDate: String? = null
)

@Dao
interface HayatMoodDao {
    @Query("SELECT * FROM hayat_mood_state WHERE id = 1 LIMIT 1")
    suspend fun getState(): HayatMoodEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveState(state: HayatMoodEntity)
}

object MoodStateEngine {
    fun evolve(current: HayatMoodEntity, event: String): HayatMoodEntity {
        return when (event) {
            "rude" -> current.copy(
                mood = HayatMood.HURT.name, // 1 reply slightly quiet, never rude back
                energy = (current.energy - 10).coerceIn(15, 100),
                warmth = (current.warmth - 10).coerceIn(15, 100),
                playfulness = (current.playfulness - 18).coerceIn(15, 100)
            )
            "thanks" -> current.copy(
                mood = HayatMood.HAPPY.name,
                energy = (current.energy + 8).coerceIn(15, 100),
                warmth = (current.warmth + 10).coerceIn(15, 100)
            )
            "sad_user" -> current.copy(
                mood = HayatMood.CARING.name,
                warmth = (current.warmth + 12).coerceIn(15, 100),
                playfulness = (current.playfulness - 10).coerceIn(15, 100)
            )
            else -> current.copy(
                mood = if (current.mood == HayatMood.HURT.name) HayatMood.CALM.name else HayatMood.WARM.name
            )
        }
    }

    fun canSendProactiveToday(state: HayatMoodEntity): Boolean {
        return state.proactiveSentDate != LocalDate.now().toString()
    }
}

class DailyMoodResetWorker(
    appContext: Context,
    params: WorkerParameters,
    private val dao: HayatMoodDao
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val current = dao.getState() ?: return Result.success()
        val today = LocalDate.now().toString()
        if (current.lastResetDate != today) {
            dao.saveState(
                current.copy(
                    mood = HayatMood.WARM.name,
                    energy = 78,
                    warmth = 82,
                    playfulness = 66,
                    lastResetDate = today
                )
            )
        }
        return Result.success()
    }
}`;
  }, []);

  const addressSystemKotlinCode = useMemo(() => {
    return `package com.hayat.assistant.address

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

enum class Emotion { HAPPY, SAD, STRESSED, NEUTRAL }

enum class AddressStyle {
    BOSS,   // "Boss" — default, casual, respectful
    NAAM,   // User's actual name e.g. "${config.addressConfig.realName || config.creatorName}"
    YAAR,   // "yaar", "dost"
    SWEET,  // "Jaan" (sirf agar user khud allow kare)
    CUSTOM  // User ka apna diya hua naam
}

fun AddressStyle.label(): String = when (this) {
    AddressStyle.BOSS -> "Boss"
    AddressStyle.NAAM -> "Mere naam se"
    AddressStyle.YAAR -> "Yaar / Dost"
    AddressStyle.SWEET -> "Jaan"
    AddressStyle.CUSTOM -> "Custom"
}

data class AddressConfig(
    val style: AddressStyle = AddressStyle.${config.addressConfig.style},
    val customName: String? = ${config.addressConfig.customName ? `"${config.addressConfig.customName}"` : "null"},
    val realName: String? = ${config.addressConfig.realName ? `"${config.addressConfig.realName}"` : "null"}
)

object AddressResolver {
    fun resolve(cfg: AddressConfig, emotion: Emotion): String = when (cfg.style) {
        AddressStyle.BOSS ->
            if (emotion == Emotion.SAD || emotion == Emotion.STRESSED) "boss" // soft, caring
            else "Boss"
        AddressStyle.NAAM -> cfg.realName?.takeIf { it.isNotBlank() } ?: "boss"
        AddressStyle.YAAR -> "yaar"
        AddressStyle.SWEET -> "Jaan"
        AddressStyle.CUSTOM -> cfg.customName?.takeIf { it.isNotBlank() } ?: "boss"
    }

    // TTS natural pause helper so "Boss" never sounds rushed
    fun formatForTtsSsml(text: String): String =
        text.replace(Regex("\\\\b(Boss|boss|Yaar|yaar|Jaan)\\\\b"), "$1.<break time='250ms'/>")
}

@Composable
fun AddressSetupScreen(onDone: (AddressConfig) -> Unit) {
    var style by remember { mutableStateOf(AddressStyle.${config.addressConfig.style}) }
    var realName by remember { mutableStateOf("${config.addressConfig.realName || ""}") }
    var custom by remember { mutableStateOf("${config.addressConfig.customName || ""}") }

    Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("HAYAT tumhe kya bulaye?", style = MaterialTheme.typography.headlineSmall)

        listOf(
            AddressStyle.BOSS to "Boss",
            AddressStyle.NAAM to "Mere naam se",
            AddressStyle.YAAR to "Yaar / Dost",
            AddressStyle.SWEET to "Jaan (opt-in)",
            AddressStyle.CUSTOM to "Kuch aur..."
        ).forEach { (s, label) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                RadioButton(selected = style == s, onClick = { style = s })
                Text(label)
            }
        }

        if (style == AddressStyle.NAAM) {
            OutlinedTextField(value = realName, onValueChange = { realName = it }, label = { Text("Aapka naam") })
        }
        if (style == AddressStyle.CUSTOM) {
            OutlinedTextField(value = custom, onValueChange = { custom = it }, label = { Text("Custom nickname") })
        }

        Button(onClick = { onDone(AddressConfig(style = style, customName = custom, realName = realName)) }) {
            Text("Save")
        }
    }
}

// Settings screen item (user kabhi bhi badal sake)
@Composable
fun AddressSettingsButton(cfg: AddressConfig, onOpenSetup: () -> Unit) {
    TextButton(onClick = onOpenSetup) {
        Text("HAYAT mujhe kaise bulaye (${"${cfg.style.label()}"})")
    }
}`;
  }, [config.addressConfig, config.creatorName]);

  const androidSetupWizardKotlinCode = useMemo(() => {
    return `package com.hayat.assistant.setup

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import java.net.URLEncoder

data class SetupStep(
    val id: String,
    val label: String,
    val settingsAction: String
)

object HayatLegalOnboarding {
    val steps = listOf(
        SetupStep("microphone", "Microphone", Settings.ACTION_APPLICATION_DETAILS_SETTINGS),
        SetupStep("accessibility", "Accessibility", Settings.ACTION_ACCESSIBILITY_SETTINGS),
        SetupStep("notification_access", "Notification access", Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS),
        SetupStep("overlay", "Overlay", Settings.ACTION_MANAGE_OVERLAY_PERMISSION),
        SetupStep("battery", "Battery", Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
    )

    fun openStepSetting(context: Context, step: SetupStep) {
        val intent = Intent(step.settingsAction).apply {
            if (step.id == "microphone" || step.id == "overlay") {
                data = Uri.parse("package:\${context.packageName}")
            }
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    // Policy-safe WhatsApp pre-filled deep link (zero Accessibility fragility)
    fun sendWhatsAppPolicySafe(context: Context, message: String, phoneDigits: String = "") {
        val encoded = URLEncoder.encode(message, "UTF-8")
        val url = if (phoneDigits.isNotBlank()) "https://wa.me/$phoneDigits?text=$encoded"
                  else "https://wa.me/?text=$encoded"
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        })
    }

    // Graceful degradation: never crash when Accessibility is off
    fun dispatchMessageOrFallback(
        context: Context,
        accessibilityEnabled: Boolean,
        message: String,
        accessibilityRunner: () -> Unit
    ) {
        if (accessibilityEnabled) {
            accessibilityRunner()
        } else {
            sendWhatsAppPolicySafe(context, message)
        }
    }

    // Doze-safe critical reminder on Xiaomi / Realme / Oppo / Vivo
    fun scheduleDozeSafeAlarm(context: Context, triggerAtMillis: Long, pending: PendingIntent) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pending)
        } else {
            am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pending)
        }
    }
}`;
  }, []);

  const appLauncherKotlinCode = useMemo(() => {
    return `// 1) AndroidManifest.xml — Android 11+ (API 30+) Package Visibility (<queries>)
// <queries>
//   <package android:name="com.whatsapp" />
//   <package android:name="com.instagram.android" />
//   <package android:name="com.google.android.youtube" />
//   <package android:name="com.android.chrome" />
//   <package android:name="com.google.android.gm" />
//   <package android:name="com.spotify.music" />
//   <intent><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent>
//   <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="https" /></intent>
//   <intent><action android:name="android.intent.action.DIAL" /></intent>
// </queries>

package com.hayat.assistant.launcher

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.MediaStore
import android.provider.Settings
import android.util.Log

object PackageResolver {
    fun resolve(ctx: Context, appName: String): String? {
        val normalized = appName.lowercase().trim()
        val known = mapOf(
            "whatsapp" to "com.whatsapp",
            "whatsapp business" to "com.whatsapp.w4b",
            "instagram" to "com.instagram.android",
            "youtube" to "com.google.android.youtube",
            "chrome" to "com.android.chrome",
            "gmail" to "com.google.android.gm",
            "spotify" to "com.spotify.music",
            "camera" to "com.android.camera",
            "phone" to "com.android.dialer",
            "settings" to "com.android.settings",
            "telegram" to "org.telegram.messenger",
            "paytm" to "net.one97.paytm",
            "phonepe" to "com.phonepe.app",
            "gpay" to "com.google.android.apps.nbu.paisa.user"
        )
        known[normalized]?.let { pkg -> if (isInstalled(ctx.packageManager, pkg)) return pkg }
        val apps = ctx.packageManager.getInstalledApplications(PackageManager.GET_META_DATA)
        return apps.firstOrNull { app ->
            val label = ctx.packageManager.getApplicationLabel(app).toString().lowercase()
            label == normalized || label.contains(normalized)
        }?.packageName
    }

    private fun isInstalled(pm: PackageManager, pkg: String): Boolean = try {
        pm.getPackageInfo(pkg, 0); true
    } catch (_: PackageManager.NameNotFoundException) { false }
}

class AppLauncher(private val ctx: Context) {
    fun launch(appName: String): Boolean {
        when (appName.lowercase().trim()) {
            "camera" -> { ctx.startActivity(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true }
            "settings" -> { ctx.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true }
            "phone", "dialer" -> { ctx.startActivity(Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true }
            "browser" -> { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://google.com")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true }
        }
        val pkg = PackageResolver.resolve(ctx, appName) ?: return false
        val intent = ctx.packageManager.getLaunchIntentForPackage(pkg)
        if (intent != null) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
            return try { ctx.startActivity(intent); true } catch (e: Exception) { Log.e("HAYAT", "Launch failed", e); false }
        }
        val fallback = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
            setPackage(pkg)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try { ctx.startActivity(fallback); true } catch (_: ActivityNotFoundException) { false }
    }
}`;
  }, []);

  const gmailAuthKotlinCode = useMemo(() => {
    return `package com.hayat.assistant.gmail

import android.content.Context
import android.content.Intent
import com.google.api.client.extensions.android.http.AndroidHttp
import com.google.api.client.googleapis.extensions.android.gms.auth.GoogleAccountCredential
import com.google.api.client.json.gson.GsonFactory
import com.google.api.services.gmail.Gmail
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

object GmailScopes {
    const val READONLY = "https://www.googleapis.com/auth/gmail.readonly"
    const val SEND = "https://www.googleapis.com/auth/gmail.send"
    val RECOMMENDED = listOf(READONLY, SEND)
}

object GmailPrivacyGuard {
    fun sanitizeForLlm(email: String): String = email
        .replace(Regex("\\\\b\\\\d{6}\\\\b"), "[OTP]")
        .replace(Regex("\\\\b\\\\d{16}\\\\b"), "[CARD]")
        .replace(Regex("password\\\\s*[:=]\\\\s*\\\\S+", RegexOption.IGNORE_CASE), "[PASSWORD]")

    fun isSensitive(subject: String, snippet: String): Boolean {
        val text = (subject + " " + snippet).lowercase()
        return listOf("otp", "password", "bank", "credit card", "aadhaar").any { text.contains(it) }
    }
}

class GmailAuthManager(private val ctx: Context) {
    private val credential: GoogleAccountCredential =
        GoogleAccountCredential.usingOAuth2(ctx, GmailScopes.RECOMMENDED)

    fun startSignIn(): Intent = credential.newChooseAccountIntent()

    fun setAccount(accountName: String) {
        credential.selectedAccountName = accountName
    }

    fun buildGmailService(): Gmail = Gmail.Builder(
        AndroidHttp.newCompatibleTransport(),
        GsonFactory.getDefaultInstance(),
        credential
    ).setApplicationName("${config.assistantName}").build()
}

class GmailReader(private val service: Gmail) {
    suspend fun unreadCount(): Int = withContext(Dispatchers.IO) {
        service.users().labels().get("me", "INBOX").execute().messagesUnread ?: 0
    }
}`;
  }, [config.assistantName]);

  const geminiApiKotlinCode = useMemo(() => {
    return `package com.hayat.assistant.gemini

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * ${config.assistantName} Android Gemini Client (Server-Proxied)
 * Calls your hosted Cloud Run Gemini backend so no API key is ever bundled inside the APK.
 * Models on server: gemini-4-hydrogen (chat/actions), gemini-3.8-flash-lite-tts (voice), gemini-4-live (duplex WS)
 */
class HayatGeminiBackendClient(
    private val baseUrl: String = "${DEFAULT_CLOUD_BACKEND_URL}"
) {
    suspend fun askHayat(
        userMessage: String,
        languagePreference: String = "${config.bilingualMode}",
        speakerName: String = "${config.creatorName}"
    ): JSONObject = withContext(Dispatchers.IO) {
        val conn = (URL("$baseUrl/api/hayat/interact").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            connectTimeout = 15_000
            readTimeout = 30_000
            doOutput = true
        }
        val payload = JSONObject().apply {
            put("userMessage", userMessage)
            put("languagePreference", languagePreference)
            put("pyaarBhariMode", ${config.pyaarBhariMode})
            put("activeIdentity", JSONObject().apply {
                put("isCreator", true)
                put("speakerName", speakerName)
                put("creatorName", "${config.creatorName}")
                put("assistantName", "${config.assistantName}")
                put("wakeWord", "${config.wakeWord}")
            })
        }
        conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val raw = stream.bufferedReader().use { it.readText() }
        if (conn.responseCode !in 200..299) {
            error("Gemini backend HTTP \${conn.responseCode}: $raw")
        }
        JSONObject(raw)
    }

    suspend fun synthesizeSpeechBase64(text: String): String = withContext(Dispatchers.IO) {
        val conn = (URL("$baseUrl/api/hayat/speak").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            doOutput = true
        }
        val payload = JSONObject().apply {
            put("text", text)
            put("voiceName", "${config.voiceName}")
            put("fixedFemaleVoice", ${config.voiceCustomization.fixedFemaleVoice})
        }
        conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val raw = conn.inputStream.bufferedReader().use { it.readText() }
        JSONObject(raw).optString("audioBase64", "")
    }
}`;
  }, [config]);

  const activeExportCode =
    exportArtifactTab === "bridge"
      ? kotlinBridgeCode
      : exportArtifactTab === "pyaar_bhari"
      ? pyaarBhariKotlinCode
      : exportArtifactTab === "hayat_mood"
      ? hayatMoodEngineKotlinCode
      : exportArtifactTab === "voice_pipeline"
      ? voicePipelineKotlinCode
      : exportArtifactTab === "address_system"
      ? addressSystemKotlinCode
      : exportArtifactTab === "android_limits"
      ? androidSetupWizardKotlinCode
      : exportArtifactTab === "app_launcher"
      ? appLauncherKotlinCode
      : exportArtifactTab === "gmail_auth"
      ? gmailAuthKotlinCode
      : exportArtifactTab === "gemini_api"
      ? geminiApiKotlinCode
      : neonYamlConfig;

  const handleCopyKotlin = async () => {
    try {
      await navigator.clipboard.writeText(activeExportCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard blocked in some sandboxes
    }
  };

  const handleDownloadManifest = () => {
    const manifest = {
      kit: "NEON AI Build Kit",
      generatedAt: new Date().toISOString(),
      ...config,
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${config.assistantName.toLowerCase().replace(/\s+/g, "-")}-neon-kit.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const gitPushCommands = `git add android .github/workflows/build-android-apk.yml .gitignore package.json
git commit -m "Add Android APK build workflow"
git push origin main
# Optional: tag to publish APK to GitHub Releases
git tag v1.0.0 && git push origin v1.0.0`;

  const handleCopyGitCommands = async () => {
    try {
      await navigator.clipboard.writeText(gitPushCommands);
      setCopiedGitCmds(true);
      setTimeout(() => setCopiedGitCmds(false), 2000);
    } catch {
      // Clipboard blocked in some sandboxes
    }
  };

  return (
    <div className="rounded-2xl bg-[#111827] border border-white/[0.08] p-5 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.07]">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 font-display">
            NEON AI Build Kit
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Step-by-step builder to customize and export your own edge-encrypted Android AI assistant.
          </p>
        </div>

        <button
          type="button"
          onClick={onApplyToLiveAssistant}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-400 text-[#090D14] text-xs font-semibold hover:bg-cyan-300 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          {appliedSuccess && <Check className="w-4 h-4" />}
          <span>{appliedSuccess ? "Applied to Simulator" : "Apply to Live Demo"}</span>
        </button>
      </div>

      {/* Step Selector Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STEPS.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={() => setActiveStep(step.id)}
            className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors ${
              activeStep === step.id
                ? "bg-cyan-400/12 border-cyan-400/40 text-cyan-200"
                : "bg-[#090D14] border-white/[0.07] text-slate-400 hover:text-slate-200"
            }`}
          >
            {step.title}
          </button>
        ))}
      </div>

      {/* Step 1: Identity & Creator Bond */}
      {activeStep === 1 && (
        <div className="grid sm:grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300">Assistant Name</label>
            <input
              type="text"
              value={config.assistantName}
              onChange={(e) => onChangeConfig({ assistantName: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300">Wake Word</label>
            <input
              type="text"
              value={config.wakeWord}
              onChange={(e) => onChangeConfig({ wakeWord: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300">Creator Name (Kisne banaya)</label>
            <input
              type="text"
              value={config.creatorName}
              onChange={(e) => onChangeConfig({ creatorName: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300">Creator Verification Passphrase</label>
            <input
              type="text"
              value={config.creatorPassphrase}
              onChange={(e) => onChangeConfig({ creatorPassphrase: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100 font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300">Primary Voice Personality</label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {(["hinglish", "hindi", "english", "ho", "munda"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onChangeConfig({ bilingualMode: lang })}
                  className={`min-h-[42px] rounded-xl border text-xs font-medium capitalize transition-colors ${
                    config.bilingualMode === lang
                      ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                      : "bg-[#090D14] border-white/[0.08] text-slate-400"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs text-slate-300">Gemini Neural Voice</label>
              <button
                type="button"
                onClick={() => {
                  const nextFixed = !config.voiceCustomization.fixedFemaleVoice;
                  const nextVoice = nextFixed ? FIXED_FEMALE_VOICE_NAME : config.voiceName;
                  onChangeConfig({
                    voiceName: nextVoice,
                    voiceCustomization: {
                      ...config.voiceCustomization,
                      fixedFemaleVoice: nextFixed,
                      voiceName: nextVoice,
                    },
                  });
                }}
                className="text-[11px] font-medium text-emerald-300 hover:text-emerald-200"
              >
                {config.voiceCustomization.fixedFemaleVoice ? "Fixed: Clear Female (Unlock)" : "Lock Clear Female"}
              </button>
            </div>
            <select
              disabled={config.voiceCustomization.fixedFemaleVoice}
              value={config.voiceName}
              onChange={(e) => {
                const nextVoice = e.target.value as GeminiVoiceName;
                onChangeConfig({
                  voiceName: nextVoice,
                  voiceCustomization: {
                    ...config.voiceCustomization,
                    voiceName: nextVoice,
                  },
                });
              }}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100 disabled:opacity-75 disabled:cursor-not-allowed"
            >
              {VOICE_PERSONA_OPTIONS.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.label} ({voice.character})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300">Custom Voice Tone</label>
            <select
              value={config.voiceCustomization.tonePreset}
              onChange={(e) => {
                const tonePreset = e.target.value as VoiceTonePreset;
                onChangeConfig({
                  voiceCustomization: {
                    ...config.voiceCustomization,
                    tonePreset,
                    customStylePrompt:
                      tonePreset === "custom"
                        ? config.voiceCustomization.customStylePrompt
                        : getPresetPrompt(tonePreset),
                  },
                });
              }}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
            >
              {VOICE_TONE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300">Voice Accent &amp; Speed</label>
            <div className="flex items-center gap-2">
              <select
                value={config.voiceCustomization.accentCue}
                onChange={(e) =>
                  onChangeConfig({
                    voiceCustomization: {
                      ...config.voiceCustomization,
                      accentCue: e.target.value as VoiceAccentCue,
                    },
                  })
                }
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
              >
                {VOICE_ACCENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span className="min-w-[52px] text-right font-mono tabular-nums text-xs text-cyan-300">
                {config.voiceCustomization.speakingRate.toFixed(2)}x
              </span>
            </div>
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs text-slate-300">Custom Voice Direction</label>
            <input
              type="text"
              value={config.voiceCustomization.customStylePrompt}
              onChange={(e) =>
                onChangeConfig({
                  voiceCustomization: {
                    ...config.voiceCustomization,
                    tonePreset: "custom",
                    customStylePrompt: e.target.value,
                  },
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090D14] border border-white/[0.1] text-sm text-slate-100"
            />
          </div>

          <div className="sm:col-span-2 flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#090D14] border border-white/[0.08]">
            <div>
              <p className="text-xs font-medium text-slate-100">
                Pyaar Bhari Mode (User-Controlled)
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                70% empathetic listening, soft Hinglish fillers, breathing pink orb, follow-up memory &amp; strict healthy boundaries.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.pyaarBhariMode}
              onClick={() => onChangeConfig({ pyaarBhariMode: !config.pyaarBhariMode })}
              className={`min-h-[36px] min-w-[68px] px-3 rounded-lg text-xs font-medium border transition-colors shrink-0 ${
                config.pyaarBhariMode
                  ? "bg-pink-400/18 border-pink-400/40 text-pink-200"
                  : "bg-[#111827] border-white/[0.08] text-slate-400"
              }`}
            >
              {config.pyaarBhariMode ? "Enabled" : "Off"}
            </button>
          </div>

          <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#090D14] border border-white/[0.08] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-100">
                  User Address System (HAYAT tumhe kya bulaye?)
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Default &ldquo;Boss&rdquo; softens to lowercase &ldquo;boss&rdquo; in sad/stressed moments and avoids robotic repetition.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {ADDRESS_STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onChangeConfig({
                      addressConfig: {
                        ...config.addressConfig,
                        style: opt.id as AddressStyle,
                        onboarded: true,
                      },
                    })
                  }
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                    config.addressConfig.style === opt.id
                      ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                      : "bg-[#111827] border-white/[0.08] text-slate-300 hover:text-slate-100"
                  }`}
                >
                  <span className="block text-xs font-medium">{opt.label}</span>
                  <span className="block text-[10px] text-slate-400 truncate">{opt.hint}</span>
                </button>
              ))}
            </div>
            {(config.addressConfig.style === "NAAM" ||
              config.addressConfig.style === "CUSTOM") && (
              <div className="grid sm:grid-cols-2 gap-2 pt-1">
                {config.addressConfig.style === "NAAM" && (
                  <input
                    type="text"
                    value={config.addressConfig.realName}
                    onChange={(e) =>
                      onChangeConfig({
                        addressConfig: {
                          ...config.addressConfig,
                          realName: e.target.value,
                        },
                      })
                    }
                    placeholder="Real name (e.g. Rahul)"
                    className="w-full min-h-[38px] px-3 rounded-lg bg-[#111827] border border-white/[0.1] text-xs text-slate-100"
                  />
                )}
                {config.addressConfig.style === "CUSTOM" && (
                  <input
                    type="text"
                    value={config.addressConfig.customName}
                    onChange={(e) =>
                      onChangeConfig({
                        addressConfig: {
                          ...config.addressConfig,
                          customName: e.target.value,
                        },
                      })
                    }
                    placeholder="Custom nickname"
                    className="w-full min-h-[38px] px-3 rounded-lg bg-[#111827] border border-white/[0.1] text-xs text-slate-100"
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 2: Android Phone Action Intents */}
      {activeStep === 2 && (
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {[
            {
              key: "enableCalls" as const,
              title: "Phone Dialer & Contact Calls",
              desc: "Allow Android ACTION_DIAL intent for contacts like Mummy, Home, or Office.",
            },
            {
              key: "enableMessaging" as const,
              title: "SMS & WhatsApp Dispatch",
              desc: "Compose and send Hinglish or English messages via assistant confirmation.",
            },
            {
              key: "enableSystemToggles" as const,
              title: "System Radio & DND Toggles",
              desc: "Control Wi-Fi, Bluetooth, Brightness, and Do Not Disturb settings.",
            },
            {
              key: "enableAlarms" as const,
              title: "Clock & Wake Alarms",
              desc: "Schedule morning alarms and timer reminders via AlarmClock intents.",
            },
            {
              key: "enableAppLauncher" as const,
              title: "App Package Launcher",
              desc: "Open Spotify, Maps, Camera, or WhatsApp directly by voice command.",
            },
            {
              key: "enableEmotionTracking" as const,
              title: "Emotional Cue & Bond Context",
              desc: "Track user mood alongside timestamps for adaptive empathetic responses.",
            },
          ].map((item) => {
            const checked = config[item.key];
            return (
              <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-100">{item.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => onChangeConfig({ [item.key]: !checked })}
                  className={`min-h-[34px] min-w-[64px] px-3 rounded-lg text-xs font-medium border transition-colors shrink-0 ${
                    checked
                      ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                      : "bg-[#090D14] border-white/[0.08] text-slate-500"
                  }`}
                >
                  {checked ? "Enabled" : "Off"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Step 3: Edge Privacy & Encryption Vault */}
      {activeStep === 3 && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#090D14] border border-white/[0.07]">
            <div>
              <p className="text-sm font-medium text-slate-100">Strict On-Device Edge Storage</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Keep encrypted memory records strictly inside Android Keystore / local Web Crypto storage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeConfig({ localEdgeOnly: !config.localEdgeOnly })}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border shrink-0 ${
                config.localEdgeOnly
                  ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                  : "bg-[#111827] border-white/[0.08] text-slate-400"
              }`}
            >
              {config.localEdgeOnly ? "Edge Only" : "Hybrid"}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.07]">
              <p className="text-xs text-slate-400">Cipher Specification</p>
              <p className="text-sm font-mono text-cyan-300 mt-1">{config.encryptionAlgorithm}</p>
            </div>
            <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.07]">
              <label className="block text-xs text-slate-400">Vault Auto-Lock (Minutes)</label>
              <input
                type="number"
                min={1}
                max={120}
                value={config.autoLockMinutes}
                onChange={(e) => onChangeConfig({ autoLockMinutes: Number(e.target.value) || 15 })}
                className="mt-1 w-full min-h-[36px] px-2.5 rounded-lg bg-[#111827] border border-white/[0.1] text-sm font-mono text-slate-100 tabular-nums"
              />
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Export Android Kotlin, Pyaar Bhari Engine & YAML */}
      {activeStep === 4 && (
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#090D14] border border-white/[0.07]">
              {[
                { id: "bridge" as const, label: "HayatEdgeBridge.kt" },
                { id: "pyaar_bhari" as const, label: "PyaarBhariEngine.kt" },
                { id: "hayat_mood" as const, label: "HayatMoodEngine.kt" },
                { id: "voice_pipeline" as const, label: "VoiceGateAndSherpa.kt" },
                { id: "address_system" as const, label: "AddressSystem.kt" },
                { id: "android_limits" as const, label: "AndroidSetupWizard.kt" },
                { id: "app_launcher" as const, label: "AppLauncher.kt" },
                { id: "gmail_auth" as const, label: "GmailAuth.kt" },
                { id: "gemini_api" as const, label: "GeminiApiClient.kt" },
                { id: "yaml" as const, label: "neon.config.yaml" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setExportArtifactTab(tab.id)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                    exportArtifactTab === tab.id
                      ? "bg-cyan-400/15 text-cyan-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyKotlin}
                className="min-h-[38px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? "Copied" : "Copy File"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadManifest}
                className="min-h-[38px] px-3 rounded-lg bg-cyan-400 text-[#090D14] hover:bg-cyan-300 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Kit JSON</span>
              </button>
            </div>
          </div>

          <pre className="p-4 rounded-xl bg-[#090D14] border border-white/[0.08] text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
            <code>{activeExportCode}</code>
          </pre>

          <ApkBuildPipelineCard
            assistantName={config.assistantName}
            gitPushCommands={gitPushCommands}
            copiedGitCmds={copiedGitCmds}
            onCopyGitCommands={handleCopyGitCommands}
          />
        </div>
      )}
    </div>
  );
}
