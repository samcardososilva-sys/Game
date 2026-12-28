package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp

private val TacticalDarkColorScheme = darkColorScheme(
    primary = PoliceBlue,
    onPrimary = VoidObsidian,
    primaryContainer = PoliceBlueDim,
    onPrimaryContainer = TextPrimary,
    secondary = FireRed,
    onSecondary = TextPrimary,
    secondaryContainer = FireRedDim,
    onSecondaryContainer = TextPrimary,
    tertiary = AmberFire,
    onTertiary = VoidObsidian,
    tertiaryContainer = AmberFireDim,
    onTertiaryContainer = TextPrimary,
    background = TacticalBg,
    onBackground = TextPrimary,
    surface = GlassSurfaceSolid,
    onSurface = TextPrimary,
    surfaceVariant = GlassSurfaceElevated,
    onSurfaceVariant = TextSecondary,
    outline = GlassBorder,
    outlineVariant = GlassBorderBright,
    error = FireRed,
    onError = TextPrimary,
)

private val TacticalShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(6.dp),
    medium = RoundedCornerShape(10.dp),
    large = RoundedCornerShape(14.dp),
    extraLarge = RoundedCornerShape(18.dp),
)

@Composable
fun ProtocoloCinzaTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = TacticalDarkColorScheme,
        typography = TacticalTypography,
        shapes = TacticalShapes,
        content = content,
    )
}
