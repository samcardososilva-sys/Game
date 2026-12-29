package com.example.ui

import android.app.Application
import android.content.pm.PackageManager
import android.Manifest
import androidx.core.content.ContextCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.db.CampaignActEntity
import com.example.data.db.DepartmentReputationEntity
import com.example.data.db.DossierDatabase
import com.example.data.db.EvidenceEntity
import com.example.data.db.GaragePresetEntity
import com.example.data.db.LanMatchRecordEntity
import com.example.data.repository.DossierRepository
import com.example.game.CitySimulationEngine
import com.example.game.SimulationSnapshot
import com.example.model.DayCycle
import com.example.model.GameMode
import com.example.model.LanRoomBeacon
import com.example.model.NavSection
import com.example.model.OperatorClass
import com.example.model.PerformanceTelemetry
import com.example.model.RadioChannel
import com.example.model.RoomRules
import com.example.model.RosterOperator
import com.example.model.SensorState
import com.example.platform.ProtocoloCinzaPlugin
import com.example.platform.TacticalOpsForegroundService
import com.example.platform.VehicleSnapshotCodec
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val context = application.applicationContext
    private val db = DossierDatabase.getInstance(context)
    private val repository = DossierRepository(context, db.dossierDao())
    val plugin = ProtocoloCinzaPlugin(context)
    private val simEngine = CitySimulationEngine()

    val campaignActs: StateFlow<List<CampaignActEntity>> = repository.campaignActs
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
    val reputations: StateFlow<List<DepartmentReputationEntity>> = repository.reputations
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
    val evidences: StateFlow<List<EvidenceEntity>> = repository.evidences
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
    val garagePresets: StateFlow<List<GaragePresetEntity>> = repository.garagePresets
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
    val matchRecords: StateFlow<List<LanMatchRecordEntity>> = repository.matchRecords
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())
    val roomRules: StateFlow<RoomRules> = repository.roomRules
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), RoomRules())

    val discoveredRooms: StateFlow<List<LanRoomBeacon>> = plugin.lanDiscovery.discoveredRooms
    val localIp: StateFlow<String> = plugin.lanDiscovery.localIp
    val isHostingLan: StateFlow<Boolean> = plugin.lanDiscovery.isHosting
    val lastPacketHex: StateFlow<String> = plugin.lanDiscovery.lastPacketHex

    private val _selectedNav = MutableStateFlow(NavSection.COOP)
    val selectedNav: StateFlow<NavSection> = _selectedNav.asStateFlow()

    private val _selectedMode = MutableStateFlow(GameMode.COOP_IA)
    val selectedMode: StateFlow<GameMode> = _selectedMode.asStateFlow()

    private val _selectedClass = MutableStateFlow(OperatorClass.POLICIAL)
    val selectedClass: StateFlow<OperatorClass> = _selectedClass.asStateFlow()

    private val _selectedActNumber = MutableStateFlow(1)
    val selectedActNumber: StateFlow<Int> = _selectedActNumber.asStateFlow()

    private val _isPlaying = MutableStateFlow(false)
    val isPlaying: StateFlow<Boolean> = _isPlaying.asStateFlow()

    private val _bodycamOpen = MutableStateFlow(false)
    val bodycamOpen: StateFlow<Boolean> = _bodycamOpen.asStateFlow()

    private val _simSnapshot = MutableStateFlow<SimulationSnapshot?>(null)
    val simSnapshot: StateFlow<SimulationSnapshot?> = _simSnapshot.asStateFlow()

    private val _sensorState = MutableStateFlow(SensorState())
    val sensorState: StateFlow<SensorState> = _sensorState.asStateFlow()

    private val _telemetry = MutableStateFlow(PerformanceTelemetry())
    val telemetry: StateFlow<PerformanceTelemetry> = _telemetry.asStateFlow()

    private val _statusBanner = MutableStateFlow<String?>(null)
    val statusBanner: StateFlow<String?> = _statusBanner.asStateFlow()

    private val _roster = MutableStateFlow(buildInitialRoster(OperatorClass.POLICIAL, "ALPHA-04"))
    val roster: StateFlow<List<RosterOperator>> = _roster.asStateFlow()

    private var simLoopJob: Job? = null
    private var matchResultRecorded = false
    private var currentFpsEstimate = 60

    init {
        viewModelScope.launch {
            repository.ensureSeeded()
        }
        refreshPermissionFlags()
        plugin.lanDiscovery.startLobbyScan(viewModelScope)
        startTelemetryObserver()
    }

    private fun startTelemetryObserver() {
        viewModelScope.launch(Dispatchers.Default) {
            plugin.geoLocation.reading.collect { geo ->
                _sensorState.value = _sensorState.value.copy(
                    gpsActive = geo.active,
                    gpsStatusText = geo.statusText,
                    gpsSectorName = geo.sectorName,
                    gpsLatLon = geo.coordsLabel,
                    gpsAntiSpoofOk = geo.antiSpoofOk,
                )
            }
        }
        viewModelScope.launch(Dispatchers.Default) {
            plugin.radioPtt.rmsLevel.collect { rms ->
                _sensorState.value = _sensorState.value.copy(
                    micRmsLevel = rms,
                    micActive = plugin.radioPtt.isTransmitting.value,
                )
            }
        }
        viewModelScope.launch(Dispatchers.Default) {
            plugin.lanDiscovery.lockHeld.collect { held ->
                _sensorState.value = _sensorState.value.copy(multicastLockHeld = held)
            }
        }
        viewModelScope.launch(Dispatchers.Default) {
            while (isActive) {
                val sample = plugin.thermalGovernor.sample(
                    fps = currentFpsEstimate,
                    autoDegradeEnabled = roomRules.value.thermalAutoDegrade,
                    currentScale = _telemetry.value.resolutionScale,
                )
                _telemetry.value = sample
                delay(1500L)
            }
        }
    }

    fun selectNav(section: NavSection) {
        _selectedNav.value = section
        when (section) {
            NavSection.COOP -> _selectedMode.value = GameMode.COOP_IA
            NavSection.PVP -> _selectedMode.value = GameMode.PVP_EQUIPES
            NavSection.PVPVE -> _selectedMode.value = GameMode.PVPVE
            else -> Unit
        }
    }

    fun selectMode(mode: GameMode) {
        _selectedMode.value = mode
        _selectedNav.value = when (mode) {
            GameMode.COOP_IA -> NavSection.COOP
            GameMode.PVP_EQUIPES -> NavSection.PVP
            GameMode.PVPVE -> NavSection.PVPVE
            GameMode.TORNEIO_LAN -> NavSection.DOSSIE
        }
    }

    fun selectOperatorClass(opClass: OperatorClass) {
        _selectedClass.value = opClass
        val callsign = roomRules.value.callsign
        _roster.value = _roster.value.map { op ->
            if (op.isLocal) op.copy(operatorClass = opClass, callsign = callsign) else op
        }
    }

    fun selectAct(actNumber: Int) {
        _selectedActNumber.value = actNumber
    }

    fun toggleLocalReady() {
        _roster.value = _roster.value.map { op ->
            if (op.isLocal) op.copy(isReady = !op.isReady) else op
        }
    }

    fun cycleRadioChannel() {
        val channels = RadioChannel.entries
        val next = channels[(channels.indexOf(plugin.radioPtt.activeChannel.value) + 1) % channels.size]
        plugin.radioPtt.setChannel(next)
        _roster.value = _roster.value.map { if (it.isLocal) it.copy(channel = next) else it }
    }

    fun activeChannel(): RadioChannel = plugin.radioPtt.activeChannel.value

    fun hostLanRoom() {
        val mode = _selectedMode.value.id
        plugin.lanDiscovery.startHostingBeacon(
            scope = viewModelScope,
            roomName = "PORTO-${roomRules.value.callsign}",
            mapId = "porto_velho_ato_${_selectedActNumber.value}",
            mode = mode,
            players = _roster.value.size,
        )
        postBanner("Sala LAN ativa na porta 7777 (${localIp.value})")
    }

    fun stopLanHost() {
        plugin.lanDiscovery.stopHostingBeacon()
        postBanner("Transmissão LAN encerrada")
    }

    fun refreshLanScan() {
        plugin.lanDiscovery.refreshIp()
        plugin.lanDiscovery.startLobbyScan(viewModelScope)
        postBanner("MulticastLock adquirido — buscando salas UDP 7777")
    }

    fun startOperation() {
        val preset = garagePresets.value.firstOrNull { it.vehicleClass == _selectedClass.value.id }
        plugin.onMatchStart()
        simEngine.startOperation(
            actNumber = _selectedActNumber.value,
            mode = _selectedMode.value,
            operatorClass = _selectedClass.value,
            rules = roomRules.value,
            preset = preset,
        )
        matchResultRecorded = false
        _isPlaying.value = true
        _simSnapshot.value = simEngine.tick(0.016f)

        simLoopJob?.cancel()
        simLoopJob = viewModelScope.launch(Dispatchers.Default) {
            var lastNs = System.nanoTime()
            var frameCounter = 0
            var fpsWindowStart = System.nanoTime()
            while (isActive && _isPlaying.value) {
                val nowNs = System.nanoTime()
                val dt = ((nowNs - lastNs) / 1_000_000_000f).coerceIn(0.008f, 0.05f)
                lastNs = nowNs

                val snap = simEngine.tick(dt)
                _simSnapshot.value = snap

                if (snap.frameTick % 3 == 0) {
                    plugin.lanDiscovery.updateTelemetryPacketHex(
                        VehicleSnapshotCodec.Snapshot(
                            entityId = snap.player.id,
                            posX = snap.player.x,
                            posY = snap.player.y,
                            yawRad = snap.player.angle,
                            speed = snap.player.speed,
                            steerNorm = snap.player.steerNorm,
                            flags = (if (snap.player.sirenOn) 1 else 0) or
                                (if (snap.player.gadgetActive) 2 else 0),
                        )
                    )
                }

                frameCounter++
                if (nowNs - fpsWindowStart >= 1_000_000_000L) {
                    currentFpsEstimate = frameCounter.coerceIn(1, 60)
                    frameCounter = 0
                    fpsWindowStart = nowNs
                }

                if (snap.finished && !matchResultRecorded) {
                    matchResultRecorded = true
                    persistMatchResult(snap)
                }

                delay(16L) // ~60 Hz fixed simulation loop
            }
        }
    }

    fun exitOperation(saveProgress: Boolean = false) {
        if (saveProgress) {
            val snap = simEngine.forceFinish()
            _simSnapshot.value = snap
            if (!matchResultRecorded) {
                matchResultRecorded = true
                persistMatchResult(snap)
            }
        }
        simLoopJob?.cancel()
        simLoopJob = null
        plugin.radioPtt.stopTransmit()
        _isPlaying.value = false
        _bodycamOpen.value = false
        plugin.lanDiscovery.startLobbyScan(viewModelScope)
    }

    fun exitOperation3D(
        saveProgress: Boolean,
        score: Int,
        evidencesDone: Int,
        durationSec: Int,
    ) {
        if (saveProgress && !matchResultRecorded && (evidencesDone > 0 || durationSec >= 5)) {
            matchResultRecorded = true
            viewModelScope.launch {
                val act = campaignActs.value.firstOrNull { it.actNumber == _selectedActNumber.value }
                val preset = garagePresets.value.firstOrNull { it.vehicleClass == _selectedClass.value.id }
                val policePts = if (_selectedClass.value == OperatorClass.POLICIAL) score / 15 else score / 40
                val firePts = if (_selectedClass.value == OperatorClass.BOMBEIRO) score / 15 else score / 45
                val synPts = if (_selectedClass.value == OperatorClass.CORREDOR) score / 15 else score / 50
                val record = LanMatchRecordEntity(
                    actNumber = _selectedActNumber.value,
                    modeId = _selectedMode.value.id,
                    operatorClass = _selectedClass.value.id,
                    policeScore = policePts,
                    fireScore = firePts,
                    syndicateScore = synPts,
                    fleetIntegrityPercent = 96,
                    evidencesFound = evidencesDone,
                    durationSeconds = durationSec.coerceAtLeast(1),
                    avgPingMs = 8,
                    moralOutcome = if (evidencesDone >= 3) "COOPERATIVO" else "NEUTRO",
                    playedAtMillis = System.currentTimeMillis(),
                )
                repository.recordMatchResult(
                    act = act,
                    record = record,
                    unlockedEvidenceIds = emptyList(),
                    policeDelta = if (evidencesDone > 0) 4 else 1,
                    fireDelta = if (evidencesDone > 0) 4 else 1,
                    portoDelta = if (evidencesDone >= 2) 3 else 0,
                    reputationSnapshot = reputations.value,
                    currentPreset = preset,
                    wearAdded = 3,
                )
                postBanner("Operação 3D salva em dossier_sqlite.db")
            }
        }
        simLoopJob?.cancel()
        simLoopJob = null
        plugin.radioPtt.stopTransmit()
        _isPlaying.value = false
        _bodycamOpen.value = false
        plugin.lanDiscovery.startLobbyScan(viewModelScope)
    }

    private fun persistMatchResult(snap: SimulationSnapshot) {
        viewModelScope.launch {
            val act = campaignActs.value.firstOrNull { it.actNumber == _selectedActNumber.value }
            val preset = garagePresets.value.firstOrNull { it.vehicleClass == _selectedClass.value.id }
            val unlocked = snap.evidenceNodes.filter { it.captured }.map { it.id }
            val record = LanMatchRecordEntity(
                actNumber = _selectedActNumber.value,
                modeId = _selectedMode.value.id,
                operatorClass = _selectedClass.value.id,
                policeScore = snap.policeScore,
                fireScore = snap.fireScore,
                syndicateScore = snap.syndicateScore,
                fleetIntegrityPercent = snap.player.integrity.toInt(),
                evidencesFound = unlocked.size,
                durationSeconds = simEngine.elapsedSeconds.coerceAtLeast(1),
                avgPingMs = 12,
                moralOutcome = snap.moralOutcome,
                playedAtMillis = System.currentTimeMillis(),
            )
            val wear = ((100f - snap.player.integrity) * 0.35f).toInt().coerceIn(2, 18)
            repository.recordMatchResult(
                act = act,
                record = record,
                unlockedEvidenceIds = unlocked,
                policeDelta = if (snap.policeScore >= 120) 4 else 1,
                fireDelta = if (snap.fireScore >= 120) 5 else 1,
                portoDelta = if (snap.evidencesCaptured > 0) 3 else -1,
                reputationSnapshot = reputations.value,
                currentPreset = preset,
                wearAdded = wear,
            )
            postBanner("Resultado salvo em dossier_sqlite.db")
        }
    }

    fun updateDriveInput(steer: Float, throttle: Float) {
        simEngine.inputSteer = steer.coerceIn(-1f, 1f)
        simEngine.inputThrottle = throttle.coerceIn(-1f, 1f)
    }

    fun setGadgetHeld(held: Boolean) {
        simEngine.inputGadgetHeld = held
    }

    fun triggerBarricadeOrPulse() {
        simEngine.triggerOneShotGadget()
    }

    fun toggleSiren() {
        simEngine.toggleSiren()
    }

    fun toggleBodycam() {
        _bodycamOpen.value = !_bodycamOpen.value
        _sensorState.value = _sensorState.value.copy(camActive = _bodycamOpen.value)
    }

    fun setPttActive(active: Boolean) {
        refreshPermissionFlags()
        if (active) {
            plugin.radioPtt.startTransmit(viewModelScope, _sensorState.value.micGranted)
            _sensorState.value = _sensorState.value.copy(micActive = true)
        } else {
            plugin.radioPtt.stopTransmit()
            _sensorState.value = _sensorState.value.copy(micActive = false)
        }
    }

    fun onPermissionResult(permission: String, granted: Boolean) {
        refreshPermissionFlags()
        when (permission) {
            Manifest.permission.ACCESS_FINE_LOCATION -> {
                if (granted) {
                    plugin.geoLocation.startUpdates()
                    postBanner("Geo-Ops GPS ativado com anti-spoofing")
                } else {
                    postBanner("GPS em modo fallback tático")
                }
            }
            Manifest.permission.RECORD_AUDIO -> {
                postBanner(if (granted) "Rádio PTT com AEC/NS pronto" else "Rádio em modo squelch local")
            }
            Manifest.permission.CAMERA -> {
                if (granted) {
                    _bodycamOpen.value = true
                    _sensorState.value = _sensorState.value.copy(camActive = true)
                    postBanner("Bodycam 320x240 ativada sob demanda")
                } else {
                    postBanner("Bodycam permanece em standby")
                }
            }
        }
    }

    fun toggleGeoOps() {
        refreshPermissionFlags()
        if (_sensorState.value.gpsActive) {
            plugin.geoLocation.stopUpdates()
            postBanner("GPS pausado (mapa tático)")
        } else if (_sensorState.value.gpsGranted) {
            plugin.geoLocation.startUpdates()
            postBanner("Geo-Ops GPS ativado")
        }
    }

    fun toggleForegroundService() {
        val next = !_sensorState.value.foregroundServiceRunning
        runCatching {
            if (next) TacticalOpsForegroundService.start(context) else TacticalOpsForegroundService.stop(context)
        }
        _sensorState.value = _sensorState.value.copy(foregroundServiceRunning = next)
        postBanner(if (next) "Serviço de rádio persistente ativo" else "Serviço em segundo plano encerrado")
    }

    fun saveGaragePreset(preset: GaragePresetEntity) {
        viewModelScope.launch {
            repository.savePreset(preset)
            postBanner("Preset ${preset.presetName} salvo no SQLite")
        }
    }

    fun repairFleet(preset: GaragePresetEntity) {
        viewModelScope.launch {
            repository.repairFleet(preset)
            postBanner("Frota ${preset.vehicleClass} restaurada (0% desgaste)")
        }
    }

    fun updateRoomRules(rules: RoomRules) {
        viewModelScope.launch {
            repository.updateRules(rules)
            _roster.value = _roster.value.map { if (it.isLocal) it.copy(callsign = rules.callsign) else it }
        }
    }

    fun toggleDayCycle() {
        val next = if (roomRules.value.dayCycle == DayCycle.NOITE_CHUVA) DayCycle.DIURNO_COSTEIRO else DayCycle.NOITE_CHUVA
        updateRoomRules(roomRules.value.copy(dayCycle = next))
    }

    fun setMoralChoice(act: CampaignActEntity, choice: String) {
        viewModelScope.launch {
            repository.setMoralChoice(act, choice)
            postBanner("Diretriz moral registrada: $choice")
        }
    }

    fun refreshPermissionFlags() {
        val gps = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val mic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val cam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        _sensorState.value = _sensorState.value.copy(
            gpsGranted = gps,
            micGranted = mic,
            camGranted = cam,
        )
    }

    fun clearBanner() {
        _statusBanner.value = null
    }

    private fun postBanner(msg: String) {
        _statusBanner.value = msg
        viewModelScope.launch {
            delay(3200L)
            if (_statusBanner.value == msg) _statusBanner.value = null
        }
    }

    override fun onCleared() {
        simLoopJob?.cancel()
        plugin.onDispose()
        super.onCleared()
    }

    private fun buildInitialRoster(localClass: OperatorClass, callsign: String): List<RosterOperator> = listOf(
        RosterOperator("op_1", callsign, localClass, isLocal = true, isHost = true, isReady = true, isSpeaking = false, pingMs = 1, channel = RadioChannel.COMANDO),
        RosterOperator("op_2", "RESGATE-41", OperatorClass.BOMBEIRO, isLocal = false, isHost = false, isReady = true, isSpeaking = false, pingMs = 9, channel = RadioChannel.ESQUADRA),
        RosterOperator("op_3", "K-09 SUL", OperatorClass.POLICIAL, isLocal = false, isHost = false, isReady = true, isSpeaking = false, pingMs = 14, channel = RadioChannel.COMANDO),
        RosterOperator("op_4", "CORVO-07", OperatorClass.CORREDOR, isLocal = false, isHost = false, isReady = false, isSpeaking = false, pingMs = 21, channel = RadioChannel.INTERCEPTADA),
    )
}
