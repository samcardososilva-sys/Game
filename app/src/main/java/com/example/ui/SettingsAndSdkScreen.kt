package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.example.model.DayCycle
import com.example.model.PerformanceTelemetry
import com.example.model.RoomRules
import com.example.ui.components.GlassPanel
import com.example.ui.theme.AmberFire
import com.example.ui.theme.GlassBorder
import com.example.ui.theme.PoliceBlue
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary

@Composable
fun SettingsAndSdkScreen(
    roomRules: RoomRules,
    telemetry: PerformanceTelemetry,
    onUpdateRules: (RoomRules) -> Unit,
) {
    var selectedDocTab by remember { mutableStateOf("ARVORE") }

    androidx.compose.foundation.layout.BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isCompact = maxWidth < 640.dp
        if (isCompact) {
            Column(
                modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                GlassPanel(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("REGRAS DA SALA & OTIMIZAÇÃO", style = MaterialTheme.typography.titleMedium, color = PoliceBlue)
                        OutlinedTextField(
                            value = roomRules.callsign,
                            onValueChange = { onUpdateRules(roomRules.copy(callsign = it.take(14).uppercase())) },
                            label = { Text("Indicativo (Callsign)") },
                            singleLine = true,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = PoliceBlue,
                                unfocusedBorderColor = GlassBorder,
                                focusedTextColor = TextPrimary,
                                unfocusedTextColor = TextPrimary,
                            ),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        ToggleRow("Ciclo Noturno (Chuva)", roomRules.dayCycle == DayCycle.NOITE_CHUVA) { isNight ->
                            onUpdateRules(roomRules.copy(dayCycle = if (isNight) DayCycle.NOITE_CHUVA else DayCycle.DIURNO_COSTEIRO))
                        }
                        ToggleRow("Degradação Térmica Automática", roomRules.thermalAutoDegrade) {
                            onUpdateRules(roomRules.copy(thermalAutoDegrade = it))
                        }
                        Text(
                            text = "RAM ${telemetry.usedRamMb}/${telemetry.maxBudgetMb}MB • ${telemetry.batteryTempC}°C",
                            style = MaterialTheme.typography.labelSmall,
                            color = SyndicateEmerald,
                        )
                    }
                }
                GlassPanel(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("BLUEPRINT GODOT 4 & KOTLIN", style = MaterialTheme.typography.titleSmall, color = AmberFire)
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            listOf("ARVORE", "ENET", "SHADERS", "SQLITE").forEach { tab ->
                                val active = selectedDocTab == tab
                                Surface(
                                    modifier = Modifier.weight(1f).height(36.dp).clickable { selectedDocTab = tab },
                                    color = if (active) AmberFire.copy(alpha = 0.24f) else Color(0x880A121B),
                                    shape = RoundedCornerShape(6.dp),
                                    border = BorderStroke(1.dp, if (active) AmberFire else GlassBorder),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text(tab, style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                                    }
                                }
                            }
                        }
                        Text(
                            text = blueprintSnippet(selectedDocTab),
                            style = MaterialTheme.typography.labelSmall,
                            color = TextPrimary,
                        )
                    }
                }
            }
        } else {
            Row(modifier = Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        // Left: Room Rules & Thermal / Audio / Graphics Settings
        GlassPanel(
            modifier = Modifier
                .weight(0.95f)
                .fillMaxHeight(),
            contentPadding = PaddingValues(12.dp),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text("REGRAS DA SALA & OTIMIZAÇÃO", style = MaterialTheme.typography.titleMedium, color = PoliceBlue)

                OutlinedTextField(
                    value = roomRules.callsign,
                    onValueChange = { onUpdateRules(roomRules.copy(callsign = it.take(14).uppercase())) },
                    label = { Text("Indicativo (Callsign)") },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = PoliceBlue,
                        unfocusedBorderColor = GlassBorder,
                        focusedTextColor = TextPrimary,
                        unfocusedTextColor = TextPrimary,
                    ),
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Densidade do Tráfego IA", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Text("${(roomRules.trafficDensity * 100).toInt()}%", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                }
                Slider(
                    value = roomRules.trafficDensity,
                    onValueChange = { onUpdateRules(roomRules.copy(trafficDensity = it)) },
                    valueRange = 0.2f..1.0f,
                    colors = SliderDefaults.colors(thumbColor = PoliceBlue, activeTrackColor = PoliceBlue),
                    modifier = Modifier.height(28.dp),
                )

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Duração da Operação", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Text("${roomRules.durationMinutes} min", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                }
                Slider(
                    value = roomRules.durationMinutes.toFloat(),
                    onValueChange = { onUpdateRules(roomRules.copy(durationMinutes = it.toInt())) },
                    valueRange = 2f..15f,
                    colors = SliderDefaults.colors(thumbColor = AmberFire, activeTrackColor = AmberFire),
                    modifier = Modifier.height(28.dp),
                )

                ToggleRow("Fogo Amigo (Friendly Fire)", roomRules.friendlyFire) {
                    onUpdateRules(roomRules.copy(friendlyFire = it))
                }
                ToggleRow("Degradação Térmica Automática", roomRules.thermalAutoDegrade) {
                    onUpdateRules(roomRules.copy(thermalAutoDegrade = it))
                }
                ToggleRow("Filtro Passa-Banda em Túneis", roomRules.tunnelBandpassFilter) {
                    onUpdateRules(roomRules.copy(tunnelBandpassFilter = it))
                }
                ToggleRow("Ciclo Noturno (Chuva)", roomRules.dayCycle == DayCycle.NOITE_CHUVA) { isNight ->
                    onUpdateRules(roomRules.copy(dayCycle = if (isNight) DayCycle.NOITE_CHUVA else DayCycle.DIURNO_COSTEIRO))
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color(0xCC070C12))
                        .border(1.dp, GlassBorder, RoundedCornerShape(8.dp))
                        .padding(8.dp),
                ) {
                    Text(
                        text = "RAM: ${telemetry.usedRamMb}MB / ${telemetry.maxBudgetMb}MB • Bateria: ${telemetry.batteryTempC}°C • Escala Res.: ${"%.2f".format(telemetry.resolutionScale)}x • Draw Calls est.: ${telemetry.drawCallEstimate}",
                        style = MaterialTheme.typography.labelSmall,
                        color = SyndicateEmerald,
                    )
                }
            }
        }

        // Right: Godot 4 + Kotlin Plugin Architecture Blueprint Viewer
        GlassPanel(
            modifier = Modifier
                .weight(1.05f)
                .fillMaxHeight(),
            contentPadding = PaddingValues(12.dp),
        ) {
            Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("BLUEPRINT GODOT 4 & PLUGIN KOTLIN", style = MaterialTheme.typography.titleSmall, color = AmberFire)
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    listOf("ARVORE", "ENET", "SHADERS", "SQLITE").forEach { tab ->
                        val active = selectedDocTab == tab
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .height(36.dp)
                                .clickable { selectedDocTab = tab },
                            color = if (active) AmberFire.copy(alpha = 0.24f) else Color(0x880A121B),
                            shape = RoundedCornerShape(6.dp),
                            border = BorderStroke(1.dp, if (active) AmberFire else GlassBorder),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(tab, style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                            }
                        }
                    }
                }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color(0xE8060A0F))
                        .border(1.dp, GlassBorder, RoundedCornerShape(8.dp))
                        .verticalScroll(rememberScrollState())
                        .padding(10.dp),
                ) {
                    Text(
                        text = blueprintSnippet(selectedDocTab),
                        style = MaterialTheme.typography.labelSmall,
                        color = TextPrimary,
                    )
                }
            }
        }
    }
    }
    }
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().height(38.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = TextPrimary)
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(checkedThumbColor = PoliceBlue, checkedTrackColor = PoliceBlue.copy(alpha = 0.35f)),
        )
    }
}

