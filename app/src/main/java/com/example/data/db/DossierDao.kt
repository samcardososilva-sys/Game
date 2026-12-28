package com.example.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface DossierDao {
    @Query("SELECT * FROM campaign_acts ORDER BY actNumber ASC")
    fun observeCampaignActs(): Flow<List<CampaignActEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAct(act: CampaignActEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertActs(acts: List<CampaignActEntity>)

    @Query("SELECT * FROM campaign_acts")
    suspend fun getActsCountOnce(): List<CampaignActEntity>

    @Query("SELECT * FROM department_reputation ORDER BY departmentId ASC")
    fun observeReputations(): Flow<List<DepartmentReputationEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertReputation(rep: DepartmentReputationEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertReputations(reps: List<DepartmentReputationEntity>)

    @Query("SELECT * FROM evidences ORDER BY actNumber ASC, code ASC")
    fun observeEvidences(): Flow<List<EvidenceEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertEvidences(items: List<EvidenceEntity>)

    @Query("UPDATE evidences SET discovered = 1, discoveredAtMillis = :timestamp WHERE id = :id")
    suspend fun markEvidenceDiscovered(id: String, timestamp: Long)

    @Query("SELECT * FROM garage_presets ORDER BY vehicleClass ASC")
    fun observeGaragePresets(): Flow<List<GaragePresetEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGaragePreset(preset: GaragePresetEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertGaragePresets(presets: List<GaragePresetEntity>)

    @Query("SELECT * FROM lan_match_records ORDER BY playedAtMillis DESC LIMIT 20")
    fun observeMatchRecords(): Flow<List<LanMatchRecordEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMatchRecord(record: LanMatchRecordEntity)
}
