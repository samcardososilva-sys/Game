package com.example.game3d

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

enum class CharAnimState { IDLE, WALK, RUN, JUMP, DODGE, ENTERING_CAR, HOLDING_HOSE, RAGDOLL }

/**
 * Full character dynamic rig state supporting:
 * - Animation State Machine with smooth Blend Tree weights
 * - Root Motion coupled stride phase (prevents feet sliding/skating)
 * - Foot IK ground height offsets (curbs, ramps, uneven surfaces)
 * - Hand IK target blend (hose spraying / steering / braced run)
 * - Ragdoll physics for heavy vehicle impacts or blasts
 * - Coyote Time & Input Buffering for crisp mobile touch responsiveness
 */
data class CharacterRigState(
    var animState: CharAnimState = CharAnimState.IDLE,
    var idleWeight: Float = 1f,
    var walkWeight: Float = 0f,
    var runWeight: Float = 0f,
    var actionWeight: Float = 0f,
    var stridePhase: Float = 0f, // Root-motion coupled phase (radians)
    var leftFootPitchDeg: Float = 0f,
    var rightFootPitchDeg: Float = 0f,
    var leftKneePitchDeg: Float = 0f,
    var rightKneePitchDeg: Float = 0f,
    var leftFootYOffset: Float = 0f,
    var rightFootYOffset: Float = 0f,
    var leftArmPitchDeg: Float = 0f,
    var rightArmPitchDeg: Float = 0f,
    var torsoPitchDeg: Float = 0f,
    var torsoRollDeg: Float = 0f,
    var hipHeightOffset: Float = 0f,
    var isHoldingHose: Boolean = false,
    // Vertical kinematics + Coyote Time
    var y: Float = 0f,
    var vy: Float = 0f,
    var grounded: Boolean = true,
    var coyoteTimer: Float = 0f,
    // Input buffering timers (mobile touch responsiveness!)
    var jumpBufferTimer: Float = 0f,
    var dodgeBufferTimer: Float = 0f,
    var actionBufferTimer: Float = 0f,
    var enterCarBufferTimer: Float = 0f,
    var dodgeCooldown: Float = 0f,
    var dodgeTimer: Float = 0f,
    var enterCarTimer: Float = 0f,
    var pendingVehicleId: Int = -1,
    // Ragdoll state (for pedestrians or hero hit by high-speed impact!)
    var ragdollActive: Boolean = false,
    var ragdollTimer: Float = 0f,
    var ragdollVx: Float = 0f,
    var ragdollVy: Float = 0f,
    var ragdollVz: Float = 0f,
    var ragdollRotX: Float = 0f,
    var ragdollRotZ: Float = 0f,
    var ragdollSpinX: Float = 0f,
    var ragdollSpinZ: Float = 0f,
)

object CharacterAnimator {
    private const val GRAVITY = 22.0f
    private const val JUMP_VELOCITY = 8.4f
    const val COYOTE_WINDOW = 0.16f
    const val INPUT_BUFFER_WINDOW = 0.22f
    private const val WALK_STRIDE_LENGTH = 1.65f
    private const val RUN_STRIDE_LENGTH = 2.35f

    fun triggerRagdoll(rig: CharacterRigState, impX: Float, impZ: Float, power: Float) {
        rig.ragdollActive = true
        rig.ragdollTimer = 2.6f + (power * 0.1f).coerceAtMost(1.8f)
        rig.animState = CharAnimState.RAGDOLL
        rig.ragdollVx = impX * power
        rig.ragdollVz = impZ * power
        rig.ragdollVy = 4.2f + (power * 0.35f).coerceAtMost(4.5f)
        rig.ragdollSpinX = 240f + power * 18f
        rig.ragdollSpinZ = (if (impX >= 0f) 1f else -1f) * (160f + power * 14f)
        rig.grounded = false
    }

