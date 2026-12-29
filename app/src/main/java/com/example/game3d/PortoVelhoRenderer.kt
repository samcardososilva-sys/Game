package com.example.game3d

import android.opengl.GLES20
import android.opengl.GLSurfaceView
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Stylized Realism (Mobile AA / Free Fire inspired) OpenGL ES 2.0 Renderer:
 * - Fresnel Rim Lighting (contraluz) on characters & vehicles for sharp mobile readability
 * - Filmic Color Grading / LUT shader approximation (cool rainy night / vibrant crisp day)
 * - Baked Ambient Occlusion (AO) contact shadows under buildings, cars & operators
 * - Ground Decal pass (tire skid marks, fire soot, puddles, iridescent oil slicks)
 * - Dynamic Tactical Avenue Ramp visualizing 4-wheel Raycast Suspension & Foot IK in real time
 * - Articulated Skeleton Rig with Blend Trees, Knee/Hip motion, Hand IK Hose & Ragdoll tumble
 * - Simcade Vehicle Pitch (weight transfer), Roll (anti-roll bar) & turning Front Wheels
 */
class PortoVelhoRenderer(
    private val world: World3DState,
) : GLSurfaceView.Renderer {

    private var program = 0
    private var uMvp = 0
    private var uModel = 0
    private var uColor = 0
    private var uTex = 0
    private var uEmissive = 0
    private var uFogColor = 0
    private var uFogDensity = 0
    private var uLightDir = 0
    private var uAmbient = 0
    private var uSirenPos = 0
    private var uSirenColor = 0
    private var uSirenActive = 0
    private var uCamPos = 0
    private var uRimStrength = 0
    private var uRimColor = 0
    private var uNightGrade = 0
    private var aPos = 0
    private var aNorm = 0
    private var aUv = 0

    private val textures = ProceduralTextureBank()
    private lateinit var boxMesh: GpuMesh
    private lateinit var cylinderMesh: GpuMesh
    private lateinit var sphereMesh: GpuMesh
    private lateinit var carCabinMesh: GpuMesh
    private lateinit var roadMesh: GpuMesh
    private lateinit var flatMesh: GpuMesh
    private lateinit var sidewalkMesh: GpuMesh
    private lateinit var chevronMesh: GpuMesh

    private val projMatrix = FloatArray(16)
    private val viewMatrix = FloatArray(16)
    private val vpMatrix = FloatArray(16)
    private val modelMatrix = FloatArray(16)
    private val mvpMatrix = FloatArray(16)
    private val camPose = FloatArray(6)
    private var aspect = 1.6f

    private var lastFrameNs = System.nanoTime()
    private var fpsCount = 0
    private var fpsWindowStart = System.nanoTime()

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES20.glEnable(GLES20.GL_DEPTH_TEST)
        GLES20.glEnable(GLES20.GL_CULL_FACE)
        GLES20.glEnable(GLES20.GL_BLEND)
        GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA)

        program = buildProgram(VERTEX_SHADER, FRAGMENT_SHADER)
        aPos = GLES20.glGetAttribLocation(program, "aPos")
        aNorm = GLES20.glGetAttribLocation(program, "aNorm")
        aUv = GLES20.glGetAttribLocation(program, "aUv")
        uMvp = GLES20.glGetUniformLocation(program, "uMvp")
        uModel = GLES20.glGetUniformLocation(program, "uModel")
        uColor = GLES20.glGetUniformLocation(program, "uColor")
        uTex = GLES20.glGetUniformLocation(program, "uTex")
        uEmissive = GLES20.glGetUniformLocation(program, "uEmissive")
        uFogColor = GLES20.glGetUniformLocation(program, "uFogColor")
        uFogDensity = GLES20.glGetUniformLocation(program, "uFogDensity")
        uLightDir = GLES20.glGetUniformLocation(program, "uLightDir")
        uAmbient = GLES20.glGetUniformLocation(program, "uAmbient")
        uSirenPos = GLES20.glGetUniformLocation(program, "uSirenPos")
        uSirenColor = GLES20.glGetUniformLocation(program, "uSirenColor")
        uSirenActive = GLES20.glGetUniformLocation(program, "uSirenActive")
        uCamPos = GLES20.glGetUniformLocation(program, "uCamPos")
        uRimStrength = GLES20.glGetUniformLocation(program, "uRimStrength")
        uRimColor = GLES20.glGetUniformLocation(program, "uRimColor")
        uNightGrade = GLES20.glGetUniformLocation(program, "uNightGrade")

        textures.initialize()
        boxMesh = GpuMesh.createBox(1f, 1f)
        cylinderMesh = GpuMesh.createCylinder(16)
        sphereMesh = GpuMesh.createSphere(8, 14)
        carCabinMesh = GpuMesh.createCarCabinMesh()
        roadMesh = GpuMesh.createGroundQuad(1f, 10f)
        flatMesh = GpuMesh.createGroundQuad(1f, 1f)
        sidewalkMesh = GpuMesh.createGroundQuad(4f, 4f)
        chevronMesh = GpuMesh.createChevronMarker()
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        GLES20.glViewport(0, 0, width, height)
        aspect = width.toFloat() / height.coerceAtLeast(1).toFloat()
        Math3D.setPerspective(projMatrix, world.currentFov, aspect, 0.4f, 220f)
    }

    override fun onDrawFrame(gl: GL10?) {
        val nowNs = System.nanoTime()
        val dt = ((nowNs - lastFrameNs) / 1_000_000_000f).coerceIn(0.006f, 0.05f)
        lastFrameNs = nowNs

        fpsCount++
        if (nowNs - fpsWindowStart >= 1_000_000_000L) {
            world.currentFps = fpsCount.coerceIn(1, 60)
            fpsCount = 0
            fpsWindowStart = nowNs
        }

        world.tick(dt)

        val isNight = world.dayCycle == com.example.model.DayCycle.NOITE_CHUVA
        val fogR = if (isNight) 0.06f else 0.56f
        val fogG = if (isNight) 0.11f else 0.72f
        val fogB = if (isNight) 0.19f else 0.90f

        GLES20.glClearColor(fogR, fogG, fogB, 1f)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)

        world.computeCameraPose(camPose)
        Math3D.setPerspective(projMatrix, world.currentFov, aspect, 0.4f, 220f)
        Math3D.setLookAt(viewMatrix, camPose[0], camPose[1], camPose[2], camPose[3], camPose[4], camPose[5])
        Math3D.multiply(vpMatrix, projMatrix, viewMatrix)

        GLES20.glUseProgram(program)
        GLES20.glUniform3f(uFogColor, fogR, fogG, fogB)
        GLES20.glUniform1f(uFogDensity, if (isNight) 0.0128f else 0.0062f)
        GLES20.glUniform3f(uLightDir, 0.42f, 0.84f, 0.34f)
        GLES20.glUniform1f(uAmbient, if (isNight) 0.46f else 0.74f)
        GLES20.glUniform3f(uCamPos, camPose[0], camPose[1], camPose[2])
        GLES20.glUniform1f(uNightGrade, if (isNight) 1.0f else 0.0f)
        GLES20.glUniform1i(uTex, 0)

        // Default Rim off for static terrain/buildings
        setRimLight(0.0f, 0.5f, 0.85f, 1.0f)

        val sirenVehicle = world.vehicles.firstOrNull { it.sirenOn }
        if (sirenVehicle != null) {
            val redPhase = sin(world.sirenTimer) > 0f
            GLES20.glUniform3f(uSirenPos, sirenVehicle.x, 2.2f, sirenVehicle.z)
            if (redPhase) {
                GLES20.glUniform3f(uSirenColor, 1.0f, 0.16f, 0.14f)
            } else {
                GLES20.glUniform3f(uSirenColor, 0.16f, 0.56f, 1.0f)
            }
            GLES20.glUniform1f(uSirenActive, if (isNight) 1.0f else 0.45f)
        } else {
            GLES20.glUniform1f(uSirenActive, 0.0f)
        }

        drawCityGround()
        drawTacticalAvenueRamp()
        drawDecals()
        drawBuildings()
        drawProps()

        // Enable crisp Stylized Realism Rim Lighting on Vehicles & Characters!
        if (isNight) {
            setRimLight(0.82f, 0.28f, 0.78f, 1.0f) // Cool cyan edge rim at night
        } else {
            setRimLight(0.55f, 1.0f, 0.90f, 0.65f) // Warm sunlit rim by day
        }
        drawVehicles()
        drawPedestrians()
        if (!world.inVehicle) {
            // Subtle warm-gold accent rim on hero protagonist so they stand out immediately!
            setRimLight(1.05f, 0.42f, 0.88f, 1.0f)
            drawHeroCharacter()
        }
        setRimLight(0.65f, 0.68f, 0.88f, 1.0f)
        drawHelicopter()

        setRimLight(0.0f, 0f, 0f, 0f)
        drawFires()
        drawMissionMarkers()
        drawParticles()
    }

    private fun setRimLight(strength: Float, r: Float, g: Float, b: Float) {
        GLES20.glUniform1f(uRimStrength, strength)
        GLES20.glUniform3f(uRimColor, r, g, b)
    }

    private fun drawCityGround() {
        drawTextured(flatMesh, textures.grassTex, 0f, -0.05f, 0f, 220f, 1f, 220f, 0.9f, 0.9f, 0.9f, 1f, 0f)

        val blocks = floatArrayOf(-24f, 24f)
        for (bx in blocks) {
            for (bz in blocks) {
                drawTextured(sidewalkMesh, textures.sidewalkTex, bx, 0.14f, bz, 34f, 1f, 34f, 0.95f, 0.95f, 0.98f, 1f, 0f)
                drawBox(textures.whiteTex, bx, 0.04f, bz, 34.4f, 0.20f, 34.4f, 0.44f, 0.48f, 0.54f, 1f, 0f)
            }
        }

        for (road in world.roadCoords) {
            drawTextured(roadMesh, textures.asphaltRoadTex, road, 0.01f, 0f, 14f, 1f, 180f, 1f, 1f, 1f, 1f, 0f)
            Math3D.setTRS(modelMatrix, 0f, 0.012f, road, rotYDeg = 90f, sx = 14f, sy = 1f, sz = 180f)
            drawMeshRaw(roadMesh, textures.asphaltRoadTex, 1f, 1f, 1f, 1f, 0f)
        }

        for (rx in world.roadCoords) {
            for (rz in world.roadCoords) {
                drawTextured(flatMesh, textures.intersectionTex, rx, 0.025f, rz, 14.4f, 1f, 14.4f, 1f, 1f, 1f, 1f, 0f)
            }
        }
    }

    /** Visualizes the smooth avenue overpass/ramp matching World3DState.sampleGroundHeight() */
    private fun drawTacticalAvenueRamp() {
        val segs = 12
        val zStart = 15f
        val zLen = 16f
        val dz = zLen / segs
        for (i in 0 until segs) {
            val z0 = zStart + i * dz
            val zMid = z0 + dz * 0.5f
            val h = world.sampleGroundHeight(0f, zMid)
            val hNext = world.sampleGroundHeight(0f, z0 + dz)
            val hPrev = world.sampleGroundHeight(0f, z0)
            val slopeDeg = Math.toDegrees(kotlin.math.atan2((hPrev - hNext).toDouble(), dz.toDouble())).toFloat()
            Math3D.setTRS(modelMatrix, 0f, h - 0.03f, zMid, rotXDeg = slopeDeg, sx = 13.6f, sy = 0.08f, sz = dz + 0.14f)
            val stripe = if (i == 0 || i == segs - 1) 1f else 0.36f
            drawMeshRaw(boxMesh, textures.whiteTex, if (i == 0 || i == segs - 1) 0.94f else 0.24f, if (i == 0 || i == segs - 1) 0.78f else 0.28f, if (i == 0 || i == segs - 1) 0.18f else 0.34f, 1f, if (stripe > 0.5f) 0.28f else 0.0f)
        }
    }

    /** Dynamic Ground Decal Pass: Tire Skid Marks, Fire Soot, Wet Puddles & Oil Slicks */
    private fun drawDecals() {
        GLES20.glDepthMask(false)
        world.decals.forEach { d ->
            if (!d.active) return@forEach
            val baseY = world.sampleGroundHeight(d.x, d.z) + 0.032f
            when (d.kind) {
                DecalKind.SKID_MARK -> {
                    drawTexturedRot(flatMesh, textures.whiteTex, d.x, baseY, d.z, d.yawDeg, d.sx, 1f, d.sz, 0.06f, 0.07f, 0.09f, d.alpha, 0f)
                }
                DecalKind.SOOT -> {
                    drawTexturedRot(flatMesh, textures.whiteTex, d.x, baseY, d.z, d.yawDeg, d.sx, 1f, d.sz, 0.05f, 0.05f, 0.06f, d.alpha, 0f)
                }
                DecalKind.PUDDLE -> {
                    drawTexturedRot(flatMesh, textures.whiteTex, d.x, baseY, d.z, d.yawDeg, d.sx, 1f, d.sz, 0.28f, 0.44f, 0.64f, d.alpha, 0.45f)
                }
                DecalKind.OIL_SLICK -> {
                    // Dark oily pool with subtle rainbow sheen edge so players can spot slippery hazards!
                    drawTexturedRot(flatMesh, textures.whiteTex, d.x, baseY, d.z, d.yawDeg, d.sx, 1f, d.sz, 0.08f, 0.16f, 0.22f, d.alpha, 0.25f)
                    drawTexturedRot(flatMesh, textures.whiteTex, d.x + 0.2f, baseY + 0.004f, d.z - 0.1f, d.yawDeg + 20f, d.sx * 0.65f, 1f, d.sz * 0.55f, 0.48f, 0.22f, 0.64f, 0.34f, 0.55f)
                }
            }
        }
        GLES20.glDepthMask(true)
    }

    private fun drawBuildings() {
        val isNight = world.dayCycle == com.example.model.DayCycle.NOITE_CHUVA
        world.buildings.forEach { b ->
            val tex = when (b.style) {
                BuildingStyle.OFFICE -> textures.buildingOfficeTex
                BuildingStyle.SHOP -> textures.buildingShopTex
                BuildingStyle.INDUSTRIAL -> textures.buildingIndustrialTex
                BuildingStyle.NEON -> textures.buildingNeonTex
            }
            // Baked Ambient Occlusion dark contact skirt around building perimeter
            GLES20.glDepthMask(false)
            drawTextured(flatMesh, textures.whiteTex, b.x, 0.15f, b.z, b.w + 2.2f, 1f, b.d + 2.2f, 0f, 0f, 0f, 0.36f, 0f)
            GLES20.glDepthMask(true)

            val emissive = if (isNight) 0.42f else 0.08f
            drawBox(tex, b.x, b.h * 0.5f, b.z, b.w, b.h, b.d, 1f, 1f, 1f, 1f, emissive)
            drawBox(textures.whiteTex, b.x, b.h + 0.25f, b.z, b.w + 0.35f, 0.5f, b.d + 0.35f, 0.18f, 0.22f, 0.26f, 1f, 0f)

            if (b.hasNeonSign) {
                val signX = if (b.x > 0) b.x - b.w * 0.5f - 0.18f else b.x + b.w * 0.5f + 0.18f
                drawBox(
                    textures.whiteTex, signX, 4.6f, b.z,
                    0.22f, 2.2f, 4.8f,
                    b.signColorR, b.signColorG, b.signColorB, 1f, emissive = 1.4f,
                )
            }
        }
    }

    private fun drawProps() {
        val isNight = world.dayCycle == com.example.model.DayCycle.NOITE_CHUVA
        world.props.forEach { p ->
            if (!p.active) return@forEach
            when (p.kind) {
                0 -> {
                    drawMeshPose(cylinderMesh, textures.whiteTex, p.x, 3.6f, p.z, 0f, 0f, 0f, 0.22f, 7.2f, 0.22f, 0.25f, 0.28f, 0.34f, 1f, 0f)
                    val armDir = if (p.yawDeg > 0f) 1.2f else -1.2f
                    drawBox(textures.whiteTex, p.x + armDir * 0.5f, 7.1f, p.z, 1.8f, 0.16f, 0.16f, 0.28f, 0.31f, 0.36f, 1f, 0f)
                    drawMeshPose(sphereMesh, textures.whiteTex, p.x + armDir * 1.15f, 6.95f, p.z, 0f, 0f, 0f, 0.62f, 0.34f, 0.48f, 1.0f, 0.90f, 0.65f, 1f, emissive = 1.8f)
                    if (isNight) {
                        GLES20.glDepthMask(false)
                        drawTextured(flatMesh, textures.whiteTex, p.x + armDir * 1.6f, 0.032f, p.z, 5.2f, 1f, 5.2f, 1.0f, 0.86f, 0.54f, 0.12f, emissive = 1.2f)
                        GLES20.glDepthMask(true)
                    }
                }
                1 -> {
                    drawMeshPose(cylinderMesh, textures.whiteTex, p.x, 0.55f, p.z, 0f, 0f, 0f, 0.42f, 1.1f, 0.42f, 0.90f, 0.16f, 0.14f, 1f, 0f)
                    drawMeshPose(sphereMesh, textures.whiteTex, p.x, 1.12f, p.z, 0f, 0f, 0f, 0.46f, 0.28f, 0.46f, 0.95f, 0.82f, 0.18f, 1f, 0f)
                }
                2 -> {
                    drawMeshPose(cylinderMesh, textures.whiteTex, p.x, 3.0f, p.z, 0f, 0f, 0f, 0.48f, 6.0f, 0.48f, 0.44f, 0.30f, 0.18f, 1f, 0f)
                    drawMeshPose(sphereMesh, textures.whiteTex, p.x, 6.1f, p.z, 0f, 0f, 0f, 3.4f, 1.35f, 3.4f, 0.16f, 0.54f, 0.24f, 1f, 0.04f)
                    drawMeshPose(sphereMesh, textures.whiteTex, p.x + 1.0f, 6.4f, p.z - 0.6f, 0f, 0f, 0f, 2.2f, 1.1f, 2.2f, 0.20f, 0.62f, 0.28f, 1f, 0.04f)
                }
                3 -> {
                    drawBox(textures.whiteTex, p.x, 3.4f, p.z, 0.26f, 6.8f, 0.26f, 0.22f, 0.24f, 0.26f, 1f, 0f)
                    drawBox(textures.whiteTex, p.x, 5.8f, p.z, 0.65f, 1.55f, 0.55f, 0.14f, 0.14f, 0.16f, 1f, 0f)
                    drawBox(textures.whiteTex, p.x, 6.25f, p.z - 0.3f, 0.32f, 0.32f, 0.12f, 1.0f, 0.18f, 0.14f, 1f, emissive = 1.6f)
                    drawBox(textures.whiteTex, p.x, 5.8f, p.z - 0.3f, 0.32f, 0.32f, 0.12f, 1.0f, 0.85f, 0.14f, 1f, emissive = 0.8f)
                    drawBox(textures.whiteTex, p.x, 5.35f, p.z - 0.3f, 0.32f, 0.32f, 0.12f, 0.18f, 0.95f, 0.38f, 1f, emissive = 0.4f)
                }
                4 -> {
                    drawBoxRot(textures.whiteTex, p.x, 0.6f, p.z, p.yawDeg, 3.2f, 1.0f, 0.45f, 0.18f, 0.58f, 1.0f, 1f, 0.2f)
                    drawBoxRot(textures.whiteTex, p.x, 0.95f, p.z, p.yawDeg, 3.2f, 0.28f, 0.5f, 1.0f, 0.82f, 0.14f, 1f, 0.7f)
                }
            }
        }
    }

    private fun drawVehicles() {
        val isNight = world.dayCycle == com.example.model.DayCycle.NOITE_CHUVA
        world.vehicles.forEach { v ->
            val yawDeg = Math.toDegrees(v.yawRad.toDouble()).toFloat()
            val (w, h, len) = when (v.kind) {
                1 -> Triple(2.45f, 2.2f, 6.8f)
                4 -> Triple(2.1f, 1.85f, 4.9f)
                2 -> Triple(1.95f, 1.05f, 4.5f)
                else -> Triple(2.05f, 1.35f, 4.7f)
            }
            val groundY = world.sampleGroundHeight(v.x, v.z)
            val baseY = v.chassisYOffset

            // Baked AO soft contact shadow directly on the asphalt/ramp
            GLES20.glDepthMask(false)
            drawTexturedRot(flatMesh, textures.whiteTex, v.x, groundY + 0.038f, v.z, yawDeg, w * 1.18f, 1f, len * 1.10f, 0f, 0f, 0f, 0.52f, 0f)
            GLES20.glDepthMask(true)

            // Main chassis body with real Simcade Weight Transfer (pitchDeg) & Anti-Roll Bar (rollDeg)!
            drawBoxPose(textures.whiteTex, v.x, baseY + 0.78f, v.z, yawDeg, v.pitchDeg, v.rollDeg, w, h * 0.58f, len, v.bodyR, v.bodyG, v.bodyB, 1f, 0.08f)

            if (v.kind == 0) {
                drawBoxPose(textures.whiteTex, v.x, baseY + 0.84f, v.z, yawDeg, v.pitchDeg, v.rollDeg, w + 0.04f, h * 0.52f, len * 0.44f, 0.94f, 0.96f, 1.0f, 1f, 0.10f)
                val px = v.x + sin(v.yawRad) * (len * 0.52f)
                val pz = v.z + cos(v.yawRad) * (len * 0.52f)
                drawBoxPose(textures.whiteTex, px, baseY + 0.65f, pz, yawDeg, v.pitchDeg, v.rollDeg, 1.3f, 0.55f, 0.25f, 0.14f, 0.16f, 0.18f, 1f, 0f)
            } else if (v.kind == 1) {
                drawBoxPose(textures.whiteTex, v.x, baseY + 0.90f, v.z, yawDeg, v.pitchDeg, v.rollDeg, w + 0.05f, 0.24f, len * 0.96f, 0.98f, 0.85f, 0.16f, 1f, 0.4f)
                drawBoxPose(textures.whiteTex, v.x, baseY + h + 0.25f, v.z, yawDeg, v.pitchDeg, v.rollDeg, 0.75f, 0.24f, len * 0.68f, 0.78f, 0.82f, 0.86f, 1f, 0.1f)
            } else if (v.kind == 2) {
                val sx = v.x - sin(v.yawRad) * (len * 0.45f)
                val sz = v.z - cos(v.yawRad) * (len * 0.45f)
                drawBoxPose(textures.whiteTex, sx, baseY + 1.25f, sz, yawDeg, v.pitchDeg, v.rollDeg, w * 0.95f, 0.12f, 0.42f, 0.1f, 0.1f, 0.12f, 1f, 0f)
            }

            // Aerodynamic sloped car cabin & tinted glass!
            val cabLen = if (v.kind == 1) len * 0.36f else if (v.kind == 4) len * 0.78f else len * 0.54f
            val cabZOff = if (v.kind == 1) len * 0.28f else -0.22f
            val cx = v.x + sin(v.yawRad) * cabZOff
            val cz = v.z + cos(v.yawRad) * cabZOff
            val cabMesh = if (v.kind == 1 || v.kind == 4) boxMesh else carCabinMesh
            drawMeshPose(cabMesh, textures.whiteTex, cx, baseY + 0.78f + h * 0.48f, cz, yawDeg, v.pitchDeg, v.rollDeg, w * 0.88f, h * 0.48f, cabLen, 0.10f, 0.18f, 0.26f, 1f, 0.20f)
            // Metallic roof cap
            drawBoxPose(textures.whiteTex, cx, baseY + 0.78f + h * 0.72f, cz - sin(v.yawRad) * 0.08f, yawDeg, v.pitchDeg, v.rollDeg, w * 0.76f, 0.06f, cabLen * 0.56f, v.bodyR, v.bodyG, v.bodyB, 1f, 0.12f)

            // Diegetic health bar strip glowing subtly on rear bumper when damaged!
            if (v.health < 92f) {
                val hpFrac = (v.health / 100f).coerceIn(0.1f, 1f)
                val rxB = v.x - sin(v.yawRad) * (len * 0.52f)
                val rzB = v.z - cos(v.yawRad) * (len * 0.52f)
                val rCol = if (hpFrac < 0.4f) 1f else if (hpFrac < 0.7f) 1f else 0.2f
                val gCol = if (hpFrac < 0.4f) 0.16f else if (hpFrac < 0.7f) 0.72f else 0.95f
                drawBoxRot(textures.whiteTex, rxB, baseY + 0.52f, rzB, yawDeg, w * 0.75f * hpFrac, 0.10f, 0.08f, rCol, gCol, 0.16f, 0.95f, 1.8f)
            }

            // 4 Smooth Cylindrical Tires + Metallic Alloy Rims (front wheels visibly turn with steering!)
            val wheelOffsets = arrayOf(
                Triple(-w * 0.48f, len * 0.32f, v.wheelSuspFL to true),
                Triple(w * 0.48f, len * 0.32f, v.wheelSuspFR to true),
                Triple(-w * 0.48f, -len * 0.32f, v.wheelSuspRL to false),
                Triple(w * 0.48f, -len * 0.32f, v.wheelSuspRR to false),
            )
            wheelOffsets.forEach { (ox, oz, info) ->
                val (suspOffset, isFront) = info
                val wx = v.x + cos(v.yawRad) * ox + sin(v.yawRad) * oz
                val wz = v.z - sin(v.yawRad) * ox + cos(v.yawRad) * oz
                val wy = baseY + 0.40f + suspOffset
                val wYaw = yawDeg + (if (isFront) v.steerVisualDeg else 0f)
                drawMeshPose(cylinderMesh, textures.whiteTex, wx, wy, wz, wYaw, v.wheelSpinDeg, 90f, 0.76f, 0.34f, 0.76f, 0.09f, 0.09f, 0.11f, 1f, 0f)
                drawMeshPose(cylinderMesh, textures.whiteTex, wx, wy, wz, wYaw, v.wheelSpinDeg, 90f, 0.44f, 0.38f, 0.44f, 0.78f, 0.82f, 0.88f, 1f, 0.08f)
            }

            // Headlights & Taillights
            val fx = v.x + sin(v.yawRad) * (len * 0.51f)
            val fz = v.z + cos(v.yawRad) * (len * 0.51f)
            drawBoxPose(textures.whiteTex, fx + cos(v.yawRad) * (w * 0.3f), baseY + 0.76f, fz - sin(v.yawRad) * (w * 0.3f), yawDeg, v.pitchDeg, v.rollDeg, 0.42f, 0.22f, 0.12f, 1f, 0.96f, 0.78f, 1f, 1.8f)
            drawBoxPose(textures.whiteTex, fx - cos(v.yawRad) * (w * 0.3f), baseY + 0.76f, fz + sin(v.yawRad) * (w * 0.3f), yawDeg, v.pitchDeg, v.rollDeg, 0.42f, 0.22f, 0.12f, 1f, 0.96f, 0.78f, 1f, 1.8f)

            val rx = v.x - sin(v.yawRad) * (len * 0.51f)
            val rz = v.z - cos(v.yawRad) * (len * 0.51f)
            val brakeGlow = if (world.inVehicle && v.id == world.drivenVehicleId && (world.inputBrakeDrift || world.inputMoveY < -0.1f)) 3.0f else 1.6f
            drawBoxPose(textures.whiteTex, rx + cos(v.yawRad) * (w * 0.3f), baseY + 0.78f, rz - sin(v.yawRad) * (w * 0.3f), yawDeg, v.pitchDeg, v.rollDeg, 0.44f, 0.22f, 0.12f, 1f, 0.12f, 0.10f, 1f, brakeGlow)
            drawBoxPose(textures.whiteTex, rx - cos(v.yawRad) * (w * 0.3f), baseY + 0.78f, rz + sin(v.yawRad) * (w * 0.3f), yawDeg, v.pitchDeg, v.rollDeg, 0.44f, 0.22f, 0.12f, 1f, 0.12f, 0.10f, 1f, brakeGlow)

            // Nitro blue flame cones at exhaust when nitro is active!
            if (world.inVehicle && v.id == world.drivenVehicleId && world.inputSprintOrNitro && world.playerResource > 4f) {
                val nxEx = v.x - sin(v.yawRad) * (len * 0.59f)
                val nzEx = v.z - cos(v.yawRad) * (len * 0.59f)
                drawBoxRot(textures.whiteTex, nxEx, baseY + 0.42f, nzEx, yawDeg, 0.65f, 0.28f, 0.9f, 0.16f, 0.85f, 1.0f, 0.92f, 3.2f)
            }

            // Flashing Police/Fire Lightbar + wet asphalt siren bounce
            if (v.kind == 0 || v.kind == 1) {
                val redOn = sin(world.sirenTimer) > 0f
                val lby = baseY + 0.78f + h * 0.76f
                val lbx = cx + cos(v.yawRad) * 0.42f
                val lbz = cz - sin(v.yawRad) * 0.42f
                val rbx = cx - cos(v.yawRad) * 0.42f
                val rbz = cz + sin(v.yawRad) * 0.42f
                drawBoxPose(textures.whiteTex, lbx, lby, lbz, yawDeg, v.pitchDeg, v.rollDeg, 0.72f, 0.22f, 0.32f, 1.0f, 0.12f, 0.10f, 1f, if (v.sirenOn && redOn) 2.6f else 0.25f)
                drawBoxPose(textures.whiteTex, rbx, lby, rbz, yawDeg, v.pitchDeg, v.rollDeg, 0.72f, 0.22f, 0.32f, 0.12f, 0.56f, 1.0f, 1f, if (v.sirenOn && !redOn) 2.6f else 0.25f)
                if (v.sirenOn && isNight) {
                    GLES20.glDepthMask(false)
                    if (redOn) {
                        drawTextured(flatMesh, textures.whiteTex, v.x + cos(v.yawRad) * 2.2f, groundY + 0.036f, v.z - sin(v.yawRad) * 2.2f, 6.2f, 1f, 6.2f, 1.0f, 0.12f, 0.12f, 0.22f, 2.0f)
                    } else {
                        drawTextured(flatMesh, textures.whiteTex, v.x - cos(v.yawRad) * 2.2f, groundY + 0.036f, v.z + sin(v.yawRad) * 2.2f, 6.2f, 1f, 6.2f, 0.12f, 0.54f, 1.0f, 0.22f, 2.0f)
                    }
                    GLES20.glDepthMask(true)
                }
            }
        }
    }

    private fun drawPedestrians() {
        world.pedestrians.forEach { p ->
            if (p.captured) return@forEach
            drawRiggedCharacter(
                x = p.x, z = p.z, yawRad = p.yawRad, rig = p.rig,
                jR = p.jacketR, jG = p.jacketG, jB = p.jacketB,
                pR = p.pantsR, pG = p.pantsG, pB = p.pantsB,
                stripeYellow = false, isHero = false,
            )
        }
    }

    private data class HeroOutfit(
        val jR: Float, val jG: Float, val jB: Float,
        val pR: Float, val pG: Float, val pB: Float,
        val stripeYellow: Boolean,
    )

    private fun drawHeroCharacter() {
        val o = when (world.operatorClass) {
            com.example.model.OperatorClass.POLICIAL -> HeroOutfit(0.10f, 0.18f, 0.30f, 0.10f, 0.12f, 0.16f, false)
            com.example.model.OperatorClass.BOMBEIRO -> HeroOutfit(0.18f, 0.16f, 0.15f, 0.16f, 0.15f, 0.14f, true)
            com.example.model.OperatorClass.CORREDOR -> HeroOutfit(0.12f, 0.12f, 0.15f, 0.28f, 0.32f, 0.22f, false)
        }
        drawRiggedCharacter(
            x = world.playerX, z = world.playerZ, yawRad = world.playerYawRad, rig = world.heroRig,
            jR = o.jR, jG = o.jG, jB = o.jB,
            pR = o.pR, pG = o.pG, pB = o.pB,
            stripeYellow = o.stripeYellow, isHero = true,
        )
    }

    /** Renders full character skeleton using Animation State Machine, Blend Trees, Foot/Hand IK & Ragdoll tumble! */
    private fun drawRiggedCharacter(
        x: Float, z: Float, yawRad: Float, rig: CharacterRigState,
        jR: Float, jG: Float, jB: Float,
        pR: Float, pG: Float, pB: Float,
        stripeYellow: Boolean, isHero: Boolean,
    ) {
        val yawDeg = Math.toDegrees(yawRad.toDouble()).toFloat()
        val groundY = world.sampleGroundHeight(x, z)
        val baseY = rig.y + rig.hipHeightOffset
        val rX = cos(yawRad)
        val rZ = -sin(yawRad)

        // Baked AO contact shadow anchored on real ground height below character
        val shadowScale = (1.1f - (rig.y - groundY) * 0.25f).coerceIn(0.45f, 1.1f)
        GLES20.glDepthMask(false)
        drawTexturedRot(flatMesh, textures.whiteTex, x, groundY + 0.045f, z, yawDeg, shadowScale, 1f, shadowScale * 0.88f, 0f, 0f, 0f, 0.48f, 0f)
        GLES20.glDepthMask(true)

        val tPitch = rig.torsoPitchDeg
        val tRoll = rig.torsoRollDeg

        // 2-Segment Articulated Smooth Legs (thigh + knee bend + calf + boot!) driven by Foot IK!
        val lHipY = baseY + 0.72f + rig.leftFootYOffset
        val rHipY = baseY + 0.72f + rig.rightFootYOffset
        drawMeshPose(cylinderMesh, textures.whiteTex, x - rX * 0.16f, lHipY, z - rZ * 0.16f, yawDeg, rig.leftFootPitchDeg + tPitch * 0.4f, tRoll, 0.23f, 0.46f, 0.23f, pR, pG, pB, 1f, 0.02f)
        drawMeshPose(cylinderMesh, textures.whiteTex, x - rX * 0.16f, baseY + 0.28f + rig.leftFootYOffset, z - rZ * 0.16f, yawDeg, rig.leftFootPitchDeg * 0.5f + rig.leftKneePitchDeg, tRoll, 0.20f, 0.46f, 0.20f, pR * 0.9f, pG * 0.9f, pB * 0.9f, 1f, 0.02f)
        drawMeshPose(cylinderMesh, textures.whiteTex, x + rX * 0.16f, rHipY, z + rZ * 0.16f, yawDeg, rig.rightFootPitchDeg + tPitch * 0.4f, tRoll, 0.23f, 0.46f, 0.23f, pR, pG, pB, 1f, 0.02f)
        drawMeshPose(cylinderMesh, textures.whiteTex, x + rX * 0.16f, baseY + 0.28f + rig.rightFootYOffset, z + rZ * 0.16f, yawDeg, rig.rightFootPitchDeg * 0.5f + rig.rightKneePitchDeg, tRoll, 0.20f, 0.46f, 0.20f, pR * 0.9f, pG * 0.9f, pB * 0.9f, 1f, 0.02f)

        // Sculpted Rounded Shoulders + Tactical Torso
        drawMeshPose(cylinderMesh, textures.whiteTex, x, baseY + 1.24f, z, yawDeg, tPitch, tRoll, 0.62f, 0.74f, 0.38f, jR, jG, jB, 1f, 0.10f)
        drawMeshPose(sphereMesh, textures.whiteTex, x - rX * 0.34f, baseY + 1.48f, z - rZ * 0.34f, yawDeg, tPitch, tRoll, 0.26f, 0.24f, 0.26f, jR, jG, jB, 1f, 0.10f)
        drawMeshPose(sphereMesh, textures.whiteTex, x + rX * 0.34f, baseY + 1.48f, z + rZ * 0.34f, yawDeg, tPitch, tRoll, 0.26f, 0.24f, 0.26f, jR, jG, jB, 1f, 0.10f)
        if (isHero) {
            val backX = x - sin(yawRad) * 0.22f
            val backZ = z - cos(yawRad) * 0.22f
            drawBoxPose(textures.whiteTex, backX, baseY + 1.26f, backZ, yawDeg, tPitch, tRoll, 0.42f, 0.46f, 0.15f, 0.07f, 0.08f, 0.11f, 1f, 0.08f)
            val sR = if (stripeYellow) 0.98f else 0.22f
            val sG = if (stripeYellow) 0.88f else 0.72f
            val sB = if (stripeYellow) 0.16f else 1.0f
            drawMeshPose(cylinderMesh, textures.whiteTex, x, baseY + 0.96f, z, yawDeg, tPitch, tRoll, 0.64f, 0.09f, 0.40f, sR, sG, sB, 1f, 0.55f)
        }
        if (stripeYellow) {
            drawMeshPose(cylinderMesh, textures.whiteTex, x, baseY + 1.18f, z, yawDeg, tPitch, tRoll, 0.65f, 0.11f, 0.41f, 0.98f, 0.92f, 0.18f, 1f, 0.70f)
        }

        // Smooth cylindrical Arms driven by Blend Tree / Hand IK Hose grip!
        drawMeshPose(cylinderMesh, textures.whiteTex, x - rX * 0.41f, baseY + 1.22f, z - rZ * 0.41f, yawDeg, rig.leftArmPitchDeg, tRoll, 0.18f, 0.62f, 0.18f, jR, jG, jB, 1f, 0.05f)
        drawMeshPose(cylinderMesh, textures.whiteTex, x + rX * 0.41f, baseY + 1.22f, z + rZ * 0.41f, yawDeg, rig.rightArmPitchDeg, tRoll, 0.18f, 0.62f, 0.18f, jR, jG, jB, 1f, 0.05f)

        // Diegetic physical Water Hose Nozzle anchored directly to IK hands when spraying!
        if (rig.isHoldingHose) {
            val hx = x + sin(yawRad) * 0.62f
            val hz = z + cos(yawRad) * 0.62f
            drawMeshPose(cylinderMesh, textures.whiteTex, hx, baseY + 1.30f, hz, yawDeg, 90f, 0f, 0.14f, 0.85f, 0.14f, 0.22f, 0.84f, 1.0f, 1f, 1.5f)
        }

        // Smooth Round Head + Helmet/Cap
        drawMeshPose(sphereMesh, textures.whiteTex, x, baseY + 1.78f, z, yawDeg, tPitch * 0.7f, tRoll * 0.6f, 0.36f, 0.39f, 0.36f, 0.86f, 0.68f, 0.54f, 1f, 0.04f)
        val hatR = if (stripeYellow) 0.96f else 0.08f
        val hatG = if (stripeYellow) 0.78f else 0.08f
        val hatB = if (stripeYellow) 0.12f else 0.10f
        drawMeshPose(sphereMesh, textures.whiteTex, x, baseY + 1.90f, z, yawDeg, tPitch * 0.7f, tRoll * 0.6f, 0.41f, 0.26f, 0.41f, hatR, hatG, hatB, 1f, if (stripeYellow) 0.25f else 0f)
    }

    private fun drawHelicopter() {
        val hx = world.heliX
        val hy = world.heliY
        val hz = world.heliZ
        val yawRad = -world.heliAngle
        val yawDeg = Math.toDegrees(yawRad.toDouble()).toFloat()
        val tailX = hx - sin(yawRad) * 3.8f
        val tailZ = hz - cos(yawRad) * 3.8f
        val tailFinX = hx - sin(yawRad) * 5.6f
        val tailFinZ = hz - cos(yawRad) * 5.6f
        drawBoxRot(textures.whiteTex, hx, hy, hz, yawDeg, 2.4f, 1.9f, 5.2f, 0.16f, 0.36f, 0.58f, 1f, 0.25f)
        drawBoxRot(textures.whiteTex, tailX, hy + 0.1f, tailZ, yawDeg, 0.6f, 0.7f, 4.4f, 0.9f, 0.92f, 0.95f, 1f, 0.2f)
        drawBoxRot(textures.whiteTex, tailFinX, hy + 0.85f, tailFinZ, yawDeg, 0.24f, 1.5f, 0.9f, 0.16f, 0.36f, 0.58f, 1f, 0.25f)
        val rotorDeg = (world.elapsedTime * 900f) % 360f
        drawBoxRot(textures.whiteTex, hx, hy + 1.25f, hz, rotorDeg, 9.2f, 0.08f, 0.42f, 0.12f, 0.12f, 0.14f, 0.85f, 0f)
        drawBoxRot(textures.whiteTex, hx, hy + 1.25f, hz, rotorDeg + 90f, 9.2f, 0.08f, 0.42f, 0.12f, 0.12f, 0.14f, 0.85f, 0f)
        drawBoxRot(textures.whiteTex, hx, hy - 1.0f, hz, yawDeg, 0.75f, 0.35f, 0.75f, 0.88f, 0.96f, 1.0f, 1f, 2.8f)
        GLES20.glDepthMask(false)
        drawTextured(flatMesh, textures.whiteTex, hx * 0.6f, 0.038f, hz * 0.75f, 10f, 1f, 10f, 0.82f, 0.94f, 1.0f, 0.14f, 2.0f)
        GLES20.glDepthMask(true)
    }

    private fun drawFires() {
        GLES20.glDepthMask(false)
        world.fires.forEach { f ->
            if (f.intensity <= 0.05f) return@forEach
            val flicker = 0.82f + 0.32f * sin(world.elapsedTime * 15f + f.id)
            val s = f.intensity * flicker
            drawTextured(flatMesh, textures.whiteTex, f.x, 0.035f, f.z, 7.5f * s, 1f, 7.5f * s, 1.0f, 0.42f, 0.08f, 0.25f, 2.2f)
            drawBoxRot(textures.whiteTex, f.x, 1.4f * s, f.z, world.elapsedTime * 90f, 2.4f * s, 2.8f * s, 2.4f * s, 1.0f, 0.38f, 0.08f, 0.88f, 2.4f)
            drawBoxRot(textures.whiteTex, f.x, 2.1f * s, f.z, -world.elapsedTime * 130f, 1.5f * s, 2.0f * s, 1.5f * s, 1.0f, 0.88f, 0.18f, 0.92f, 2.8f)
        }
        GLES20.glDepthMask(true)
    }

    private fun drawMissionMarkers() {
        world.missions.forEach { m ->
            if (m.completed) return@forEach
            val bob = sin(world.elapsedTime * 4.5f) * 0.45f
            val spin = (world.elapsedTime * 120f) % 360f
            val (r, g, b) = when (m.kind) {
                0 -> Triple(0.18f, 0.96f, 0.42f)
                1 -> Triple(1.0f, 0.42f, 0.12f)
                else -> Triple(1.0f, 0.82f, 0.14f)
            }
            Math3D.setTRS(modelMatrix, m.x, 4.2f + bob, m.z, rotYDeg = spin, sx = 1.4f, sy = 1.8f, sz = 1.4f)
            drawMeshRaw(chevronMesh, textures.whiteTex, r, g, b, 0.92f, emissive = 2.2f)
            GLES20.glDepthMask(false)
            drawTextured(flatMesh, textures.whiteTex, m.x, world.sampleGroundHeight(m.x, m.z) + 0.042f, m.z, 3.6f, 1f, 3.6f, r, g, b, 0.28f, 1.8f)
            GLES20.glDepthMask(true)
        }
    }

    private fun drawParticles() {
        GLES20.glDepthMask(false)
        world.particles.forEach { p ->
            if (!p.active) return@forEach
            val alpha = (1f - p.life / p.maxLife).coerceIn(0f, 1f) * 0.82f
            drawMeshPose(sphereMesh, textures.whiteTex, p.x, p.y, p.z, 0f, 0f, 0f, p.scale, p.scale, p.scale, p.r, p.g, p.b, alpha, 0.5f)
        }
        GLES20.glDepthMask(true)
    }

    private fun drawMeshPose(mesh: GpuMesh, tex: Int, x: Float, y: Float, z: Float, yawDeg: Float, pitchDeg: Float, rollDeg: Float, sx: Float, sy: Float, sz: Float, r: Float, g: Float, b: Float, a: Float, emissive: Float) {
        Math3D.setTRS(modelMatrix, x, y, z, rotYDeg = yawDeg, rotXDeg = pitchDeg, rotZDeg = rollDeg, sx = sx, sy = sy, sz = sz)
        drawMeshRaw(mesh, tex, r, g, b, a, emissive)
    }

    private fun drawBox(tex: Int, x: Float, y: Float, z: Float, sx: Float, sy: Float, sz: Float, r: Float, g: Float, b: Float, a: Float, emissive: Float) {
        Math3D.setTRS(modelMatrix, x, y, z, sx = sx, sy = sy, sz = sz)
        drawMeshRaw(boxMesh, tex, r, g, b, a, emissive)
    }

    private fun drawBoxRot(tex: Int, x: Float, y: Float, z: Float, yawDeg: Float, sx: Float, sy: Float, sz: Float, r: Float, g: Float, b: Float, a: Float, emissive: Float) {
        Math3D.setTRS(modelMatrix, x, y, z, rotYDeg = yawDeg, sx = sx, sy = sy, sz = sz)
        drawMeshRaw(boxMesh, tex, r, g, b, a, emissive)
    }

    private fun drawBoxPose(tex: Int, x: Float, y: Float, z: Float, yawDeg: Float, pitchDeg: Float, rollDeg: Float, sx: Float, sy: Float, sz: Float, r: Float, g: Float, b: Float, a: Float, emissive: Float) {
        Math3D.setTRS(modelMatrix, x, y, z, rotYDeg = yawDeg, rotXDeg = pitchDeg, rotZDeg = rollDeg, sx = sx, sy = sy, sz = sz)
        drawMeshRaw(boxMesh, tex, r, g, b, a, emissive)
    }

    private fun drawTextured(mesh: GpuMesh, tex: Int, x: Float, y: Float, z: Float, sx: Float, sy: Float, sz: Float, r: Float, g: Float, b: Float, a: Float, emissive: Float) {
        Math3D.setTRS(modelMatrix, x, y, z, sx = sx, sy = sy, sz = sz)
        drawMeshRaw(mesh, tex, r, g, b, a, emissive)
    }

    private fun drawTexturedRot(mesh: GpuMesh, tex: Int, x: Float, y: Float, z: Float, yawDeg: Float, sx: Float, sy: Float, sz: Float, r: Float, g: Float, b: Float, a: Float, emissive: Float) {
        Math3D.setTRS(modelMatrix, x, y, z, rotYDeg = yawDeg, sx = sx, sy = sy, sz = sz)
        drawMeshRaw(mesh, tex, r, g, b, a, emissive)
    }

    private fun drawMeshRaw(mesh: GpuMesh, texId: Int, r: Float, g: Float, b: Float, a: Float, emissive: Float) {
        Math3D.multiply(mvpMatrix, vpMatrix, modelMatrix)
        GLES20.glUniformMatrix4fv(uMvp, 1, false, mvpMatrix, 0)
        GLES20.glUniformMatrix4fv(uModel, 1, false, modelMatrix, 0)
        GLES20.glUniform4f(uColor, r, g, b, a)
        GLES20.glUniform1f(uEmissive, emissive)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texId)
        mesh.draw(aPos, aNorm, aUv)
    }

    private fun buildProgram(vsSrc: String, fsSrc: String): Int {
        val vs = compileShader(GLES20.GL_VERTEX_SHADER, vsSrc)
        val fs = compileShader(GLES20.GL_FRAGMENT_SHADER, fsSrc)
        val prog = GLES20.glCreateProgram()
        GLES20.glAttachShader(prog, vs)
        GLES20.glAttachShader(prog, fs)
        GLES20.glLinkProgram(prog)
        return prog
    }

    private fun compileShader(type: Int, src: String): Int {
        val id = GLES20.glCreateShader(type)
        GLES20.glShaderSource(id, src)
        GLES20.glCompileShader(id)
        return id
    }

    companion object {
        private const val VERTEX_SHADER = """
            uniform mat4 uMvp;
            uniform mat4 uModel;
            attribute vec3 aPos;
            attribute vec3 aNorm;
            attribute vec2 aUv;
            varying vec3 vWorldPos;
            varying vec3 vWorldNorm;
            varying vec2 vUv;
            varying float vDist;
            void main() {
                vec4 wp = uModel * vec4(aPos, 1.0);
                vWorldPos = wp.xyz;
                vWorldNorm = normalize((uModel * vec4(aNorm, 0.0)).xyz);
                vUv = aUv;
                vec4 clip = uMvp * vec4(aPos, 1.0);
                vDist = clip.w;
                gl_Position = clip;
            }
        """

        private const val FRAGMENT_SHADER = """
            precision mediump float;
            uniform sampler2D uTex;
            uniform vec4 uColor;
            uniform float uEmissive;
            uniform vec3 uFogColor;
            uniform float uFogDensity;
            uniform vec3 uLightDir;
            uniform float uAmbient;
            uniform vec3 uSirenPos;
            uniform vec3 uSirenColor;
            uniform float uSirenActive;
            uniform vec3 uCamPos;
            uniform float uRimStrength;
            uniform vec3 uRimColor;
            uniform float uNightGrade;
            varying vec3 vWorldPos;
            varying vec3 vWorldNorm;
            varying vec2 vUv;
            varying float vDist;
            void main() {
                vec4 texel = texture2D(uTex, vUv) * uColor;
                vec3 N = normalize(vWorldNorm);
                vec3 L = normalize(uLightDir);
                vec3 V = normalize(uCamPos - vWorldPos);

                float diff = max(dot(N, L), 0.0);
                vec3 lit = texel.rgb * (uAmbient + diff * 0.68 + uEmissive);

                // Stylized Realism Rim Lighting (contraluz) for instant readability on mobile screens!
                if (uRimStrength > 0.01) {
                    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8);
                    lit += uRimColor * rim * uRimStrength * 0.72;
                }

                // Dynamic siren bounce light on wet asphalt & nearby walls
                if (uSirenActive > 0.01) {
                    float d = length(vWorldPos - uSirenPos);
                    float atten = uSirenActive / (1.0 + d * d * 0.012);
                    lit += uSirenColor * atten * 0.88;
                }

                // Filmic Color Grading / LUT Approximation (cool cyan/blue night vs. vibrant warm day)
                if (uNightGrade > 0.5) {
                    lit = lit * vec3(0.92, 0.99, 1.12);
                } else {
                    lit = lit * vec3(1.06, 1.04, 0.98);
                }
                // Soft contrast boost (Mobile AA Free Fire punch)
                float lum = dot(lit, vec3(0.299, 0.587, 0.114));
                lit = mix(vec3(lum), lit, 1.16);

                // Exponential rain atmosphere fog
                float fogFactor = exp(-pow(vDist * uFogDensity, 1.6));
                fogFactor = clamp(fogFactor, 0.0, 1.0);
                vec3 finalCol = mix(uFogColor, lit, fogFactor);
                gl_FragColor = vec4(finalCol, texel.a);
            }
        """
    }
}
