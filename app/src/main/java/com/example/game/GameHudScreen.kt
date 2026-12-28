package com.example.game

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.LocalFireDepartment
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.model.DayCycle
import com.example.model.OperatorClass
import com.example.model.PerformanceTelemetry
import com.example.model.RadioChannel
import com.example.model.SensorState
import com.example.platform.BodycamPipView
import com.example.ui.components.FactionScoreBar
import com.example.ui.components.GlassPanel
import com.example.ui.components.TacticalGaugeBar
import com.example.ui.components.TacticalPrimaryButton
import com.example.ui.theme.AmberFire
import com.example.ui.theme.FireRed
import com.example.ui.theme.GlassBorder
import com.example.ui.theme.GlassBorderBright
import com.example.ui.theme.PoliceBlue
import com.example.ui.theme.ScrimDark
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarningYellow
import com.example.ui.theme.WaterCyan
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.sin

@Composable
fun GameHudScreen(
    snapshot: SimulationSnapshot,
    telemetry: PerformanceTelemetry,
    sensorState: SensorState,
    activeChannel: RadioChannel,
    bodycamOpen: Boolean,
    tunnelBandpassEnabled: Boolean,
    onDriveInput: (steer: Float, throttle: Float) -> Unit,
    onGadgetHeld: (Boolean) -> Unit,
    onBarricadeTap: () -> Unit,
    onToggleSiren: () -> Unit,
    onToggleBodycam: () -> Unit,
    onPttHeld: (Boolean) -> Unit,
    onExit: (saveResult: Boolean) -> Unit,
) {
    BackHandler { onExit(true) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(if (snapshot.dayCycle == DayCycle.NOITE_CHUVA) Color(0xFF0A1017) else Color(0xFF284258)),
    ) {
        // Real-time 2.5D Tactical City Renderer (Wet Night Reflections / Daylight Coast)
        Canvas(modifier = Modifier.fillMaxSize()) {
            drawPortoVelhoWorld(snapshot)
        }

        // Minimalist Glassmorphism HUD overlay respecting safe areas / notches
        androidx.compose.foundation.layout.BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(horizontal = 10.dp, vertical = 6.dp),
        ) {
            val isCompactHud = maxWidth < 640.dp

            if (isCompactHud) {
                Column(
                    modifier = Modifier.align(Alignment.TopCenter).fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = ScrimDark,
                            border = androidx.compose.foundation.BorderStroke(1.dp, GlassBorder),
                        ) {
                            IconButton(
                                onClick = { onExit(true) },
                                modifier = Modifier.testTag("hud_back_button"),
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                    contentDescription = "Encerrar e voltar ao lobby",
                                    tint = TextPrimary,
                                )
                            }
                        }

                        GlassPanel(contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 8.dp, vertical = 4.dp)) {
                            Text(
                                text = "LAN 12ms • ${telemetry.fps} FPS • ${activeChannel.shortCode}",
                                style = MaterialTheme.typography.labelSmall,
                                color = SyndicateEmerald,
                            )
                        }

                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = ScrimDark,
                            border = androidx.compose.foundation.BorderStroke(1.dp, GlassBorder),
                            modifier = Modifier
                                .clickable { onToggleBodycam() }
                                .testTag("hud_bodycam_pill"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(Icons.Rounded.Videocam, contentDescription = "Abrir Bodycam", tint = TextSecondary, modifier = Modifier.size(16.dp))
                                Text("CAM", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                            }
                        }
                    }

                    GlassPanel(
                        modifier = Modifier.fillMaxWidth(),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 5.dp),
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text("POL ${snapshot.policeScore}", style = MaterialTheme.typography.labelSmall, color = PoliceBlue)
                                val mins = (snapshot.timeRemainingSec / 60).toInt()
                                val secs = (snapshot.timeRemainingSec % 60).toInt()
                                Text(
                                    text = "%02d:%02d".format(mins, secs),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = if (snapshot.timeRemainingSec < 30f) FireRed else TextPrimary,
                                )
                                Text("BMB ${snapshot.fireScore}", style = MaterialTheme.typography.labelSmall, color = FireRed)
                                Text("SIN ${snapshot.syndicateScore}", style = MaterialTheme.typography.labelSmall, color = SyndicateEmerald)
                            }
                            FactionScoreBar(snapshot.policeScore, snapshot.fireScore, snapshot.syndicateScore)
                            Text(snapshot.activeObjective, style = MaterialTheme.typography.bodySmall, color = TextSecondary, maxLines = 1)
                        }
                    }

                    if (bodycamOpen) {
                        BodycamPipView(
                            unitLabel = snapshot.player.label,
                            camPermissionGranted = sensorState.camGranted,
                            modifier = Modifier
                                .align(Alignment.End)
                                .width(148.dp)
                                .height(98.dp),
                        )
                    }
                }
            } else {
                // Top Left: Back + LAN Ping + Players + Radio Channel + Bodycam status
                Row(
                    modifier = Modifier.align(Alignment.TopStart),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = ScrimDark,
                        border = androidx.compose.foundation.BorderStroke(1.dp, GlassBorder),
                    ) {
                        IconButton(
                            onClick = { onExit(true) },
                            modifier = Modifier.testTag("hud_back_button"),
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = "Encerrar e voltar ao lobby",
                                tint = TextPrimary,
                            )
                        }
                    }

                    GlassPanel(contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 5.dp)) {
                        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                            Text(
                                text = "LAN 12ms • 4 OP • ${telemetry.fps} FPS",
                                style = MaterialTheme.typography.labelSmall,
                                color = SyndicateEmerald,
                            )
                            val tunnelTag = if (snapshot.player.inTunnel && tunnelBandpassEnabled) " [FILTRO TÚNEL]" else ""
                            Text(
                                text = "RÁDIO ${activeChannel.shortCode}$tunnelTag • ${telemetry.usedRamMb}MB",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (snapshot.player.inTunnel) WarningYellow else TextSecondary,
                            )
                        }
                    }
                }

                // Top Center: Timer + Score Bar + 1-line Objective
                GlassPanel(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .width(290.dp),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 5.dp),
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("POL ${snapshot.policeScore}", style = MaterialTheme.typography.labelSmall, color = PoliceBlue)
                            val mins = (snapshot.timeRemainingSec / 60).toInt()
                            val secs = (snapshot.timeRemainingSec % 60).toInt()
                            Text(
                                text = "%02d:%02d".format(mins, secs),
                                style = MaterialTheme.typography.titleMedium,
                                color = if (snapshot.timeRemainingSec < 30f) FireRed else TextPrimary,
                            )
                            Text("BMB ${snapshot.fireScore}", style = MaterialTheme.typography.labelSmall, color = FireRed)
                            Text("SIN ${snapshot.syndicateScore}", style = MaterialTheme.typography.labelSmall, color = SyndicateEmerald)
                        }
                        FactionScoreBar(
                            policeScore = snapshot.policeScore,
                            fireScore = snapshot.fireScore,
                            syndicateScore = snapshot.syndicateScore,
                        )
                        Text(
                            text = snapshot.activeObjective,
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary,
                            maxLines = 1,
                        )
                    }
                }

                // Top Right: Optional On-Demand Bodycam PIP
                if (bodycamOpen) {
                    BodycamPipView(
                        unitLabel = snapshot.player.label,
                        camPermissionGranted = sensorState.camGranted,
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .width(156.dp)
                            .height(104.dp),
                    )
                } else {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = ScrimDark,
                        border = androidx.compose.foundation.BorderStroke(1.dp, GlassBorder),
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .clickable { onToggleBodycam() }
                            .testTag("hud_bodycam_pill"),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(Icons.Rounded.Videocam, contentDescription = "Abrir Bodycam", tint = TextSecondary, modifier = Modifier.size(16.dp))
                            Text("BODYCAM", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                        }
                    }
                }
            }

            // Bottom Left: Circular High-Contrast Minimap + Smooth Touch Steering Stick
            if (isCompactHud) {
                Column(
                    modifier = Modifier.align(Alignment.BottomStart),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RadarMinimap(
                        snapshot = snapshot,
                        modifier = Modifier.size(84.dp),
                    )
                    TouchDrivePad(
                        onInputChanged = onDriveInput,
                        modifier = Modifier.size(104.dp),
                    )
                }
            } else {
                Row(
                    modifier = Modifier.align(Alignment.BottomStart),
                    verticalAlignment = Alignment.Bottom,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    RadarMinimap(
                        snapshot = snapshot,
                        modifier = Modifier.size(96.dp),
                    )
                    TouchDrivePad(
                        onInputChanged = onDriveInput,
                        modifier = Modifier.size(112.dp),
                    )
                }
            }

            // Bottom Right: Speedometer + Resource/Integrity Gauges + Contextual Action Buttons
            Column(
                modifier = Modifier.align(Alignment.BottomEnd),
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                GlassPanel(
                    modifier = Modifier.width(if (isCompactHud) 186.dp else 210.dp),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Bottom,
                        ) {
                            val kmh = (abs(snapshot.player.speed) * 0.42f).toInt()
                            Text(
                                text = "$kmh",
                                style = MaterialTheme.typography.displaySmall,
                                color = if (snapshot.player.onSlick) WarningYellow else TextPrimary,
                            )
                            Column(horizontalAlignment = Alignment.End) {
                                Text("KM/H", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                                if (snapshot.player.onSlick) {
                                    Text("AT. BAIXO", style = MaterialTheme.typography.labelSmall, color = WarningYellow)
                                }
                            }
                        }
                        val resLabel = when (snapshot.player.operatorClass) {
                            OperatorClass.BOMBEIRO -> "ESPUMA"
                            OperatorClass.POLICIAL -> "BARRIC."
                            OperatorClass.CORREDOR -> "NITRO"
                        }
                        val resColor = when (snapshot.player.operatorClass) {
                            OperatorClass.BOMBEIRO -> WaterCyan
                            OperatorClass.POLICIAL -> PoliceBlue
                            OperatorClass.CORREDOR -> AmberFire
                        }
                        TacticalGaugeBar(
                            label = resLabel,
                            valueText = "${snapshot.player.resource.toInt()}%",
                            fraction = snapshot.player.resource / 100f,
                            color = resColor,
                        )
                        TacticalGaugeBar(
                            label = "INTEGRIDADE",
                            valueText = "${snapshot.player.integrity.toInt()}%",
                            fraction = snapshot.player.integrity / 100f,
                            color = if (snapshot.player.integrity > 40f) SyndicateEmerald else FireRed,
                        )
                    }
                }

                // Contextual action buttons (all >= 48dp touch height)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    HudHoldButton(
                        label = "PTT",
                        icon = Icons.Rounded.Mic,
                        active = sensorState.micActive,
                        accent = SyndicateEmerald,
                        tag = "hud_ptt_button",
                        onPressedChange = onPttHeld,
                    )
                    HudTapButton(
                        label = "SIRENE",
                        icon = Icons.Rounded.NotificationsActive,
                        active = snapshot.player.sirenOn,
                        accent = FireRed,
                        tag = "hud_siren_button",
                        onClick = onToggleSiren,
                    )
                    if (snapshot.player.operatorClass == OperatorClass.POLICIAL) {
                        HudTapButton(
                            label = "BARRIC.",
                            icon = Icons.Rounded.Security,
                            active = false,
                            accent = PoliceBlue,
                            tag = "hud_gadget_button",
                            onClick = onBarricadeTap,
                        )
                    } else {
                        HudHoldButton(
                            label = if (snapshot.player.operatorClass == OperatorClass.BOMBEIRO) "JATO" else "NITRO",
                            icon = if (snapshot.player.operatorClass == OperatorClass.BOMBEIRO) Icons.Rounded.LocalFireDepartment else Icons.Rounded.Speed,
                            active = snapshot.player.gadgetActive,
                            accent = if (snapshot.player.operatorClass == OperatorClass.BOMBEIRO) WaterCyan else AmberFire,
                            tag = "hud_gadget_button",
                            onPressedChange = onGadgetHeld,
                        )
                    }
                }
            }

            // Operation Completed Overlay
            if (snapshot.finished) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xAA05090E)),
                    contentAlignment = Alignment.Center,
                ) {
                    GlassPanel(
                        modifier = Modifier.width(360.dp),
                        borderColor = PoliceBlue,
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(20.dp),
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text("OPERAÇÃO FINALIZADA", style = MaterialTheme.typography.headlineSmall, color = TextPrimary)
                            Text("Dossiê de Porto Velho do Sul atualizado no SQLite local.", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceEvenly,
                            ) {
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("POLÍCIA", style = MaterialTheme.typography.labelSmall, color = PoliceBlue)
                                    Text("${snapshot.policeScore}", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                                }
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("BOMBEIROS", style = MaterialTheme.typography.labelSmall, color = FireRed)
                                    Text("${snapshot.fireScore}", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                                }
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("PROVAS", style = MaterialTheme.typography.labelSmall, color = WarningYellow)
                                    Text("${snapshot.evidencesCaptured}", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                                }
                            }
                            TacticalPrimaryButton(
                                text = "VOLTAR AO LOBBY",
                                onClick = { onExit(false) },
                                tag = "hud_finish_return_button",
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HudTapButton(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    active: Boolean,
    accent: Color,
    tag: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = Modifier
            .testTag(tag)
            .size(width = 66.dp, height = 50.dp)
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(10.dp),
        color = if (active) accent.copy(alpha = 0.28f) else ScrimDark,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (active) accent else GlassBorderBright),
    ) {
        Column(
            modifier = Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Icon(icon, contentDescription = label, tint = if (active) accent else TextPrimary, modifier = Modifier.size(18.dp))
            Text(label, style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
        }
    }
}

@Composable
private fun HudHoldButton(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    active: Boolean,
    accent: Color,
    tag: String,
    onPressedChange: (Boolean) -> Unit,
) {
    Surface(
        modifier = Modifier
            .testTag(tag)
            .size(width = 66.dp, height = 50.dp)
            .pointerInput(Unit) {
                detectTapGestures(
                    onPress = {
                        onPressedChange(true)
                        tryAwaitRelease()
                        onPressedChange(false)
                    }
                )
            },
        shape = RoundedCornerShape(10.dp),
        color = if (active) accent.copy(alpha = 0.35f) else ScrimDark,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (active) accent else GlassBorderBright),
    ) {
        Column(
            modifier = Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Icon(icon, contentDescription = label, tint = if (active) accent else TextPrimary, modifier = Modifier.size(18.dp))
            Text(label, style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
        }
    }
}

@Composable
private fun TouchDrivePad(
    onInputChanged: (steer: Float, throttle: Float) -> Unit,
    modifier: Modifier = Modifier,
) {
    var knobOffset by remember { mutableStateOf(Offset.Zero) }
    val maxRadiusPx = 110f

    Box(
        modifier = modifier
            .clip(CircleShape)
            .background(ScrimDark.copy(alpha = 0.72f))
            .border(1.5.dp, GlassBorderBright, CircleShape)
            .pointerInput(Unit) {
                detectDragGestures(
                    onDragEnd = {
                        knobOffset = Offset.Zero
                        onInputChanged(0f, 0f)
                    },
                    onDragCancel = {
                        knobOffset = Offset.Zero
                        onInputChanged(0f, 0f)
                    },
                    onDrag = { change, dragAmount ->
                        change.consume()
                        val raw = knobOffset + dragAmount
                        val dist = hypot(raw.x, raw.y)
                        knobOffset = if (dist > maxRadiusPx) raw * (maxRadiusPx / dist) else raw
                        val steer = (knobOffset.x / maxRadiusPx).coerceIn(-1f, 1f)
                        val throttle = (-knobOffset.y / maxRadiusPx).coerceIn(-1f, 1f)
                        onInputChanged(steer, throttle)
                    },
                )
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val center = Offset(size.width / 2f, size.height / 2f)
            drawCircle(color = GlassBorder, radius = size.minDimension * 0.32f, center = center, style = Stroke(1.5f))
            drawLine(GlassBorder, Offset(center.x, 14f), Offset(center.x, size.height - 14f), 1f)
            drawLine(GlassBorder, Offset(14f, center.y), Offset(size.width - 14f, center.y), 1f)

            val scale = (size.minDimension * 0.34f) / maxRadiusPx
            val knobPos = Offset(center.x + knobOffset.x * scale, center.y + knobOffset.y * scale)
            drawCircle(color = PoliceBlue.copy(alpha = 0.35f), radius = 28f, center = knobPos)
            drawCircle(color = PoliceBlue, radius = 16f, center = knobPos)
        }
    }
}

@Composable
private fun RadarMinimap(
    snapshot: SimulationSnapshot,
    modifier: Modifier = Modifier,
) {
    Canvas(
        modifier = modifier
            .clip(CircleShape)
            .background(Color(0xD9070C12))
            .border(1.5.dp, PoliceBlue.copy(alpha = 0.7f), CircleShape),
    ) {
        val sx = size.width / snapshot.worldWidth
        val sy = size.height / snapshot.worldHeight

        // Roads grid subtle lines
        drawRect(Color(0xFF1E2D3D), Offset(0f, 240f * sy), Size(size.width, 160f * sy))
        drawRect(Color(0xFF1E2D3D), Offset(0f, 580f * sy), Size(size.width, 190f * sy))

        // Fires (red)
        val cw = size.width / snapshot.gridCols
        val ch = size.height / snapshot.gridRows
        for (r in 0 until snapshot.gridRows) {
            for (c in 0 until snapshot.gridCols) {
                val intensity = snapshot.fireGrid[r * snapshot.gridCols + c]
                if (intensity > 0.12f) {
                    drawCircle(
                        color = FireRed.copy(alpha = (0.45f + intensity * 0.55f).coerceAtMost(1f)),
                        radius = 4.5f + intensity * 3f,
                        center = Offset(c * cw + cw * 0.5f, r * ch + ch * 0.5f),
                    )
                }
            }
        }

        // Evidence targets (amber)
        snapshot.evidenceNodes.forEach { ev ->
            if (!ev.captured) {
                drawCircle(WarningYellow, radius = 5f, center = Offset(ev.x * sx, ev.y * sy))
            }
        }

        // AI Units
        snapshot.aiUnits.forEach { unit ->
            val col = when (unit.operatorClass) {
                OperatorClass.POLICIAL -> PoliceBlue
                OperatorClass.BOMBEIRO -> FireRed
                OperatorClass.CORREDOR -> SyndicateEmerald
            }
            drawCircle(col, radius = 4f, center = Offset(unit.x * sx, unit.y * sy))
        }

        // Player (bright cyan/white dot)
        drawCircle(
            color = TextPrimary,
            radius = 5.5f,
            center = Offset(snapshot.player.x * sx, snapshot.player.y * sy),
        )
        drawCircle(
            color = PoliceBlue,
            radius = 9f,
            center = Offset(snapshot.player.x * sx, snapshot.player.y * sy),
            style = Stroke(1.5f),
        )
    }
}

private fun DrawScope.drawPortoVelhoWorld(snap: SimulationSnapshot) {
    val isNight = snap.dayCycle == DayCycle.NOITE_CHUVA
    val sx = size.width / snap.worldWidth
    val sy = size.height / snap.worldHeight

    // 1. Base ground (Wet asphalt / coastal concrete)
    val baseBg = if (isNight) Color(0xFF0E151E) else Color(0xFF3E5568)
    drawRect(baseBg, Offset.Zero, size)

    // 2. Main Avenues & Coastal Port Roads
    val roadColor = if (isNight) Color(0xFF19222E) else Color(0xFF47505A)
    drawRect(roadColor, Offset(0f, 235f * sy), Size(size.width, 165f * sy))
    drawRect(roadColor, Offset(0f, 575f * sy), Size(size.width, 200f * sy))
    drawRect(roadColor, Offset(365f * sx, 0f), Size(85f * sx, size.height))
    drawRect(roadColor, Offset(690f * sx, 0f), Size(85f * sx, size.height))
    drawRect(roadColor, Offset(1000f * sx, 0f), Size(95f * sx, size.height))

    // Road lane dashes
    val dashColor = if (isNight) Color(0x55A7C4DC) else Color(0xAAFFFFFF)
    var x = 0f
    while (x < size.width) {
        drawRect(dashColor, Offset(x, 316f * sy), Size(24f, 3f))
        drawRect(dashColor, Offset(x, 650f * sy), Size(24f, 3f))
        drawRect(dashColor, Offset(x, 725f * sy), Size(24f, 3f))
        x += 52f
    }

    // 3. Oil / Water slicks (reduced friction zones)
    snap.oilSlicks.forEach { s ->
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(Color(0x991C3242), Color(0x552E5B75), Color.Transparent),
                center = Offset(s.x * sx, s.y * sy),
                radius = s.radius * sx,
            ),
            radius = s.radius * sx,
            center = Offset(s.x * sx, s.y * sy),
        )
    }

    // 4. Underwater Tunnel Zone
    val tunnelTop = (snap.tunnelY - snap.tunnelH * 0.5f) * sy
    drawRect(
        color = Color(0x88071019),
        topLeft = Offset(snap.tunnelStartX * sx, tunnelTop),
        size = Size((snap.tunnelEndX - snap.tunnelStartX) * sx, snap.tunnelH * sy),
    )
    drawRect(
        color = WarningYellow.copy(alpha = 0.45f),
        topLeft = Offset(snap.tunnelStartX * sx, tunnelTop),
        size = Size((snap.tunnelEndX - snap.tunnelStartX) * sx, snap.tunnelH * sy),
        style = Stroke(2f),
    )

    // 5. Streetlights light pools (persistent damage dims sector when knockedDown!)
    snap.streetlights.forEach { light ->
        val lx = light.x * sx
        val ly = light.y * sy
        if (!light.knockedDown && isNight) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(Color(0x448AD1FF), Color.Transparent),
                    center = Offset(lx, ly),
                    radius = 78f * sx,
                ),
                radius = 78f * sx,
                center = Offset(lx, ly),
            )
        }
        drawCircle(
            color = if (light.knockedDown) Color(0xFF424B54) else Color(0xFFD6EFFF),
            radius = 4f,
            center = Offset(lx, ly),
        )
    }

    // 6. Hydrants (cyan intact, spraying red-warn when broken)
    snap.hydrants.forEach { h ->
        val hx = h.x * sx
        val hy = h.y * sy
        drawCircle(
            color = if (h.broken) FireRed else WaterCyan,
            radius = 5.5f,
            center = Offset(hx, hy),
        )
        if (h.broken) {
            drawCircle(
                color = WaterCyan.copy(alpha = 0.35f),
                radius = 16f + sin(snap.sirenPhase) * 4f,
                center = Offset(hx, hy),
            )
        }
    }

    // 7. Evidence Nodes (pulsing amber scan rings)
    snap.evidenceNodes.forEach { node ->
        if (!node.captured) {
            val nx = node.x * sx
            val ny = node.y * sy
            val pulse = 24f + sin(snap.sirenPhase * 0.7f) * 6f
            drawCircle(WarningYellow.copy(alpha = 0.25f), radius = pulse, center = Offset(nx, ny))
            drawCircle(WarningYellow, radius = 9f, center = Offset(nx, ny), style = Stroke(2.5f))
            if (node.progress > 0f) {
                drawArc(
                    color = SyndicateEmerald,
                    startAngle = -90f,
                    sweepAngle = node.progress * 360f,
                    useCenter = false,
                    topLeft = Offset(nx - 22f, ny - 22f),
                    size = Size(44f, 44f),
                    style = Stroke(4f),
                )
            }
        }
    }

    // 8. Buildings with subtle 2.5D drop shadows
    snap.buildings.forEach { b ->
        val bx = b.x * sx
        val by = b.y * sy
        val bw = b.w * sx
        val bh = b.h * sy
        drawRoundRect(
            color = Color(0x66000000),
            topLeft = Offset(bx + 8f, by + 10f),
            size = Size(bw, bh),
            cornerRadius = CornerRadius(6f, 6f),
        )
        drawRoundRect(
            color = if (isNight) Color(0xFF172330) else Color(0xFF6A7885),
            topLeft = Offset(bx, by),
            size = Size(bw, bh),
            cornerRadius = CornerRadius(6f, 6f),
        )
        drawRoundRect(
            color = if (isNight) Color(0xFF283D54) else Color(0xFF96A4B2),
            topLeft = Offset(bx, by),
            size = Size(bw, bh),
            cornerRadius = CornerRadius(6f, 6f),
            style = Stroke(1.5f),
        )
    }

    // 9. Police Barricades
    snap.barricades.forEach { bar ->
        val deg = Math.toDegrees(bar.angle.toDouble()).toFloat()
        rotate(deg, pivot = Offset(bar.x * sx, bar.y * sy)) {
            drawRect(
                color = PoliceBlue,
                topLeft = Offset(bar.x * sx - 16f, bar.y * sy - 4f),
                size = Size(32f, 8f),
            )
            drawRect(
                color = WarningYellow,
                topLeft = Offset(bar.x * sx - 10f, bar.y * sy - 4f),
                size = Size(6f, 8f),
            )
        }
    }

    // 10. Civil Traffic NPCs
    snap.traffic.forEach { npc ->
        if (!npc.active) return@forEach
        val deg = Math.toDegrees(npc.angle.toDouble()).toFloat()
        val npcColor = when (npc.fsmState) {
            TrafficFsmState.PANIC_REVERSE -> AmberFire
            TrafficFsmState.YIELDING_TO_SIREN -> Color(0xFF8AA8C5)
            TrafficFsmState.ABANDONED -> Color(0xFF565E66)
            TrafficFsmState.CRUISING -> Color(0xFF6D7B8A)
        }
        rotate(deg, pivot = Offset(npc.x * sx, npc.y * sy)) {
            drawRoundRect(
                color = npcColor,
                topLeft = Offset(npc.x * sx - 12f, npc.y * sy - 6.5f),
                size = Size(24f, 13f),
                cornerRadius = CornerRadius(3f, 3f),
            )
        }
    }

    // 11. Fire & Wind Cellular Grid
    val cellW = size.width / snap.gridCols
    val cellH = size.height / snap.gridRows
    for (r in 0 until snap.gridRows) {
        for (c in 0 until snap.gridCols) {
            val intensity = snap.fireGrid[r * snap.gridCols + c]
            if (intensity > 0.08f) {
                val cx = c * cellW + cellW * 0.5f
                val cy = r * cellH + cellH * 0.5f
                val rad = (24f + intensity * 38f) * sx
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFFFFD60A).copy(alpha = intensity * 0.85f),
                            AmberFire.copy(alpha = intensity * 0.7f),
                            FireRed.copy(alpha = intensity * 0.45f),
                            Color.Transparent,
                        ),
                        center = Offset(cx, cy),
                        radius = rad,
                    ),
                    radius = rad,
                    center = Offset(cx, cy),
                )
            }
        }
    }

    // 12. Vehicles (AI + Player) with emissive wet-asphalt siren reflections!
    snap.aiUnits.forEach { drawTacticalVehicle(it, sx, sy, snap.sirenPhase, isNight) }
    drawTacticalVehicle(snap.player, sx, sy, snap.sirenPhase, isNight)

    // 13. Pooled Particles (Water/Foam, Smoke, Sparks)
    snap.particles.forEach { p ->
        val alpha = (1f - (p.life / p.maxLife)).coerceIn(0f, 1f)
        val col = when (p.kind) {
            0 -> WaterCyan.copy(alpha = alpha * 0.8f)
            1 -> Color(0xFF455260).copy(alpha = alpha * 0.45f)
            2 -> AmberFire.copy(alpha = alpha * 0.8f)
            else -> WarningYellow.copy(alpha = alpha)
        }
        drawCircle(col, radius = p.size * (0.6f + (p.life / p.maxLife) * 0.7f), center = Offset(p.x * sx, p.y * sy))
    }

    // 14. Animated Diagonal Rain Streaks (Noite de Chuva)
    if (isNight) {
        val streakCount = 42
        for (i in 0 until streakCount) {
            val seedX = ((i * 73f + snap.rainPhase * 280f) % (size.width + 60f)) - 30f
            val seedY = ((i * 119f + snap.rainPhase * 520f) % (size.height + 60f)) - 30f
            drawLine(
                color = Color(0x28B8DCFF),
                start = Offset(seedX, seedY),
                end = Offset(seedX - 9f, seedY + 24f),
                strokeWidth = 1.2f,
            )
        }
    }
}

