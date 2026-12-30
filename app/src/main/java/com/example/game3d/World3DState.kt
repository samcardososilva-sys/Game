package com.example.game3d

import com.example.model.DayCycle
import com.example.model.OperatorClass
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.random.Random

enum class BuildingStyle { OFFICE, SHOP, INDUSTRIAL, NEON }

enum class FeelEvent { IMPACT, DRIFT, SIREN, ACTION, BUTTON }

data class CityBuilding3D(
    val x: Float,
    val z: Float,
    val w: Float,
    val h: Float,
    val d: Float,
    val style: BuildingStyle,
    val signColorR: Float = 0f,
    val signColorG: Float = 0f,
    val signColorB: Float = 0f,
    val hasNeonSign: Boolean = false,
)

data class CityProp3D(
    val x: Float,
    val z: Float,
    val kind: Int, // 0 streetlight, 1 hydrant, 2 palm tree, 3 traffic light, 4 barricade
    val yawDeg: Float = 0f,
    var active: Boolean = true,
)

data class Vehicle3D(
    val id: Int,
    var x: Float,
    var z: Float,
    var yawRad: Float,
    var speed: Float = 0f,
    var velX: Float = 0f,
    var velZ: Float = 0f,
    var chassisYOffset: Float = 0f,
    var suspVelY: Float = 0f,
    var pitchDeg: Float = 0f,
    var rollDeg: Float = 0f,
    var wheelSuspFL: Float = 0f,
    var wheelSuspFR: Float = 0f,
    var wheelSuspRL: Float = 0f,
    var wheelSuspRR: Float = 0f,
    var wheelSpinDeg: Float = 0f,
    var steerVisualDeg: Float = 0f,
    var health: Float = 100f, // Diegetic UI: smoke emits from hood when < 65%
    val kind: Int, // 0 police SUV, 1 fire truck, 2 runner coupe, 3 civil sedan, 4 van
    val bodyR: Float,
    val bodyG: Float,
    val bodyB: Float,
    var sirenOn: Boolean = false,
    var isTrafficAi: Boolean = false,
    var laneAxisX: Boolean = false,
    var laneDir: Float = 1f,
    var laneCoord: Float = 0f,
)

data class Pedestrian3D(
    val id: Int,
    var x: Float,
    var z: Float,
    var yawRad: Float,
    var speed: Float,
    val rig: CharacterRigState = CharacterRigState(),
    val jacketR: Float,
    val jacketG: Float,
    val jacketB: Float,
    val pantsR: Float,
    val pantsG: Float,
    val pantsB: Float,
    val patrolAxisX: Boolean,
    val patrolMin: Float,
    val patrolMax: Float,
    var patrolDir: Float = 1f,
    val isSuspect: Boolean = false,
    var captured: Boolean = false,
)

data class Fire3D(
    val id: Int,
    val x: Float,
    val z: Float,
    var intensity: Float, // 0..1
)

data class MissionTarget3D(
    val id: String,
    val title: String,
    val x: Float,
    val z: Float,
    val kind: Int, // 0 evidence, 1 fire, 2 suspect
    var completed: Boolean = false,
)

data class Particle3D(
    var active: Boolean = false,
    var x: Float = 0f,
    var y: Float = 0f,
    var z: Float = 0f,
    var vx: Float = 0f,
    var vy: Float = 0f,
    var vz: Float = 0f,
    var life: Float = 0f,
    var maxLife: Float = 1f,
    var scale: Float = 0.4f,
    var r: Float = 1f,
    var g: Float = 1f,
    var b: Float = 1f,
)

data class HudSnapshot3D(
    val inVehicle: Boolean,
    val nearVehiclePrompt: Boolean,
    val nearVehicleLabel: String,
    val nearMissionPrompt: Boolean,
    val nearMissionLabel: String,
    val showWaterJetButton: Boolean,
    val showBarricadeButton: Boolean,
    val isDrifting: Boolean,
    val vehicleHealth: Int,
    val speedKmh: Int,
    val health: Int,
    val armor: Int,
    val resourcePercent: Int,
    val moneyScore: Int,
    val wantedStars: Int,
    val clockText: String,
    val objectiveText: String,
    val animStateLabel: String,
    val surfaceLabel: String,
    val activeFires: Int,
    val evidencesDone: Int,
    val evidencesTotal: Int,
    val sirenOn: Boolean,
    val playerX: Float,
    val playerZ: Float,
    val playerYawRad: Float,
    val activeTargetX: Float?,
    val activeTargetZ: Float?,
    val firePositions: List<Pair<Float, Float>>,
    val vehiclePositions: List<Triple<Float, Float, Int>>,
    val fps: Int,
    val completed: Boolean,
    val nitroActive: Boolean,
)

/**
 * Mobile AA Open-World 3D City Simulation for Porto Velho do Sul:
 * - Character Animation State Machine, Blend Trees, Root Motion, Foot/Hand IK, Ragdoll, Coyote Time & Input Buffers
 * - Simcade 4-Wheel Raycast Suspension, Weight Transfer, Downforce, Anti-Roll Bar & Dry/Wet/Oil Grip Curves
 * - Dynamic Decal Pool (tire skids, fire soot, wet puddles, oil slicks)
 * - Game Feel & Juice: Screen Shake, Hitstop, Dynamic FOV, Sparks, Hood Smoke & Audio/Haptic Events
 */
class World3DState {
    companion object {
        const val ROAD_WIDTH = 14f
        const val WORLD_LIMIT = 84f
        const val SIDEWALK_OFFSET = 9.0f
    }

    var dayCycle: DayCycle = DayCycle.NOITE_CHUVA
    var operatorClass: OperatorClass = OperatorClass.POLICIAL
    var elapsedTime: Float = 0f
    var sirenTimer: Float = 0f
    var heliAngle: Float = 0f
    var heliX: Float = 18f
    var heliY: Float = 26f
    var heliZ: Float = 22f

    // Player character on-foot transform + dynamic rig
    var playerX: Float = -1.6f
    var playerZ: Float = -3.8f
    var playerYawRad: Float = 0f
    var playerSpeed: Float = 0f
    val heroRig = CharacterRigState()

    var playerHealth: Float = 98f
    var playerArmor: Float = 84f
    var playerResource: Float = 100f
    var inVehicle: Boolean = false
    var drivenVehicleId: Int = -1
    var moneyScore: Int = 2750
    var wantedStars: Int = 2
    var actNumber: Int = 1
    var completed: Boolean = false

