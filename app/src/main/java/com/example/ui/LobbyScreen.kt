package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.FolderSpecial
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.LocalFireDepartment
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.db.CampaignActEntity
import com.example.model.DayCycle
import com.example.model.GameMode
import com.example.model.NavSection
import com.example.model.OperatorClass
import com.example.model.PerformanceTelemetry
import com.example.model.RoomRules
import com.example.model.RosterOperator
import com.example.model.SensorState
import com.example.ui.components.GlassPanel
import com.example.ui.components.SensorBadgeChip
import com.example.ui.components.TacticalPrimaryButton
import com.example.ui.theme.AmberFire
import com.example.ui.theme.FireRed
import com.example.ui.theme.GlassBorder
import com.example.ui.theme.GlassBorderBright
import com.example.ui.theme.GlassSurface
import com.example.ui.theme.PoliceBlue
import com.example.ui.theme.ScrimDark
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextMuted
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarningYellow

@Composable
fun LobbyShellScreen(
    selectedNav: NavSection,
    selectedMode: GameMode,
    selectedClass: OperatorClass,
    selectedActNumber: Int,
    acts: List<CampaignActEntity>,
    roster: List<RosterOperator>,
    localIp: String,
    sensorState: SensorState,
    telemetry: PerformanceTelemetry,
    roomRules: RoomRules,
    statusBanner: String?,
    onSelectNav: (NavSection) -> Unit,
    onSelectClass: (OperatorClass) -> Unit,
    onToggleReady: () -> Unit,
    onStartOperation: () -> Unit,
    onRequestGps: () -> Unit,
    onRequestMic: () -> Unit,
    onRequestCam: () -> Unit,
    onCycleChannel: () -> Unit,
    onToggleDayCycle: () -> Unit,
    contentBody: @Composable () -> Unit,
) {
    val bgRes = if (roomRules.dayCycle == DayCycle.NOITE_CHUVA) {
        R.drawable.img_garage_night
    } else {
        R.drawable.img_port_day
    }
    val previewPainter = if (LocalInspectionMode.current) painterResource(bgRes) else null

    Box(modifier = Modifier.fillMaxSize()) {
        AsyncImage(
            model = bgRes,
            contentDescription = "Garagem Tática Porto Velho do Sul",
            placeholder = previewPainter,
            error = previewPainter,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.horizontalGradient(
                        colors = listOf(
                            Color(0xE8070C12),
                            Color(0x9E091018),
                            Color(0xBA070C12),
                        )
                    )
                ),
        )

        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(horizontal = 10.dp, vertical = 8.dp),
        ) {
            val isCompact = maxWidth < 640.dp

            Column(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                TopStatusBar(
                    isCompact = isCompact,
                    localIp = localIp,
                    telemetry = telemetry,
                    sensorState = sensorState,
                    dayCycle = roomRules.dayCycle,
                    onRequestGps = onRequestGps,
                    onRequestMic = onRequestMic,
                    onRequestCam = onRequestCam,
                    onToggleDayCycle = onToggleDayCycle,
                )

                if (isCompact) {
                    CompactNavStrip(
                        selectedNav = selectedNav,
                        onSelectNav = onSelectNav,
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                    ) {
                        when (selectedNav) {
                            NavSection.COOP, NavSection.PVP, NavSection.PVPVE -> {
                                LobbyCenterPanelCompact(
                                    selectedMode = selectedMode,
                                    selectedClass = selectedClass,
                                    selectedAct = acts.firstOrNull { it.actNumber == selectedActNumber },
                                    roster = roster,
                                    onSelectClass = onSelectClass,
                                    onToggleReady = onToggleReady,
                                    onCycleChannel = onCycleChannel,
                                    onStartOperation = onStartOperation,
                                )
                            }
                            else -> contentBody()
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        LeftNavRail(
                            selectedNav = selectedNav,
                            onSelectNav = onSelectNav,
                            modifier = Modifier
                                .width(156.dp)
                                .fillMaxHeight(),
                        )

                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight(),
                        ) {
                            when (selectedNav) {
                                NavSection.COOP, NavSection.PVP, NavSection.PVPVE -> {
                                    LobbyCenterPanelWide(
                                        selectedMode = selectedMode,
                                        selectedClass = selectedClass,
                                        selectedAct = acts.firstOrNull { it.actNumber == selectedActNumber },
                                        roster = roster,
                                        onSelectClass = onSelectClass,
                                        onToggleReady = onToggleReady,
                                        onCycleChannel = onCycleChannel,
                                        onStartOperation = onStartOperation,
                                    )
                                }
                                else -> contentBody()
                            }
                        }
                    }
                }
            }
        }

        if (statusBanner != null) {
            Surface(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .windowInsetsPadding(WindowInsets.safeDrawing)
                    .padding(bottom = 14.dp),
                color = GlassSurface.copy(alpha = 0.95f),
                shape = RoundedCornerShape(10.dp),
                border = BorderStroke(1.dp, PoliceBlue.copy(alpha = 0.7f)),
            ) {
                Text(
                    text = statusBanner,
                    style = MaterialTheme.typography.labelMedium,
                    color = TextPrimary,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                )
            }
        }
    }
}

