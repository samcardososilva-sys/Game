package com.example.game

import com.example.data.db.GaragePresetEntity
import com.example.model.DayCycle
import com.example.model.GameMode
import com.example.model.OperatorClass
import com.example.model.RoomRules
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

enum class TrafficFsmState { CRUISING, YIELDING_TO_SIREN, PANIC_REVERSE, ABANDONED }

data class WorldVehicle(
    val id: Int,
    var x: Float,
    var y: Float,
    var vx: Float = 0f,
    var vy: Float = 0f,
    var angle: Float = 0f,
    var speed: Float = 0f,
    var steerNorm: Float = 0f,
    val isPlayer: Boolean,
    val operatorClass: OperatorClass,
    var integrity: Float = 100f,
    var resource: Float = 100f, // water/foam, barricade charge, or nitro
    var sirenOn: Boolean = false,
    var gadgetActive: Boolean = false,
    var inTunnel: Boolean = false,
    var onSlick: Boolean = false,
    val label: String = "",
)

data class NpcTraffic(
    val id: Int,
    var active: Boolean,
    var x: Float,
    var y: Float,
    var angle: Float,
    var speed: Float,
    var fsmState: TrafficFsmState,
    var laneY: Float,
    var stateTimer: Float = 0f,
    var bodyType: Int = 0, // 0 sedan, 1 van, 2 truck
)

data class Particle(
    var active: Boolean = false,
    var x: Float = 0f,
    var y: Float = 0f,
    var vx: Float = 0f,
    var vy: Float = 0f,
    var life: Float = 0f,
    var maxLife: Float = 1f,
    var size: Float = 6f,
    var kind: Int = 0, // 0 water, 1 smoke, 2 fire, 3 spark, 4 oil
)

data class Barricade(
    var active: Boolean = false,
    var x: Float = 0f,
    var y: Float = 0f,
    var angle: Float = 0f,
    var hp: Float = 100f,
)

data class HydrantProp(
    val id: Int,
    val x: Float,
    val y: Float,
    var broken: Boolean = false,
)

data class StreetlightProp(
    val id: Int,
    val x: Float,
    val y: Float,
    var knockedDown: Boolean = false,
)

data class EvidenceNode(
    val id: String,
    val code: String,
    val x: Float,
    val y: Float,
    var captured: Boolean = false,
    var progress: Float = 0f,
)

data class BuildingBlock(
    val x: Float,
    val y: Float,
    val w: Float,
    val h: Float,
    val name: String,
    val heightFactor: Float,
)

data class OilSlick(
    val x: Float,
    val y: Float,
    val radius: Float,
)

data class SimulationSnapshot(
    val worldWidth: Float,
    val worldHeight: Float,
    val timeRemainingSec: Float,
    val policeScore: Int,
    val fireScore: Int,
    val syndicateScore: Int,
    val activeObjective: String,
    val player: WorldVehicle,
    val aiUnits: List<WorldVehicle>,
    val traffic: List<NpcTraffic>,
    val fireGrid: FloatArray,
    val gridCols: Int,
    val gridRows: Int,
    val windX: Float,
    val windY: Float,
    val particles: List<Particle>,
    val barricades: List<Barricade>,
    val hydrants: List<HydrantProp>,
    val streetlights: List<StreetlightProp>,
    val evidenceNodes: List<EvidenceNode>,
    val buildings: List<BuildingBlock>,
    val oilSlicks: List<OilSlick>,
    val waterPressurePercent: Int,
    val evidencesCaptured: Int,
    val activeFiresCount: Int,
    val dayCycle: DayCycle,
    val rainPhase: Float,
    val sirenPhase: Float,
    val finished: Boolean,
    val moralOutcome: String,
    val tunnelStartX: Float,
    val tunnelEndX: Float,
    val tunnelY: Float,
    val tunnelH: Float,
    val frameTick: Int,
)

/**
 * Self-contained fixed-timestep tactical simulation engine for Porto Velho do Sul.
 * Uses pre-allocated object pools for traffic, particles, and barricades (zero loop allocation).
 */
class CitySimulationEngine {
    companion object {
        const val WORLD_W = 1600f
        const val WORLD_H = 960f
        const val GRID_COLS = 16
        const val GRID_ROWS = 10
        const val TUNNEL_X1 = 1060f
        const val TUNNEL_X2 = 1480f
        const val TUNNEL_Y = 700f
        const val TUNNEL_H = 120f
    }

