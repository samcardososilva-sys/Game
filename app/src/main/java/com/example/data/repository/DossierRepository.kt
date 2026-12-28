package com.example.data.repository

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.example.data.db.CampaignActEntity
import com.example.data.db.DepartmentReputationEntity
import com.example.data.db.DossierDao
import com.example.data.db.DossierSeedData
import com.example.data.db.EvidenceEntity
import com.example.data.db.GaragePresetEntity
import com.example.data.db.LanMatchRecordEntity
import com.example.model.DayCycle
import com.example.model.RoomRules
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.settingsDataStore by preferencesDataStore(name = "protocolo_cinza_prefs")

class DossierRepository(
    private val context: Context,
    private val dao: DossierDao,
) {
    private object PrefKeys {
        val TRAFFIC_DENSITY = floatPreferencesKey("traffic_density")
        val DAMAGE_MULT = floatPreferencesKey("damage_mult")
        val DURATION_MIN = intPreferencesKey("duration_min")
        val FRIENDLY_FIRE = booleanPreferencesKey("friendly_fire")
        val DAY_CYCLE = stringPreferencesKey("day_cycle")
        val THERMAL_AUTO = booleanPreferencesKey("thermal_auto")
        val TUNNEL_BANDPASS = booleanPreferencesKey("tunnel_bandpass")
        val CALLSIGN = stringPreferencesKey("callsign")
    }

    val campaignActs: Flow<List<CampaignActEntity>> = dao.observeCampaignActs()
    val reputations: Flow<List<DepartmentReputationEntity>> = dao.observeReputations()
    val evidences: Flow<List<EvidenceEntity>> = dao.observeEvidences()
    val garagePresets: Flow<List<GaragePresetEntity>> = dao.observeGaragePresets()
    val matchRecords: Flow<List<LanMatchRecordEntity>> = dao.observeMatchRecords()

    val roomRules: Flow<RoomRules> = context.settingsDataStore.data.map { prefs ->
        val cycleId = prefs[PrefKeys.DAY_CYCLE] ?: DayCycle.NOITE_CHUVA.id
        RoomRules(
            trafficDensity = prefs[PrefKeys.TRAFFIC_DENSITY] ?: 0.7f,
            damageMultiplier = prefs[PrefKeys.DAMAGE_MULT] ?: 1.0f,
            durationMinutes = prefs[PrefKeys.DURATION_MIN] ?: 5,
            friendlyFire = prefs[PrefKeys.FRIENDLY_FIRE] ?: false,
            dayCycle = DayCycle.entries.firstOrNull { it.id == cycleId } ?: DayCycle.NOITE_CHUVA,
            thermalAutoDegrade = prefs[PrefKeys.THERMAL_AUTO] ?: true,
            tunnelBandpassFilter = prefs[PrefKeys.TUNNEL_BANDPASS] ?: true,
            callsign = prefs[PrefKeys.CALLSIGN] ?: "ALPHA-04",
        )
    }

    suspend fun ensureSeeded() {
        if (dao.getActsCountOnce().isEmpty()) {
            dao.insertActs(DossierSeedData.acts)
            dao.insertReputations(DossierSeedData.reputations)
            dao.insertEvidences(DossierSeedData.evidences)
            dao.insertGaragePresets(DossierSeedData.presets)
        }
    }

    suspend fun updateRules(rules: RoomRules) {
        context.settingsDataStore.edit { prefs ->
            prefs[PrefKeys.TRAFFIC_DENSITY] = rules.trafficDensity
            prefs[PrefKeys.DAMAGE_MULT] = rules.damageMultiplier
            prefs[PrefKeys.DURATION_MIN] = rules.durationMinutes
            prefs[PrefKeys.FRIENDLY_FIRE] = rules.friendlyFire
            prefs[PrefKeys.DAY_CYCLE] = rules.dayCycle.id
            prefs[PrefKeys.THERMAL_AUTO] = rules.thermalAutoDegrade
            prefs[PrefKeys.TUNNEL_BANDPASS] = rules.tunnelBandpassFilter
            prefs[PrefKeys.CALLSIGN] = rules.callsign.ifBlank { "ALPHA-04" }
        }
    }

    suspend fun savePreset(preset: GaragePresetEntity) = dao.upsertGaragePreset(preset)

    suspend fun setMoralChoice(act: CampaignActEntity, choice: String) {
        val aftermath = when (choice) {
            "CIVIS" -> "População evacuada com sucesso; danos estruturais elevados no Píer Norte."
            "PATRIMONIO" -> "Carga química contida; pressão popular sobre o comando."
            "CAPTURAR" -> "Líder da célula Corvo interceptado no túnel sob chuva intensa."
            else -> act.aftermathNote
        }
        dao.upsertAct(act.copy(moralChoice = choice, aftermathNote = aftermath))
    }

    suspend fun recordMatchResult(
        act: CampaignActEntity?,
        record: LanMatchRecordEntity,
        unlockedEvidenceIds: List<String>,
        policeDelta: Int,
        fireDelta: Int,
        portoDelta: Int,
        reputationSnapshot: List<DepartmentReputationEntity>,
        currentPreset: GaragePresetEntity?,
        wearAdded: Int,
    ) {
        dao.insertMatchRecord(record)
        val now = System.currentTimeMillis()
        unlockedEvidenceIds.forEach { evId ->
            dao.markEvidenceDiscovered(evId, now)
        }
        if (act != null) {
            val totalScore = record.policeScore + record.fireScore
            dao.upsertAct(
                act.copy(
                    status = "COMPLETED",
                    moralChoice = if (record.moralOutcome != "NONE") record.moralOutcome else act.moralChoice,
                    bestScore = maxOf(act.bestScore, totalScore),
                    bestTimeSeconds = if (act.bestTimeSeconds == 0) record.durationSeconds else minOf(act.bestTimeSeconds, record.durationSeconds),
                )
            )
        }
        reputationSnapshot.forEach { rep ->
            val delta = when (rep.departmentId) {
                "POLICIA" -> policeDelta
                "BOMBEIROS" -> fireDelta
                else -> portoDelta
            }
            val newScore = (rep.score + delta).coerceIn(10, 100)
            val label = when {
                newScore >= 80 -> "PRIORIDADE"
                newScore >= 55 -> "ESTÁVEL"
                else -> "CRÍTICO"
            }
            dao.upsertReputation(
                rep.copy(
                    score = newScore,
                    statusLabel = label,
                    operationsCount = rep.operationsCount + 1,
                )
            )
        }
        if (currentPreset != null) {
            dao.upsertGaragePreset(
                currentPreset.copy(
                    fleetWearPercent = (currentPreset.fleetWearPercent + wearAdded).coerceIn(0, 100)
                )
            )
        }
    }

    suspend fun repairFleet(preset: GaragePresetEntity) {
        dao.upsertGaragePreset(preset.copy(fleetWearPercent = 0))
    }
}
