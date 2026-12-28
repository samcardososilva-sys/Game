package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.db.GaragePresetEntity
import com.example.model.OperatorClass
import com.example.ui.components.GlassPanel
import com.example.ui.components.TacticalGaugeBar
import com.example.ui.components.TacticalPrimaryButton
import com.example.ui.theme.AmberFire
import com.example.ui.theme.FireRed
import com.example.ui.theme.GlassBorder
import com.example.ui.theme.PoliceBlue
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary
import kotlin.math.pow

@Composable
fun GarageScreen(
    selectedClass: OperatorClass,
    presets: List<GaragePresetEntity>,
    onSelectClass: (OperatorClass) -> Unit,
    onSavePreset: (GaragePresetEntity) -> Unit,
    onRepairFleet: (GaragePresetEntity) -> Unit,
) {
    val activePreset = presets.firstOrNull { it.vehicleClass == selectedClass.id }
        ?: GaragePresetEntity(
            vehicleClass = selectedClass.id,
            presetName = "Setup Tático",
            torqueCurve = 1.0f,
            gearRatio = 1.0f,
            suspensionHeight = 0.5f,
            suspensionStiffness = 0.8f,
            tireCompound = "CHUVA_PRO",
            specialPrimary = 0.8f,
            specialSecondary = 0.75f,
            sirenPattern = "VARREDURA",
            fleetWearPercent = 10,
        )

    var torque by remember(selectedClass) { mutableFloatStateOf(activePreset.torqueCurve) }
    var gear by remember(selectedClass) { mutableFloatStateOf(activePreset.gearRatio) }
    var suspH by remember(selectedClass) { mutableFloatStateOf(activePreset.suspensionHeight) }
    var suspS by remember(selectedClass) { mutableFloatStateOf(activePreset.suspensionStiffness) }
    var specialA by remember(selectedClass) { mutableFloatStateOf(activePreset.specialPrimary) }
    var tire by remember(selectedClass) { mutableStateOf(activePreset.tireCompound) }
    var siren by remember(selectedClass) { mutableStateOf(activePreset.sirenPattern) }

    LaunchedEffect(activePreset) {
        torque = activePreset.torqueCurve
        gear = activePreset.gearRatio
        suspH = activePreset.suspensionHeight
        suspS = activePreset.suspensionStiffness
        specialA = activePreset.specialPrimary
        tire = activePreset.tireCompound
        siren = activePreset.sirenPattern
    }

    val imageRes = when (selectedClass) {
        OperatorClass.BOMBEIRO -> R.drawable.img_class_bombeiro
        OperatorClass.POLICIAL -> R.drawable.img_class_policial
        OperatorClass.CORREDOR -> R.drawable.img_class_corredor
    }
    val accent = when (selectedClass) {
        OperatorClass.BOMBEIRO -> FireRed
        OperatorClass.POLICIAL -> PoliceBlue
        OperatorClass.CORREDOR -> SyndicateEmerald
    }
    val previewPainter = if (LocalInspectionMode.current) painterResource(imageRes) else null

    androidx.compose.foundation.layout.BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isCompact = maxWidth < 640.dp
        if (isCompact) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                GlassPanel(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(10.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OperatorClass.entries.forEach { op ->
                                val active = op == selectedClass
                                Surface(
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(44.dp)
                                        .clickable { onSelectClass(op) }
                                        .testTag("garage_tab_${op.id.lowercase()}"),
                                    color = if (active) accent.copy(alpha = 0.25f) else Color(0x880A121B),
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, if (active) accent else GlassBorder),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text(op.label, style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
                                    }
                                }
                            }
                        }
                        AsyncImage(
                            model = imageRes,
                            contentDescription = selectedClass.vehicleName,
                            placeholder = previewPainter,
                            error = previewPainter,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(160.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .border(1.dp, accent.copy(alpha = 0.5f), RoundedCornerShape(10.dp)),
                        )
                    }
                }
                GlassPanel(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("ENGENHARIA • ${selectedClass.vehicleName.uppercase()}", style = MaterialTheme.typography.titleMedium, color = accent)
                        TuningSlider("Curva de Torque", "${"%.2f".format(torque)}x", torque, 0.5f..1.5f, accent) { torque = it }
                        TuningSlider("Relação de Marchas", "${"%.2f".format(gear)}x", gear, 0.6f..1.4f, accent) { gear = it }
                        TuningSlider("Altura da Suspensão", "${(suspH * 100).toInt()}%", suspH, 0.0f..1.0f, accent) { suspH = it }
                        TacticalPrimaryButton(
                            text = "SALVAR PRESET NO DOSSIÊ",
                            icon = Icons.Rounded.Save,
                            accent = accent,
                            tag = "save_garage_preset_button",
                            modifier = Modifier.fillMaxWidth(),
                            onClick = {
                                onSavePreset(
                                    activePreset.copy(
                                        torqueCurve = torque,
                                        gearRatio = gear,
                                        suspensionHeight = suspH,
                                        suspensionStiffness = suspS,
                                        tireCompound = tire,
                                        specialPrimary = specialA,
                                        sirenPattern = siren,
                                    )
                                )
                            },
                        )
                    }
                }
            }
        } else {
            Row(
                modifier = Modifier.fillMaxSize(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
        // Left: Vehicle showcase card + Torque curve canvas + Wear status
        GlassPanel(
            modifier = Modifier
                .weight(0.95f)
                .fillMaxHeight(),
            contentPadding = PaddingValues(10.dp),
        ) {
            Column(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    OperatorClass.entries.forEach { op ->
                        val active = op == selectedClass
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .height(42.dp)
                                .clickable { onSelectClass(op) }
                                .testTag("garage_tab_${op.id.lowercase()}"),
                            color = if (active) accent.copy(alpha = 0.25f) else Color(0x880A121B),
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, if (active) accent else GlassBorder),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(op.label, style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
                            }
                        }
                    }
                }

                AsyncImage(
                    model = imageRes,
                    contentDescription = selectedClass.vehicleName,
                    placeholder = previewPainter,
                    error = previewPainter,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .border(1.dp, accent.copy(alpha = 0.5f), RoundedCornerShape(10.dp)),
                )

                // Interactive Torque Curve Visualizer
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(68.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color(0xCC070C12))
                        .border(1.dp, GlassBorder, RoundedCornerShape(8.dp))
                        .padding(6.dp),
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val path = Path()
                        for (i in 0..24) {
                            val t = i / 24f
                            val yNorm = ((1f - (t - 0.55f).pow(2) * 2.2f) * torque * 0.65f).coerceIn(0.08f, 0.96f)
                            val px = t * size.width
                            val py = size.height - yNorm * size.height
                            if (i == 0) path.moveTo(px, py) else path.lineTo(px, py)
                        }
                        drawLine(GlassBorder, Offset(0f, size.height * 0.5f), Offset(size.width, size.height * 0.5f), 1f)
                        drawPath(path, accent, style = Stroke(width = 3f))
                    }
                    Text(
                        text = "CURVA DE TORQUE  ${"%.2f".format(torque)}x",
                        style = MaterialTheme.typography.labelSmall,
                        color = TextSecondary,
                        modifier = Modifier.align(Alignment.TopStart),
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    TacticalGaugeBar(
                        label = "DESGASTE DA FROTA",
                        valueText = "${activePreset.fleetWearPercent}%",
                        fraction = activePreset.fleetWearPercent / 100f,
                        color = if (activePreset.fleetWearPercent > 40) FireRed else AmberFire,
                        modifier = Modifier.weight(1f),
                    )
                    Surface(
                        modifier = Modifier
                            .height(44.dp)
                            .clickable { onRepairFleet(activePreset) }
                            .testTag("garage_repair_button"),
                        color = AmberFire.copy(alpha = 0.2f),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, AmberFire),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            androidx.compose.material3.Icon(Icons.Rounded.Build, contentDescription = "Reparar", tint = AmberFire)
                            Text("REPARAR", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                        }
                    }
                }
            }
        }

        // Right: Tuning Sliders + Tire Compound + Class Gadget Loadout
        GlassPanel(
            modifier = Modifier
                .weight(1.05f)
                .fillMaxHeight(),
            contentPadding = PaddingValues(12.dp),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text("ENGENHARIA • ${selectedClass.vehicleName.uppercase()}", style = MaterialTheme.typography.titleMedium, color = accent)
                TuningSlider("Curva de Torque", "${"%.2f".format(torque)}x", torque, 0.5f..1.5f, accent) { torque = it }
                TuningSlider("Relação de Marchas", "${"%.2f".format(gear)}x", gear, 0.6f..1.4f, accent) { gear = it }
                TuningSlider("Altura da Suspensão", "${(suspH * 100).toInt()}%", suspH, 0.0f..1.0f, accent) { suspH = it }
                TuningSlider("Rigidez da Suspensão", "${(suspS * 100).toInt()}%", suspS, 0.2f..1.0f, accent) { suspS = it }

                val specLabel = when (selectedClass) {
                    OperatorClass.BOMBEIRO -> "Mistura Água / Espuma"
                    OperatorClass.POLICIAL -> "Blindagem de Barricada"
                    OperatorClass.CORREDOR -> "Pressão de Nitro / Fumaça"
                }
                TuningSlider(specLabel, "${(specialA * 100).toInt()}%", specialA, 0.2f..1.0f, AmberFire) { specialA = it }

                Text("COMPOSTO DE PNEU", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("CHUVA_PRO", "ASFALTO_GRIP", "MISTO_TATICO").forEach { comp ->
                        val active = tire == comp
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .height(40.dp)
                                .clickable { tire = comp },
                            color = if (active) accent.copy(alpha = 0.24f) else Color(0x880A121B),
                            shape = RoundedCornerShape(6.dp),
                            border = BorderStroke(1.dp, if (active) accent else GlassBorder),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(comp.replace("_", " "), style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
                            }
                        }
                    }
                }

                Text("PADRÃO DE GIROFLEX / FURTIVIDADE", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("PULSO_RAPIDO", "VARREDURA", "STEALTH").forEach { pat ->
                        val active = siren == pat
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .height(40.dp)
                                .clickable { siren = pat },
                            color = if (active) PoliceBlue.copy(alpha = 0.24f) else Color(0x880A121B),
                            shape = RoundedCornerShape(6.dp),
                            border = BorderStroke(1.dp, if (active) PoliceBlue else GlassBorder),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(pat.replace("_", " "), style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
                            }
                        }
                    }
                }

                TacticalPrimaryButton(
                    text = "SALVAR PRESET NO DOSSIÊ",
                    icon = Icons.Rounded.Save,
                    accent = accent,
                    tag = "save_garage_preset_button",
                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                    onClick = {
                        onSavePreset(
                            activePreset.copy(
                                torqueCurve = torque,
                                gearRatio = gear,
                                suspensionHeight = suspH,
                                suspensionStiffness = suspS,
                                tireCompound = tire,
                                specialPrimary = specialA,
                                sirenPattern = siren,
                            )
                        )
                    },
                )
            }
        }
    }
    }
    }
}

@Composable
private fun TuningSlider(
    label: String,
    valueText: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    accent: Color,
    onValueChange: (Float) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(0.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
            Text(valueText, style = MaterialTheme.typography.labelSmall, color = TextPrimary)
        }
        Slider(
            value = value,
            onValueChange = onValueChange,
            valueRange = range,
            colors = SliderDefaults.colors(thumbColor = accent, activeTrackColor = accent, inactiveTrackColor = Color(0xFF1F2D3D)),
            modifier = Modifier.height(30.dp),
        )
    }
}
