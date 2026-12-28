package com.example.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "campaign_acts")
data class CampaignActEntity(
    @PrimaryKey val actNumber: Int,
    val title: String,
    val subtitle: String,
    val district: String,
    val briefing: String,
    val primaryObjective: String,
    val status: String, // AVAILABLE, COMPLETED, LOCKED
    val moralChoice: String, // NONE, PATRIMONIO, CIVIS, CAPTURAR
    val aftermathNote: String,
    val bestScore: Int,
    val bestTimeSeconds: Int,
    val recommendedCycle: String,
)

@Entity(tableName = "department_reputation")
data class DepartmentReputationEntity(
    @PrimaryKey val departmentId: String, // POLICIA, BOMBEIROS, PORTO_CIVIL
    val displayName: String,
    val score: Int, // 0..100
    val statusLabel: String,
    val operationsCount: Int,
)

@Entity(tableName = "evidences")
data class EvidenceEntity(
    @PrimaryKey val id: String,
    val code: String,
    val actNumber: Int,
    val title: String,
    val sector: String,
    val description: String,
    val discovered: Boolean,
    val discoveredAtMillis: Long,
)

@Entity(tableName = "garage_presets")
data class GaragePresetEntity(
    @PrimaryKey val vehicleClass: String, // BOMBEIRO, POLICIAL, CORREDOR
    val presetName: String,
    val torqueCurve: Float, // 0.5..1.5
    val gearRatio: Float, // 0.6..1.4
    val suspensionHeight: Float, // 0.0..1.0
    val suspensionStiffness: Float, // 0.2..1.0
    val tireCompound: String, // CHUVA_PRO, ASFALTO_GRIP, MISTO_TATICO
    val specialPrimary: Float, // Water/Foam mix, Siren pattern index, Nitro pressure
    val specialSecondary: Float, // Nozzle pressure, Barricade armor, Smoke duration
    val sirenPattern: String, // PULSO_RAPIDO, VARREDURA, STEALTH
    val fleetWearPercent: Int, // 0..100 (0 = fresh, 100 = critical)
)

@Entity(tableName = "lan_match_records")
data class LanMatchRecordEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val actNumber: Int,
    val modeId: String,
    val operatorClass: String,
    val policeScore: Int,
    val fireScore: Int,
    val syndicateScore: Int,
    val fleetIntegrityPercent: Int,
    val evidencesFound: Int,
    val durationSeconds: Int,
    val avgPingMs: Int,
    val moralOutcome: String,
    val playedAtMillis: Long,
)