private fun DrawScope.drawTacticalVehicle(
    v: WorldVehicle,
    sx: Float,
    sy: Float,
    sirenPhase: Float,
    isNight: Boolean,
) {
    val px = v.x * sx
    val py = v.y * sy
    val deg = Math.toDegrees(v.angle.toDouble()).toFloat()

    // Specular siren wet-asphalt reflection bloom (zero dynamic shadow cost!)
    if (v.sirenOn) {
        val blink = sin(sirenPhase) > 0f
        val glowColor = if (blink) PoliceBlue else FireRed
        val rad = if (isNight) 58f else 34f
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(glowColor.copy(alpha = if (isNight) 0.42f else 0.22f), Color.Transparent),
                center = Offset(px, py),
                radius = rad,
            ),
            radius = rad,
            center = Offset(px, py),
        )
    }

    rotate(deg, pivot = Offset(px, py)) {
        // Headlight cones
        if (isNight) {
            val cone = Path().apply {
                moveTo(px + 14f, py - 6f)
                lineTo(px + 78f, py - 24f)
                lineTo(px + 78f, py + 24f)
                lineTo(px + 14f, py + 6f)
                close()
            }
            drawPath(
                cone,
                brush = Brush.horizontalGradient(
                    colors = listOf(Color(0x55FFF5D6), Color.Transparent),
                    startX = px + 14f,
                    endX = px + 78f,
                ),
            )
        }

        val (bodyW, bodyH, bodyColor) = when (v.operatorClass) {
            OperatorClass.BOMBEIRO -> Triple(38f, 19f, FireRed)
            OperatorClass.POLICIAL -> Triple(32f, 16f, Color(0xFF141B24))
            OperatorClass.CORREDOR -> Triple(30f, 15f, Color(0xFF2B313A))
        }

        // Body silhouette
        drawRoundRect(
            color = bodyColor,
            topLeft = Offset(px - bodyW * 0.5f, py - bodyH * 0.5f),
            size = Size(bodyW, bodyH),
            cornerRadius = CornerRadius(4f, 4f),
        )
        // Contrast livery stripe
        val stripeCol = when (v.operatorClass) {
            OperatorClass.BOMBEIRO -> WarningYellow
            OperatorClass.POLICIAL -> Color(0xFFF0F6FC)
            OperatorClass.CORREDOR -> SyndicateEmerald
        }
        drawRect(
            color = stripeCol,
            topLeft = Offset(px - 6f, py - bodyH * 0.5f),
            size = Size(12f, bodyH),
        )

        // Roof lightbar
        if (v.sirenOn) {
            val redOn = sin(sirenPhase) > 0f
            drawRect(if (redOn) FireRed else Color(0xFF421010), Offset(px - 2f, py - 7f), Size(4f, 6f))
            drawRect(if (!redOn) PoliceBlue else Color(0xFF0E2C47), Offset(px - 2f, py + 1f), Size(4f, 6f))
        }

        // Player selection halo
        if (v.isPlayer) {
            drawRoundRect(
                color = PoliceBlue,
                topLeft = Offset(px - bodyW * 0.5f - 3f, py - bodyH * 0.5f - 3f),
                size = Size(bodyW + 6f, bodyH + 6f),
                cornerRadius = CornerRadius(6f, 6f),
                style = Stroke(1.5f),
            )
        }
    }
}
