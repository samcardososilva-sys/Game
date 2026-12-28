package com.example

import android.Manifest
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.game.GameHudScreen
import com.example.model.NavSection
import com.example.ui.DossierScreen
import com.example.ui.GarageScreen
import com.example.ui.LanRoomScreen
import com.example.ui.LobbyShellScreen
import com.example.ui.MainViewModel
import com.example.ui.SettingsAndSdkScreen
import com.example.ui.theme.ProtocoloCinzaTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        WindowCompat.getInsetsController(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.statusBars())
        }
        setContent {
            ProtocoloCinzaTheme {
                ProtocoloCinzaRoot()
            }
        }
    }
}

@Composable
private fun ProtocoloCinzaRoot(vm: MainViewModel = viewModel()) {
    val selectedNav by vm.selectedNav.collectAsStateWithLifecycle()
    val selectedMode by vm.selectedMode.collectAsStateWithLifecycle()
    val selectedClass by vm.selectedClass.collectAsStateWithLifecycle()
    val selectedActNumber by vm.selectedActNumber.collectAsStateWithLifecycle()
    val isPlaying by vm.isPlaying.collectAsStateWithLifecycle()
    val bodycamOpen by vm.bodycamOpen.collectAsStateWithLifecycle()
    val simSnapshot by vm.simSnapshot.collectAsStateWithLifecycle()
    val sensorState by vm.sensorState.collectAsStateWithLifecycle()
    val telemetry by vm.telemetry.collectAsStateWithLifecycle()
    val roomRules by vm.roomRules.collectAsStateWithLifecycle()
    val acts by vm.campaignActs.collectAsStateWithLifecycle()
    val reputations by vm.reputations.collectAsStateWithLifecycle()
    val evidences by vm.evidences.collectAsStateWithLifecycle()
    val presets by vm.garagePresets.collectAsStateWithLifecycle()
    val matchRecords by vm.matchRecords.collectAsStateWithLifecycle()
    val roster by vm.roster.collectAsStateWithLifecycle()
    val discoveredRooms by vm.discoveredRooms.collectAsStateWithLifecycle()
    val localIp by vm.localIp.collectAsStateWithLifecycle()
    val isHostingLan by vm.isHostingLan.collectAsStateWithLifecycle()
    val lastPacketHex by vm.lastPacketHex.collectAsStateWithLifecycle()
    val statusBanner by vm.statusBanner.collectAsStateWithLifecycle()

    // Progressive runtime permission launchers (requested ONLY when user activates each feature)
    val locationLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted -> vm.onPermissionResult(Manifest.permission.ACCESS_FINE_LOCATION, granted) }

    val micLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted -> vm.onPermissionResult(Manifest.permission.RECORD_AUDIO, granted) }

    val camLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted -> vm.onPermissionResult(Manifest.permission.CAMERA, granted) }

    val activeSnap = simSnapshot
    if (isPlaying && activeSnap != null) {
        GameHudScreen(
            snapshot = activeSnap,
            telemetry = telemetry,
            sensorState = sensorState,
            activeChannel = vm.activeChannel(),
            bodycamOpen = bodycamOpen,
            tunnelBandpassEnabled = roomRules.tunnelBandpassFilter,
            onDriveInput = vm::updateDriveInput,
            onGadgetHeld = vm::setGadgetHeld,
            onBarricadeTap = vm::triggerBarricadeOrPulse,
            onToggleSiren = vm::toggleSiren,
            onToggleBodycam = {
                if (!sensorState.camGranted && !bodycamOpen) {
                    camLauncher.launch(Manifest.permission.CAMERA)
                }
                vm.toggleBodycam()
            },
            onPttHeld = { held ->
                if (held && !sensorState.micGranted) {
                    micLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }
                vm.setPttActive(held)
            },
            onExit = vm::exitOperation,
        )
    } else {
        LobbyShellScreen(
            selectedNav = selectedNav,
            selectedMode = selectedMode,
            selectedClass = selectedClass,
            selectedActNumber = selectedActNumber,
            acts = acts,
            roster = roster,
            localIp = localIp,
            sensorState = sensorState,
            telemetry = telemetry,
            roomRules = roomRules,
            statusBanner = statusBanner,
            onSelectNav = vm::selectNav,
            onSelectClass = vm::selectOperatorClass,
            onToggleReady = vm::toggleLocalReady,
            onStartOperation = vm::startOperation,
            onRequestGps = {
                if (sensorState.gpsGranted) vm.toggleGeoOps()
                else locationLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION)
            },
            onRequestMic = {
                if (!sensorState.micGranted) micLauncher.launch(Manifest.permission.RECORD_AUDIO)
                else vm.cycleRadioChannel()
            },
            onRequestCam = {
                if (!sensorState.camGranted) camLauncher.launch(Manifest.permission.CAMERA)
                else vm.toggleBodycam()
            },
            onCycleChannel = vm::cycleRadioChannel,
            onToggleDayCycle = vm::toggleDayCycle,
        ) {
            when (selectedNav) {
                NavSection.GARAGEM -> GarageScreen(
                    selectedClass = selectedClass,
                    presets = presets,
                    onSelectClass = vm::selectOperatorClass,
                    onSavePreset = vm::saveGaragePreset,
                    onRepairFleet = vm::repairFleet,
                )
                NavSection.DOSSIE -> DossierScreen(
                    acts = acts,
                    selectedActNumber = selectedActNumber,
                    reputations = reputations,
                    evidences = evidences,
                    matchRecords = matchRecords,
                    onSelectAct = vm::selectAct,
                    onSetMoralChoice = vm::setMoralChoice,
                    onLaunchAct = vm::startOperation,
                )
                NavSection.LAN -> LanRoomScreen(
                    localIp = localIp,
                    isHosting = isHostingLan,
                    sensorState = sensorState,
                    rooms = discoveredRooms,
                    lastPacketHex = lastPacketHex,
                    onHostRoom = vm::hostLanRoom,
                    onStopHost = vm::stopLanHost,
                    onRefreshScan = vm::refreshLanScan,
                    onToggleForegroundService = vm::toggleForegroundService,
                )
                NavSection.CONFIG -> SettingsAndSdkScreen(
                    roomRules = roomRules,
                    telemetry = telemetry,
                    onUpdateRules = vm::updateRoomRules,
                )
                else -> Unit
            }
        }
    }
}