    // Game Feel & Juice states
    var shakeTrauma: Float = 0f
    var hitstopTimer: Float = 0f
    var currentFov: Float = 60f
    var isDriftingNow: Boolean = false
    var currentSurface: SurfaceType = SurfaceType.WET_ASPHALT
    var feelEventCallback: ((FeelEvent) -> Unit)? = null

    // Camera orbit offset & inputs
    @Volatile var camYawOffset: Float = 0f
    @Volatile var camPitchOffset: Float = 0.14f
    @Volatile var inputMoveX: Float = 0f
    @Volatile var inputMoveY: Float = 0f
    @Volatile var inputThrottle: Float = 0f
    @Volatile var inputBrake: Float = 0f
    @Volatile var inputSteer: Float = 0f
    @Volatile var inputSprintOrNitro: Boolean = false
    @Volatile var inputBrakeDrift: Boolean = false
    @Volatile var inputActionHeld: Boolean = false

    var currentFps: Int = 60
    private var lastCameraX = -1.6f
    private var lastCameraY = 2.8f
    private var lastCameraZ = -8.5f

    val roadCoords = floatArrayOf(-48f, 0f, 48f)
    val buildings = mutableListOf<CityBuilding3D>()
    val props = mutableListOf<CityProp3D>()
    val vehicles = mutableListOf<Vehicle3D>()
    val pedestrians = mutableListOf<Pedestrian3D>()
    val fires = mutableListOf<Fire3D>()
    val missions = mutableListOf<MissionTarget3D>()
    val particles = List(128) { Particle3D() }
    val decals = List(128) { Decal3D() }
    private var particleCursor = 0
    private var decalCursor = 0
    private var lastSmokeSpawn = 0f
    private var lastSkidSpawn = 0f

    var hudCallback: ((HudSnapshot3D) -> Unit)? = null
    private var hudEmitAccum = 0f

    fun setupWorld(act: Int, opClass: OperatorClass, cycle: DayCycle) {
        actNumber = act
        operatorClass = opClass
        dayCycle = cycle
        elapsedTime = 0f
        completed = false
        hitstopTimer = 0f
        shakeTrauma = 0f
        playerHealth = 98f
        playerArmor = 84f
        playerResource = 100f
        moneyScore = 1250 + act * 1500
        wantedStars = act.coerceIn(1, 3)

        playerX = -1.6f
        playerZ = -3.8f
        playerYawRad = 0f
        playerSpeed = 0f
        inVehicle = false
        drivenVehicleId = -1
        inputThrottle = 0f
        inputBrake = 0f
        inputSteer = 0f
        camYawOffset = 0f
        camPitchOffset = 0.14f
        heroRig.apply {
            y = sampleGroundHeight(playerX, playerZ)
            vy = 0f
            grounded = true
            ragdollActive = false
            animState = CharAnimState.IDLE
            enterCarTimer = 0f
            jumpBufferTimer = 0f
            dodgeBufferTimer = 0f
            actionBufferTimer = 0f
            enterCarBufferTimer = 0f
        }

        buildCityBlocks()
        buildVehicles(opClass)
        buildPedestrians()
        buildFiresAndMissions(act)
        buildInitialDecals()
        particles.forEach { it.active = false }
        snapCameraBehindPlayer()
    }

    /**
     * Real terrain heightfield queried by Foot IK and 4-Wheel Raycast Suspension:
     * - Smooth avenue ramp/speed-bump section around z = 14..32 (showcases suspension & Foot IK!)
     * - Raised city sidewalk curbs (0.14m high) outside road corridors
     */
    fun sampleGroundHeight(x: Float, z: Float): Float {
        // Tactical dock bridge hump along central avenue (x in -6.8..6.8, z in 15..31)
        if (abs(x) < 6.8f && z in 15f..31f) {
            val t = (z - 15f) / 16f
            return sin(t * PI.toFloat()) * 0.65f
        }
        val onRoadX = roadCoords.any { abs(x - it) < 7.0f }
        val onRoadZ = roadCoords.any { abs(z - it) < 7.0f }
        return if (onRoadX || onRoadZ) 0.0f else 0.14f
    }

    fun sampleSurface(x: Float, z: Float): SurfaceType {
        // Check oil slick decals for real low-grip spinouts!
        if (decals.any { it.active && it.kind == DecalKind.OIL_SLICK && hypot(it.x - x, it.z - z) < it.sx * 0.55f }) {
            return SurfaceType.OIL_SLICK
        }
        val onRoadX = roadCoords.any { abs(x - it) < 7.0f }
        val onRoadZ = roadCoords.any { abs(z - it) < 7.0f }
        if (!onRoadX && !onRoadZ) return SurfaceType.SIDEWALK_CURB
        return if (dayCycle == DayCycle.NOITE_CHUVA) SurfaceType.WET_ASPHALT else SurfaceType.DRY_ASPHALT
    }

    // Input Buffer triggers for crisp mobile touch responsiveness!
    fun queueJumpOrDodge() {
        if (inVehicle) return
        if (inputSprintOrNitro) {
            heroRig.dodgeBufferTimer = CharacterAnimator.INPUT_BUFFER_WINDOW
        } else {
            heroRig.jumpBufferTimer = CharacterAnimator.INPUT_BUFFER_WINDOW
        }
        feelEventCallback?.invoke(FeelEvent.BUTTON)
    }

    fun queueEnterExitVehicle() {
        if (inVehicle) {
            exitCurrentVehicle()
        } else {
            heroRig.enterCarBufferTimer = CharacterAnimator.INPUT_BUFFER_WINDOW
            feelEventCallback?.invoke(FeelEvent.BUTTON)
        }
    }

    fun queueContextAction() {
        heroRig.actionBufferTimer = CharacterAnimator.INPUT_BUFFER_WINDOW
        feelEventCallback?.invoke(FeelEvent.BUTTON)
    }

    private fun snapCameraBehindPlayer() {
        val dist = if (inVehicle) 10.0f else 4.6f
        val height = if (inVehicle) 4.1f else 2.4f
        val camYaw = playerYawRad + camYawOffset
        lastCameraX = playerX - sin(camYaw) * dist
        lastCameraZ = playerZ - cos(camYaw) * dist
        lastCameraY = (height + camPitchOffset * 3.8f).coerceIn(2.0f, 10.0f)
    }

