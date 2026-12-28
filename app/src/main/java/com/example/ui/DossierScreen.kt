package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.data.db.CampaignActEntity
import com.example.data.db.DepartmentReputationEntity
import com.example.data.db.EvidenceEntity
import com.example.data.db.LanMatchRecordEntity
import com.example.ui.components.GlassPanel
import com.example.ui.components.TacticalGaugeBar
import com.example.ui.components.TacticalPrimaryButton
import com.example.ui.theme.AmberFire
import com.example.ui.theme.FireRed
import com.example.ui.theme.GlassBorder
import com.example.ui.theme.PoliceBlue
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextMuted
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarningYellow

@Composable
fun DossierScreen(
    acts: List<CampaignActEntity>,
    selectedActNumber: Int,
    reputations: List<DepartmentReputationEntity>,
    evidences: List<EvidenceEntity>,
    matchRecords: List<LanMatchRecordEntity>,
    onSelectAct: (Int) -> Unit,
    onSetMoralChoice: (CampaignActEntity, String) -> Unit,
    onLaunchAct: () -> Unit,
) {
    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isCompact = maxWidth < 640.dp
        if (isCompact) {
            Column(
                modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                CampaignActsPanel(acts, selectedActNumber, onSelectAct, onSetMoralChoice, onLaunchAct, compact = true, modifier = Modifier.fillMaxWidth())
                ReputationAndEvidencePanel(reputations, evidences, matchRecords, compact = true, modifier = Modifier.fillMaxWidth())
            }
        } else {
            Row(modifier = Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CampaignActsPanel(acts, selectedActNumber, onSelectAct, onSetMoralChoice, onLaunchAct, compact = false, modifier = Modifier.weight(1.25f).fillMaxHeight())
                ReputationAndEvidencePanel(reputations, evidences, matchRecords, compact = false, modifier = Modifier.weight(0.95f).fillMaxHeight())
            }
        }
    }
}

@Composable
private fun CampaignActsPanel(
    acts: List<CampaignActEntity>,
    selectedActNumber: Int,
    onSelectAct: (Int) -> Unit,
    onSetMoralChoice: (CampaignActEntity, String) -> Unit,
    onLaunchAct: () -> Unit,
    compact: Boolean,
    modifier: Modifier = Modifier,
) {
    GlassPanel(modifier = modifier, contentPadding = PaddingValues(12.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("CAMPANHA • PORTO VELHO DO SUL (SQLITE)", style = MaterialTheme.typography.titleMedium, color = AmberFire)
            val listModifier = if (compact) Modifier.fillMaxWidth() else Modifier.weight(1f)
            if (compact) {
                Column(modifier = listModifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    acts.forEach { act ->
                        ActItemCard(act, act.actNumber == selectedActNumber, onSelectAct, onSetMoralChoice)
                    }
                }
            } else {
                LazyColumn(modifier = listModifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(acts, key = { it.actNumber }) { act ->
                        ActItemCard(act, act.actNumber == selectedActNumber, onSelectAct, onSetMoralChoice)
                    }
                }
            }
            TacticalPrimaryButton(
                text = "INICIAR ATO $selectedActNumber",
                icon = Icons.Rounded.PlayArrow,
                accent = AmberFire,
                tag = "dossier_launch_act_button",
                modifier = Modifier.fillMaxWidth(),
                onClick = onLaunchAct,
            )
        }
    }
}

