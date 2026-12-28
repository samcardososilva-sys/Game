package com.example.model

enum class OperatorClass(
    val id: String,
    val label: String,
    val vehicleName: String,
    val roleSummary: String,
    val gadgetLabel: String,
) {
    BOMBEIRO(
        id = "BOMBEIRO",
        label = "Bombeiro",
        vehicleName = "Caminhão Resgate P-41",
        roleSummary = "Combate a incêndio químico, contenção de fumaça e resgate.",
        gadgetLabel = "JATO ESPUMA",
    ),
    POLICIAL(
        id = "POLICIAL",
        label = "Policial",
        vehicleName = "SUV Interceptor K-09",
        roleSummary = "Perseguição, barreiras táticas e varredura de provas.",
        gadgetLabel = "BARRICADA",
    ),
    CORREDOR(
        id = "CORREDOR",
        label = "Corredor",
        vehicleName = "Cupê Sombra GT-7",
        roleSummary = "Fuga de alta velocidade, nitro, sabotagem e cortina de fumaça.",
        gadgetLabel = "NITRO / FUMAÇA",
    ),
}

enum class GameMode(val id: String, val label: String, val shortDesc: String) {
    COOP_IA("COOP_IA", "Modo Co-op IA", "Polícia + Bombeiros contra sabotadores e incêndios em cascata."),
    PVP_EQUIPES("PVP_EQUIPES", "PvP Equipes", "Forças de Resposta vs. Sindicato em disputa tática LAN."),
    PVPVE("PVPVE", "Modo PvPvE", "3 frentes (Polícia, Bombeiros e Sindicato) + tráfego em pânico."),
    TORNEIO_LAN("TORNEIO_LAN", "Torneio LAN", "Chaves locais por tempo de resposta, integridade e provas."),
}

enum class NavSection(val label: String) {
    COOP("Co-op IA"),
    PVP("PvP Equipes"),
    PVPVE("PvPvE"),
    GARAGEM("Garagem"),
    DOSSIE("Dossiê"),
    LAN("Sala LAN"),
    CONFIG("Config"),
}

enum class RadioChannel(val label: String, val shortCode: String) {
    COMANDO("Comando Geral", "CH-01"),
    ESQUADRA("Esquadra Tática", "CH-02"),
    INTERCEPTADA("Freq. Interceptada", "CH-09"),
}

enum class DayCycle(val id: String, val label: String) {
    NOITE_CHUVA("NOITE_CHUVA", "Noturno (Chuva)"),
    DIURNO_COSTEIRO("DIURNO_COSTEIRO", "Diurno Costeiro"),
}

data class RoomRules(
    val trafficDensity: Float = 0.7f,
    val damageMultiplier: Float = 1.0f,
    val durationMinutes: Int = 5,
    val friendlyFire: Boolean = false,
    val dayCycle: DayCycle = DayCycle.NOITE_CHUVA,
    val thermalAutoDegrade: Boolean = true,
    val tunnelBandpassFilter: Boolean = true,
    val callsign: String = "ALPHA-04",
)

data class LanRoomBeacon(
    val hostIp: String,
    val port: Int,
    val roomName: String,
    val mapId: String,
    val players: Int,
    val maxPlayers: Int,
    val mode: String,
    val pingMs: Int,
    val version: String = "1.0.0",
)

data class RosterOperator(
    val id: String,
    val callsign: String,
    val operatorClass: OperatorClass,
    val isLocal: Boolean,
    val isHost: Boolean,
    val isReady: Boolean,
    val isSpeaking: Boolean,
    val pingMs: Int,
    val channel: RadioChannel,
)

data class SensorState(
    val gpsGranted: Boolean = false,
    val gpsActive: Boolean = false,
    val gpsStatusText: String = "GPS: MAPA",
    val gpsSectorName: String = "Fallback Tático",
    val gpsLatLon: String = "Sem fix",
    val gpsAntiSpoofOk: Boolean = true,
    val micGranted: Boolean = false,
    val micActive: Boolean = false,
    val micRmsLevel: Float = 0f,
    val camGranted: Boolean = false,
    val camActive: Boolean = false,
    val multicastLockHeld: Boolean = false,
    val foregroundServiceRunning: Boolean = false,
)

data class PerformanceTelemetry(
    val fps: Int = 60,
    val usedRamMb: Int = 186,
    val maxBudgetMb: Int = 1100,
    val batteryTempC: Float = 31.5f,
    val resolutionScale: Float = 1.0f,
    val thermalThrottled: Boolean = false,
    val drawCallEstimate: Int = 84,
)