    private fun buildCityBlocks() {
        buildings.clear()
        props.clear()
        val rng = Random(42 + actNumber * 17)
        val blockCenters = floatArrayOf(-24f, 24f)
        val styles = arrayOf(BuildingStyle.SHOP, BuildingStyle.OFFICE, BuildingStyle.NEON, BuildingStyle.INDUSTRIAL)
        val signColors = arrayOf(
            floatArrayOf(0.18f, 0.85f, 1.0f),
            floatArrayOf(1.0f, 0.25f, 0.55f),
            floatArrayOf(1.0f, 0.78f, 0.22f),
            floatArrayOf(0.28f, 0.95f, 0.52f),
        )

        for (bx in blockCenters) {
            for (bz in blockCenters) {
                val offsets = arrayOf(
                    floatArrayOf(-7.5f, -7.5f),
                    floatArrayOf(7.5f, -7.5f),
                    floatArrayOf(-7.5f, 7.5f),
                    floatArrayOf(7.5f, 7.5f),
                )
                offsets.forEachIndexed { i, off ->
                    val w = 11.5f + rng.nextFloat() * 1.8f
                    val d = 11.5f + rng.nextFloat() * 1.8f
                    val h = when {
                        i == 0 && bx > 0 -> 22f + rng.nextFloat() * 18f
                        i == 2 -> 14f + rng.nextFloat() * 16f
                        else -> 11f + rng.nextFloat() * 14f
                    }
                    val style = if (abs(bz) < 30f && i % 2 == 0) BuildingStyle.SHOP else styles[(i + rng.nextInt(4)) % styles.size]
                    val sc = signColors[(i + rng.nextInt(4)) % signColors.size]
                    buildings.add(
                        CityBuilding3D(
                            x = bx + off[0],
                            z = bz + off[1],
                            w = w,
                            h = h,
                            d = d,
                            style = style,
                            signColorR = sc[0],
                            signColorG = sc[1],
                            signColorB = sc[2],
                            hasNeonSign = style == BuildingStyle.SHOP || style == BuildingStyle.NEON,
                        )
                    )
                }
            }
        }

        for (i in -3..3) {
            val pos = i * 28f
            val h1 = 22f + (abs(i) % 3) * 10f
            val h2 = 18f + ((abs(i) + 1) % 3) * 12f
            buildings.add(CityBuilding3D(pos, 86f, 20f, h1, 14f, BuildingStyle.OFFICE, hasNeonSign = i % 2 == 0, signColorR = 0.2f, signColorG = 0.78f, signColorB = 1f))
            buildings.add(CityBuilding3D(pos, -86f, 20f, h2, 14f, BuildingStyle.NEON, hasNeonSign = true, signColorR = 1f, signColorG = 0.35f, signColorB = 0.55f))
            buildings.add(CityBuilding3D(86f, pos, 14f, h2, 20f, BuildingStyle.INDUSTRIAL))
            buildings.add(CityBuilding3D(-86f, pos, 14f, h1, 20f, BuildingStyle.OFFICE))
        }

        for (road in roadCoords) {
            for (z in -60..60 step 24) {
                props.add(CityProp3D(road - 8.2f, z.toFloat(), kind = 0, yawDeg = 90f))
                props.add(CityProp3D(road + 8.2f, z.toFloat(), kind = 0, yawDeg = -90f))
                if (z % 48 == 0) {
                    props.add(CityProp3D(road + 7.8f, z + 7.8f, kind = 3, yawDeg = 0f))
                    props.add(CityProp3D(road - 7.8f, z + 9.2f, kind = 1))
                } else {
                    props.add(CityProp3D(road - 9.2f, z + 8f, kind = 2))
                }
            }
        }
    }

    private fun buildInitialDecals() {
        decals.forEach { it.active = false }
        decalCursor = 0
        // Oil slick hazards along the avenue (visibly affect lateral tire grip!)
        spawnDecal(0f, 11.5f, 0f, 4.4f, 5.2f, DecalKind.OIL_SLICK, 0.72f)
        spawnDecal(-2.4f, 40f, 22f, 4.0f, 4.8f, DecalKind.OIL_SLICK, 0.70f)
        // Fire soot scorch marks around fires
        spawnDecal(-11f, 32f, 0f, 8.2f, 8.2f, DecalKind.SOOT, 0.65f)
        spawnDecal(11.5f, 44f, 0f, 7.6f, 7.6f, DecalKind.SOOT, 0.62f)
        // Rain puddles on wet asphalt
        if (dayCycle == DayCycle.NOITE_CHUVA) {
            spawnDecal(2.5f, 6.2f, 10f, 4.6f, 3.6f, DecalKind.PUDDLE, 0.34f)
            spawnDecal(-3.6f, 25f, -15f, 5.2f, 4.0f, DecalKind.PUDDLE, 0.32f)
            spawnDecal(3.2f, -12f, 28f, 4.2f, 3.8f, DecalKind.PUDDLE, 0.30f)
        }
    }

    private fun buildVehicles(opClass: OperatorClass) {
        vehicles.clear()
        val playerKind = when (opClass) {
            OperatorClass.POLICIAL -> 0
            OperatorClass.BOMBEIRO -> 1
            OperatorClass.CORREDOR -> 2
        }
        vehicles.add(
            Vehicle3D(
                id = 0, x = 2.0f, z = 1.8f, yawRad = -0.14f, kind = playerKind,
                bodyR = when (playerKind) { 0 -> 0.08f; 1 -> 0.88f; else -> 0.16f },
                bodyG = when (playerKind) { 0 -> 0.10f; 1 -> 0.12f; else -> 0.18f },
                bodyB = when (playerKind) { 0 -> 0.13f; 1 -> 0.10f; else -> 0.22f },
                sirenOn = playerKind != 2,
                isTrafficAi = false,
            )
        )
        vehicles.add(
            Vehicle3D(
                id = 1, x = -3.8f, z = 19.5f, yawRad = 0.65f, kind = 0,
                bodyR = 0.08f, bodyG = 0.10f, bodyB = 0.13f, sirenOn = true, isTrafficAi = false,
            )
        )
        vehicles.add(
            Vehicle3D(
                id = 2, x = 4.0f, z = 28.0f, yawRad = -0.35f, kind = 1,
                bodyR = 0.86f, bodyG = 0.12f, bodyB = 0.10f, sirenOn = true, isTrafficAi = false,
            )
        )
        vehicles.add(
            Vehicle3D(
                id = 3, x = -4.2f, z = -18.0f, yawRad = 0.1f, kind = 2,
                bodyR = 0.15f, bodyG = 0.18f, bodyB = 0.22f, sirenOn = false, isTrafficAi = false,
            )
        )

        val civilColors = arrayOf(
            floatArrayOf(0.86f, 0.78f, 0.24f),
            floatArrayOf(0.32f, 0.48f, 0.76f),
            floatArrayOf(0.86f, 0.88f, 0.90f),
            floatArrayOf(0.66f, 0.24f, 0.22f),
            floatArrayOf(0.24f, 0.62f, 0.46f),
            floatArrayOf(0.42f, 0.28f, 0.22f),
        )
        for (i in 0 until 8) {
            val col = civilColors[i % civilColors.size]
            val axisX = i % 2 == 0
            val dir = if ((i / 2) % 2 == 0) 1f else -1f
            val lane = if (dir > 0f) 3.4f else -3.4f
            val road = if (i < 4) 0f else (if (i % 2 == 0) 48f else -48f)
            val startPos = -56f + i * 18f
            vehicles.add(
                Vehicle3D(
                    id = 10 + i,
                    x = if (axisX) startPos else road + lane,
                    z = if (axisX) road + lane else startPos,
                    yawRad = if (axisX) (if (dir > 0) (PI / 2).toFloat() else (-PI / 2).toFloat()) else (if (dir > 0) 0f else PI.toFloat()),
                    speed = 7.5f + (i % 3) * 1.8f,
                    kind = if (i % 3 == 1) 4 else 3,
                    bodyR = col[0], bodyG = col[1], bodyB = col[2],
                    isTrafficAi = true,
                    laneAxisX = axisX,
                    laneDir = dir,
                    laneCoord = road + lane,
                )
            )
        }
    }

