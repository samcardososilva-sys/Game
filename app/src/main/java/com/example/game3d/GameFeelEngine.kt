package com.example.game3d

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

/**
 * Lightweight zero-asset Game Feel & Juice engine:
 * - Screen Shake & Hitstop state helper
 * - Haptic Feedback (subtle ticks on button taps, heavy thuds on crashes/explosions)
 * - Procedural PCM Sound Effects (tire screech, impact thud, water jet, siren blip)
 * - Ground Decal Ring Buffer (skid marks, fire soot, puddles, oil slicks)
 */
enum class DecalKind { SKID_MARK, SOOT, PUDDLE, OIL_SLICK }

data class Decal3D(
    var active: Boolean = false,
    var x: Float = 0f,
    var z: Float = 0f,
    var yawDeg: Float = 0f,
    var sx: Float = 0.5f,
    var sz: Float = 1.0f,
    var kind: DecalKind = DecalKind.SKID_MARK,
    var alpha: Float = 0.5f,
)

class GameFeelFeedback(private val context: Context) {
    private val audioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    var hapticsEnabled: Boolean = true
    var sfxEnabled: Boolean = true

    private val vibrator: Vibrator? = try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    } catch (_: Exception) {
        null
    }

    private var lastScreechMs = 0L
    private var lastImpactMs = 0L
    private var lastSirenMs = 0L

    fun hapticClick() {
        if (!hapticsEnabled) return
        vibrateMs(14L, 90)
    }

    fun hapticHeavyImpact() {
        if (!hapticsEnabled) return
        vibrateMs(48L, 210)
    }

    fun hapticDriftTick() {
        if (!hapticsEnabled) return
        val now = System.currentTimeMillis()
        if (now - lastScreechMs > 180L) {
            vibrateMs(10L, 55)
        }
    }

    private fun vibrateMs(ms: Long, amp: Int) {
        try {
            val v = vibrator ?: return
            if (!v.hasVibrator()) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(ms, amp.coerceIn(1, 255)))
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(ms)
            }
        } catch (_: Exception) {
            // Silently ignore on devices/emulators without vibrator
        }
    }

    fun playImpactThud() {
        if (!sfxEnabled) return
        val now = System.currentTimeMillis()
        if (now - lastImpactMs < 140L) return
        lastImpactMs = now
        audioScope.launch {
            playTone(durationMs = 130, startFreq = 140f, endFreq = 42f, noiseMix = 0.55f, volume = 0.35f)
        }
    }

    fun playTireScreech() {
        if (!sfxEnabled) return
        val now = System.currentTimeMillis()
        if (now - lastScreechMs < 190L) return
        lastScreechMs = now
        audioScope.launch {
            playTone(durationMs = 150, startFreq = 1380f, endFreq = 1220f, noiseMix = 0.35f, volume = 0.10f)
        }
    }

    fun playSirenChirp() {
        if (!sfxEnabled) return
        val now = System.currentTimeMillis()
        if (now - lastSirenMs < 240L) return
        lastSirenMs = now
        audioScope.launch {
            playTone(durationMs = 180, startFreq = 640f, endFreq = 1080f, noiseMix = 0.0f, volume = 0.16f)
        }
    }

    fun playActionChime() {
        if (!sfxEnabled) return
        audioScope.launch {
            playTone(durationMs = 110, startFreq = 520f, endFreq = 860f, noiseMix = 0.0f, volume = 0.22f)
        }
    }

    private fun playTone(
        durationMs: Int,
        startFreq: Float,
        endFreq: Float,
        noiseMix: Float,
        volume: Float,
    ) {
        try {
            val sampleRate = 16000
            val count = (sampleRate * durationMs) / 1000
            val pcm = ShortArray(count)
            var phase = 0.0
            for (i in 0 until count) {
                val t = i.toFloat() / count
                val freq = startFreq + (endFreq - startFreq) * t
                phase += 2.0 * PI * freq / sampleRate
                val env = (1f - t) * (1f - t * 0.4f)
                val tone = sin(phase).toFloat()
                val noise = (Random.nextFloat() * 2f - 1f)
                val sample = ((tone * (1f - noiseMix) + noise * noiseMix) * env * volume).coerceIn(-1f, 1f)
                pcm[i] = (sample * Short.MAX_VALUE).toInt().toShort()
            }
            val track = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setBufferSizeInBytes(pcm.size * 2)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()
            track.write(pcm, 0, pcm.size)
            track.play()
            Thread.sleep(durationMs.toLong() + 25L)
            track.release()
        } catch (_: Exception) {
            // Audio device unavailable (e.g. JVM unit tests)
        }
    }
}