    private var frameTick = 0
    private var rainPhase = 0f
    private var sirenPhase = 0f
    private var fireSpreadTimer = 0f
    private var timeRemaining = 180f
    private var finished = false
    private var activeActNumber = 1
    private var activeMode = GameMode.COOP_IA
    private var currentRules = RoomRules()
    private var activePreset: GaragePresetEntity? = null
    private var windX = 0.7f
    private var windY = -0.3f

    private var policeScore = 0
    private var fireScore = 0
    private var syndicateScore = 0
    private var barricadeCursor = 0
    private var particleCursor = 0
    private var barricadeCooldown = 0f
    private var smokeCooldown = 0f
    private var elapsedSec = 0f

    private val fireGrid = FloatArray(GRID_COLS * GRID_ROWS)
    private val trafficPool = MutableList(14) { i ->
        NpcTraffic(i, false, 0f, 0f, 0f, 0f, TrafficFsmState.CRUISING, 220f, bodyType = i % 3)
    }
    private val particlePool = MutableList(72) { Particle() }
    private val barricadePool = MutableList(8) { Barricade() }

    private val buildings = listOf(
        BuildingBlock(110f, 90f, 240f, 130f, "GALPÃO FERTILIZ.", 1.1f),
        BuildingBlock(430f, 80f, 200f, 120f, "DOCA SUL", 0.9f),
        BuildingBlock(760f, 90f, 220f, 135f, "ALFÂNDEGA", 1.2f),
        BuildingBlock(1120f, 80f, 340f, 130f, "TERMINAL CORVO", 1.4f),
        BuildingBlock(120f, 410f, 230f, 150f, "CENTRO HISTÓRICO", 1.3f),
        BuildingBlock(460f, 410f, 210f, 140f, "SUBESTAÇÃO LESTE", 1.0f),
        BuildingBlock(780f, 410f, 200f, 140f, "VIADUTO IND.", 1.2f),
        BuildingBlock(1140f, 410f, 280f, 150f, "PORTO CONTÊINER", 1.5f),
    )

    private val oilSlicks = listOf(
        OilSlick(380f, 315f, 52f),
        OilSlick(980f, 315f, 48f),
        OilSlick(660f, 645f, 56f),
    )

    private val hydrants = mutableListOf<HydrantProp>()
    private val streetlights = mutableListOf<StreetlightProp>()
    private val evidenceNodes = mutableListOf<EvidenceNode>()

    private var player = WorldVehicle(
        id = 1, x = 220f, y = 315f, angle = 0f, isPlayer = true,
        operatorClass = OperatorClass.POLICIAL, sirenOn = true, label = "VOCÊ",
    )
    private val aiUnits = mutableListOf<WorldVehicle>()

    // Input state from HUD touch controls
    @Volatile var inputSteer: Float = 0f
    @Volatile var inputThrottle: Float = 0f
    @Volatile var inputGadgetHeld: Boolean = false

    val elapsedSeconds: Int get() = elapsedSec.toInt()