    private fun buildPedestrians() {
        pedestrians.clear()
        val rng = Random(77)
        val jackets = arrayOf(
            floatArrayOf(0.16f, 0.18f, 0.22f),
            floatArrayOf(0.16f, 0.38f, 0.68f),
            floatArrayOf(0.82f, 0.22f, 0.18f),
            floatArrayOf(0.68f, 0.60f, 0.38f),
            floatArrayOf(0.24f, 0.62f, 0.46f),
        )
        for (i in 0 until 12) {
            val j = jackets[i % jackets.size]
            val isSuspect = i == 0
            val roadX = if (i < 6) 0f else if (i < 9) 48f else -48f
            val side = if (i % 2 == 0) SIDEWALK_OFFSET else -SIDEWALK_OFFSET
            val startZ = if (isSuspect) 14f else -42f + (i * 11f)
            pedestrians.add(
                Pedestrian3D(
                    id = i,
                    x = roadX + side,
                    z = startZ,
                    yawRad = if (rng.nextBoolean()) 0f else PI.toFloat(),
                    speed = if (isSuspect) 2.2f else 1.8f + rng.nextFloat() * 0.9f,
                    rig = CharacterRigState(y = sampleGroundHeight(roadX + side, startZ)),
                    jacketR = if (isSuspect) 0.12f else j[0],
                    jacketG = if (isSuspect) 0.84f else j[1],
                    jacketB = if (isSuspect) 0.42f else j[2],
                    pantsR = 0.24f, pantsG = 0.28f, pantsB = 0.24f,
                    patrolAxisX = false,
                    patrolMin = -54f,
                    patrolMax = 54f,
                    isSuspect = isSuspect,
                )
            )
        }
    }

    private fun buildFiresAndMissions(act: Int) {
        fires.clear()
        fires.add(Fire3D(1, -11.0f, 32.0f, 1.0f))
        fires.add(Fire3D(2, 11.5f, 44.0f, 0.85f))
        if (act >= 2) fires.add(Fire3D(3, 38.0f, 10.0f, 0.9f))
        if (act >= 3) fires.add(Fire3D(4, -36.0f, -10.0f, 0.95f))

        missions.clear()
        missions.add(MissionTarget3D("ev_1", "PROVA CRV-10${act} — Terminal", 8.8f, 14.0f, kind = 0))
        missions.add(MissionTarget3D("fire_1", "INCÊNDIO QUÍMICO — Quadra Sul", -10.0f, 32.0f, kind = 1))
        missions.add(MissionTarget3D("sus_1", "INTERCEPTAR CORVO-07", 9.0f, 22.0f, kind = 2))
    }

    private fun exitCurrentVehicle() {
        val v = vehicles.firstOrNull { it.id == drivenVehicleId }
        if (v != null) {
            val leftX = (v.x + cos(v.yawRad) * 2.5f).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
            val leftZ = (v.z - sin(v.yawRad) * 2.5f).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
            if (!collidesBuilding(leftX, leftZ, 0.9f)) {
                playerX = leftX
                playerZ = leftZ
            } else {
                playerX = (v.x - cos(v.yawRad) * 2.5f).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
                playerZ = (v.z + sin(v.yawRad) * 2.5f).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
            }
            playerYawRad = v.yawRad
            v.velX *= 0.25f
            v.velZ *= 0.25f
            v.speed *= 0.25f
        }
        inVehicle = false
        drivenVehicleId = -1
        inputThrottle = 0f
        inputBrake = 0f
        inputSteer = 0f
        isDriftingNow = false
        camYawOffset = 0f
        heroRig.y = sampleGroundHeight(playerX, playerZ)
        heroRig.grounded = true
        feelEventCallback?.invoke(FeelEvent.BUTTON)
    }

    fun toggleSiren() {
        val v = if (inVehicle) vehicles.firstOrNull { it.id == drivenVehicleId } else vehicles.firstOrNull { it.id == 0 }
        v?.let {
            it.sirenOn = !it.sirenOn
            if (it.sirenOn) feelEventCallback?.invoke(FeelEvent.SIREN)
        }
    }

    fun performContextAction() {
        val mission = findNearestMission(8.5f)
        if (mission != null) {
            mission.completed = true
            moneyScore += 1500
            if (mission.kind == 1) {
                fires.forEach { f ->
                    if (hypot(f.x - mission.x, f.z - mission.z) < 12f) {
                        f.intensity = 0f
                        spawnDecal(f.x, f.z, 0f, 8.5f, 8.5f, DecalKind.SOOT, 0.72f)
                    }
                }
            }
            if (mission.kind == 2) {
                pedestrians.firstOrNull { it.isSuspect }?.captured = true
                wantedStars = (wantedStars - 1).coerceAtLeast(1)
            }
            if (missions.all { it.completed }) completed = true
            shakeTrauma = (shakeTrauma + 0.35f).coerceAtMost(1f)
            feelEventCallback?.invoke(FeelEvent.ACTION)
            spawnBurst(mission.x, 1.4f, mission.z, 14, 0.2f, 0.95f, 0.55f)
            return
        }
        if (inVehicle) {
            val v = vehicles.firstOrNull { it.id == drivenVehicleId } ?: return
            if (v.kind == 0 && playerResource >= 20f) {
                val bx = v.x - sin(v.yawRad) * 4.2f
                val bz = v.z - cos(v.yawRad) * 4.2f
                props.add(CityProp3D(bx, bz, kind = 4, yawDeg = Math.toDegrees(v.yawRad.toDouble()).toFloat()))
                playerResource -= 20f
                moneyScore += 120
                feelEventCallback?.invoke(FeelEvent.ACTION)
            }
        }
    }