@Composable
private fun TopStatusBar(
    isCompact: Boolean,
    localIp: String,
    telemetry: PerformanceTelemetry,
    sensorState: SensorState,
    dayCycle: DayCycle,
    onRequestGps: () -> Unit,
    onRequestMic: () -> Unit,
    onRequestCam: () -> Unit,
    onToggleDayCycle: () -> Unit,
) {
    GlassPanel(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
    ) {
        if (isCompact) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Box(modifier = Modifier.size(9.dp).clip(CircleShape).background(FireRed))
                        Text("PROTOCOLO CINZA", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                        Surface(
                            shape = RoundedCornerShape(4.dp),
                            color = SyndicateEmerald.copy(alpha = 0.22f),
                            border = BorderStroke(1.dp, SyndicateEmerald),
                        ) {
                            Text(
                                text = "v3.0 3D",
                                style = MaterialTheme.typography.labelSmall,
                                color = SyndicateEmerald,
                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp),
                            )
                        }
                    }
                    Text(
                        text = "$localIp:7777 • ${telemetry.fps} FPS",
                        style = MaterialTheme.typography.labelSmall,
                        color = PoliceBlue,
                    )
                }
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    SensorBadgeChip(
                        label = if (dayCycle == DayCycle.NOITE_CHUVA) "NOITE" else "DIA",
                        active = true,
                        accentColor = if (dayCycle == DayCycle.NOITE_CHUVA) PoliceBlue else WarningYellow,
                        onClick = onToggleDayCycle,
                        tag = "cycle_toggle_chip",
                    )
                    SensorBadgeChip(
                        label = sensorState.gpsStatusText,
                        active = sensorState.gpsActive,
                        accentColor = SyndicateEmerald,
                        onClick = onRequestGps,
                        tag = "gps_badge_chip",
                    )
                    SensorBadgeChip(
                        label = if (sensorState.micGranted) "MIC: PRONTO" else "MIC: STBY",
                        active = sensorState.micGranted,
                        accentColor = SyndicateEmerald,
                        onClick = onRequestMic,
                        tag = "mic_badge_chip",
                    )
                    SensorBadgeChip(
                        label = if (sensorState.camGranted) "CÂM: OK" else "CÂM: STBY",
                        active = sensorState.camActive || sensorState.camGranted,
                        accentColor = AmberFire,
                        onClick = onRequestCam,
                        tag = "cam_badge_chip",
                    )
                }
            }
        } else {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Box(modifier = Modifier.size(10.dp).clip(CircleShape).background(FireRed))
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("PROTOCOLO CINZA", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                            Surface(
                                shape = RoundedCornerShape(4.dp),
                                color = SyndicateEmerald.copy(alpha = 0.22f),
                                border = BorderStroke(1.dp, SyndicateEmerald),
                            ) {
                                Text(
                                    text = "v3.0 3D",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = SyndicateEmerald,
                                    modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp),
                                )
                            }
                        }
                        Text(
                            text = "IP $localIp:7777  •  ${telemetry.fps} FPS  •  RAM ${telemetry.usedRamMb}/${telemetry.maxBudgetMb}MB",
                            style = MaterialTheme.typography.labelSmall,
                            color = PoliceBlue,
                        )
                    }
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    SensorBadgeChip(
                        label = if (dayCycle == DayCycle.NOITE_CHUVA) "NOITE" else "DIA",
                        active = true,
                        accentColor = if (dayCycle == DayCycle.NOITE_CHUVA) PoliceBlue else WarningYellow,
                        onClick = onToggleDayCycle,
                        tag = "cycle_toggle_chip",
                    )
                    SensorBadgeChip(
                        label = sensorState.gpsStatusText,
                        active = sensorState.gpsActive,
                        accentColor = SyndicateEmerald,
                        onClick = onRequestGps,
                        tag = "gps_badge_chip",
                    )
                    SensorBadgeChip(
                        label = if (sensorState.micGranted) "MIC: PRONTO" else "MIC: STANDBY",
                        active = sensorState.micGranted,
                        accentColor = SyndicateEmerald,
                        onClick = onRequestMic,
                        tag = "mic_badge_chip",
                    )
                    SensorBadgeChip(
                        label = if (sensorState.camGranted) "CÂM: OK" else "CÂM: STBY",
                        active = sensorState.camActive || sensorState.camGranted,
                        accentColor = AmberFire,
                        onClick = onRequestCam,
                        tag = "cam_badge_chip",
                    )
                }
            }
        }
    }
}