    fun startOperation(
        actNumber: Int,
        mode: GameMode,
        operatorClass: OperatorClass,
        rules: RoomRules,
        preset: GaragePresetEntity?,
    ) {
        activeActNumber = actNumber
        activeMode = mode
        currentRules = rules
        activePreset = preset
        finished = false
        elapsedSec = 0f
        timeRemaining = (rules.durationMinutes * 60).toFloat().coerceIn(90f, 600f)
        policeScore = 0
        fireScore = 0
        syndicateScore = 0
        barricadeCooldown = 0f
        smokeCooldown = 0f
        fireSpreadTimer = 0f

        windX = if (actNumber == 2) -0.8f else 0.7f
        windY = if (actNumber == 3) 0.45f else -0.35f

        fireGrid.fill(0f)
        particlePool.forEach { it.active = false }
        barricadePool.forEach { it.active = false }

        // Seed act-specific chemical fires
        when (actNumber) {
            1 -> {
                ignite(2, 2, 0.95f)
                ignite(3, 2, 0.7f)
                ignite(5, 3, 0.65f)
                ignite(9, 6, 0.8f)
            }
            2 -> {
                ignite(4, 3, 0.9f)
                ignite(6, 5, 0.85f)
                ignite(10, 3, 0.75f)
                ignite(12, 6, 0.9f)
                ignite(2, 7, 0.7f)
            }
            else -> {
                ignite(11, 2, 1.0f)
                ignite(12, 3, 0.9f)
                ignite(7, 6, 0.85f)
                ignite(3, 6, 0.85f)
                ignite(13, 7, 0.95f)
            }
        }

        hydrants.clear()
        hydrants.addAll(
            listOf(
                HydrantProp(1, 355f, 250f),
                HydrantProp(2, 710f, 250f),
                HydrantProp(3, 1080f, 250f),
                HydrantProp(4, 390f, 595f),
                HydrantProp(5, 740f, 595f),
                HydrantProp(6, 1030f, 595f),
            )
        )

        streetlights.clear()
        streetlights.addAll(
            listOf(
                StreetlightProp(1, 240f, 250f),
                StreetlightProp(2, 560f, 250f),
                StreetlightProp(3, 910f, 250f),
                StreetlightProp(4, 1260f, 250f),
                StreetlightProp(5, 240f, 595f),
                StreetlightProp(6, 560f, 595f),
                StreetlightProp(7, 910f, 595f),
            )
        )

        evidenceNodes.clear()
        when (actNumber) {
            1 -> evidenceNodes.addAll(
                listOf(
                    EvidenceNode("ev_01", "CRV-101", 260f, 270f),
                    EvidenceNode("ev_02", "CRV-104", 710f, 345f),
                )
            )
            2 -> evidenceNodes.addAll(
                listOf(
                    EvidenceNode("ev_03", "CRV-202", 860f, 340f),
                    EvidenceNode("ev_04", "CRV-209", 360f, 640f),
                )
            )
            else -> evidenceNodes.addAll(
                listOf(
                    EvidenceNode("ev_05", "CRV-301", 1270f, 755f),
                    EvidenceNode("ev_06", "CRV-308", 1280f, 320f),
                )
            )
        }

        val startIntegrity = (100f - (preset?.fleetWearPercent ?: 0) * 0.25f).coerceIn(65f, 100f)
        player = WorldVehicle(
            id = 1,
            x = 220f,
            y = 320f,
            angle = 0f,
            isPlayer = true,
            operatorClass = operatorClass,
            integrity = startIntegrity,
            resource = 100f,
            sirenOn = operatorClass != OperatorClass.CORREDOR,
            label = rules.callsign,
        )

        aiUnits.clear()
        val companionClass = when (operatorClass) {
            OperatorClass.POLICIAL -> OperatorClass.BOMBEIRO
            OperatorClass.BOMBEIRO -> OperatorClass.POLICIAL
            OperatorClass.CORREDOR -> OperatorClass.POLICIAL
        }
        aiUnits.add(
            WorldVehicle(
                id = 2, x = 180f, y = 640f, angle = 0f, isPlayer = false,
                operatorClass = companionClass, sirenOn = true, label = "BRAVO-02",
            )
        )
        if (operatorClass != OperatorClass.CORREDOR) {
            aiUnits.add(
                WorldVehicle(
                    id = 3, x = 1350f, y = 320f, angle = PI.toFloat(), isPlayer = false,
                    operatorClass = OperatorClass.CORREDOR, sirenOn = false, label = "CORVO-07",
                )
            )
        } else {
            aiUnits.add(
                WorldVehicle(
                    id = 3, x = 900f, y = 640f, angle = PI.toFloat(), isPlayer = false,
                    operatorClass = OperatorClass.BOMBEIRO, sirenOn = true, label = "RESG-41",
                )
            )
        }

        val targetActiveNpc = (rules.trafficDensity * trafficPool.size).toInt().coerceIn(3, trafficPool.size)
        val lanes = floatArrayOf(285f, 355f, 625f, 685f, 755f)
        trafficPool.forEachIndexed { idx, npc ->
            npc.active = idx < targetActiveNpc
            val lane = lanes[idx % lanes.size]
            npc.laneY = lane
            npc.x = (140f + idx * 145f) % (WORLD_W - 120f)
            npc.y = lane
            npc.angle = if (idx % 2 == 0) 0f else PI.toFloat()
            npc.speed = 62f + (idx % 3) * 14f
            npc.fsmState = TrafficFsmState.CRUISING
        }
    }

    fun toggleSiren() {
        player.sirenOn = !player.sirenOn
    }

