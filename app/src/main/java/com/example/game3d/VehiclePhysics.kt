package com.example.game3d

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

enum class SurfaceType { DRY_ASPHALT, WET_ASPHALT, OIL_SLICK, SIDEWALK_CURB }

data class VehiclePhysicsResult(
    val driftedThisFrame: Boolean,
    val slipIntensity: Float,
    val hitWallOrCurbBump: Float,
    val rearLeftWorldX: Float,
    val rearLeftWorldZ: Float,
    val rearRightWorldX: Float,
    val rearRightWorldZ: Float,
    val tireSmokeEmit: Boolean,
)

/**
 * Arcade-Sim ("Simcade") Vehicle Dynamics Engine tuned for mobile touch feel:
 * - 4-Wheel Independent Raycast Suspension (queries curb/ramp heights under FL, FR, RL, RR)
 * - Spring-Damper bounce + Anti-Roll Bar (prevents SUVs/Firetrucks from tipping over)
 * - Weight Transfer (nose-dive on braking, squat on acceleration) & High-Speed Downforce
 * - Low Center of Mass Offset for planted, joyful cornering
 * - Lateral Grip / Slip Ratio Curve differentiated across Dry Asphalt, Wet Asphalt & Oil Slicks
 */
object VehiclePhysicsEngine {
    // Low CoM tuning & anti-roll stiffness per vehicle class
    private fun suspensionStiffness(kind: Int): Float = when (kind) {
        1 -> 34f // Fire truck (heavier spring)
        2 -> 42f // Sports runner coupe (stiffer)
        else -> 36f // Police SUV / Civil sedan / Van
    }

    private fun antiRollFactor(kind: Int): Float = when (kind) {
        1 -> 0.85f // Heavy stabilizer bar so fire truck never flips
        2 -> 0.92f // Coupe corners flat
        else -> 0.88f
    }

