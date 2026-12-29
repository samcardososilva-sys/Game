package com.example.game3d

import android.opengl.GLES20
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Interleaved static GPU mesh: position(3) + normal(3) + uv(2) = 8 floats / vertex.
 * Includes smooth procedural cylinders (tires, limbs, trunks, poles), spheres (heads, helmets, smoke),
 * aerodynamic sloped car cabin wedges, and inverted-pyramid objective chevrons.
 */
class GpuMesh(vertices: FloatArray) {
    val vertexCount: Int = vertices.size / STRIDE_FLOATS
    private val buffer: FloatBuffer = ByteBuffer
        .allocateDirect(vertices.size * 4)
        .order(ByteOrder.nativeOrder())
        .asFloatBuffer()
        .apply {
            put(vertices)
            position(0)
        }

    fun draw(posLoc: Int, normLoc: Int, uvLoc: Int) {
        val strideBytes = STRIDE_FLOATS * 4
        buffer.position(0)
        GLES20.glVertexAttribPointer(posLoc, 3, GLES20.GL_FLOAT, false, strideBytes, buffer)
        GLES20.glEnableVertexAttribArray(posLoc)

        buffer.position(3)
        GLES20.glVertexAttribPointer(normLoc, 3, GLES20.GL_FLOAT, false, strideBytes, buffer)
        GLES20.glEnableVertexAttribArray(normLoc)

        buffer.position(6)
        GLES20.glVertexAttribPointer(uvLoc, 2, GLES20.GL_FLOAT, false, strideBytes, buffer)
        GLES20.glEnableVertexAttribArray(uvLoc)

        GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, vertexCount)
    }

    companion object {
        const val STRIDE_FLOATS = 8

        /** Unit cube centered at origin (-0.5..0.5) with clean per-face UVs and outward normals. */
        fun createBox(uvTileX: Float = 1f, uvTileY: Float = 1f): GpuMesh {
            val v = floatArrayOf(
                // Front (+Z)
                -0.5f, -0.5f,  0.5f,  0f,  0f,  1f,  0f, uvTileY,
                 0.5f, -0.5f,  0.5f,  0f,  0f,  1f,  uvTileX, uvTileY,
                 0.5f,  0.5f,  0.5f,  0f,  0f,  1f,  uvTileX, 0f,
                -0.5f, -0.5f,  0.5f,  0f,  0f,  1f,  0f, uvTileY,
                 0.5f,  0.5f,  0.5f,  0f,  0f,  1f,  uvTileX, 0f,
                -0.5f,  0.5f,  0.5f,  0f,  0f,  1f,  0f, 0f,
                // Back (-Z)
                 0.5f, -0.5f, -0.5f,  0f,  0f, -1f,  0f, uvTileY,
                -0.5f, -0.5f, -0.5f,  0f,  0f, -1f,  uvTileX, uvTileY,
                -0.5f,  0.5f, -0.5f,  0f,  0f, -1f,  uvTileX, 0f,
                 0.5f, -0.5f, -0.5f,  0f,  0f, -1f,  0f, uvTileY,
                -0.5f,  0.5f, -0.5f,  0f,  0f, -1f,  uvTileX, 0f,
                 0.5f,  0.5f, -0.5f,  0f,  0f, -1f,  0f, 0f,
                // Right (+X)
                 0.5f, -0.5f,  0.5f,  1f,  0f,  0f,  0f, uvTileY,
                 0.5f, -0.5f, -0.5f,  1f,  0f,  0f,  uvTileX, uvTileY,
                 0.5f,  0.5f, -0.5f,  1f,  0f,  0f,  uvTileX, 0f,
                 0.5f, -0.5f,  0.5f,  1f,  0f,  0f,  0f, uvTileY,
                 0.5f,  0.5f, -0.5f,  1f,  0f,  0f,  uvTileX, 0f,
                 0.5f,  0.5f,  0.5f,  1f,  0f,  0f,  0f, 0f,
                // Left (-X)
                -0.5f, -0.5f, -0.5f, -1f,  0f,  0f,  0f, uvTileY,
                -0.5f, -0.5f,  0.5f, -1f,  0f,  0f,  uvTileX, uvTileY,
                -0.5f,  0.5f,  0.5f, -1f,  0f,  0f,  uvTileX, 0f,
                -0.5f, -0.5f, -0.5f, -1f,  0f,  0f,  0f, uvTileY,
                -0.5f,  0.5f,  0.5f, -1f,  0f,  0f,  uvTileX, 0f,
                -0.5f,  0.5f, -0.5f, -1f,  0f,  0f,  0f, 0f,
                // Top (+Y)
                -0.5f,  0.5f,  0.5f,  0f,  1f,  0f,  0f, uvTileY,
                 0.5f,  0.5f,  0.5f,  0f,  1f,  0f,  uvTileX, uvTileY,
                 0.5f,  0.5f, -0.5f,  0f,  1f,  0f,  uvTileX, 0f,
                -0.5f,  0.5f,  0.5f,  0f,  1f,  0f,  0f, uvTileY,
                 0.5f,  0.5f, -0.5f,  0f,  1f,  0f,  uvTileX, 0f,
                -0.5f,  0.5f, -0.5f,  0f,  1f,  0f,  0f, 0f,
                // Bottom (-Y)
                -0.5f, -0.5f, -0.5f,  0f, -1f,  0f,  0f, uvTileY,
                 0.5f, -0.5f, -0.5f,  0f, -1f,  0f,  uvTileX, uvTileY,
                 0.5f, -0.5f,  0.5f,  0f, -1f,  0f,  uvTileX, 0f,
                -0.5f, -0.5f, -0.5f,  0f, -1f,  0f,  0f, uvTileY,
                 0.5f, -0.5f,  0.5f,  0f, -1f,  0f,  uvTileX, 0f,
                -0.5f, -0.5f,  0.5f,  0f, -1f,  0f,  0f, 0f,
            )
            return GpuMesh(v)
        }

        /** Smooth vertical cylinder (height -0.5..0.5, diameter 1.0) for tires (rotZ=90), limbs, poles, trunks. */
        fun createCylinder(segments: Int = 16): GpuMesh {
            val list = ArrayList<Float>(segments * 12 * 8)
            val r = 0.5f
            fun push(x: Float, y: Float, z: Float, nx: Float, ny: Float, nz: Float, u: Float, v: Float) {
                list.add(x); list.add(y); list.add(z)
                list.add(nx); list.add(ny); list.add(nz)
                list.add(u); list.add(v)
            }
            for (i in 0 until segments) {
                val a0 = (i.toFloat() / segments) * (PI * 2.0).toFloat()
                val a1 = ((i + 1).toFloat() / segments) * (PI * 2.0).toFloat()
                val c0 = cos(a0); val s0 = sin(a0)
                val c1 = cos(a1); val s1 = sin(a1)
                val u0 = i.toFloat() / segments
                val u1 = (i + 1).toFloat() / segments

                // Side quad (CCW outward)
                push(c0 * r, -0.5f, s0 * r, c0, 0f, s0, u0, 1f)
                push(c1 * r,  0.5f, s1 * r, c1, 0f, s1, u1, 0f)
                push(c1 * r, -0.5f, s1 * r, c1, 0f, s1, u1, 1f)
                push(c0 * r, -0.5f, s0 * r, c0, 0f, s0, u0, 1f)
                push(c0 * r,  0.5f, s0 * r, c0, 0f, s0, u0, 0f)
                push(c1 * r,  0.5f, s1 * r, c1, 0f, s1, u1, 0f)

                // Top cap (+Y)
                push(0f, 0.5f, 0f, 0f, 1f, 0f, 0.5f, 0.5f)
                push(c1 * r, 0.5f, s1 * r, 0f, 1f, 0f, 0.5f + c1 * 0.5f, 0.5f + s1 * 0.5f)
                push(c0 * r, 0.5f, s0 * r, 0f, 1f, 0f, 0.5f + c0 * 0.5f, 0.5f + s0 * 0.5f)

                // Bottom cap (-Y)
                push(0f, -0.5f, 0f, 0f, -1f, 0f, 0.5f, 0.5f)
                push(c0 * r, -0.5f, s0 * r, 0f, -1f, 0f, 0.5f + c0 * 0.5f, 0.5f + s0 * 0.5f)
                push(c1 * r, -0.5f, s1 * r, 0f, -1f, 0f, 0.5f + c1 * 0.5f, 0.5f + s1 * 0.5f)
            }
            return GpuMesh(list.toFloatArray())
        }

        /** Smooth UV sphere (diameter 1.0) for character heads, helmets, rounded smoke puffs, and tree crowns. */
        fun createSphere(stacks: Int = 8, slices: Int = 12): GpuMesh {
            val list = ArrayList<Float>(stacks * slices * 6 * 8)
            val r = 0.5f
            fun push(nx: Float, ny: Float, nz: Float, u: Float, v: Float) {
                list.add(nx * r); list.add(ny * r); list.add(nz * r)
                list.add(nx); list.add(ny); list.add(nz)
                list.add(u); list.add(v)
            }
            for (st in 0 until stacks) {
                val p0 = (st.toFloat() / stacks - 0.5f) * PI.toFloat()
                val p1 = ((st + 1).toFloat() / stacks - 0.5f) * PI.toFloat()
                val cp0 = cos(p0); val sp0 = sin(p0)
                val cp1 = cos(p1); val sp1 = sin(p1)
                val v0 = 1f - st.toFloat() / stacks
                val v1 = 1f - (st + 1).toFloat() / stacks
                for (sl in 0 until slices) {
                    val t0 = (sl.toFloat() / slices) * (PI * 2.0).toFloat()
                    val t1 = ((sl + 1).toFloat() / slices) * (PI * 2.0).toFloat()
                    val ct0 = cos(t0); val st0 = sin(t0)
                    val ct1 = cos(t1); val st1 = sin(t1)
                    val u0 = sl.toFloat() / slices
                    val u1 = (sl + 1).toFloat() / slices

                    // CCW outward winding
                    push(cp0 * ct0, sp0, cp0 * st0, u0, v0)
                    push(cp1 * ct1, sp1, cp1 * st1, u1, v1)
                    push(cp0 * ct1, sp0, cp0 * st1, u1, v0)

                    push(cp0 * ct0, sp0, cp0 * st0, u0, v0)
                    push(cp1 * ct0, sp1, cp1 * st0, u0, v1)
                    push(cp1 * ct1, sp1, cp1 * st1, u1, v1)
                }
            }
            return GpuMesh(list.toFloatArray())
        }

        /** Sloped aerodynamic vehicle cabin mesh (angled windshield & rear glass!) */
        fun createCarCabinMesh(): GpuMesh {
            val bx = 0.5f
            val tx = 0.43f
            val bzFront = 0.5f
            val bzBack = -0.5f
            val tzFront = 0.24f // steep raked windshield
            val tzBack = -0.32f // sloped rear glass
            val bY = -0.5f
            val tY = 0.5f

            val list = ArrayList<Float>(36 * 8)
            fun tri(ax: Float, ay: Float, az: Float, bx: Float, by: Float, bz: Float, cx: Float, cy: Float, cz: Float, nx: Float, ny: Float, nz: Float) {
                list.addAll(listOf(ax, ay, az, nx, ny, nz, 0f, 1f))
                list.addAll(listOf(bx, by, bz, nx, ny, nz, 1f, 1f))
                list.addAll(listOf(cx, cy, cz, nx, ny, nz, 0.5f, 0f))
            }
            fun quad(a: FloatArray, b: FloatArray, c: FloatArray, d: FloatArray, nx: Float, ny: Float, nz: Float) {
                tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], nx, ny, nz)
                tri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2], nx, ny, nz)
            }
            val flb = floatArrayOf(-bx, bY, bzFront)
            val frb = floatArrayOf(bx, bY, bzFront)
            val blb = floatArrayOf(-bx, bY, bzBack)
            val brb = floatArrayOf(bx, bY, bzBack)
            val flt = floatArrayOf(-tx, tY, tzFront)
            val frt = floatArrayOf(tx, tY, tzFront)
            val blt = floatArrayOf(-tx, tY, tzBack)
            val brt = floatArrayOf(tx, tY, tzBack)

            // Front sloped windshield (+Z, +Y)
            quad(flb, frb, frt, flt, 0f, 0.45f, 0.89f)
            // Rear sloped window (-Z, +Y)
            quad(brb, blb, blt, brt, 0f, 0.45f, -0.89f)
            // Right window (+X, +Y)
            quad(frb, brb, brt, frt, 0.96f, 0.25f, 0f)
            // Left window (-X, +Y)
            quad(blb, flb, flt, blt, -0.96f, 0.25f, 0f)
            // Roof (+Y)
            quad(flt, frt, brt, blt, 0f, 1f, 0f)
            // Bottom (-Y)
            quad(blb, brb, frb, flb, 0f, -1f, 0f)
            return GpuMesh(list.toFloatArray())
        }

        /** Horizontal quad facing +Y (roads, sidewalks, shadows, puddles). */
        fun createGroundQuad(uvRepeatX: Float = 1f, uvRepeatZ: Float = 1f): GpuMesh {
            val v = floatArrayOf(
                -0.5f, 0f,  0.5f,  0f, 1f, 0f,  0f, uvRepeatZ,
                 0.5f, 0f,  0.5f,  0f, 1f, 0f,  uvRepeatX, uvRepeatZ,
                 0.5f, 0f, -0.5f,  0f, 1f, 0f,  uvRepeatX, 0f,
                -0.5f, 0f,  0.5f,  0f, 1f, 0f,  0f, uvRepeatZ,
                 0.5f, 0f, -0.5f,  0f, 1f, 0f,  uvRepeatX, 0f,
                -0.5f, 0f, -0.5f,  0f, 1f, 0f,  0f, 0f,
            )
            return GpuMesh(v)
        }

        /** Inverted pyramid marker (True Crime / GTA glowing objective chevron!). */
        fun createChevronMarker(): GpuMesh {
            val apex = floatArrayOf(0f, -0.7f, 0f)
            val top = 0.55f
            val r = 0.42f
            val pts = arrayOf(
                floatArrayOf(-r, top, r),
                floatArrayOf(r, top, r),
                floatArrayOf(r, top, -r),
                floatArrayOf(-r, top, -r),
            )
            val list = ArrayList<Float>(18 * 8)
            fun addTri(a: FloatArray, b: FloatArray, c: FloatArray, nx: Float, ny: Float, nz: Float) {
                list.addAll(listOf(a[0], a[1], a[2], nx, ny, nz, 0f, 1f))
                list.addAll(listOf(b[0], b[1], b[2], nx, ny, nz, 1f, 1f))
                list.addAll(listOf(c[0], c[1], c[2], nx, ny, nz, 0.5f, 0f))
            }
            addTri(pts[0], apex, pts[1], 0f, -0.3f, 1f)
            addTri(pts[1], apex, pts[2], 1f, -0.3f, 0f)
            addTri(pts[2], apex, pts[3], 0f, -0.3f, -1f)
            addTri(pts[3], apex, pts[0], -1f, -0.3f, 0f)
            addTri(pts[0], pts[1], pts[2], 0f, 1f, 0f)
            addTri(pts[0], pts[2], pts[3], 0f, 1f, 0f)
            return GpuMesh(list.toFloatArray())
        }
    }
}