    fun triggerOneShotGadget() {
        if (player.operatorClass == OperatorClass.POLICIAL && player.resource >= 20f && barricadeCooldown <= 0f) {
            deployBarricade(player.x - cos(player.angle) * 40f, player.y - sin(player.angle) * 40f, player.angle + (PI / 2f).toFloat())
            player.resource = (player.resource - 20f).coerceAtLeast(0f)
            barricadeCooldown = 0.8f
            policeScore += 15
        }
    }

    fun forceFinish(): SimulationSnapshot {
        finished = true
        return buildSnapshot()
    }

    fun tick(dtRaw: Float): SimulationSnapshot {
        val dt = dtRaw.coerceIn(0.005f, 0.05f)
        frameTick++
        rainPhase = (rainPhase + dt * 2.4f) % 1f
        sirenPhase = (sirenPhase + dt * 8.5f) % (PI.toFloat() * 2f)

        if (!finished) {
            elapsedSec += dt
            timeRemaining -= dt
            if (timeRemaining <= 0f) {
                timeRemaining = 0f
                finished = true
            }
            barricadeCooldown = (barricadeCooldown - dt).coerceAtLeast(0f)
            smokeCooldown = (smokeCooldown - dt).coerceAtLeast(0f)

            updatePlayer(dt)
            updateAiUnits(dt)
            updateTrafficFsm(dt)
            updateFireGrid(dt)
            updateEvidenceNodes(dt)
            updateParticles(dt)
            updatePropCollisions()
        }

        return buildSnapshot()
    }

