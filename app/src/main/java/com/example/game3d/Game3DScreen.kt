package com.example.game3d

import android.opengl.GLSurfaceView
import android.os.Handler
import android.os.Looper
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.DirectionsRun
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.LocalFireDepartment
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.example.model.DayCycle
import com.example.model.OperatorClass
import com.example.model.SensorState
import com.example.platform.BodycamPipView
import com.example.ui.components.TacticalPrimaryButton
import com.example.ui.theme.AmberFire
import com.example.ui.theme.FireRed
import com.example.ui.theme.GlassBorder
import com.example.ui.theme.GlassBorderBright
import com.example.ui.theme.PoliceBlue
import com.example.ui.theme.ScrimDark
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarningYellow
import com.example.ui.theme.WaterCyan
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sin

@Composable
fun Game3DScreen(
    actNumber: Int,
    operatorClass: OperatorClass,
    dayCycle: DayCycle,
    sensorState: SensorState,
    bodycamOpen: Boolean,
    callsign: String,
    onToggleBodycam: () -> Unit,
    onPttHeld: (Boolean) -> Unit,
    onExit: (saveProgress: Boolean, score: Int, evidencesDone: Int, durationSec: Int) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    val feel = remember(context) { GameFeelFeedback(context) }
    val hudStore = remember(context) { HudSettingsStore(context) }
    val savedPrefs by hudStore.prefsFlow.collectAsState(initial = HudLayoutPrefs())
    var hudPrefs by remember { mutableStateOf(HudLayoutPrefs()) }
    var prefsLoaded by remember { mutableStateOf(false) }

    LaunchedEffect(savedPrefs) {
        if (!prefsLoaded) {
            hudPrefs = savedPrefs
            prefsLoaded = true
        }
        feel.hapticsEnabled = savedPrefs.hapticsEnabled
        feel.sfxEnabled = savedPrefs.sfxEnabled
    }

    val world = remember(actNumber, operatorClass, dayCycle) {
        World3DState().apply {
            setupWorld(act = actNumber, opClass = operatorClass, cycle = dayCycle)
        }
    }

    BackHandler {
        val (sc, ev, dur) = world.getMissionSummary()
        onExit(true, sc, ev, dur)
    }

    var hud by remember {
        mutableStateOf(
            HudSnapshot3D(
                inVehicle = false,
                nearVehiclePrompt = true,
                nearVehicleLabel = "VIATURA POLICIAL",
                nearMissionPrompt = false,
                nearMissionLabel = "",
                showWaterJetButton = operatorClass == OperatorClass.BOMBEIRO,
                showBarricadeButton = false,
                isDrifting = false,
                vehicleHealth = 100,
                speedKmh = 0,
                health = 98,
                armor = 84,
                resourcePercent = 100,
                moneyScore = 2750,
                wantedStars = 2,
                clockText = "19:40",
                objectiveText = "PROVA CRV-10$actNumber — Terminal",
                animStateLabel = "PARADO",
                surfaceLabel = if (dayCycle == DayCycle.NOITE_CHUVA) "MOLHADO" else "SECO",
                activeFires = 2,
                evidencesDone = 0,
                evidencesTotal = 3,
                sirenOn = true,
                playerX = world.playerX,
                playerZ = world.playerZ,
                playerYawRad = world.playerYawRad,
                activeTargetX = 8.8f,
                activeTargetZ = 14f,
                firePositions = emptyList(),
                vehiclePositions = emptyList(),
                fps = 60,
                completed = false,
                nitroActive = false,
            )
        )
    }
    var customizeOpen by remember { mutableStateOf(false) }

    DisposableEffect(world, feel) {
        world.hudCallback = { snap ->
            mainHandler.post { hud = snap }
        }
        world.feelEventCallback = { ev ->
            when (ev) {
                FeelEvent.IMPACT -> {
                    feel.hapticHeavyImpact()
                    feel.playImpactThud()
                }
                FeelEvent.DRIFT -> {
                    feel.hapticDriftTick()
                    feel.playTireScreech()
                }
                FeelEvent.SIREN -> {
                    feel.hapticClick()
                    feel.playSirenChirp()
                }
                FeelEvent.ACTION -> {
                    feel.hapticHeavyImpact()
                    feel.playActionChime()
                }
                FeelEvent.BUTTON -> feel.hapticClick()
            }
        }
        onDispose {
            world.hudCallback = null
            world.feelEventCallback = null
        }
    }

    val lifecycleOwner = androidx.lifecycle.compose.LocalLifecycleOwner.current
    val glView = remember {
        GLSurfaceView(context).apply {
            setEGLContextClientVersion(2)
            preserveEGLContextOnPause = true
            setRenderer(PortoVelhoRenderer(world))
            renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
        }
    }
    DisposableEffect(lifecycleOwner, glView) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            when (event) {
                androidx.lifecycle.Lifecycle.Event.ON_RESUME -> glView.onResume()
                androidx.lifecycle.Lifecycle.Event.ON_PAUSE -> glView.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            glView.onPause()
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(Color(0xFF0A1018))) {
        // Real hardware-accelerated 3D Stylized Realism city
        AndroidView(
            factory = { glView },
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(world, customizeOpen) {
                    if (!customizeOpen) {
                        detectDragGestures { change, dragAmount ->
                            change.consume()
                            world.camYawOffset -= dragAmount.x * 0.0065f
                            world.camPitchOffset = (world.camPitchOffset + dragAmount.y * 0.003f).coerceIn(0.05f, 0.72f)
                        }
                    }
                },
        )

        // Isolated 30Hz atmospheric rain overlay (zero root recomposition!)
        if (dayCycle == DayCycle.NOITE_CHUVA) {
            RainOverlay(modifier = Modifier.fillMaxSize())
        }

        // Diegetic Juice: radial speed lines on Nitro / high velocity!
        if (hud.nitroActive && hud.speedKmh > 55) {
            SpeedLinesOverlay(modifier = Modifier.fillMaxSize())
        }

        // Diegetic low vehicle health vignette
        if (hud.inVehicle && hud.vehicleHealth < 45) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.radialGradient(
                            colors = listOf(Color.Transparent, FireRed.copy(alpha = 0.28f))
                        )
                    )
            )
        }

        // Safe-Area-Aware Mobile AA Thumb-Zone HUD
        Box(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(horizontal = 10.dp, vertical = 8.dp),
        ) {
            // Top Left: Back + HUD Customizer + Minimal Live Telemetry Pill
            Row(
                modifier = Modifier.align(Alignment.TopStart),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = ScrimDark,
                    border = BorderStroke(1.dp, GlassBorderBright),
                ) {
                    IconButton(
                        onClick = {
                            val (sc, ev, dur) = world.getMissionSummary()
                            onExit(true, sc, ev, dur)
                        },
                        modifier = Modifier.testTag("hud_back_button"),
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Voltar ao lobby", tint = TextPrimary)
                    }
                }
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = if (customizeOpen) PoliceBlue.copy(alpha = 0.45f) else ScrimDark,
                    border = BorderStroke(1.dp, if (customizeOpen) PoliceBlue else GlassBorderBright),
                ) {
                    IconButton(
                        onClick = { customizeOpen = !customizeOpen },
                        modifier = Modifier.testTag("hud_customize_button"),
                    ) {
                        Icon(Icons.Rounded.Tune, contentDescription = "Personalizar HUD", tint = TextPrimary)
                    }
                }
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xB8080D14),
                    border = BorderStroke(
                        1.dp,
                        when {
                            hud.surfaceLabel == "ÓLEO!" -> WarningYellow
                            hud.isDrifting -> AmberFire
                            else -> SyndicateEmerald.copy(alpha = 0.55f)
                        }
                    ),
                ) {
                    Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)) {
                        Text(
                            text = "${hud.fps} FPS • ${if (hud.inVehicle) (if (hud.isDrifting) "DRIFT!" else hud.surfaceLabel) else hud.animStateLabel}",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (hud.surfaceLabel == "ÓLEO!" || hud.isDrifting) WarningYellow else SyndicateEmerald,
                        )
                        Text(
                            text = hud.objectiveText,
                            style = MaterialTheme.typography.bodySmall,
                            color = TextPrimary,
                            maxLines = 1,
                        )
                    }
                }
            }

            // Top Right: GTA III Clock, $, Armor, Health, Wanted Stars & Bodycam
            Column(
                modifier = Modifier.align(Alignment.TopEnd),
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0xB8080D14),
                    border = BorderStroke(1.dp, GlassBorder),
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        horizontalAlignment = Alignment.End,
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(hud.clockText, style = MaterialTheme.typography.titleMedium, color = WarningYellow)
                            Text("$%06d".format(hud.moneyScore), style = MaterialTheme.typography.titleMedium, color = SyndicateEmerald)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                Icon(Icons.Rounded.Security, contentDescription = "Colete", tint = PoliceBlue, modifier = Modifier.size(14.dp))
                                Text("${hud.armor}", style = MaterialTheme.typography.labelMedium, color = PoliceBlue)
                            }
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                Icon(Icons.Rounded.Favorite, contentDescription = "Saúde", tint = FireRed, modifier = Modifier.size(14.dp))
                                Text("${hud.health}", style = MaterialTheme.typography.labelMedium, color = AmberFire)
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(1.dp)) {
                            for (i in 1..5) {
                                Icon(
                                    imageVector = Icons.Rounded.Star,
                                    contentDescription = null,
                                    tint = if (i <= hud.wantedStars) WarningYellow else Color(0x55364152),
                                    modifier = Modifier.size(14.dp),
                                )
                            }
                        }
                    }
                }

                if (bodycamOpen) {
                    BodycamPipView(
                        unitLabel = callsign,
                        camPermissionGranted = sensorState.camGranted,
                        modifier = Modifier.width(136.dp).height(90.dp),
                    )
                } else {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = ScrimDark,
                        border = BorderStroke(1.dp, GlassBorder),
                        modifier = Modifier.clickable { onToggleBodycam() }.testTag("hud_bodycam_pill"),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(Icons.Rounded.Videocam, contentDescription = "Bodycam", tint = TextSecondary, modifier = Modifier.size(15.dp))
                            Text("BODYCAM", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                        }
                    }
                }
            }

            // Thumb-Zone Left / Right swap support!
            val joyAlign = if (hudPrefs.mirrorHands) Alignment.BottomEnd else Alignment.BottomStart
            val actAlign = if (hudPrefs.mirrorHands) Alignment.BottomStart else Alignment.BottomEnd
            val actHorizAlign = if (hudPrefs.mirrorHands) Alignment.Start else Alignment.End

            // Joystick + GTA Circular Radar Cluster (draggable in Customize Mode!)
            Column(
                modifier = Modifier
                    .align(joyAlign)
                    .offset { IntOffset(hudPrefs.joystickOffsetX.roundToInt(), hudPrefs.joystickOffsetY.roundToInt()) }
                    .alpha(hudPrefs.opacity)
                    .then(
                        if (customizeOpen) {
                            Modifier
                                .border(1.5.dp, PoliceBlue, RoundedCornerShape(12.dp))
                                .pointerInput(Unit) {
                                    detectDragGestures { change, drag ->
                                        change.consume()
                                        hudPrefs = hudPrefs.copy(
                                            joystickOffsetX = (hudPrefs.joystickOffsetX + drag.x).coerceIn(-120f, 220f),
                                            joystickOffsetY = (hudPrefs.joystickOffsetY + drag.y).coerceIn(-220f, 120f),
                                        )
                                    }
                                }
                        } else Modifier
                    ),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                horizontalAlignment = if (hudPrefs.mirrorHands) Alignment.End else Alignment.Start,
            ) {
                GtaRadarMinimap(
                    hud = hud,
                    modifier = Modifier.size((90f * hudPrefs.joystickScale).coerceIn(72f, 118f).dp),
                )
                if (hud.inVehicle) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        GameHoldButton(
                            label = "ESQ",
                            icon = Icons.AutoMirrored.Rounded.ArrowBack,
                            accent = PoliceBlue,
                            active = false,
                            width = 66.dp,
                            height = 66.dp,
                            onHeld = { held -> world.inputSteer = if (held) -1f else 0f },
                        )
                        GameHoldButton(
                            label = "DIR",
                            icon = Icons.AutoMirrored.Rounded.ArrowForward,
                            accent = PoliceBlue,
                            active = false,
                            width = 66.dp,
                            height = 66.dp,
                            onHeld = { held -> world.inputSteer = if (held) 1f else 0f },
                        )
                    }
                } else {
                    VirtualJoystick3D(
                        enabled = !customizeOpen,
                        onInput = { mx, my ->
                            world.inputMoveX = mx
                            world.inputMoveY = my
                        },
                        modifier = Modifier.size((114f * hudPrefs.joystickScale).coerceIn(88f, 148f).dp),
                    )
                }
            }

            // Contextual Action Buttons Cluster (draggable in Customize Mode!)
            Column(
                modifier = Modifier
                    .align(actAlign)
                    .offset { IntOffset(hudPrefs.actionOffsetX.roundToInt(), hudPrefs.actionOffsetY.roundToInt()) }
                    .alpha(hudPrefs.opacity)
                    .then(
                        if (customizeOpen) {
                            Modifier
                                .border(1.5.dp, SyndicateEmerald, RoundedCornerShape(12.dp))
                                .pointerInput(Unit) {
                                    detectDragGestures { change, drag ->
                                        change.consume()
                                        hudPrefs = hudPrefs.copy(
                                            actionOffsetX = (hudPrefs.actionOffsetX + drag.x).coerceIn(-220f, 220f),
                                            actionOffsetY = (hudPrefs.actionOffsetY + drag.y).coerceIn(-220f, 120f),
                                        )
                                    }
                                }
                        } else Modifier
                    ),
                horizontalAlignment = actHorizAlign,
                verticalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                // Digital speedometer + drift badge when driving
                if (hud.inVehicle) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = Color(0xCC080D14),
                        border = BorderStroke(1.dp, if (hud.isDrifting) AmberFire else PoliceBlue.copy(alpha = 0.65f)),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text("${hud.speedKmh}", style = MaterialTheme.typography.headlineSmall, color = TextPrimary)
                            Text("KM/H", style = MaterialTheme.typography.labelSmall, color = PoliceBlue)
                            if (hud.vehicleHealth < 85) {
                                Text("• ${hud.vehicleHealth}%", style = MaterialTheme.typography.labelSmall, color = if (hud.vehicleHealth < 45) FireRed else AmberFire)
                            }
                        }
                    }
                }

                // Contextual Prompt Row: AGIR + ENTRAR/SAIR
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (hud.nearMissionPrompt) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = SyndicateEmerald.copy(alpha = 0.94f),
                            modifier = Modifier
                                .height((48f * hudPrefs.buttonScale).coerceAtLeast(48f).dp)
                                .clickable { world.queueContextAction() }
                                .testTag("hud_mission_action_button"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Icon(Icons.Rounded.CheckCircle, contentDescription = "Executar ação", tint = Color(0xFF061009), modifier = Modifier.size(18.dp))
                                Text("AGIR", style = MaterialTheme.typography.labelLarge, color = Color(0xFF061009))
                            }
                        }
                    }

                    if (hud.inVehicle || hud.nearVehiclePrompt) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (hud.inVehicle) AmberFire.copy(alpha = 0.92f) else PoliceBlue.copy(alpha = 0.94f),
                            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.35f)),
                            modifier = Modifier
                                .height((50f * hudPrefs.buttonScale).coerceAtLeast(48f).dp)
                                .clickable { world.queueEnterExitVehicle() }
                                .testTag("hud_enter_exit_car_button"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Icon(
                                    imageVector = if (hud.inVehicle) Icons.AutoMirrored.Rounded.DirectionsRun else Icons.Rounded.DirectionsCar,
                                    contentDescription = if (hud.inVehicle) "Sair do veículo" else "Entrar no veículo",
                                    tint = Color(0xFF060B10),
                                    modifier = Modifier.size(20.dp),
                                )
                                Text(
                                    text = if (hud.inVehicle) "SAIR" else "ENTRAR",
                                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                    color = Color(0xFF060B10),
                                )
                            }
                        }
                    }
                }

                // Thumb-Zone Primary Action Row (strictly contextual!)
                val btnW = (60f * hudPrefs.buttonScale).coerceIn(48f, 80f).dp
                val btnH = (52f * hudPrefs.buttonScale).coerceIn(48f, 70f).dp
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    GameHoldButton(
                        label = "PTT",
                        icon = Icons.Rounded.Mic,
                        accent = SyndicateEmerald,
                        active = sensorState.micActive,
                        width = btnW,
                        height = btnH,
                        onHeld = onPttHeld,
                    )
                    if (hud.inVehicle) {
                        GameHoldButton(
                            label = "DRIFT",
                            icon = Icons.Rounded.SwapHoriz,
                            accent = WarningYellow,
                            active = hud.isDrifting,
                            width = btnW,
                            height = btnH,
                            onHeld = { world.inputBrakeDrift = it },
                        )
                    } else {
                        Surface(
                            modifier = Modifier
                                .size(width = btnW, height = btnH)
                                .clickable { world.queueJumpOrDodge() }
                                .testTag("hud_jump_button"),
                            shape = RoundedCornerShape(10.dp),
                            color = ScrimDark,
                            border = BorderStroke(1.dp, WaterCyan),
                        ) {
                            Column(
                                modifier = Modifier.fillMaxSize(),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center,
                            ) {
                                Icon(Icons.Rounded.ArrowUpward, contentDescription = "Pular ou esquivar", tint = WaterCyan, modifier = Modifier.size(18.dp))
                                Text("PULAR", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                            }
                        }
                    }
                    Surface(
                        modifier = Modifier
                            .size(width = btnW, height = btnH)
                            .clickable { world.toggleSiren() }
                            .testTag("hud_siren_button"),
                        shape = RoundedCornerShape(10.dp),
                        color = if (hud.sirenOn) FireRed.copy(alpha = 0.38f) else ScrimDark,
                        border = BorderStroke(1.dp, if (hud.sirenOn) FireRed else GlassBorderBright),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxSize(),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center,
                        ) {
                            Icon(Icons.Rounded.NotificationsActive, contentDescription = "Sirene", tint = if (hud.sirenOn) FireRed else TextPrimary, modifier = Modifier.size(18.dp))
                            Text("SIRENE", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                        }
                    }
                    if (hud.showWaterJetButton || hud.showBarricadeButton) {
                        GameHoldButton(
                            label = if (hud.showBarricadeButton) "BARRIC" else "JATO",
                            icon = if (hud.showBarricadeButton) Icons.Rounded.Security else Icons.Rounded.LocalFireDepartment,
                            accent = WaterCyan,
                            active = false,
                            width = btnW,
                            height = btnH,
                            onHeld = { held ->
                                world.inputActionHeld = held
                                if (held && hud.showBarricadeButton) {
                                    world.performContextAction()
                                }
                            },
                        )
                    }
                    GameHoldButton(
                        label = if (hud.inVehicle) "NITRO" else "CORRER",
                        icon = if (hud.inVehicle) Icons.Rounded.Speed else Icons.AutoMirrored.Rounded.DirectionsRun,
                        accent = AmberFire,
                        active = hud.nitroActive,
                        width = btnW,
                        height = btnH,
                        onHeld = { world.inputSprintOrNitro = it },
                    )
                }

                // Dedicated Gas & Brake Pedals when driving!
                if (hud.inVehicle) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        GameHoldButton(
                            label = "FREIO / RÉ",
                            icon = Icons.Rounded.ArrowDownward,
                            accent = FireRed,
                            active = false,
                            width = 88.dp,
                            height = 68.dp,
                            onHeld = { held -> world.inputBrake = if (held) 1f else 0f },
                        )
                        GameHoldButton(
                            label = "ACELERAR",
                            icon = Icons.Rounded.ArrowUpward,
                            accent = SyndicateEmerald,
                            active = false,
                            width = 96.dp,
                            height = 68.dp,
                            onHeld = { held -> world.inputThrottle = if (held) 1f else 0f },
                        )
                    }
                }
            }

            // Customizable HUD Panel Overlay (Safe Area Aware & Persistent in DataStore!)
            if (customizeOpen) {
                Surface(
                    modifier = Modifier
                        .align(Alignment.Center)
                        .widthIn(max = 360.dp)
                        .padding(horizontal = 12.dp),
                    shape = RoundedCornerShape(14.dp),
                    color = Color(0xEE0D151F),
                    border = BorderStroke(1.5.dp, PoliceBlue),
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("PERSONALIZAR HUD", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                            IconButton(onClick = { customizeOpen = false }) {
                                Icon(Icons.Rounded.Close, contentDescription = "Fechar", tint = TextPrimary)
                            }
                        }
                        Text("Arraste as caixas azuis/verdes para mover os controles.", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                        Text("Tamanho Botões: ${(hudPrefs.buttonScale * 100).roundToInt()}%", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                        Slider(
                            value = hudPrefs.buttonScale,
                            onValueChange = { hudPrefs = hudPrefs.copy(buttonScale = it) },
                            valueRange = 0.8f..1.3f,
                        )
                        Text("Tamanho Joystick: ${(hudPrefs.joystickScale * 100).roundToInt()}%", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                        Slider(
                            value = hudPrefs.joystickScale,
                            onValueChange = { hudPrefs = hudPrefs.copy(joystickScale = it) },
                            valueRange = 0.8f..1.3f,
                        )
                        Text("Opacidade: ${(hudPrefs.opacity * 100).roundToInt()}%", style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                        Slider(
                            value = hudPrefs.opacity,
                            onValueChange = { hudPrefs = hudPrefs.copy(opacity = it) },
                            valueRange = 0.5f..1.0f,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Inverter Mãos (Canhoto)", style = MaterialTheme.typography.labelMedium, color = TextPrimary)
                            Switch(checked = hudPrefs.mirrorHands, onCheckedChange = { hudPrefs = hudPrefs.copy(mirrorHands = it) })
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Vibração (Haptics)", style = MaterialTheme.typography.labelMedium, color = TextPrimary)
                            Switch(checked = hudPrefs.hapticsEnabled, onCheckedChange = {
                                hudPrefs = hudPrefs.copy(hapticsEnabled = it)
                                feel.hapticsEnabled = it
                            })
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Efeitos Sonoros (SFX)", style = MaterialTheme.typography.labelMedium, color = TextPrimary)
                            Switch(checked = hudPrefs.sfxEnabled, onCheckedChange = {
                                hudPrefs = hudPrefs.copy(sfxEnabled = it)
                                feel.sfxEnabled = it
                            })
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = ScrimDark,
                                border = BorderStroke(1.dp, GlassBorderBright),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .clickable {
                                        hudPrefs = HudLayoutPrefs()
                                    },
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Text("RESTAURAR", style = MaterialTheme.typography.labelMedium, color = TextPrimary)
                                }
                            }
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = SyndicateEmerald,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .clickable {
                                        scope.launch { hudStore.save(hudPrefs) }
                                        customizeOpen = false
                                    },
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Text("SALVAR", style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold), color = Color(0xFF061009))
                                }
                            }
                        }
                    }
                }
            }

            if (hud.completed) {
                Box(
                    modifier = Modifier.fillMaxSize().background(Color(0xAA05090E)),
                    contentAlignment = Alignment.Center,
                ) {
                    Surface(
                        color = Color(0xEE111A24),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.5.dp, SyndicateEmerald),
                    ) {
                        Column(
                            modifier = Modifier.padding(22.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text("MISSÃO CONCLUÍDA!", style = MaterialTheme.typography.headlineSmall, color = SyndicateEmerald)
                            Text("Pontuação: $${hud.moneyScore} • Provas: ${hud.evidencesDone}/${hud.evidencesTotal}", style = MaterialTheme.typography.bodyMedium, color = TextPrimary)
                            TacticalPrimaryButton(
                                text = "VOLTAR AO LOBBY",
                                accent = PoliceBlue,
                                onClick = {
                                    val (sc, ev, dur) = world.getMissionSummary()
                                    onExit(true, sc, ev, dur)
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RainOverlay(modifier: Modifier = Modifier) {
    var rainTick by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(33L)
            rainTick = (rainTick + 0.045f) % 1f
        }
    }
    Canvas(modifier = modifier) {
        for (i in 0 until 40) {
            val sx = ((i * 89f + rainTick * 320f) % (size.width + 60f)) - 30f
            val sy = ((i * 131f + rainTick * 780f) % (size.height + 60f)) - 30f
            drawLine(
                color = Color(0x28C4E0FF),
                start = Offset(sx, sy),
                end = Offset(sx - 8f, sy + 28f),
                strokeWidth = 1.4f,
            )
        }
    }
}

@Composable
private fun SpeedLinesOverlay(modifier: Modifier = Modifier) {
    var phase by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(33L)
            phase = (phase + 0.14f) % 1f
        }
    }
    Canvas(modifier = modifier) {
        val cx = size.width * 0.5f
        val cy = size.height * 0.5f
        for (i in 0 until 14) {
            val ang = (i * (Math.PI * 2.0) / 14.0 + phase * 0.25).toFloat()
            val rIn = size.minDimension * (0.42f + (i % 3) * 0.06f)
            val rOut = size.maxDimension * 0.72f
            drawLine(
                color = Color(0x3366E0FF),
                start = Offset(cx + cos(ang) * rIn, cy + sin(ang) * rIn),
                end = Offset(cx + cos(ang) * rOut, cy + sin(ang) * rOut),
                strokeWidth = 2.2f,
            )
        }
    }
}

@Composable
private fun GameHoldButton(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    accent: Color,
    active: Boolean,
    width: androidx.compose.ui.unit.Dp = 60.dp,
    height: androidx.compose.ui.unit.Dp = 52.dp,
    onHeld: (Boolean) -> Unit,
) {
    var pressed by remember { mutableStateOf(false) }
    val lit = active || pressed
    Surface(
        modifier = Modifier
            .size(width = width, height = height)
            .pointerInput(Unit) {
                detectTapGestures(
                    onPress = {
                        pressed = true
                        onHeld(true)
                        tryAwaitRelease()
                        pressed = false
                        onHeld(false)
                    }
                )
            },
        shape = RoundedCornerShape(10.dp),
        color = if (lit) accent.copy(alpha = 0.42f) else ScrimDark,
        border = BorderStroke(1.dp, if (lit) accent else GlassBorderBright),
    ) {
        Column(
            modifier = Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Icon(icon, contentDescription = label, tint = if (lit) accent else TextPrimary, modifier = Modifier.size(18.dp))
            Text(label, style = MaterialTheme.typography.labelSmall, color = TextPrimary, maxLines = 1)
        }
    }
}

@Composable
private fun VirtualJoystick3D(
    enabled: Boolean,
    onInput: (Float, Float) -> Unit,
    modifier: Modifier = Modifier,
) {
    var knob by remember { mutableStateOf(Offset.Zero) }
    val maxR = 115f

    Box(
        modifier = modifier
            .clip(CircleShape)
            .background(Color(0x88080D14))
            .border(1.5.dp, Color.White.copy(alpha = 0.35f), CircleShape)
            .pointerInput(enabled) {
                if (enabled) {
                    detectDragGestures(
                        onDragEnd = {
                            knob = Offset.Zero
                            onInput(0f, 0f)
                        },
                        onDragCancel = {
                            knob = Offset.Zero
                            onInput(0f, 0f)
                        },
                        onDrag = { change, dragAmount ->
                            change.consume()
                            val raw = knob + dragAmount
                            val dist = hypot(raw.x, raw.y)
                            knob = if (dist > maxR) raw * (maxR / dist) else raw
                            onInput((knob.x / maxR).coerceIn(-1f, 1f), (-knob.y / maxR).coerceIn(-1f, 1f))
                        },
                    )
                }
            },
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val c = Offset(size.width / 2f, size.height / 2f)
            drawCircle(Color(0x44FFFFFF), radius = size.minDimension * 0.35f, center = c, style = Stroke(1.5f))
            val sc = (size.minDimension * 0.34f) / maxR
            val kp = Offset(c.x + knob.x * sc, c.y + knob.y * sc)
            drawCircle(PoliceBlue.copy(alpha = 0.35f), radius = 30f, center = kp)
            drawCircle(Color.White.copy(alpha = 0.85f), radius = 16f, center = kp)
        }
    }
}

@Composable
private fun GtaRadarMinimap(
    hud: HudSnapshot3D,
    modifier: Modifier = Modifier,
) {
    Canvas(
        modifier = modifier
            .clip(CircleShape)
            .background(Color(0xDD181F26))
            .border(2.5.dp, Color(0xCC242E38), CircleShape),
    ) {
        val c = Offset(size.width / 2f, size.height / 2f)
        val scale = size.width / 120f

        val yaw = hud.playerYawRad
        val cosY = cos(yaw)
        val sinY = sin(yaw)
        fun toRadar(wx: Float, wz: Float): Offset {
            val dx = wx - hud.playerX
            val dz = wz - hud.playerZ
            val rightComp = -dx * cosY + dz * sinY
            val fwdComp = dx * sinY + dz * cosY
            return Offset(c.x + rightComp * scale, c.y - fwdComp * scale)
        }

        for (road in floatArrayOf(-48f, 0f, 48f)) {
            drawLine(Color(0xFF444E59), toRadar(road, -90f), toRadar(road, 90f), strokeWidth = 10f)
            drawLine(Color(0xFF444E59), toRadar(-90f, road), toRadar(90f, road), strokeWidth = 10f)
        }

        hud.firePositions.forEach { (fx, fz) ->
            drawCircle(FireRed, radius = 4.5f, center = toRadar(fx, fz))
        }

        hud.vehiclePositions.forEach { (vx, vz, kind) ->
            val col = when (kind) {
                0 -> PoliceBlue
                1 -> FireRed
                else -> Color(0xFFBAC6D4)
            }
            drawCircle(col, radius = 2.8f, center = toRadar(vx, vz))
        }

        if (hud.activeTargetX != null && hud.activeTargetZ != null) {
            val tp = toRadar(hud.activeTargetX, hud.activeTargetZ)
            val dx = tp.x - c.x
            val dy = tp.y - c.y
            val dist = hypot(dx, dy)
            val maxR = size.width * 0.42f
            val clamped = if (dist > maxR) Offset(c.x + dx / dist * maxR, c.y + dy / dist * maxR) else tp
            drawCircle(SyndicateEmerald, radius = 5.5f, center = clamped)
        }

        val np = Offset(c.x + sinY * (size.width * 0.44f), c.y - cosY * (size.height * 0.44f))
        drawCircle(Color(0xFF0A0E12), radius = 7f, center = np)
        drawCircle(WarningYellow, radius = 3f, center = np)

        val arrow = Path().apply {
            moveTo(c.x, c.y - 7f)
            lineTo(c.x + 5f, c.y + 6f)
            lineTo(c.x, c.y + 2f)
            lineTo(c.x - 5f, c.y + 6f)
            close()
        }
        drawPath(arrow, Color.White)
    }
}