    fun tick(dtRaw: Float) {
        val dt = dtRaw.coerceIn(0.005f, 0.05f)
        // Hitstop micro-freeze on heavy crashes/impacts for massive tactile weight!
        if (hitstopTimer > 0f) {
            hitstopTimer = (hitstopTimer - dt).coerceAtLeast(0f)
            shakeTrauma = (shakeTrauma - dt * 0.6f).coerceAtLeast(0f)
            return
        }

        elapsedTime += dt
        sirenTimer += dt * 9.5f
        shakeTrauma = (shakeTrauma - dt * 2.1f).coerceAtLeast(0f)

        heliAngle += dt * 0.28f
        heliX = cos(heliAngle) * 30f
        heliZ = 16f + sin(heliAngle) * 26f
        heliY = 26f + sin(elapsedTime * 1.4f) * 1.2f

        if (inVehicle) {
            updateDriving(dt)
        } else {
            updateOnFoot(dt)
        }

        updateTraffic(dt)
        updatePedestrians(dt)
        updateFiresAndParticles(dt)
        syncMissionTargetToSuspect()

        // Smooth Dynamic FOV for speed & nitro juice!
        val targetFov = when {
            inVehicle && inputSprintOrNitro && playerSpeed > 10f -> 74f
            inVehicle -> 62f + (playerSpeed / 36f) * 8f
            inputSprintOrNitro && playerSpeed > 5f -> 64f
            else -> 60f
        }
        currentFov += (targetFov - currentFov) * (dt * 7.5f).coerceAtMost(1f)

        hudEmitAccum += dt
        if (hudEmitAccum >= 0.08f) {
            hudEmitAccum = 0f
            hudCallback?.invoke(buildHudSnapshot())
        }
    }

    private fun updateOnFoot(dt: Float) {
        // Handle buffered enter-car transition animation smoothly!
        if (heroRig.enterCarTimer > 0f) {
            heroRig.enterCarTimer -= dt
            if (heroRig.enterCarTimer <= 0f && heroRig.pendingVehicleId >= 0) {
                val targetV = vehicles.firstOrNull { it.id == heroRig.pendingVehicleId }
                if (targetV != null) {
                    inVehicle = true
                    drivenVehicleId = targetV.id
                    targetV.isTrafficAi = false
                    playerX = targetV.x
                    playerZ = targetV.z
                    playerYawRad = targetV.yawRad
                    camYawOffset = 0f
                    heroRig.pendingVehicleId = -1
                    return
                }
            }
        }

        if (heroRig.enterCarBufferTimer > 0f && heroRig.enterCarTimer <= 0f) {
            val nearest = findNearestVehicle(6.8f)
            if (nearest != null) {
                heroRig.enterCarBufferTimer = 0f
                heroRig.pendingVehicleId = nearest.id
                heroRig.enterCarTimer = 0.24f
            }
        }

        if (heroRig.actionBufferTimer > 0f) {
            val m = findNearestMission(8.5f)
            if (m != null) {
                heroRig.actionBufferTimer = 0f
                performContextAction()
            }
        }

        // Buffered dodge roll!
        if (heroRig.dodgeBufferTimer > 0f && heroRig.dodgeCooldown <= 0f && heroRig.grounded) {
            heroRig.dodgeBufferTimer = 0f
            heroRig.dodgeTimer = 0.36f
            heroRig.dodgeCooldown = 0.9f
            shakeTrauma = (shakeTrauma + 0.14f).coerceAtMost(1f)
        }

        val mag = hypot(inputMoveX, inputMoveY)
        val prevX = playerX
        val prevZ = playerZ
        if (mag > 0.08f || heroRig.dodgeTimer > 0f) {
            val camHeading = playerYawRad + camYawOffset
            val fwdX = sin(camHeading)
            val fwdZ = cos(camHeading)
            val rightX = -cos(camHeading)
            val rightZ = sin(camHeading)
            val worldMoveX = if (mag > 0.08f) fwdX * inputMoveY + rightX * inputMoveX else sin(playerYawRad)
            val worldMoveZ = if (mag > 0.08f) fwdZ * inputMoveY + rightZ * inputMoveX else cos(playerYawRad)
            val moveNorm = hypot(worldMoveX, worldMoveZ).coerceAtLeast(0.001f)
            val dirX = worldMoveX / moveNorm
            val dirZ = worldMoveZ / moveNorm

            val desiredYaw = CharacterAnimator.headingFromVector(dirX, dirZ)
            val turnRate = if (inputMoveY >= -0.1f) 7.5f else 5.0f
            playerYawRad = Math3D.lerpAngleRad(playerYawRad, desiredYaw, dt * turnRate)
            if (inputMoveY > 0.35f && abs(inputMoveX) < 0.25f) {
                camYawOffset *= (1f - 1.8f * dt).coerceAtLeast(0f)
            }

            val baseSpeed = when {
                heroRig.dodgeTimer > 0f -> 12.2f
                inputSprintOrNitro -> 9.8f
                else -> 5.8f
            }
            val moveSpeed = baseSpeed * (if (heroRig.dodgeTimer > 0f) 1f else mag.coerceAtMost(1f))
            val nx = (playerX + dirX * moveSpeed * dt).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
            val nz = (playerZ + dirZ * moveSpeed * dt).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
            if (!collidesBuilding(nx, nz, 0.9f)) {
                playerX = nx
                playerZ = nz
            } else if (!collidesBuilding(nx, playerZ, 0.9f)) {
                playerX = nx
            } else if (!collidesBuilding(playerX, nz, 0.9f)) {
                playerZ = nz
            }
        }
        val distMoved = hypot(playerX - prevX, playerZ - prevZ)
        playerSpeed = distMoved / dt
        currentSurface = sampleSurface(playerX, playerZ)
        playerResource = (playerResource + dt * 5f).coerceAtMost(100f)

        val holdingHose = inputActionHeld && (operatorClass == OperatorClass.BOMBEIRO || fires.any { it.intensity > 0.1f && hypot(it.x - playerX, it.z - playerZ) < 16f })
        CharacterAnimator.stepCharacterRig(
            rig = heroRig,
            dt = dt,
            x = playerX,
            z = playerZ,
            yawRad = playerYawRad,
            distanceMoved = distMoved,
            planarSpeed = playerSpeed,
            isSprinting = inputSprintOrNitro,
            isHoldingHose = holdingHose,
            groundAt = ::sampleGroundHeight,
        )

        if (holdingHose) {
            val fx = playerX + sin(playerYawRad) * 6.5f
            val fz = playerZ + cos(playerYawRad) * 6.5f
            sprayWater(playerX + sin(playerYawRad) * 0.7f, heroRig.y + 1.35f, playerZ + cos(playerYawRad) * 0.7f, sin(playerYawRad) * 18f, cos(playerYawRad) * 18f)
            extinguishNear(fx, fz, 7.5f, dt * 0.6f)
        }
    }