    private fun updatePlayer(dt: Float) {
        val preset = activePreset
        val torqueMult = preset?.torqueCurve ?: 1.0f
        val gearMult = preset?.gearRatio ?: 1.0f
        val baseMaxSpeed = when (player.operatorClass) {
            OperatorClass.BOMBEIRO -> 215f
            OperatorClass.POLICIAL -> 275f
            OperatorClass.CORREDOR -> 335f
        } * (0.85f + 0.15f * gearMult)

        val wearPenalty = 1f - ((preset?.fleetWearPercent ?: 0) * 0.0018f)
        val tireGrip = when (preset?.tireCompound) {
            "ASFALTO_GRIP" -> 0.94f
            "CHUVA_PRO" -> 0.98f
            else -> 0.90f
        }

        val onSlick = oilSlicks.any { hypot(player.x - it.x, player.y - it.y) <= it.radius }
        player.onSlick = onSlick
        val frictionSlip = if (onSlick) 0.55f else tireGrip

        val nitroBoost = if (inputGadgetHeld && player.operatorClass == OperatorClass.CORREDOR && player.resource > 4f) {
            player.resource = (player.resource - dt * 28f).coerceAtLeast(0f)
            player.gadgetActive = true
            if (smokeCooldown <= 0f) {
                spawnParticle(
                    player.x - cos(player.angle) * 28f,
                    player.y - sin(player.angle) * 28f,
                    -cos(player.angle) * 40f + (-20..20).random(),
                    -sin(player.angle) * 40f + (-20..20).random(),
                    1.1f, 24f, 1,
                )
                smokeCooldown = 0.07f
            }
            1.42f
        } else {
            if (player.operatorClass == OperatorClass.CORREDOR) player.gadgetActive = false
            1.0f
        }

        val accel = (if (inputThrottle >= 0f) 260f else 190f) * torqueMult * wearPenalty * nitroBoost
        if (abs(inputThrottle) > 0.05f) {
            player.speed += inputThrottle * accel * dt
        } else {
            player.speed *= (1f - 2.3f * dt).coerceAtLeast(0f)
        }
        player.speed = player.speed.coerceIn(-baseMaxSpeed * 0.45f, baseMaxSpeed * nitroBoost)

        val turnRate = (2.65f * frictionSlip) * (if (player.speed >= 0f) 1f else -1f)
        val speedFactor = (abs(player.speed) / 95f).coerceIn(0.25f, 1.0f)
        player.steerNorm = inputSteer
        if (abs(inputSteer) > 0.05f && abs(player.speed) > 8f) {
            player.angle += inputSteer * turnRate * speedFactor * dt
        }

        val desiredVx = cos(player.angle) * player.speed
        val desiredVy = sin(player.angle) * player.speed
        val gripLerp = (frictionSlip * 9f * dt).coerceIn(0.08f, 1f)
        player.vx += (desiredVx - player.vx) * gripLerp
        player.vy += (desiredVy - player.vy) * gripLerp

        val nextX = (player.x + player.vx * dt).coerceIn(36f, WORLD_W - 36f)
        val nextY = (player.y + player.vy * dt).coerceIn(36f, WORLD_H - 36f)

        if (!collidesBuilding(nextX, nextY, 20f)) {
            player.x = nextX
            player.y = nextY
        } else {
            player.speed *= -0.35f
            player.vx *= -0.3f
            player.vy *= -0.3f
            player.integrity = (player.integrity - 3.5f * currentRules.damageMultiplier).coerceAtLeast(5f)
            repeat(5) {
                spawnParticle(player.x, player.y, (-90..90).random().toFloat(), (-90..90).random().toFloat(), 0.35f, 5f, 3)
            }
        }

        player.inTunnel = player.x in TUNNEL_X1..TUNNEL_X2 && abs(player.y - TUNNEL_Y) < TUNNEL_H * 0.55f

        // Firefighter water/foam cannon
        if (player.operatorClass == OperatorClass.BOMBEIRO && inputGadgetHeld && player.resource > 2f) {
            player.gadgetActive = true
            val pressureFactor = (computeWaterPressure() / 100f).coerceAtLeast(0.35f)
            player.resource = (player.resource - dt * 13f).coerceAtLeast(0f)
            val jetX = player.x + cos(player.angle) * 28f
            val jetY = player.y + sin(player.angle) * 28f
            val jetVx = cos(player.angle) * (270f * pressureFactor) + (-22..22).random()
            val jetVy = sin(player.angle) * (270f * pressureFactor) + (-22..22).random()
            spawnParticle(jetX, jetY, jetVx, jetVy, 0.52f, 11f, 0)

            // Extinguish fire cells along cannon arc
            val reach = 140f * pressureFactor
            val targetX = player.x + cos(player.angle) * reach
            val targetY = player.y + sin(player.angle) * reach
            extinguishNear(targetX, targetY, 85f, dt * 1.45f * pressureFactor * (preset?.specialPrimary ?: 0.8f + 0.3f))
            extinguishNear(jetX + cos(player.angle) * 65f, jetY + sin(player.angle) * 65f, 70f, dt * 0.9f * pressureFactor)
        } else {
            if (player.operatorClass == OperatorClass.BOMBEIRO) {
                player.gadgetActive = false
                player.resource = (player.resource + dt * 6f).coerceAtMost(100f)
            } else if (player.operatorClass == OperatorClass.POLICIAL) {
                player.gadgetActive = inputGadgetHeld
                player.resource = (player.resource + dt * 5f).coerceAtMost(100f)
            } else if (!inputGadgetHeld) {
                player.resource = (player.resource + dt * 8f).coerceAtMost(100f)
            }
        }
    }

    private fun updateAiUnits(dt: Float) {
        aiUnits.forEach { ai ->
            when (ai.operatorClass) {
                OperatorClass.BOMBEIRO -> {
                    val hot = findStrongestFire()
                    if (hot != null) {
                        steerTowards(ai, hot.first, hot.second, 145f, dt)
                        val dist = hypot(ai.x - hot.first, ai.y - hot.second)
                        if (dist < 130f) {
                            ai.gadgetActive = true
                            extinguishNear(hot.first, hot.second, 70f, dt * 0.48f)
                            spawnParticle(ai.x + cos(ai.angle) * 20f, ai.y + sin(ai.angle) * 20f, (hot.first - ai.x) * 2f, (hot.second - ai.y) * 2f, 0.38f, 9f, 0)
                        } else ai.gadgetActive = false
                    }
                }
                OperatorClass.POLICIAL -> {
                    val targetNode = evidenceNodes.firstOrNull { !it.captured }
                    if (targetNode != null) {
                        steerTowards(ai, targetNode.x, targetNode.y, 175f, dt)
                    } else {
                        val runner = aiUnits.firstOrNull { it.operatorClass == OperatorClass.CORREDOR } ?: player
                        steerTowards(ai, runner.x, runner.y, 185f, dt)
                    }
                }
                OperatorClass.CORREDOR -> {
                    // Evade police & periodically drop fire spark
                    val t = elapsedSec * 0.65f + ai.id
                    val wx = 820f + cos(t) * 580f
                    val wy = 315f + if (sin(t * 0.7f) > 0f) 330f else 0f
                    steerTowards(ai, wx, wy, 205f, dt)
                    if (frameTick % 120 == 0) {
                        val gx = (ai.x / (WORLD_W / GRID_COLS)).toInt().coerceIn(0, GRID_COLS - 1)
                        val gy = (ai.y / (WORLD_H / GRID_ROWS)).toInt().coerceIn(0, GRID_ROWS - 1)
                        if (fireGrid[gy * GRID_COLS + gx] < 0.1f && countActiveFires() < 9) {
                            ignite(gx, gy, 0.42f)
                            syndicateScore += 25
                        }
                    }
                    syndicateScore += if (frameTick % 90 == 0) 3 else 0
                }
            }
            ai.inTunnel = ai.x in TUNNEL_X1..TUNNEL_X2 && abs(ai.y - TUNNEL_Y) < TUNNEL_H * 0.55f
        }
    }