    fun stepVehicle(
        v: Vehicle3D,
        dt: Float,
        throttle: Float,
        steerInput: Float, // +1 left, -1 right
        handbrake: Boolean,
        nitroBoost: Boolean,
        surface: SurfaceType,
        groundAt: (Float, Float) -> Float,
    ): VehiclePhysicsResult {
        val fwdX = sin(v.yawRad)
        val fwdZ = cos(v.yawRad)
        val rightX = -cos(v.yawRad)
        val rightZ = sin(v.yawRad)

        // Decompose current world velocity into forward & lateral components
        var vFwd = v.velX * fwdX + v.velZ * fwdZ
        var vLat = v.velX * rightX + v.velZ * rightZ

        // Surface-differentiated tire grip / slip ratio curves!
        val baseGrip = when (surface) {
            SurfaceType.DRY_ASPHALT -> 9.4f
            SurfaceType.WET_ASPHALT -> 5.8f
            SurfaceType.OIL_SLICK -> 1.85f
            SurfaceType.SIDEWALK_CURB -> 6.8f
        }
        val classGripBonus = when (v.kind) {
            2 -> 1.22f // Coupe sticks better
            1 -> 0.82f // Fire truck heavier drift
            else -> 1.0f
        }
        val handbrakeGripMult = if (handbrake) 0.24f else 1.0f
        val effectiveLatGrip = baseGrip * classGripBonus * handbrakeGripMult

        // Acceleration / Braking with Weight Transfer
        val boostMult = if (nitroBoost) 1.48f else 1.0f
        val maxSpeed = (when (v.kind) { 1 -> 24f; 2 -> 37f; else -> 30f }) * boostMult
        val accelRate = (when (v.kind) { 1 -> 17f; 2 -> 30f; else -> 23f }) * boostMult

        var accelSigned = 0f
        if (handbrake) {
            // Handbrake locks rear wheels strongly while keeping steering responsive for drift!
            val brakeDecel = 18f * dt
            vFwd = when {
                vFwd > brakeDecel -> vFwd - brakeDecel
                vFwd < -brakeDecel -> vFwd + brakeDecel
                else -> 0f
            }
            accelSigned = -14f * (if (vFwd >= 0f) 1f else -1f)
        } else if (abs(throttle) > 0.05f) {
            // Extra braking bite when reversing against current motion
            val braking = (throttle * vFwd < -0.5f)
            val force = if (braking) 34f else accelRate
            vFwd += throttle * force * dt
            accelSigned = throttle * force
        } else {
            // Rolling drag + aerodynamic downforce resistance
            val drag = (1.6f + abs(vFwd) * 0.04f) * dt
            vFwd *= (1f - drag).coerceAtLeast(0f)
        }
        vFwd = vFwd.coerceIn(-14f, maxSpeed)

        // Speed-sensitive Simcade steering with gentle drift counter-steer feel
        val speedNorm = (abs(vFwd) / 7.5f).coerceIn(0f, 1f)
        val highSpeedStability = 1f - (abs(vFwd) / 62f).coerceIn(0f, 0.36f)
        val dirSign = if (vFwd >= -0.2f) 1f else -1f
        val driftYawBoost = if (handbrake && abs(vFwd) > 5f) 1.38f else 1.0f
        val turnRate = 2.45f * dirSign * speedNorm * highSpeedStability * driftYawBoost
        v.yawRad = Math3D.normalizeAngleRad(v.yawRad + steerInput * turnRate * dt)

        // Recompute basis after yaw update
        val nFwdX = sin(v.yawRad)
        val nFwdZ = cos(v.yawRad)
        val nRightX = -cos(v.yawRad)
        val nRightZ = sin(v.yawRad)

        // Lateral slip decay (realistic tire grip curve: low grip = juicy slide!)
        vLat *= (1f - effectiveLatGrip * dt).coerceIn(0f, 1f)

        // Slip ratio calculation for tire screech, smoke puffs & asphalt skid decals
        val slipRatio = if (abs(vFwd) > 2.5f) (abs(vLat) / (abs(vFwd) + 3f)).coerceIn(0f, 1.5f) else 0f
        val isDrifting = (handbrake && abs(vFwd) > 4.5f) || slipRatio > 0.24f || (surface == SurfaceType.OIL_SLICK && abs(vLat) > 1.8f)

        // Update world velocity
        v.velX = nFwdX * vFwd + nRightX * vLat
        v.velZ = nFwdZ * vFwd + nRightZ * vLat
        v.speed = vFwd
        v.steerVisualDeg = lerp(v.steerVisualDeg, steerInput * 28f, dt * 14f)
        v.wheelSpinDeg = (v.wheelSpinDeg + vFwd * dt * 125f) % 360f

        // 4-Wheel Independent Raycast Suspension sampling terrain height (curbs, bumps, ramps!)
        val halfW = if (v.kind == 1) 1.05f else 0.88f
        val halfL = if (v.kind == 1) 2.5f else 1.6f
        val flX = v.x + nRightX * (-halfW) + nFwdX * halfL
        val flZ = v.z + nRightZ * (-halfW) + nFwdZ * halfL
        val frX = v.x + nRightX * halfW + nFwdX * halfL
        val frZ = v.z + nRightZ * halfW + nFwdZ * halfL
        val rlX = v.x + nRightX * (-halfW) - nFwdX * halfL
        val rlZ = v.z + nRightZ * (-halfW) - nFwdZ * halfL
        val rrX = v.x + nRightX * halfW - nFwdX * halfL
        val rrZ = v.z + nRightZ * halfW - nFwdZ * halfL

        val hFL = groundAt(flX, flZ)
        val hFR = groundAt(frX, frZ)
        val hRL = groundAt(rlX, rlZ)
        val hRR = groundAt(rrX, rrZ)
        val avgGround = (hFL + hFR + hRL + hRR) * 0.25f

        // High-speed aerodynamic downforce gently lowers chassis ride height!
        val downforceDrop = ((abs(vFwd) / maxSpeed).coerceIn(0f, 1f)) * (if (v.kind == 2) 0.11f else 0.05f)
        val targetHeight = avgGround - downforceDrop
        val stiff = suspensionStiffness(v.kind)
        val springForce = (targetHeight - v.chassisYOffset) * stiff
        v.suspVelY = (v.suspVelY + springForce * dt) * (1f - 7.8f * dt).coerceAtLeast(0f)
        v.chassisYOffset += v.suspVelY * dt

        // Detect curb bump impact energy for micro screen-shake
        val bumpDelta = abs(targetHeight - v.chassisYOffset)
        val curbBump = if (bumpDelta > 0.06f && abs(vFwd) > 4f) (bumpDelta * abs(vFwd) * 0.08f).coerceAtMost(0.45f) else 0f

        // Weight Transfer (Pitch: nose dives on brake, squats on gas!) + terrain slope
        val slopePitchDeg = (((hFL + hFR) - (hRL + hRR)) * 0.5f) * -28f
        val transferPitchDeg = (-accelSigned * 0.16f).coerceIn(-5.2f, 5.2f)
        val targetPitch = slopePitchDeg + transferPitchDeg
        v.pitchDeg = lerp(v.pitchDeg, targetPitch, dt * 8.5f)

        // Body Roll with Anti-Roll Bar & Low Center of Mass (leans cleanly, never flips!)
        val antiRoll = antiRollFactor(v.kind)
        val slopeRollDeg = (((hFR + hRR) - (hFL + hRL)) * 0.5f) * 26f
        val lateralG = (vLat * 0.55f + steerInput * speedNorm * 3.8f) * (1.35f - antiRoll * 0.7f)
        val targetRoll = (slopeRollDeg + lateralG).coerceIn(-8.5f, 8.5f)
        v.rollDeg = lerp(v.rollDeg, targetRoll, dt * 9.0f)

        // Individual wheel suspension compression visual offsets
        v.wheelSuspFL = hFL - avgGround
        v.wheelSuspFR = hFR - avgGround
        v.wheelSuspRL = hRL - avgGround
        v.wheelSuspRR = hRR - avgGround

        return VehiclePhysicsResult(
            driftedThisFrame = isDrifting,
            slipIntensity = slipRatio,
            hitWallOrCurbBump = curbBump,
            rearLeftWorldX = rlX,
            rearLeftWorldZ = rlZ,
            rearRightWorldX = rrX,
            rearRightWorldZ = rrZ,
            tireSmokeEmit = isDrifting && (surface == SurfaceType.DRY_ASPHALT || handbrake),
        )
    }

    private fun lerp(a: Float, b: Float, t: Float): Float = a + (b - a) * t.coerceIn(0f, 1f)
}