    private fun updateDriving(dt: Float) {
        val v = vehicles.firstOrNull { it.id == drivenVehicleId } ?: run {
            inVehicle = false
            return
        }
        val nitroActive = inputSprintOrNitro && playerResource > 2f
        if (nitroActive) {
            playerResource = (playerResource - dt * 22f).coerceAtLeast(0f)
            shakeTrauma = (shakeTrauma + dt * 0.25f).coerceAtMost(0.32f)
        } else {
            playerResource = (playerResource + dt * 6f).coerceAtMost(100f)
        }

        val surf = sampleSurface(v.x, v.z)
        currentSurface = surf
        val effectiveThrottle = when {
            inputBrake > 0.05f -> -inputBrake
            inputThrottle > 0.05f -> inputThrottle
            else -> inputMoveY
        }
        val effectiveSteer = if (abs(inputSteer) > 0.05f) -inputSteer else -inputMoveX
        val res = VehiclePhysicsEngine.stepVehicle(
            v = v,
            dt = dt,
            throttle = effectiveThrottle,
            steerInput = effectiveSteer,
            handbrake = inputBrakeDrift,
            nitroBoost = nitroActive,
            surface = surf,
            groundAt = ::sampleGroundHeight,
        )
        isDriftingNow = res.driftedThisFrame
        if (res.hitWallOrCurbBump > 0.08f) {
            shakeTrauma = (shakeTrauma + res.hitWallOrCurbBump).coerceAtMost(1f)
        }

        // Lay tire skid decals & smoke puffs when drifting!
        if (res.driftedThisFrame) {
            lastSkidSpawn += dt
            if (lastSkidSpawn >= 0.045f) {
                lastSkidSpawn = 0f
                val yawDeg = Math.toDegrees(v.yawRad.toDouble()).toFloat()
                spawnDecal(res.rearLeftWorldX, res.rearLeftWorldZ, yawDeg, 0.34f, 0.95f, DecalKind.SKID_MARK, 0.56f)
                spawnDecal(res.rearRightWorldX, res.rearRightWorldZ, yawDeg, 0.34f, 0.95f, DecalKind.SKID_MARK, 0.56f)
                if (res.tireSmokeEmit) {
                    spawnParticle(res.rearLeftWorldX, 0.25f, res.rearLeftWorldZ, 0f, 1.4f, 0f, 0.65f, 0.72f, 0.82f, 0.85f, 0.90f)
                    spawnParticle(res.rearRightWorldX, 0.25f, res.rearRightWorldZ, 0f, 1.4f, 0f, 0.65f, 0.72f, 0.82f, 0.85f, 0.90f)
                }
                feelEventCallback?.invoke(FeelEvent.DRIFT)
            }
        }

        // Advance vehicle world coordinates with building collision, sparks, screen shake & HITSTOP!
        val nx = (v.x + v.velX * dt).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
        val nz = (v.z + v.velZ * dt).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
        if (!collidesBuilding(nx, nz, 2.2f)) {
            v.x = nx
            v.z = nz
        } else {
            val impactMag = hypot(v.velX, v.velZ)
            v.velX *= -0.32f
            v.velZ *= -0.32f
            v.speed *= -0.32f
            val dmg = (impactMag * 0.45f).coerceIn(1f, 14f)
            v.health = (v.health - dmg).coerceAtLeast(10f)
            playerArmor = (playerArmor - dmg * 0.3f).coerceAtLeast(0f)
            shakeTrauma = (shakeTrauma + (impactMag / 24f).coerceIn(0.25f, 0.95f)).coerceAtMost(1f)
            if (impactMag > 13f) hitstopTimer = 0.048f // Tactile micro-freeze on hard crash!
            spawnBurst(nx, 1.0f, nz, 12, 1.0f, 0.82f, 0.22f)
            feelEventCallback?.invoke(FeelEvent.IMPACT)
        }

        // Diegetic vehicle-to-pedestrian Ragdoll collisions!
        val carSpeed = hypot(v.velX, v.velZ)
        if (carSpeed > 4.5f) {
            pedestrians.forEach { p ->
                if (!p.captured && !p.rig.ragdollActive && hypot(p.x - v.x, p.z - v.z) < 2.35f) {
                    val pushX = (p.x - v.x).coerceAtLeast(-2f)
                    val pushZ = (p.z - v.z).coerceAtLeast(-2f)
                    val len = hypot(pushX, pushZ).coerceAtLeast(0.1f)
                    CharacterAnimator.triggerRagdoll(p.rig, pushX / len, pushZ / len, carSpeed * 0.65f)
                    shakeTrauma = (shakeTrauma + 0.45f).coerceAtMost(1f)
                    hitstopTimer = 0.040f
                    wantedStars = (wantedStars + 1).coerceAtMost(5)
                    spawnBurst(p.x, 1.1f, p.z, 8, 1f, 0.38f, 0.14f)
                    feelEventCallback?.invoke(FeelEvent.IMPACT)
                }
            }
        }

        // Diegetic hood smoke when vehicle takes damage (< 65%)
        if (v.health < 65f && Random.nextFloat() < 0.24f) {
            val hoodX = v.x + sin(v.yawRad) * 1.9f
            val hoodZ = v.z + cos(v.yawRad) * 1.9f
            val shade = (v.health / 100f).coerceIn(0.12f, 0.62f)
            spawnParticle(hoodX, 1.3f, hoodZ, 0.2f, 2.4f, 0f, 0.9f, 0.65f, shade, shade, shade + 0.04f)
        }

        playerX = v.x
        playerZ = v.z
        playerYawRad = v.yawRad
        playerSpeed = abs(v.speed)

        if (inputActionHeld && v.kind == 1) {
            val fx = v.x + sin(v.yawRad) * 9.5f
            val fz = v.z + cos(v.yawRad) * 9.5f
            sprayWater(v.x, 2.8f, v.z, sin(v.yawRad) * 24f, cos(v.yawRad) * 24f)
            extinguishNear(fx, fz, 10f, dt * 0.7f)
        }
        if (abs(v.speed) > 3f) {
            camYawOffset *= (1f - 2.2f * dt).coerceAtLeast(0f)
        }
    }