@Composable
private fun CompactNavStrip(
    selectedNav: NavSection,
    onSelectNav: (NavSection) -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        NavSection.entries.forEach { item ->
            val selected = item == selectedNav
            Surface(
                modifier = Modifier
                    .height(48.dp)
                    .testTag("nav_${item.name.lowercase()}")
                    .clickable { onSelectNav(item) },
                color = if (selected) PoliceBlue.copy(alpha = 0.28f) else GlassSurface.copy(alpha = 0.85f),
                shape = RoundedCornerShape(10.dp),
                border = BorderStroke(1.dp, if (selected) PoliceBlue else GlassBorder),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = navIcon(item),
                        contentDescription = item.label,
                        tint = if (selected) PoliceBlue else TextSecondary,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = item.label,
                        style = MaterialTheme.typography.labelMedium,
                        color = if (selected) TextPrimary else TextSecondary,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
private fun LeftNavRail(
    selectedNav: NavSection,
    onSelectNav: (NavSection) -> Unit,
    modifier: Modifier = Modifier,
) {
    GlassPanel(modifier = modifier, contentPadding = PaddingValues(6.dp)) {
        LazyColumn(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            items(NavSection.entries) { item ->
                val selected = item == selectedNav
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .testTag("nav_${item.name.lowercase()}")
                        .clickable { onSelectNav(item) },
                    color = if (selected) PoliceBlue.copy(alpha = 0.22f) else Color.Transparent,
                    shape = RoundedCornerShape(8.dp),
                    border = if (selected) BorderStroke(1.dp, PoliceBlue.copy(alpha = 0.7f)) else null,
                ) {
                    Row(
                        modifier = Modifier.fillMaxSize().padding(horizontal = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            imageVector = navIcon(item),
                            contentDescription = item.label,
                            tint = if (selected) PoliceBlue else TextSecondary,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = item.label,
                            style = MaterialTheme.typography.titleSmall.copy(
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            ),
                            color = if (selected) TextPrimary else TextSecondary,
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun LobbyCenterPanelCompact(
    selectedMode: GameMode,
    selectedClass: OperatorClass,
    selectedAct: CampaignActEntity?,
    roster: List<RosterOperator>,
    onSelectClass: (OperatorClass) -> Unit,
    onToggleReady: () -> Unit,
    onCycleChannel: () -> Unit,
    onStartOperation: () -> Unit,
) {
    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Active Act Summary
        GlassPanel(
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(10.dp),
            borderColor = AmberFire.copy(alpha = 0.5f),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(selectedAct?.title ?: "Ato 1 — A Faísca", style = MaterialTheme.typography.titleSmall, color = AmberFire)
                    Text(selectedAct?.district ?: "Porto Velho do Sul", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                }
                Surface(
                    color = ScrimDark,
                    shape = RoundedCornerShape(6.dp),
                    border = BorderStroke(1.dp, GlassBorderBright),
                    modifier = Modifier.clickable { onCycleChannel() }.testTag("lobby_channel_chip"),
                ) {
                    Text(
                        text = roster.firstOrNull { it.isLocal }?.channel?.shortCode ?: "CH-01",
                        style = MaterialTheme.typography.labelSmall,
                        color = SyndicateEmerald,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                    )
                }
            }
        }

        // Compact Class Selector Row
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            OperatorClass.entries.forEach { opClass ->
                val active = opClass == selectedClass
                val accent = when (opClass) {
                    OperatorClass.BOMBEIRO -> FireRed
                    OperatorClass.POLICIAL -> PoliceBlue
                    OperatorClass.CORREDOR -> SyndicateEmerald
                }
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .height(54.dp)
                        .testTag("class_${opClass.id.lowercase()}")
                        .clickable { onSelectClass(opClass) },
                    color = if (active) accent.copy(alpha = 0.25f) else GlassSurface.copy(alpha = 0.85f),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, if (active) accent else GlassBorder),
                ) {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(4.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Icon(classIcon(opClass), contentDescription = opClass.label, tint = accent, modifier = Modifier.size(18.dp))
                        Text(opClass.label, style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
                    }
                }
            }
        }

        // Roster Panel
        GlassPanel(
            modifier = Modifier.fillMaxWidth().weight(1f),
            contentPadding = PaddingValues(10.dp),
        ) {
            Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("${selectedMode.label.uppercase()} • ESQUADRA LAN", style = MaterialTheme.typography.titleSmall, color = PoliceBlue)
                LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(roster, key = { it.id }) { op ->
                        RosterRowItem(op)
                    }
                }
            }
        }

        // Bottom Big Action Buttons
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Surface(
                modifier = Modifier
                    .height(48.dp)
                    .clickable { onToggleReady() }
                    .testTag("ready_toggle_button"),
                color = GlassSurface,
                shape = RoundedCornerShape(10.dp),
                border = BorderStroke(1.dp, GlassBorderBright),
            ) {
                Box(modifier = Modifier.padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                    Text("PRONTO", style = MaterialTheme.typography.labelMedium, color = TextPrimary)
                }
            }
            TacticalPrimaryButton(
                text = "INICIAR OPERAÇÃO",
                icon = Icons.Rounded.PlayArrow,
                accent = FireRed,
                tag = "start_operation_button",
                modifier = Modifier.weight(1f),
                onClick = onStartOperation,
            )
        }
    }
}

@Composable
private fun LobbyCenterPanelWide(
    selectedMode: GameMode,
    selectedClass: OperatorClass,
    selectedAct: CampaignActEntity?,
    roster: List<RosterOperator>,
    onSelectClass: (OperatorClass) -> Unit,
    onToggleReady: () -> Unit,
    onCycleChannel: () -> Unit,
    onStartOperation: () -> Unit,
) {
    Row(modifier = Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        GlassPanel(
            modifier = Modifier.weight(1.3f).fillMaxHeight(),
            contentPadding = PaddingValues(12.dp),
        ) {
            Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(selectedMode.label.uppercase(), style = MaterialTheme.typography.titleMedium, color = PoliceBlue)
                        Text(selectedMode.shortDesc, style = MaterialTheme.typography.bodySmall, color = TextSecondary, maxLines = 1)
                    }
                    Surface(
                        color = ScrimDark,
                        shape = RoundedCornerShape(6.dp),
                        border = BorderStroke(1.dp, GlassBorderBright),
                        modifier = Modifier.clickable { onCycleChannel() }.testTag("lobby_channel_chip"),
                    ) {
                        Text(
                            text = "RÁDIO: ${roster.firstOrNull { it.isLocal }?.channel?.shortCode ?: "CH-01"}",
                            style = MaterialTheme.typography.labelSmall,
                            color = SyndicateEmerald,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                        )
                    }
                }

                LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(roster, key = { it.id }) { op ->
                        RosterRowItem(op)
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        modifier = Modifier
                            .height(48.dp)
                            .clickable { onToggleReady() }
                            .testTag("ready_toggle_button"),
                        color = GlassSurface,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, GlassBorderBright),
                    ) {
                        Box(modifier = Modifier.padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                            Text("ALTERNAR PRONTO", style = MaterialTheme.typography.labelMedium, color = TextPrimary)
                        }
                    }
                    Spacer(modifier = Modifier.weight(1f))
                    TacticalPrimaryButton(
                        text = "INICIAR OPERAÇÃO",
                        icon = Icons.Rounded.PlayArrow,
                        accent = FireRed,
                        tag = "start_operation_button",
                        onClick = onStartOperation,
                    )
                }
            }
        }

        Column(
            modifier = Modifier.weight(0.75f).fillMaxHeight(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            GlassPanel(modifier = Modifier.fillMaxWidth().weight(1f), contentPadding = PaddingValues(10.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("CLASSE OPERACIONAL", style = MaterialTheme.typography.titleSmall, color = TextSecondary)
                    OperatorClass.entries.forEach { opClass ->
                        val active = opClass == selectedClass
                        val accent = when (opClass) {
                            OperatorClass.BOMBEIRO -> FireRed
                            OperatorClass.POLICIAL -> PoliceBlue
                            OperatorClass.CORREDOR -> SyndicateEmerald
                        }
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("class_${opClass.id.lowercase()}")
                                .clickable { onSelectClass(opClass) },
                            color = if (active) accent.copy(alpha = 0.2f) else Color(0x880A121B),
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, if (active) accent else GlassBorder),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxSize().padding(horizontal = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(classIcon(opClass), contentDescription = opClass.label, tint = accent, modifier = Modifier.size(18.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(opClass.label, style = MaterialTheme.typography.titleSmall, color = TextPrimary, maxLines = 1)
                                    Text(opClass.gadgetLabel, style = MaterialTheme.typography.labelSmall, color = accent, maxLines = 1)
                                }
                            }
                        }
                    }
                }
            }

            GlassPanel(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(10.dp),
                borderColor = AmberFire.copy(alpha = 0.45f),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(selectedAct?.title ?: "Ato 1 — A Faísca", style = MaterialTheme.typography.titleSmall, color = AmberFire, maxLines = 1)
                    Text(selectedAct?.district ?: "Porto Velho do Sul", style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
                    Text(
                        text = selectedAct?.primaryObjective ?: "Conter focos e recuperar evidências.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                        maxLines = 2,
                    )
                }
            }
        }
    }
}

