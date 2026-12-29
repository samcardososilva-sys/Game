package com.example.game3d

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.opengl.GLES20
import android.opengl.GLUtils
import kotlin.random.Random

/**
 * Generates rich procedural mipmapped OpenGL textures at boot so the 3D city looks crisp,
 * atmospheric, and alive with zero heavy APK download bloat.
 */
class ProceduralTextureBank {
    var whiteTex: Int = 0
    var asphaltRoadTex: Int = 0
    var intersectionTex: Int = 0
    var sidewalkTex: Int = 0
    var buildingOfficeTex: Int = 0
    var buildingShopTex: Int = 0
    var buildingIndustrialTex: Int = 0
    var buildingNeonTex: Int = 0
    var grassTex: Int = 0

    fun initialize() {
        whiteTex = uploadBitmap(createSolidBitmap(Color.WHITE), repeat = false)
        asphaltRoadTex = uploadBitmap(createAsphaltRoadBitmap(), repeat = true)
        intersectionTex = uploadBitmap(createIntersectionBitmap(), repeat = false)
        sidewalkTex = uploadBitmap(createSidewalkBitmap(), repeat = true)
        buildingOfficeTex = uploadBitmap(createOfficeFacadeBitmap(), repeat = true)
        buildingShopTex = uploadBitmap(createShopFacadeBitmap(), repeat = false)
        buildingIndustrialTex = uploadBitmap(createIndustrialFacadeBitmap(), repeat = true)
        buildingNeonTex = uploadBitmap(createNeonTowerBitmap(), repeat = true)
        grassTex = uploadBitmap(createGrassBitmap(), repeat = true)
    }