    private fun steerTowards(unit: WorldVehicle, tx: Float, ty: Float, targetSpeed: Float, dt: Float) {
        val desiredAngle = atan2(ty - unit.y, tx - unit.x)
        var diff = desiredAngle - unit.angle
        while (diff > PI) diff -= (2 * PI).toFloat()
        while (diff < -PI) diff += (2 * PI).toFloat()
        unit.angle += diff.coerceIn(-2.4f * dt, 2.4f * dt)
        unit.speed = targetSpeed
        val nx = (unit.x + cos(unit.angle) * unit.speed * dt).coerceIn(48f, WORLD_W - 48f)
        val ny = (unit.y + sin(unit.angle) * unit.speed * dt).coerceIn(48f, WORLD_H - 48f)
        if (!collidesBuilding(nx, ny, 20f)) {
            unit.x = nx
            unit.y = ny
        } else {
            unit.angle += 1.4f * dt
        }
    }

    private fun updateTrafficFsm(dt: Float) {
        trafficPool.forEach { npc ->
            if (!npc.active) return@forEach
            val distPlayer = hypot(npc.x - player.x, npc.y - player.y)
            val nearFire = isNearActiveFire(npc.x, npc.y, 120f)
            val nearBarricade = barricadePool.any { it.active && hypot(it.x - npc.x, it.y - npc.y) < 90f }

            npc.fsmState = when {
                nearBarricade -> TrafficFsmState.ABANDONED
                nearFire -> TrafficFsmState.PANIC_REVERSE
                player.sirenOn && distPlayer < 165f -> TrafficFsmState.YIELDING_TO_SIREN
                else -> TrafficFsmState.CRUISING
            }

            when (npc.fsmState) {
                TrafficFsmState.CRUISING -> {
                    npc.x += cos(npc.angle) * npc.speed * dt
                    npc.y += (npc.laneY - npc.y) * 2.5f * dt
                }
                TrafficFsmState.YIELDING_TO_SIREN -> {
                    npc.x += cos(npc.angle) * npc.speed * 0.35f * dt
                    val pullOffset = if (npc.y < player.y) -24f else 24f
                    npc.y += pullOffset * dt
                }
                TrafficFsmState.PANIC_REVERSE -> {
                    npc.x -= cos(npc.angle) * npc.speed * 0.65f * dt
                }
                TrafficFsmState.ABANDONED -> {
                    // Dead stop
                }
            }

            if (npc.x > WORLD_W + 30f) npc.x = -25f
            if (npc.x < -30f) npc.x = WORLD_W + 25f
        }
    }

    private fun updateFireGrid(dt: Float) {
        fireSpreadTimer += dt
        if (fireSpreadTimer >= 3.2f) {
            fireSpreadTimer = 0f
            val cw = WORLD_W / GRID_COLS
            val ch = WORLD_H / GRID_ROWS
            for (r in 0 until GRID_ROWS) {
                for (c in 0 until GRID_COLS) {
                    val idx = r * GRID_COLS + c
                    val v = fireGrid[idx]
                    if (v > 0.25f) {
                        fireGrid[idx] = (v + 0.08f).coerceAtMost(1.0f)
                        // Emit rising smoke particle along wind vector
                        spawnParticle(
                            c * cw + cw * 0.5f,
                            r * ch + ch * 0.5f,
                            windX * 36f + (-8..8).random(),
                            windY * 36f - 18f,
                            1.5f, 18f + v * 12f, 1,
                        )
                        if (v > 0.65f && countActiveFires() < 16) {
                            val nc = (c + if (windX > 0.2f) 1 else if (windX < -0.2f) -1 else 0).coerceIn(0, GRID_COLS - 1)
                            val nr = (r + if (windY > 0.2f) 1 else if (windY < -0.2f) -1 else 0).coerceIn(0, GRID_ROWS - 1)
                            val nIdx = nr * GRID_COLS + nc
                            if (fireGrid[nIdx] < 0.08f) {
                                fireGrid[nIdx] = 0.22f
                            }
                        }
                    }
                }
            }
        }
    }

