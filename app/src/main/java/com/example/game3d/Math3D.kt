package com.example.game3d

import android.opengl.Matrix
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

object Math3D {
    fun setIdentity(m: FloatArray) = Matrix.setIdentityM(m, 0)

    fun setPerspective(
        m: FloatArray,
        fovyDeg: Float,
        aspect: Float,
        near: Float,
        far: Float,
    ) {
        Matrix.perspectiveM(m, 0, fovyDeg, aspect.coerceAtLeast(0.4f), near, far)
    }

    fun setLookAt(
        m: FloatArray,
        eyeX: Float, eyeY: Float, eyeZ: Float,
        centerX: Float, centerY: Float, centerZ: Float,
        upX: Float = 0f, upY: Float = 1f, upZ: Float = 0f,
    ) {
        Matrix.setLookAtM(m, 0, eyeX, eyeY, eyeZ, centerX, centerY, centerZ, upX, upY, upZ)
    }

    fun multiply(out: FloatArray, a: FloatArray, b: FloatArray) {
        Matrix.multiplyMM(out, 0, a, 0, b, 0)
    }

    fun setTRS(
        m: FloatArray,
        tx: Float, ty: Float, tz: Float,
        rotYDeg: Float = 0f,
        rotXDeg: Float = 0f,
        rotZDeg: Float = 0f,
        sx: Float = 1f, sy: Float = 1f, sz: Float = 1f,
    ) {
        Matrix.setIdentityM(m, 0)
        Matrix.translateM(m, 0, tx, ty, tz)
        if (rotYDeg != 0f) Matrix.rotateM(m, 0, rotYDeg, 0f, 1f, 0f)
        if (rotXDeg != 0f) Matrix.rotateM(m, 0, rotXDeg, 1f, 0f, 0f)
        if (rotZDeg != 0f) Matrix.rotateM(m, 0, rotZDeg, 0f, 0f, 1f)
        if (sx != 1f || sy != 1f || sz != 1f) Matrix.scaleM(m, 0, sx, sy, sz)
    }

    fun normalizeAngleRad(a: Float): Float {
        var r = a
        val twoPi = (PI * 2.0).toFloat()
        while (r > PI) r -= twoPi
        while (r < -PI) r += twoPi
        return r
    }

    fun lerpAngleRad(from: Float, to: Float, t: Float): Float {
        val diff = normalizeAngleRad(to - from)
        return from + diff * t.coerceIn(0f, 1f)
    }

    fun forwardX(yawRad: Float): Float = sin(yawRad)
    fun forwardZ(yawRad: Float): Float = cos(yawRad)
}