    /**
     * Advances character vertical kinematics, coyote time, input buffers,
     * root-motion coupled stride phase, blend tree weights, and analytic Foot/Hand IK.
     */
    fun stepCharacterRig(
        rig: CharacterRigState,
        dt: Float,
        x: Float,
        z: Float,
        yawRad: Float,
        distanceMoved: Float,
        planarSpeed: Float,
        isSprinting: Boolean,
        isHoldingHose: Boolean,
        groundAt: (Float, Float) -> Float,
    ): Float {
        // Decay input buffers smoothly
        rig.jumpBufferTimer = max(0f, rig.jumpBufferTimer - dt)
        rig.dodgeBufferTimer = max(0f, rig.dodgeBufferTimer - dt)
        rig.actionBufferTimer = max(0f, rig.actionBufferTimer - dt)
        rig.enterCarBufferTimer = max(0f, rig.enterCarBufferTimer - dt)
        rig.dodgeCooldown = max(0f, rig.dodgeCooldown - dt)
        rig.dodgeTimer = max(0f, rig.dodgeTimer - dt)
        rig.isHoldingHose = isHoldingHose

        if (rig.ragdollActive) {
            rig.ragdollTimer -= dt
            rig.ragdollVy -= GRAVITY * dt
            rig.y += rig.ragdollVy * dt
            rig.ragdollVx *= (1f - 1.4f * dt).coerceAtLeast(0f)
            rig.ragdollVz *= (1f - 1.4f * dt).coerceAtLeast(0f)
            rig.ragdollRotX += rig.ragdollSpinX * dt
            rig.ragdollRotZ += rig.ragdollSpinZ * dt
            val gH = groundAt(x, z)
            if (rig.y <= gH) {
                rig.y = gH
                if (abs(rig.ragdollVy) > 2.2f) {
                    rig.ragdollVy = -rig.ragdollVy * 0.36f
                    rig.ragdollSpinX *= 0.55f
                    rig.ragdollSpinZ *= 0.55f
                } else {
                    rig.ragdollVy = 0f
                    rig.ragdollVx *= (1f - 6.5f * dt).coerceAtLeast(0f)
                    rig.ragdollVz *= (1f - 6.5f * dt).coerceAtLeast(0f)
                    // Settle naturally flat on the asphalt
                    rig.ragdollRotX = lerpFloat(rig.ragdollRotX % 360f, 90f, dt * 6f)
                    rig.ragdollRotZ = lerpFloat(rig.ragdollRotZ % 360f, 0f, dt * 6f)
                }
            }
            // Limp ragdoll limb angles
            rig.leftFootPitchDeg = sin(rig.ragdollRotX * 0.04f) * 38f
            rig.rightFootPitchDeg = -sin(rig.ragdollRotX * 0.04f) * 32f
            rig.leftArmPitchDeg = -65f + cos(rig.ragdollRotZ * 0.05f) * 28f
            rig.rightArmPitchDeg = 55f - cos(rig.ragdollRotZ * 0.05f) * 26f
            rig.torsoPitchDeg = rig.ragdollRotX
            rig.torsoRollDeg = rig.ragdollRotZ
            if (rig.ragdollTimer <= 0f) {
                rig.ragdollActive = false
                rig.ragdollRotX = 0f
                rig.ragdollRotZ = 0f
                rig.torsoPitchDeg = 0f
                rig.torsoRollDeg = 0f
                rig.animState = CharAnimState.IDLE
            }
            return gH
        }

        // Ground height + Coyote Time
        val centerGround = groundAt(x, z)
        if (rig.grounded) {
            rig.coyoteTimer = COYOTE_WINDOW
            rig.y = lerpFloat(rig.y, centerGround, dt * 22f)
        } else {
            rig.coyoteTimer = max(0f, rig.coyoteTimer - dt)
        }

        // Buffered Jump execution with Coyote Time grace window!
        if (rig.jumpBufferTimer > 0f && rig.coyoteTimer > 0f) {
            rig.vy = JUMP_VELOCITY
            rig.grounded = false
            rig.coyoteTimer = 0f
            rig.jumpBufferTimer = 0f
            rig.animState = CharAnimState.JUMP
        }

        // Gravity & landing snap
        if (!rig.grounded || rig.y > centerGround + 0.03f) {
            rig.vy -= GRAVITY * dt
            rig.y += rig.vy * dt
            if (rig.y <= centerGround) {
                rig.y = centerGround
                rig.vy = 0f
                rig.grounded = true
            }
        } else {
            rig.y = centerGround
        }

        // Determine target Animation State Machine state
        val targetState = when {
            rig.enterCarTimer > 0f -> CharAnimState.ENTERING_CAR
            rig.dodgeTimer > 0f -> CharAnimState.DODGE
            !rig.grounded -> CharAnimState.JUMP
            isHoldingHose -> CharAnimState.HOLDING_HOSE
            planarSpeed > 7.2f || (isSprinting && planarSpeed > 2.5f) -> CharAnimState.RUN
            planarSpeed > 0.35f -> CharAnimState.WALK
            else -> CharAnimState.IDLE
        }
        rig.animState = targetState

        // Blend Tree smooth cross-fades (eliminates robotic snapping!)
        val blendSpeed = dt * 10.5f
        rig.idleWeight = lerpFloat(rig.idleWeight, if (targetState == CharAnimState.IDLE) 1f else 0f, blendSpeed)
        rig.walkWeight = lerpFloat(rig.walkWeight, if (targetState == CharAnimState.WALK) 1f else 0f, blendSpeed)
        rig.runWeight = lerpFloat(rig.runWeight, if (targetState == CharAnimState.RUN) 1f else 0f, blendSpeed)
        rig.actionWeight = lerpFloat(rig.actionWeight, if (isHoldingHose || targetState == CharAnimState.DODGE) 1f else 0f, blendSpeed)

        // Root Motion coupling: advance stride phase strictly from real displacement so feet match asphalt!
        val strideLen = if (targetState == CharAnimState.RUN) RUN_STRIDE_LENGTH else WALK_STRIDE_LENGTH
        if (rig.grounded && distanceMoved > 0.001f) {
            rig.stridePhase = (rig.stridePhase + (distanceMoved / strideLen) * (PI * 2.0).toFloat()) % (PI * 2.0).toFloat()
        } else if (targetState == CharAnimState.IDLE) {
            // Subtle breathing idle sway
            rig.stridePhase = (rig.stridePhase + dt * 1.8f) % (PI * 2.0).toFloat()
        }

        // Compute blended limb angles
        val moveAmp = (rig.walkWeight * 26f + rig.runWeight * 46f).coerceIn(0f, 52f)
        val strideSin = sin(rig.stridePhase)
        val strideCos = cos(rig.stridePhase)

        var targetLeftLeg = strideSin * moveAmp
        var targetRightLeg = -strideSin * moveAmp
        var targetLeftKnee = max(0f, -strideCos) * (rig.walkWeight * 20f + rig.runWeight * 42f)
        var targetRightKnee = max(0f, strideCos) * (rig.walkWeight * 20f + rig.runWeight * 42f)
        var targetLeftArm = -strideSin * moveAmp * 0.9f
        var targetRightArm = strideSin * moveAmp * 0.9f
        var targetTorsoPitch = rig.walkWeight * 5f + rig.runWeight * 16f
        var targetTorsoRoll = strideSin * (rig.walkWeight * 2.5f + rig.runWeight * 5f)
        var targetHipOffset = abs(strideSin) * (rig.walkWeight * 0.04f + rig.runWeight * 0.09f)

        // Airborne jump tuck pose
        if (targetState == CharAnimState.JUMP) {
            targetLeftLeg = -22f
            targetRightLeg = 28f
            targetLeftKnee = 36f
            targetRightKnee = 22f
            targetLeftArm = -42f
            targetRightArm = -38f
            targetTorsoPitch = 10f
            targetHipOffset = 0.05f
        } else if (targetState == CharAnimState.DODGE) {
            targetTorsoPitch = 34f
            targetTorsoRoll = 18f
            targetLeftArm = -55f
            targetRightArm = -55f
            targetHipOffset = -0.18f
        } else if (targetState == CharAnimState.ENTERING_CAR) {
            targetTorsoPitch = 22f
            targetRightArm = -62f
            targetHipOffset = -0.16f
        }

        // Hand IK override when gripping water cannon / tactical hose nozzle!
        if (isHoldingHose) {
            targetLeftArm = -68f
            targetRightArm = -74f
            targetTorsoPitch = 8f
            targetTorsoRoll = 0f
        }

        // Analytic Foot IK: sample ground height under Left & Right feet independently (curbs & ramps!)
        val rX = cos(yawRad)
        val rZ = -sin(yawRad)
        val fX = sin(yawRad)
        val fZ = cos(yawRad)
        val leftGround = groundAt(x - rX * 0.17f + fX * (strideSin * 0.18f), z - rZ * 0.17f + fZ * (strideSin * 0.18f))
        val rightGround = groundAt(x + rX * 0.17f - fX * (strideSin * 0.18f), z + rZ * 0.17f - fZ * (strideSin * 0.18f))
        val ikLeftOffset = (leftGround - centerGround).coerceIn(-0.35f, 0.45f)
        val ikRightOffset = (rightGround - centerGround).coerceIn(-0.35f, 0.45f)
        // Pelvis drops subtly so stretched foot still plants firmly on slope/curb!
        val ikPelvisDrop = min(ikLeftOffset, ikRightOffset).coerceAtMost(0f) * 0.55f

        val smooth = (dt * 14f).coerceAtMost(1f)
        rig.leftFootPitchDeg = lerpFloat(rig.leftFootPitchDeg, targetLeftLeg, smooth)
        rig.rightFootPitchDeg = lerpFloat(rig.rightFootPitchDeg, targetRightLeg, smooth)
        rig.leftKneePitchDeg = lerpFloat(rig.leftKneePitchDeg, targetLeftKnee, smooth)
        rig.rightKneePitchDeg = lerpFloat(rig.rightKneePitchDeg, targetRightKnee, smooth)
        rig.leftArmPitchDeg = lerpFloat(rig.leftArmPitchDeg, targetLeftArm, smooth)
        rig.rightArmPitchDeg = lerpFloat(rig.rightArmPitchDeg, targetRightArm, smooth)
        rig.torsoPitchDeg = lerpFloat(rig.torsoPitchDeg, targetTorsoPitch, smooth)
        rig.torsoRollDeg = lerpFloat(rig.torsoRollDeg, targetTorsoRoll, smooth)
        rig.hipHeightOffset = lerpFloat(rig.hipHeightOffset, targetHipOffset + ikPelvisDrop, smooth)
        rig.leftFootYOffset = lerpFloat(rig.leftFootYOffset, ikLeftOffset, smooth)
        rig.rightFootYOffset = lerpFloat(rig.rightFootYOffset, ikRightOffset, smooth)

        return centerGround
    }

    /** Compute forward yaw from vector safely */
    fun headingFromVector(dx: Float, dz: Float): Float = atan2(dx, dz)

    private fun lerpFloat(a: Float, b: Float, t: Float): Float = a + (b - a) * t.coerceIn(0f, 1f)
}