@Composable
private fun RosterRowItem(op: RosterOperator) {
    val classColor = when (op.operatorClass) {
        OperatorClass.POLICIAL -> PoliceBlue
        OperatorClass.BOMBEIRO -> FireRed
        OperatorClass.CORREDOR -> SyndicateEmerald
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(Color(0x990A121B))
            .border(1.dp, if (op.isLocal) classColor.copy(alpha = 0.7f) else GlassBorder, RoundedCornerShape(8.dp))
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.weight(1f),
        ) {
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(classColor.copy(alpha = 0.2f))
                    .border(1.dp, classColor, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(classIcon(op.operatorClass), contentDescription = op.operatorClass.label, tint = classColor, modifier = Modifier.size(16.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(op.callsign, style = MaterialTheme.typography.titleSmall, color = TextPrimary, maxLines = 1)
                    if (op.isHost) {
                        Text("HOST", style = MaterialTheme.typography.labelSmall, color = WarningYellow)
                    }
                }
                Text(
                    text = "${op.operatorClass.label} • ${op.operatorClass.vehicleName}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                    maxLines = 1,
                )
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Icons.Rounded.Mic, contentDescription = "Voz", tint = SyndicateEmerald, modifier = Modifier.size(14.dp))
            Text("${op.pingMs}ms", style = MaterialTheme.typography.labelSmall, color = TextMuted)
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = if (op.isReady) SyndicateEmerald.copy(alpha = 0.18f) else AmberFire.copy(alpha = 0.18f),
            ) {
                Text(
                    text = if (op.isReady) "PRONTO" else "ESPERA",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (op.isReady) SyndicateEmerald else AmberFire,
                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp),
                )
            }
        }
    }
}

private fun navIcon(section: NavSection): ImageVector = when (section) {
    NavSection.COOP -> Icons.Rounded.Shield
    NavSection.PVP -> Icons.Rounded.Groups
    NavSection.PVPVE -> Icons.Rounded.Public
    NavSection.GARAGEM -> Icons.Rounded.Build
    NavSection.DOSSIE -> Icons.Rounded.FolderSpecial
    NavSection.LAN -> Icons.Rounded.Wifi
    NavSection.CONFIG -> Icons.Rounded.Settings
}

fun classIcon(opClass: OperatorClass): ImageVector = when (opClass) {
    OperatorClass.BOMBEIRO -> Icons.Rounded.LocalFireDepartment
    OperatorClass.POLICIAL -> Icons.Rounded.Shield
    OperatorClass.CORREDOR -> Icons.Rounded.Speed
}