private fun blueprintSnippet(tab: String): String = when (tab) {
    "ARVORE" -> """
protocolo-cinza/
├── godot_engine/
│   ├── project.godot (Mobile Vulkan/GLES3)
│   ├── scripts/
│   │   ├── net/LanHostAuthority.gd
│   │   ├── net/VehicleSyncCodec.gd
│   │   ├── world/WorldPoolManager.gd
│   │   ├── ai/TrafficPanicFSM.gd
│   │   ├── world/FireWindGrid.gd
│   │   └── perf/ThermalGovernor.gd
│   ├── shaders/
│   │   ├── wet_asphalt_night.gdshader
│   │   └── emissive_siren_bar.gdshader
│   ├── database/dossier_schema.sql
│   └── GODOT_SETUP.md
└── app/ (Módulo Kotlin Android / .aar Bridge)
    ├── platform/ProtocoloCinzaPlugin.kt
    ├── platform/BodycamPreview.kt
    └── data/db/DossierDatabase.kt (dossier_sqlite.db)
    """.trimIndent()
    "ENET" -> """
ENetMultiplayerPeer (UDP porta 7777):
• Broadcast Descoberta 1Hz: {room_name, map_id, players, mode, version}
• MulticastLock adquirido apenas no Lobby
• Canal 0 (Unreliable Sequenced @ 20-30Hz):
  16 bytes/veículo quantizado (posX/Y, yaw, speed, steer, flags)
• Canal 1 (Reliable Ordered):
  Fogo, extinção, barricadas, hidrantes/postes, placar, troca de Ato
• Physics Host: 60Hz fixed timestep + interpolação LERP/SLERP
    """.trimIndent()
    "SHADERS" -> """
Mobile Vulkan / GLES3 (Zero SSR pesado):
• wet_asphalt_night.gdshader:
  - ORM texture única linear (R=AO, G=Roughness, B=Metallic)
  - Box-projected ReflectionProbe estática
  - Mascaramento de poças com roughness dinâmico 0.08..0.72
• emissive_siren_bar.gdshader:
  - Giroflex azul/vermelho emissivo puro sem OmniLight dinâmico
  - Zero shadow casters extras (1 DirectionalLight, 2 cascades <= 40m)
• Compressão: ASTC 4x4/6x6 (Albedo/UI), 8x8 (Lightmaps/Céu), ETC2 fallback
    """.trimIndent()
    else -> """
dossier_sqlite.db (Tabelas Principais):
• campaign_acts (3 Atos + dilema moral + consequências)
• department_reputation (POLICIA, BOMBEIROS, PORTO_CIVIL)
• evidences (Quadro Corvo CRV-101..CRV-308)
• garage_presets (Torque, marchas, suspensão, pneus, desgaste)
• lan_match_records (Chaves de torneio LAN, ping, integridade)
Arquivos completos salvos em /godot_engine/ no projeto!
    """.trimIndent()
}