    private fun updateEvidenceNodes(dt: Float) {
        evidenceNodes.forEach { node ->
            if (node.captured) return@forEach
            val distPlayer = hypot(player.x - node.x, player.y - node.y)
            val distAi = aiUnits.filter { it.operatorClass == OperatorClass.POLICIAL }.minOfOrNull { hypot(it.x - node.x, it.y - node.y) } ?: 999f
            if (distPlayer < 75f || distAi < 75f) {
                node.progress = (node.progress + dt * 0.55f).coerceAtMost(1f)
                if (node.progress >= 1f) {
                    node.captured = true
                    policeScore += 180
                    repeat(10) {
                        spawnParticle(node.x, node.y, (-65..65).random().toFloat(), (-65..65).random().toFloat(), 0.55f, 6f, 0)
                    }
                }
            }
        }
    }

    private fun updatePropCollisions() {
        hydrants.forEach { h ->
            if (!h.broken && hypot(player.x - h.x, player.y - h.y) < 30f && abs(player.speed) > 45f) {
                h.broken = true
                repeat(10) {
                    spawnParticle(h.x, h.y, (-80..80).random().toFloat(), (-100..20).random().toFloat(), 0.7f, 8f, 0)
                }
            }
        }
        streetlights.forEach { l ->
            if (!l.knockedDown && hypot(player.x - l.x, player.y - l.y) < 28f && abs(player.speed) > 55f) {
                l.knockedDown = true
                repeat(8) {
                    spawnParticle(l.x, l.y, (-110..110).random().toFloat(), (-110..110).random().toFloat(), 0.4f, 4f, 3)
                }
            }
        }
        // Barricade interception of Syndicate AI
        aiUnits.filter { it.operatorClass == OperatorClass.CORREDOR }.forEach { runner ->
            barricadePool.forEach { b ->
                if (b.active && hypot(runner.x - b.x, runner.y - b.y) < 42f) {
                    b.hp -= 35f
                    if (b.hp <= 0f) b.active = false
                    runner.angle += 2.2f
                    policeScore += 45
                }
            }
        }
    }

    private fun updateParticles(dt: Float) {
        particlePool.forEach { p ->
            if (!p.active) return@forEach
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.life += dt
            if (p.life >= p.maxLife) p.active = false
        }
    }

    private fun deployBarricade(x: Float, y: Float, angle: Float) {
        val b = barricadePool[barricadeCursor % barricadePool.size]
        barricadeCursor++
        b.active = true
        b.x = x.coerceIn(48f, WORLD_W - 48f)
        b.y = y.coerceIn(48f, WORLD_H - 48f)
        b.angle = angle
        b.hp = 100f
    }

    private fun spawnParticle(x: Float, y: Float, vx: Float, vy: Float, maxLife: Float, size: Float, kind: Int) {
        val p = particlePool[particleCursor % particlePool.size]
        particleCursor++
        p.active = true
        p.x = x
        p.y = y
        p.vx = vx
        p.vy = vy
        p.life = 0f
        p.maxLife = maxLife
        p.size = size
        p.kind = kind
    }

    private fun ignite(col: Int, row: Int, intensity: Float) {
        if (col in 0 until GRID_COLS && row in 0 until GRID_ROWS) {
            fireGrid[row * GRID_COLS + col] = intensity.coerceIn(0f, 1f)
        }
    }