    private fun updateTraffic(dt: Float) {
        vehicles.forEach { v ->
            if (!v.isTrafficAi) return@forEach
            val distHero = hypot(v.x - playerX, v.z - playerZ)
            val heroSiren = vehicles.firstOrNull { it.sirenOn && hypot(it.x - v.x, it.z - v.z) < 20f } != null
            val mult = if (heroSiren && distHero < 22f) 0.3f else 1f
            if (v.laneAxisX) {
                v.x += v.laneDir * v.speed * mult * dt
                if (v.x > WORLD_LIMIT) v.x = -WORLD_LIMIT
                if (v.x < -WORLD_LIMIT) v.x = WORLD_LIMIT
            } else {
                v.z += v.laneDir * v.speed * mult * dt
                if (v.z > WORLD_LIMIT) v.z = -WORLD_LIMIT
                if (v.z < -WORLD_LIMIT) v.z = WORLD_LIMIT
            }
            v.chassisYOffset = sampleGroundHeight(v.x, v.z)
            v.wheelSpinDeg = (v.wheelSpinDeg + v.speed * mult * dt * 110f) % 360f
        }
    }

    private fun updatePedestrians(dt: Float) {
        pedestrians.forEach { p ->
            if (p.captured) return@forEach
            val prevX = p.x
            val prevZ = p.z
            if (p.rig.ragdollActive) {
                p.x = (p.x + p.rig.ragdollVx * dt).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
                p.z = (p.z + p.rig.ragdollVz * dt).coerceIn(-WORLD_LIMIT, WORLD_LIMIT)
            } else {
                p.z += p.patrolDir * p.speed * dt
                p.yawRad = if (p.patrolDir >= 0f) 0f else PI.toFloat()
                if (p.z > p.patrolMax) p.patrolDir = -1f
                if (p.z < p.patrolMin) p.patrolDir = 1f
            }
            val dist = hypot(p.x - prevX, p.z - prevZ)
            CharacterAnimator.stepCharacterRig(
                rig = p.rig,
                dt = dt,
                x = p.x,
                z = p.z,
                yawRad = p.yawRad,
                distanceMoved = dist,
                planarSpeed = dist / dt,
                isSprinting = false,
                isHoldingHose = false,
                groundAt = ::sampleGroundHeight,
            )
        }
    }

    private fun updateFiresAndParticles(dt: Float) {
        lastSmokeSpawn += dt
        if (lastSmokeSpawn >= 0.14f) {
            lastSmokeSpawn = 0f
            fires.forEach { f ->
                if (f.intensity > 0.1f) {
                    spawnParticle(
                        x = f.x + (Random.nextFloat() - 0.5f) * 2.2f,
                        y = 1.6f + f.intensity * 1.4f,
                        z = f.z + (Random.nextFloat() - 0.5f) * 2.2f,
                        vx = 0.8f + (Random.nextFloat() - 0.5f) * 0.6f,
                        vy = 3.2f + Random.nextFloat() * 1.4f,
                        vz = (Random.nextFloat() - 0.5f) * 0.6f,
                        maxLife = 1.6f,
                        scale = 0.9f + f.intensity * 0.8f,
                        r = 0.18f, g = 0.19f, b = 0.22f,
                    )
                }
            }
        }
        particles.forEach { p ->
            if (!p.active) return@forEach
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.z += p.vz * dt
            p.life += dt
            if (p.life >= p.maxLife) p.active = false
        }
    }

    private fun syncMissionTargetToSuspect() {
        val sus = pedestrians.firstOrNull { it.isSuspect && !it.captured } ?: return
        val idx = missions.indexOfFirst { it.kind == 2 && !it.completed }
        if (idx >= 0) {
            missions[idx] = missions[idx].copy(x = sus.x, z = sus.z)
        }
    }

    private fun sprayWater(ox: Float, oy: Float, oz: Float, vx: Float, vz: Float) {
        repeat(2) {
            spawnParticle(
                x = ox + (Random.nextFloat() - 0.5f) * 0.5f,
                y = oy,
                z = oz + (Random.nextFloat() - 0.5f) * 0.5f,
                vx = vx + (Random.nextFloat() - 0.5f) * 2.5f,
                vy = 1.5f + Random.nextFloat() * 1.2f,
                vz = vz + (Random.nextFloat() - 0.5f) * 2.5f,
                maxLife = 0.55f,
                scale = 0.45f,
                r = 0.35f, g = 0.86f, b = 1.0f,
            )
        }
    }

    private fun spawnBurst(x: Float, y: Float, z: Float, count: Int, r: Float, g: Float, b: Float) {
        repeat(count) {
            spawnParticle(
                x, y, z,
                (Random.nextFloat() - 0.5f) * 8f,
                2.5f + Random.nextFloat() * 4.5f,
                (Random.nextFloat() - 0.5f) * 8f,
                0.7f, 0.35f, r, g, b,
            )
        }
    }

    private fun spawnParticle(x: Float, y: Float, z: Float, vx: Float, vy: Float, vz: Float, maxLife: Float, scale: Float, r: Float, g: Float, b: Float) {
        val p = particles[particleCursor % particles.size]
        particleCursor++
        p.active = true
        p.x = x; p.y = y; p.z = z
        p.vx = vx; p.vy = vy; p.vz = vz
        p.life = 0f; p.maxLife = maxLife
        p.scale = scale; p.r = r; p.g = g; p.b = b
    }

    private fun spawnDecal(x: Float, z: Float, yawDeg: Float, sx: Float, sz: Float, kind: DecalKind, alpha: Float) {
        val d = decals[decalCursor % decals.size]
        decalCursor++
        d.active = true
        d.x = x; d.z = z; d.yawDeg = yawDeg
        d.sx = sx; d.sz = sz; d.kind = kind; d.alpha = alpha
    }

    private fun extinguishNear(x: Float, z: Float, radius: Float, amount: Float) {
        fires.forEach { f ->
            if (f.intensity > 0f && hypot(f.x - x, f.z - z) <= radius) {
                val prev = f.intensity
                f.intensity = (f.intensity - amount).coerceAtLeast(0f)
                if (prev > 0f && f.intensity <= 0f) {
                    moneyScore += 950
                    spawnDecal(f.x, f.z, 0f, 8.8f, 8.8f, DecalKind.SOOT, 0.72f)
                    missions.firstOrNull { it.kind == 1 && !it.completed }?.completed = true
                    feelEventCallback?.invoke(FeelEvent.ACTION)
                }
            }
        }
    }