@Composable
private fun ActItemCard(
    act: CampaignActEntity,
    selected: Boolean,
    onSelectAct: (Int) -> Unit,
    onSetMoralChoice: (CampaignActEntity, String) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) Color(0xCC162433) else Color(0x990A121B))
            .border(1.dp, if (selected) AmberFire else GlassBorder, RoundedCornerShape(10.dp))
            .clickable { onSelectAct(act.actNumber) }
            .padding(10.dp)
            .testTag("dossier_act_${act.actNumber}"),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(act.title, style = MaterialTheme.typography.titleSmall, color = TextPrimary)
            Text(
                text = if (act.status == "COMPLETED") "OK (${act.bestScore})" else "ATIVO",
                style = MaterialTheme.typography.labelSmall,
                color = if (act.status == "COMPLETED") SyndicateEmerald else PoliceBlue,
            )
        }
        Text(act.district, style = MaterialTheme.typography.labelSmall, color = AmberFire)
        Text(act.briefing, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
        Text("Consequência: ${act.aftermathNote}", style = MaterialTheme.typography.labelSmall, color = TextMuted)
        if (act.actNumber == 3) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 4.dp)) {
                listOf("CIVIS" to "Civis", "PATRIMONIO" to "Patrim.", "CAPTURAR" to "Corvo").forEach { (key, label) ->
                    val chosen = act.moralChoice == key
                    Surface(
                        modifier = Modifier
                            .weight(1f)
                            .height(40.dp)
                            .clickable { onSetMoralChoice(act, key) },
                        color = if (chosen) FireRed.copy(alpha = 0.28f) else Color(0x880B1219),
                        shape = RoundedCornerShape(6.dp),
                        border = BorderStroke(1.dp, if (chosen) FireRed else GlassBorder),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(label, style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReputationAndEvidencePanel(
    reputations: List<DepartmentReputationEntity>,
    evidences: List<EvidenceEntity>,
    matchRecords: List<LanMatchRecordEntity>,
    compact: Boolean,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        GlassPanel(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(10.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("REPUTAÇÃO DOS DEPARTAMENTOS", style = MaterialTheme.typography.titleSmall, color = PoliceBlue)
                reputations.forEach { rep ->
                    val col = when (rep.departmentId) {
                        "POLICIA" -> PoliceBlue
                        "BOMBEIROS" -> FireRed
                        else -> WarningYellow
                    }
                    TacticalGaugeBar("${rep.displayName} (${rep.statusLabel})", "${rep.score}%", rep.score / 100f, col)
                }
            }
        }

        GlassPanel(
            modifier = if (compact) Modifier.fillMaxWidth() else Modifier.fillMaxWidth().weight(1f),
            contentPadding = PaddingValues(10.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                val foundCount = evidences.count { it.discovered }
                Text("EVIDÊNCIAS CORVO ($foundCount/${evidences.size})", style = MaterialTheme.typography.titleSmall, color = WarningYellow)
                if (compact) {
                    evidences.forEach { ev -> EvidenceRow(ev) }
                } else {
                    LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        items(evidences, key = { it.id }) { ev -> EvidenceRow(ev) }
                    }
                }
                if (matchRecords.isNotEmpty()) {
                    val last = matchRecords.first()
                    Text(
                        text = "Última partida LAN: Ato ${last.actNumber} • POL ${last.policeScore} | BMB ${last.fireScore}",
                        style = MaterialTheme.typography.labelSmall,
                        color = SyndicateEmerald,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
private fun EvidenceRow(ev: EvidenceEntity) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(6.dp))
            .background(Color(0x990A121B))
            .padding(8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            imageVector = if (ev.discovered) Icons.Rounded.CheckCircle else Icons.Rounded.Lock,
            contentDescription = if (ev.discovered) "Descoberta" else "Bloqueada",
            tint = if (ev.discovered) SyndicateEmerald else TextMuted,
        )
        Column(modifier = Modifier.weight(1f)) {
            Text("${ev.code} • ${ev.title}", style = MaterialTheme.typography.labelSmall, color = if (ev.discovered) TextPrimary else TextSecondary, maxLines = 1)
            Text(
                text = if (ev.discovered) ev.description else "Coletar no Ato ${ev.actNumber} (${ev.sector})",
                style = MaterialTheme.typography.bodySmall,
                color = TextMuted,
                maxLines = 1,
            )
        }
    }
}