    private fun extinguishNear(wx: Float, wy: Float, radius: Float, amount: Float) {
        val cw = WORLD_W / GRID_COLS
        val ch = WORLD_H / GRID_ROWS
        for (r in 0 until GRID_ROWS) {
            for (c in 0 until GRID_COLS) {
                val idx = r * GRID_COLS + c
                val v = fireGrid[idx]
                if (v <= 0f) continue
                val cx = c * cw + cw * 0.5f
                val cy = r * ch + ch * 0.5f
                if (hypot(cx - wx, cy - wy) <= radius) {
                    val nv = (v - amount).coerceAtLeast(0f)
                    fireGrid[idx] = nv
                    if (v > 0f && nv <= 0f) {
                        fireScore += 120
                    } else {
                        fireScore += if (frameTick % 12 == 0) 2 else 0
                    }
                }
            }
        }
    }

    private fun isNearActiveFire(wx: Float, wy: Float, radius: Float): Boolean {
        val cw = WORLD_W / GRID_COLS
        val ch = WORLD_H / GRID_ROWS
        for (r in 0 until GRID_ROWS) {
            for (c in 0 until GRID_COLS) {
                if (fireGrid[r * GRID_COLS + c] > 0.15f) {
                    val cx = c * cw + cw * 0.5f
                    val cy = r * ch + ch * 0.5f
                    if (hypot(cx - wx, cy - wy) <= radius) return true
                }
            }
        }
        return false
    }

    private fun findStrongestFire(): Pair<Float, Float>? {
        val cw = WORLD_W / GRID_COLS
        val ch = WORLD_H / GRID_ROWS
        var best = 0f
        var pos: Pair<Float, Float>? = null
        for (r in 0 until GRID_ROWS) {
            for (c in 0 until GRID_COLS) {
                val v = fireGrid[r * GRID_COLS + c]
                if (v > best) {
                    best = v
                    pos = (c * cw + cw * 0.5f) to (r * ch + ch * 0.5f)
                }
            }
        }
        return pos
    }

    private fun countActiveFires(): Int = fireGrid.count { it > 0.1f }

    private fun computeWaterPressure(): Int {
        val broken = hydrants.count { it.broken }
        return (100 - broken * 14).coerceAtLeast(22)
    }

    private fun collidesBuilding(x: Float, y: Float, pad: Float): Boolean {
        return buildings.any { b ->
            x + pad > b.x && x - pad < b.x + b.w && y + pad > b.y && y - pad < b.y + b.h
        }
    }

    private fun buildSnapshot(): SimulationSnapshot {
        val fires = countActiveFires()
        val captured = evidenceNodes.count { it.captured }
        val objective = when {
            finished -> "Operação encerrada — Dossiê atualizado!"
            player.operatorClass == OperatorClass.BOMBEIRO -> "Conter $fires foco(s) químico(s) — Pressão hidráulica ${computeWaterPressure()}%"
            player.operatorClass == OperatorClass.POLICIAL -> "Provas coletadas $captured/${evidenceNodes.size} — Bloqueie o Corvo"
            else -> "Evite bloqueios policiais e mantenha o Sindicato à frente"
        }
        return SimulationSnapshot(
            worldWidth = WORLD_W,
            worldHeight = WORLD_H,
            timeRemainingSec = timeRemaining,
            policeScore = policeScore,
            fireScore = fireScore,
            syndicateScore = syndicateScore,
            activeObjective = objective,
            player = player.copy(),
            aiUnits = aiUnits.map { it.copy() },
            traffic = trafficPool.map { it.copy() },
            fireGrid = fireGrid.copyOf(),
            gridCols = GRID_COLS,
            gridRows = GRID_ROWS,
            windX = windX,
            windY = windY,
            particles = particlePool.filter { it.active }.map { it.copy() },
            barricades = barricadePool.filter { it.active }.map { it.copy() },
            hydrants = hydrants.map { it.copy() },
            streetlights = streetlights.map { it.copy() },
            evidenceNodes = evidenceNodes.map { it.copy() },
            buildings = buildings,
            oilSlicks = oilSlicks,
            waterPressurePercent = computeWaterPressure(),
            evidencesCaptured = captured,
            activeFiresCount = fires,
            dayCycle = currentRules.dayCycle,
            rainPhase = rainPhase,
            sirenPhase = sirenPhase,
            finished = finished,
            moralOutcome = if (activeActNumber == 3) "CAPTURAR" else "NONE",
            tunnelStartX = TUNNEL_X1,
            tunnelEndX = TUNNEL_X2,
            tunnelY = TUNNEL_Y,
            tunnelH = TUNNEL_H,
            frameTick = frameTick,
        )
    }
}