    private fun collidesBuilding(x: Float, z: Float, pad: Float): Boolean {
        return buildings.any { b ->
            x + pad > b.x - b.w * 0.5f &&
                x - pad < b.x + b.w * 0.5f &&
                z + pad > b.z - b.d * 0.5f &&
                z - pad < b.z + b.d * 0.5f
        }
    }

    fun findNearestVehicle(maxDist: Float): Vehicle3D? {
        return vehicles
            .filter { hypot(it.x - playerX, it.z - playerZ) <= maxDist }
            .minByOrNull { hypot(it.x - playerX, it.z - playerZ) }
    }

    private fun findNearestMission(maxDist: Float): MissionTarget3D? {
        return missions
            .filter { !it.completed && hypot(it.x - playerX, it.z - playerZ) <= maxDist }
            .minByOrNull { hypot(it.x - playerX, it.z - playerZ) }
    }

    /** Compute smooth GTA-style third-person camera with Dynamic Nitro pullback & Screen Shake! */
    fun computeCameraPose(outEyeAndTarget: FloatArray) {
        val nitroPull = if (inVehicle && inputSprintOrNitro && playerSpeed > 8f) 1.7f else 0f
        val dist = (if (inVehicle) 10.0f else 4.6f) + nitroPull
        val height = if (inVehicle) 4.1f else 2.4f
        val lookUpY = (if (inVehicle) 1.45f else 1.55f) + heroRig.y
        val camYaw = playerYawRad + camYawOffset
        val targetEyeX = playerX - sin(camYaw) * dist
        val targetEyeZ = playerZ - cos(camYaw) * dist
        val targetEyeY = (height + heroRig.y * 0.5f + camPitchOffset * 3.8f).coerceIn(2.0f, 10.5f)

        lastCameraX += (targetEyeX - lastCameraX) * 0.20f
        lastCameraY += (targetEyeY - lastCameraY) * 0.20f
        lastCameraZ += (targetEyeZ - lastCameraZ) * 0.20f

        // Trauma-squared screen shake for punchy impact juice!
        val shakeMag = shakeTrauma * shakeTrauma * 0.42f
        val sx = if (shakeMag > 0.004f) sin(elapsedTime * 57f) * shakeMag else 0f
        val sy = if (shakeMag > 0.004f) cos(elapsedTime * 49f) * shakeMag * 0.7f else 0f

        outEyeAndTarget[0] = lastCameraX + sx
        outEyeAndTarget[1] = lastCameraY + sy
        outEyeAndTarget[2] = lastCameraZ
        outEyeAndTarget[3] = playerX + sin(camYaw) * (if (inVehicle) 5.5f else 4.0f)
        outEyeAndTarget[4] = lookUpY
        outEyeAndTarget[5] = playerZ + cos(camYaw) * (if (inVehicle) 5.5f else 4.0f)
    }

    fun getMissionSummary(): Triple<Int, Int, Int> {
        return Triple(moneyScore, missions.count { it.completed }, elapsedTime.toInt().coerceAtLeast(1))
    }

    private fun buildHudSnapshot(): HudSnapshot3D {
        val nearVeh = if (!inVehicle) findNearestVehicle(6.8f) else null
        val nearMission = findNearestMission(8.5f)
        val activeMission = missions.firstOrNull { !it.completed }
        val activeVeh = vehicles.firstOrNull { it.id == (if (inVehicle) drivenVehicleId else 0) }
        val totalMin = (19 * 60 + 40 + (elapsedTime / 6f).toInt()) % (24 * 60)
        val clock = "%02d:%02d".format(totalMin / 60, totalMin % 60)
        val vehLabel = when (nearVeh?.kind) {
            0 -> "VIATURA POLICIAL"
            1 -> "CAMINHÃO BOMBEIRO"
            2 -> "CUPÊ CORREDOR"
            4 -> "VAN CIVIL"
            else -> "VEÍCULO"
        }
        val showJet = (inVehicle && activeVeh?.kind == 1) || (!inVehicle && (operatorClass == OperatorClass.BOMBEIRO || fires.any { it.intensity > 0.1f && hypot(it.x - playerX, it.z - playerZ) < 16f }))
        val showBarricade = inVehicle && activeVeh?.kind == 0
        val animLabel = when (heroRig.animState) {
            CharAnimState.IDLE -> "PARADO"
            CharAnimState.WALK -> "ANDANDO"
            CharAnimState.RUN -> "CORRENDO"
            CharAnimState.JUMP -> "SALTANDO"
            CharAnimState.DODGE -> "ESQUIVA"
            CharAnimState.ENTERING_CAR -> "ENTRANDO"
            CharAnimState.HOLDING_HOSE -> "MANGUEIRA"
            CharAnimState.RAGDOLL -> "IMPACTO"
        }
        val surfLabel = when (currentSurface) {
            SurfaceType.DRY_ASPHALT -> "SECO"
            SurfaceType.WET_ASPHALT -> "MOLHADO"
            SurfaceType.OIL_SLICK -> "ÓLEO!"
            SurfaceType.SIDEWALK_CURB -> "CALÇADA"
        }
        return HudSnapshot3D(
            inVehicle = inVehicle,
            nearVehiclePrompt = nearVeh != null,
            nearVehicleLabel = vehLabel,
            nearMissionPrompt = nearMission != null,
            nearMissionLabel = nearMission?.title ?: "",
            showWaterJetButton = showJet,
            showBarricadeButton = showBarricade,
            isDrifting = isDriftingNow,
            vehicleHealth = activeVeh?.health?.toInt() ?: 100,
            speedKmh = (playerSpeed * 3.8f).toInt(),
            health = playerHealth.toInt(),
            armor = playerArmor.toInt(),
            resourcePercent = playerResource.toInt(),
            moneyScore = moneyScore,
            wantedStars = wantedStars,
            clockText = clock,
            objectiveText = activeMission?.title ?: "Operação concluída — Porto seguro!",
            animStateLabel = animLabel,
            surfaceLabel = surfLabel,
            activeFires = fires.count { it.intensity > 0.1f },
            evidencesDone = missions.count { it.completed },
            evidencesTotal = missions.size,
            sirenOn = activeVeh?.sirenOn ?: false,
            playerX = playerX,
            playerZ = playerZ,
            playerYawRad = playerYawRad,
            activeTargetX = activeMission?.x,
            activeTargetZ = activeMission?.z,
            firePositions = fires.filter { it.intensity > 0.1f }.map { it.x to it.z },
            vehiclePositions = vehicles.map { Triple(it.x, it.z, it.kind) },
            fps = currentFps,
            completed = completed,
            nitroActive = inputSprintOrNitro && playerResource > 4f,
        )
    }
}