    private fun uploadBitmap(bmp: Bitmap, repeat: Boolean): Int {
        val ids = IntArray(1)
        GLES20.glGenTextures(1, ids, 0)
        val id = ids[0]
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, id)
        val wrap = if (repeat) GLES20.GL_REPEAT else GLES20.GL_CLAMP_TO_EDGE
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR_MIPMAP_LINEAR)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, wrap)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, wrap)
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, bmp, 0)
        GLES20.glGenerateMipmap(GLES20.GL_TEXTURE_2D)
        bmp.recycle()
        return id
    }

    private fun createSolidBitmap(color: Int): Bitmap {
        val bmp = Bitmap.createBitmap(4, 4, Bitmap.Config.ARGB_8888)
        bmp.eraseColor(color)
        return bmp
    }

    private fun createAsphaltRoadBitmap(): Bitmap {
        val s = 256
        val bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(38, 42, 48))

        val p = Paint()
        val rng = Random(42)
        // Aggregate grit & wet puddle blotches
        repeat(1600) {
            val shade = rng.nextInt(26, 62)
            p.color = Color.rgb(shade, shade + 2, shade + 6)
            val x = rng.nextFloat() * s
            val y = rng.nextFloat() * s
            c.drawRect(x, y, x + 2.5f, y + 2.5f, p)
        }
        repeat(18) {
            p.color = Color.argb(45, 72, 96, 128)
            c.drawCircle(rng.nextFloat() * s, rng.nextFloat() * s, rng.nextFloat() * 26f + 8f, p)
        }
        // Subtle worn curb shoulders
        p.color = Color.rgb(66, 72, 78)
        c.drawRect(0f, 0f, 10f, s.toFloat(), p)
        c.drawRect(s - 10f, 0f, s.toFloat(), s.toFloat(), p)

        // Double amber center stripes
        p.color = Color.rgb(222, 178, 52)
        c.drawRect(s * 0.5f - 6f, 0f, s * 0.5f - 2f, s.toFloat(), p)
        c.drawRect(s * 0.5f + 2f, 0f, s * 0.5f + 6f, s.toFloat(), p)

        // White dashed lane dividers
        p.color = Color.argb(215, 226, 232, 238)
        var y = 12f
        while (y < s) {
            c.drawRect(s * 0.25f - 2f, y, s * 0.25f + 2f, y + 30f, p)
            c.drawRect(s * 0.75f - 2f, y, s * 0.75f + 2f, y + 30f, p)
            y += 64f
        }
        return bmp
    }

    private fun createIntersectionBitmap(): Bitmap {
        val s = 256
        val bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(42, 46, 54))
        val p = Paint()
        val rng = Random(7)
        repeat(1000) {
            val shade = rng.nextInt(30, 58)
            p.color = Color.rgb(shade, shade + 2, shade + 5)
            val x = rng.nextFloat() * s
            val y = rng.nextFloat() * s
            c.drawRect(x, y, x + 2.5f, y + 2.5f, p)
        }
        // Bold GTA-style crosswalk zebra stripes on all 4 sides
        p.color = Color.argb(225, 232, 235, 238)
        var i = 22f
        while (i < s - 22f) {
            c.drawRect(i, 6f, i + 14f, 34f, p)
            c.drawRect(i, s - 34f, i + 14f, s - 6f, p)
            c.drawRect(6f, i, 34f, i + 14f, p)
            c.drawRect(s - 34f, i, s - 6f, i + 14f, p)
            i += 26f
        }
        return bmp
    }

    private fun createSidewalkBitmap(): Bitmap {
        val s = 128
        val bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(112, 118, 126))
        val p = Paint().apply {
            color = Color.rgb(72, 78, 86)
            strokeWidth = 3f
        }
        for (i in 0..s step 32) {
            c.drawLine(i.toFloat(), 0f, i.toFloat(), s.toFloat(), p)
            c.drawLine(0f, i.toFloat(), s.toFloat(), i.toFloat(), p)
        }
        val rng = Random(11)
        repeat(400) {
            val shade = rng.nextInt(96, 134)
            p.color = Color.rgb(shade, shade + 2, shade + 6)
            c.drawRect(rng.nextFloat() * s, rng.nextFloat() * s, rng.nextFloat() * s + 2f, rng.nextFloat() * s + 2f, p)
        }
        return bmp
    }

    private fun createOfficeFacadeBitmap(): Bitmap {
        val w = 256
        val h = 256
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val bg = Paint().apply {
            shader = LinearGradient(0f, 0f, 0f, h.toFloat(), Color.rgb(42, 52, 68), Color.rgb(28, 34, 46), Shader.TileMode.CLAMP)
        }
        c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), bg)

        val rng = Random(101)
        val p = Paint()
        for (row in 0 until 8) {
            for (col in 0 until 6) {
                val wx = 12f + col * 40f
                val wy = 10f + row * 30f
                val lit = rng.nextFloat()
                p.color = when {
                    lit > 0.72f -> Color.rgb(255, 224, 152) // warm lit office
                    lit > 0.50f -> Color.rgb(122, 186, 232) // cool monitor glow
                    else -> Color.rgb(22, 30, 42) // dark glass
                }
                c.drawRect(wx, wy, wx + 28f, wy + 18f, p)
                // Window frame mullion
                p.color = Color.rgb(52, 64, 78)
                c.drawRect(wx + 13f, wy, wx + 15f, wy + 18f, p)
            }
        }
        bakeBottomAo(c, w, h)
        return bmp
    }

    private fun bakeBottomAo(c: Canvas, w: Int, h: Int) {
        val aoPaint = Paint().apply {
            shader = LinearGradient(
                0f, h * 0.68f, 0f, h.toFloat(),
                Color.argb(0, 6, 10, 16),
                Color.argb(175, 4, 8, 14),
                Shader.TileMode.CLAMP,
            )
        }
        c.drawRect(0f, h * 0.68f, w.toFloat(), h.toFloat(), aoPaint)
        // Subtle roofline overhang shadow
        val topAo = Paint().apply {
            shader = LinearGradient(
                0f, 0f, 0f, h * 0.14f,
                Color.argb(110, 6, 10, 18),
                Color.argb(0, 6, 10, 18),
                Shader.TileMode.CLAMP,
            )
        }
        c.drawRect(0f, 0f, w.toFloat(), h * 0.14f, topAo)
    }

    private fun createShopFacadeBitmap(): Bitmap {
        val w = 256
        val h = 256
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(68, 62, 58))
        val rng = Random(303)
        val p = Paint()
        // Upper apartments (rows 0..4)
        for (row in 0 until 5) {
            for (col in 0 until 5) {
                val wx = 14f + col * 48f
                val wy = 12f + row * 34f
                p.color = if (rng.nextFloat() > 0.55f) Color.rgb(255, 210, 128) else Color.rgb(34, 38, 48)
                c.drawRect(wx, wy, wx + 32f, wy + 20f, p)
            }
        }
        // Bright awning / neon storefront strip (just like GTA/True Crime!)
        p.color = Color.rgb(186, 48, 38)
        c.drawRect(0f, 184f, w.toFloat(), 202f, p)
        p.color = Color.rgb(255, 214, 92)
        c.drawRect(18f, 189f, 238f, 196f, p)
        // Lit ground-floor display windows
        p.color = Color.rgb(168, 224, 248)
        c.drawRect(14f, 206f, 92f, 250f, p)
        c.drawRect(110f, 206f, 152f, 250f, p)
        c.drawRect(166f, 206f, 242f, 250f, p)
        bakeBottomAo(c, w, h)
        return bmp
    }

    private fun createIndustrialFacadeBitmap(): Bitmap {
        val w = 256
        val h = 256
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(54, 60, 66))
        val p = Paint()
        for (x in 0 until w step 16) {
            p.color = if ((x / 16) % 2 == 0) Color.rgb(66, 72, 80) else Color.rgb(44, 49, 56)
            c.drawRect(x.toFloat(), 0f, x + 8f, h.toFloat(), p)
        }
        // Hazard yellow/black base stripe
        for (x in -32 until w step 32) {
            p.color = Color.rgb(228, 178, 38)
            c.drawRect(x.toFloat(), 218f, x + 16f, 240f, p)
            p.color = Color.rgb(24, 26, 28)
            c.drawRect(x + 16f, 218f, x + 32f, 240f, p)
        }
        // High warehouse windows
        p.color = Color.rgb(255, 168, 72)
        c.drawRect(24f, 52f, 88f, 82f, p)
        c.drawRect(168f, 52f, 232f, 82f, p)
        // Cargo door
        p.color = Color.rgb(84, 92, 102)
        c.drawRect(88f, 146f, 168f, 248f, p)
        bakeBottomAo(c, w, h)
        return bmp
    }

    private fun createNeonTowerBitmap(): Bitmap {
        val w = 256
        val h = 256
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(24, 30, 44))
        val p = Paint()
        val rng = Random(909)
        for (row in 0 until 10) {
            for (col in 0 until 8) {
                val wx = 10f + col * 30f
                val wy = 8f + row * 24f
                val r = rng.nextFloat()
                p.color = when {
                    r > 0.78f -> Color.rgb(72, 214, 255) // cyan neon
                    r > 0.62f -> Color.rgb(255, 118, 172) // magenta neon accent (Shadows of Doubt vibe!)
                    r > 0.48f -> Color.rgb(255, 224, 140)
                    else -> Color.rgb(18, 22, 32)
                }
                c.drawRect(wx, wy, wx + 22f, wy + 13f, p)
            }
        }
        bakeBottomAo(c, w, h)
        return bmp
    }

    private fun createGrassBitmap(): Bitmap {
        val s = 128
        val bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(42, 68, 46))
        val p = Paint()
        val rng = Random(55)
        repeat(600) {
            p.color = Color.rgb(rng.nextInt(34, 58), rng.nextInt(60, 92), rng.nextInt(36, 56))
            c.drawRect(rng.nextFloat() * s, rng.nextFloat() * s, rng.nextFloat() * s + 3f, rng.nextFloat() * s + 3f, p)
        }
        return bmp
    }
}
