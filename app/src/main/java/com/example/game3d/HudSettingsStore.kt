package com.example.game3d

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.hudDataStore by preferencesDataStore(name = "hud_custom_layout")

data class HudLayoutPrefs(
    val buttonScale: Float = 1.0f,
    val joystickScale: Float = 1.0f,
    val opacity: Float = 0.90f,
    val mirrorHands: Boolean = false,
    val hapticsEnabled: Boolean = true,
    val sfxEnabled: Boolean = true,
    val actionOffsetX: Float = 0f,
    val actionOffsetY: Float = 0f,
    val joystickOffsetX: Float = 0f,
    val joystickOffsetY: Float = 0f,
)

class HudSettingsStore(private val context: Context) {
    private object Keys {
        val buttonScale = floatPreferencesKey("button_scale")
        val joystickScale = floatPreferencesKey("joystick_scale")
        val opacity = floatPreferencesKey("hud_opacity")
        val mirrorHands = booleanPreferencesKey("mirror_hands")
        val haptics = booleanPreferencesKey("haptics_enabled")
        val sfx = booleanPreferencesKey("sfx_enabled")
        val actionOffsetX = floatPreferencesKey("action_offset_x")
        val actionOffsetY = floatPreferencesKey("action_offset_y")
        val joystickOffsetX = floatPreferencesKey("joy_offset_x")
        val joystickOffsetY = floatPreferencesKey("joy_offset_y")
    }

    val prefsFlow: Flow<HudLayoutPrefs> = context.hudDataStore.data.map { p ->
        HudLayoutPrefs(
            buttonScale = p[Keys.buttonScale] ?: 1.0f,
            joystickScale = p[Keys.joystickScale] ?: 1.0f,
            opacity = p[Keys.opacity] ?: 0.90f,
            mirrorHands = p[Keys.mirrorHands] ?: false,
            hapticsEnabled = p[Keys.haptics] ?: true,
            sfxEnabled = p[Keys.sfx] ?: true,
            actionOffsetX = p[Keys.actionOffsetX] ?: 0f,
            actionOffsetY = p[Keys.actionOffsetY] ?: 0f,
            joystickOffsetX = p[Keys.joystickOffsetX] ?: 0f,
            joystickOffsetY = p[Keys.joystickOffsetY] ?: 0f,
        )
    }

    suspend fun save(prefs: HudLayoutPrefs) {
        context.hudDataStore.edit { p ->
            p[Keys.buttonScale] = prefs.buttonScale.coerceIn(0.75f, 1.35f)
            p[Keys.joystickScale] = prefs.joystickScale.coerceIn(0.75f, 1.35f)
            p[Keys.opacity] = prefs.opacity.coerceIn(0.45f, 1.0f)
            p[Keys.mirrorHands] = prefs.mirrorHands
            p[Keys.haptics] = prefs.hapticsEnabled
            p[Keys.sfx] = prefs.sfxEnabled
            p[Keys.actionOffsetX] = prefs.actionOffsetX.coerceIn(-220f, 220f)
            p[Keys.actionOffsetY] = prefs.actionOffsetY.coerceIn(-220f, 120f)
            p[Keys.joystickOffsetX] = prefs.joystickOffsetX.coerceIn(-120f, 220f)
            p[Keys.joystickOffsetY] = prefs.joystickOffsetY.coerceIn(-220f, 120f)
        }
    }
}
