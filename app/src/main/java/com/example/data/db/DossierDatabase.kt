package com.example.data.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        CampaignActEntity::class,
        DepartmentReputationEntity::class,
        EvidenceEntity::class,
        GaragePresetEntity::class,
        LanMatchRecordEntity::class,
    ],
    version = 1,
    exportSchema = false,
)
abstract class DossierDatabase : RoomDatabase() {
    abstract fun dossierDao(): DossierDao

    companion object {
        const val DB_NAME = "dossier_sqlite.db"

        @Volatile
        private var INSTANCE: DossierDatabase? = null

        fun getInstance(context: Context): DossierDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    DossierDatabase::class.java,
                    DB_NAME,
                )
                    .fallbackToDestructiveMigration(dropAllTables = true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}

object DossierSeedData {
    val acts = listOf(
        CampaignActEntity(
            actNumber = 1,
            title = "Ato 1 — A Faísca",
            subtitle = "Incêndio no Galpão de Fertilizantes",
            district = "Ponte Principal / Doca Sul",
            briefing = "Um foco químico de rápida propagação bloqueou a Ponte Principal. Contenha a fumaça tóxica enquanto a perícia investiga o alarme desligado internamente.",
            primaryObjective = "Conter focos ativos e recolher a chave de acesso do galpão.",
            status = "AVAILABLE",
            moralChoice = "NONE",
            aftermathNote = "Tráfego desviado para a Avenida Costeira.",
            bestScore = 0,
            bestTimeSeconds = 0,
            recommendedCycle = "NOITE_CHUVA",
        ),
        CampaignActEntity(
            actNumber = 2,
            title = "Ato 2 — Rastro de Fumaça",
            subtitle = "Apagão em Dois Distritos",
            district = "Centro Histórico / Viaduto Industrial",
            briefing = "A rede elétrica colapsou em dois setores. Escolte a equipe técnica entre veículos civis em pânico, incêndios secundários e rotas de fuga do Corvo.",
            primaryObjective = "Bloquear corredores do Sindicato e proteger os hidrantes.",
            status = "AVAILABLE",
            moralChoice = "NONE",
            aftermathNote = "Subestação Leste operando em geradores reserva.",
            bestScore = 0,
            bestTimeSeconds = 0,
            recommendedCycle = "DIURNO_COSTEIRO",
        ),
        CampaignActEntity(
            actNumber = 3,
            title = "Ato 3 — Noite de Cinzas",
            subtitle = "Cerco ao Porto sob Tempestade",
            district = "Zona Portuária / Túnel Submarino",
            briefing = "Sob chuva forte e baixa visibilidade, a rede Corvo tenta evacuar pelo túnel submarino. Decida o destino final de Porto Velho do Sul.",
            primaryObjective = "Escolher prioridade moral: Civis, Patrimônio ou Captura do Líder.",
            status = "AVAILABLE",
            moralChoice = "NONE",
            aftermathNote = "Aguardando desfecho do comando tático.",
            bestScore = 0,
            bestTimeSeconds = 0,
            recommendedCycle = "NOITE_CHUVA",
        ),
    )

    val reputations = listOf(
        DepartmentReputationEntity("POLICIA", "Polícia Tática", 72, "ESTÁVEL", 4),
        DepartmentReputationEntity("BOMBEIROS", "Corpo de Bombeiros", 78, "PRIORIDADE", 5),
        DepartmentReputationEntity("PORTO_CIVIL", "Defesa Portuária", 61, "ALERTA", 3),
    )

    val evidences = listOf(
        EvidenceEntity(
            id = "ev_01",
            code = "CRV-101",
            actNumber = 1,
            title = "Log do Alarme Silenciado",
            sector = "Galpão de Fertilizantes",
            description = "Registro digital mostra desativação manual 14 minutos antes da explosão térmica.",
            discovered = true,
            discoveredAtMillis = System.currentTimeMillis() - 3_600_000L,
        ),
        EvidenceEntity(
            id = "ev_02",
            code = "CRV-104",
            actNumber = 1,
            title = "Lacre da Válvula do Hidrante",
            sector = "Doca Sul",
            description = "Parafuso de contenção serrado para derrubar a pressão hidráulica da quadra.",
            discovered = false,
            discoveredAtMillis = 0L,
        ),
        EvidenceEntity(
            id = "ev_03",
            code = "CRV-202",
            actNumber = 2,
            title = "Rádio Clandestino CH-09",
            sector = "Viaduto Industrial",
            description = "Transmissor criptografado retransmitindo rotas das viaturas em tempo real.",
            discovered = false,
            discoveredAtMillis = 0L,
        ),
        EvidenceEntity(
            id = "ev_04",
            code = "CRV-209",
            actNumber = 2,
            title = "Manifesto de Carga Falso",
            sector = "Centro Histórico",
            description = "Contêineres de solvente declarados como insumos hospitalares.",
            discovered = false,
            discoveredAtMillis = 0L,
        ),
        EvidenceEntity(
            id = "ev_05",
            code = "CRV-301",
            actNumber = 3,
            title = "Chave Mestra do Túnel",
            sector = "Túnel Submarino",
            description = "Acesso direto às comportas de drenagem e cancelas da saída norte.",
            discovered = false,
            discoveredAtMillis = 0L,
        ),
        EvidenceEntity(
            id = "ev_06",
            code = "CRV-308",
            actNumber = 3,
            title = "Dossiê Corvo — Origem",
            sector = "Terminal de Contêineres",
            description = "Lista final de operadores internos responsáveis pela coordenação dos apagões.",
            discovered = false,
            discoveredAtMillis = 0L,
        ),
    )

    val presets = listOf(
        GaragePresetEntity(
            vehicleClass = "BOMBEIRO",
            presetName = "Espuma Química Heavy",
            torqueCurve = 1.05f,
            gearRatio = 0.85f,
            suspensionHeight = 0.72f,
            suspensionStiffness = 0.78f,
            tireCompound = "CHUVA_PRO",
            specialPrimary = 0.75f,
            specialSecondary = 0.85f,
            sirenPattern = "VARREDURA",
            fleetWearPercent = 14,
        ),
        GaragePresetEntity(
            vehicleClass = "POLICIAL",
            presetName = "Interceptor Urbano",
            torqueCurve = 1.15f,
            gearRatio = 1.12f,
            suspensionHeight = 0.48f,
            suspensionStiffness = 0.84f,
            tireCompound = "ASFALTO_GRIP",
            specialPrimary = 0.8f,
            specialSecondary = 0.7f,
            sirenPattern = "PULSO_RAPIDO",
            fleetWearPercent = 9,
        ),
        GaragePresetEntity(
            vehicleClass = "CORREDOR",
            presetName = "Fuga Fantasma Porto",
            torqueCurve = 1.32f,
            gearRatio = 1.24f,
            suspensionHeight = 0.28f,
            suspensionStiffness = 0.92f,
            tireCompound = "MISTO_TATICO",
            specialPrimary = 0.9f,
            specialSecondary = 0.65f,
            sirenPattern = "STEALTH",
            fleetWearPercent = 22,
        ),
    )
}
