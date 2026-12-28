package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material.icons.rounded.WifiTethering
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.example.model.LanRoomBeacon
import com.example.model.SensorState
import com.example.ui.components.GlassPanel
import com.example.ui.components.TacticalPrimaryButton
import com.example.ui.theme.FireRed
import com.example.ui.theme.GlassBorder
import com.example.ui.theme.PoliceBlue
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextMuted
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarningYellow

@Composable
fun LanRoomScreen(
    localIp: String,
    isHosting: Boolean,
    sensorState: SensorState,
    rooms: List<LanRoomBeacon>,
    lastPacketHex: String,
    onHostRoom: () -> Unit,
    onStopHost: () -> Unit,
    onRefreshScan: () -> Unit,
    onToggleForegroundService: () -> Unit,
) {
    androidx.compose.foundation.layout.BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isCompact = maxWidth < 640.dp
        if (isCompact) {
            Column(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                GlassPanel(modifier = Modifier.fillMaxWidth().weight(1f), contentPadding = PaddingValues(12.dp)) {
                    Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("SALA WI-FI LAN • PORTA 7777", style = MaterialTheme.typography.titleMedium, color = PoliceBlue)
                        Text(
                            text = "IP $localIp • MulticastLock: ${if (sensorState.multicastLockHeld) "ATIVO" else "LIBERADO"}",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (sensorState.multicastLockHeld) SyndicateEmerald else TextSecondary,
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color(0xE0060B10))
                                .border(1.dp, GlassBorder, RoundedCornerShape(8.dp))
                                .padding(8.dp),
                        ) {
                            Text("PKT[16B]: $lastPacketHex", style = MaterialTheme.typography.labelSmall, color = SyndicateEmerald)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TacticalPrimaryButton(
                                text = if (isHosting) "PARAR HOST" else "ABRIR HOST",
                                icon = Icons.Rounded.WifiTethering,
                                accent = if (isHosting) FireRed else SyndicateEmerald,
                                tag = "lan_host_toggle_button",
                                modifier = Modifier.weight(1f),
                                onClick = if (isHosting) onStopHost else onHostRoom,
                            )
                            Surface(
                                color = Color(0x880B1219),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, GlassBorder),
                                onClick = onRefreshScan,
                                modifier = Modifier.height(48.dp),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(Icons.Rounded.Refresh, contentDescription = "Scan", tint = PoliceBlue)
                                    Text("SCAN", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                                }
                            }
                        }
                        TacticalPrimaryButton(
                            text = if (sensorState.foregroundServiceRunning) "PARAR SERVIÇO 2º PLANO" else "ATIVAR RÁDIO/GPS 2º PLANO",
                            accent = PoliceBlue,
                            tag = "lan_foreground_service_button",
                            modifier = Modifier.fillMaxWidth(),
                            onClick = onToggleForegroundService,
                        )
                    }
                }
            }
        } else {
            Row(modifier = Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        // Left: Host Controls & Room Discovery List (UDP 7777 Zero-Config)
        GlassPanel(
            modifier = Modifier
                .weight(1.2f)
                .fillMaxHeight(),
            contentPadding = PaddingValues(12.dp),
        ) {
            Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                        Text("SALA WI-FI LAN • PORTA 7777", style = MaterialTheme.typography.titleMedium, color = PoliceBlue)
                        Text(
                            text = "IP Local: $localIp • MulticastLock: ${if (sensorState.multicastLockHeld) "ATIVO" else "LIBERADO"}",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (sensorState.multicastLockHeld) SyndicateEmerald else TextSecondary,
                        )
                    }
                    Surface(
                        color = Color(0x880B1219),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, GlassBorder),
                        onClick = onRefreshScan,
                        modifier = Modifier.height(44.dp),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(Icons.Rounded.Refresh, contentDescription = "Atualizar scan", tint = PoliceBlue)
                            Text("SCAN", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                        }
                    }
                }

                LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (rooms.isEmpty()) {
                        item {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(Color(0x880A121B))
                                    .border(1.dp, GlassBorder, RoundedCornerShape(8.dp))
                                    .padding(16.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Icon(Icons.Rounded.Wifi, contentDescription = null, tint = TextMuted)
                                    Text("Nenhuma sala LAN detectada na sub-rede", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                                    Text("Toque em ABRIR HOST para transmitir beacon UDP 7777 a cada 1s.", style = MaterialTheme.typography.labelSmall, color = TextMuted)
                                }
                            }
                        }
                    } else {
                        items(rooms, key = { "${it.hostIp}:${it.roomName}" }) { room ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(Color(0xAA0C1520))
                                    .border(1.dp, SyndicateEmerald.copy(alpha = 0.55f), RoundedCornerShape(8.dp))
                                    .padding(10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column {
                                    Text(room.roomName, style = MaterialTheme.typography.titleSmall, color = TextPrimary)
                                    Text("${room.hostIp}:${room.port} • ${room.mapId} • ${room.mode}", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text("${room.players}/${room.maxPlayers} OP", style = MaterialTheme.typography.labelSmall, color = SyndicateEmerald)
                                    Text("${room.pingMs} ms", style = MaterialTheme.typography.labelSmall, color = WarningYellow)
                                }
                            }
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TacticalPrimaryButton(
                        text = if (isHosting) "PARAR BEACON HOST" else "ABRIR HOST LAN",
                        icon = Icons.Rounded.WifiTethering,
                        accent = if (isHosting) FireRed else SyndicateEmerald,
                        tag = "lan_host_toggle_button",
                        modifier = Modifier.weight(1f),
                        onClick = if (isHosting) onStopHost else onHostRoom,
                    )
                }
            }
        }

        // Right: ENet/UDP Binary Delta Codec Inspector & Sensor Lifecycle
        GlassPanel(
            modifier = Modifier
                .weight(0.85f)
                .fillMaxHeight(),
            contentPadding = PaddingValues(12.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("PROTOCOLO ENET / DELTA BINÁRIO", style = MaterialTheme.typography.titleSmall, color = WarningYellow)
                Text(
                    text = "Canal 0 (Unreliable Seq. 20–30 Hz): 16 bytes quantizados por veículo (id, posX/Y, yaw, speed, steer, flags, seq).",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color(0xE0060B10))
                        .border(1.dp, GlassBorder, RoundedCornerShape(8.dp))
                        .padding(10.dp),
                ) {
                    Text(
                        text = "PKT[16B]: $lastPacketHex",
                        style = MaterialTheme.typography.labelSmall,
                        color = SyndicateEmerald,
                    )
                }
                Text(
                    text = "Canal 1 (Reliable Ordered): incêndios, barricadas, hidrantes/postes quebrados, placar e troca de Ato.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )
                Text(
                    text = "GPS Geo-Ops: ${sensorState.gpsSectorName} (${sensorState.gpsLatLon}) • Anti-spoof: ${if (sensorState.gpsAntiSpoofOk) "OK" else "ALERTA"}",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (sensorState.gpsAntiSpoofOk) PoliceBlue else FireRed,
                )
                TacticalPrimaryButton(
                    text = if (sensorState.foregroundServiceRunning) "PARAR SERVIÇO RÁDIO/GPS" else "ATIVAR SERVIÇO EM 2º PLANO",
                    accent = PoliceBlue,
                    tag = "lan_foreground_service_button",
                    modifier = Modifier.fillMaxWidth(),
                    onClick = onToggleForegroundService,
                )
            }
        }
    }
    }
    }
}
