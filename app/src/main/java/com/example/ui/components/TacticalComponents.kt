package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.ui.theme.FireRed
import com.example.ui.theme.GlassBorder
import com.example.ui.theme.GlassBorderBright
import com.example.ui.theme.GlassSurface
import com.example.ui.theme.PoliceBlue
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextMuted
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary

@Composable
fun GlassPanel(
    modifier: Modifier = Modifier,
    borderColor: Color = GlassBorder,
    cornerRadius: Dp = 12.dp,
    contentPadding: PaddingValues = PaddingValues(12.dp),
    content: @Composable BoxScope.() -> Unit,
) {
    val shape = RoundedCornerShape(cornerRadius)
    Box(
        modifier = modifier
            .clip(shape)
            .background(
                Brush.verticalGradient(
                    colors = listOf(GlassSurface.copy(alpha = 0.88f), GlassSurface.copy(alpha = 0.72f))
                )
            )
            .border(BorderStroke(1.dp, borderColor), shape)
            .padding(contentPadding),
        content = content,
    )
}

@Composable
fun SensorBadgeChip(
    label: String,
    active: Boolean,
    accentColor: Color = SyndicateEmerald,
    onClick: (() -> Unit)? = null,
    tag: String = "",
    modifier: Modifier = Modifier,
) {
    val dotColor = if (active) accentColor else TextMuted
    val borderColor = if (active) accentColor.copy(alpha = 0.55f) else GlassBorder
    val shape = RoundedCornerShape(8.dp)
    Surface(
        modifier = modifier
            .then(if (tag.isNotEmpty()) Modifier.testTag(tag) else Modifier)
            .minimumInteractiveComponentSize()
            .then(
                if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier
            ),
        color = if (active) accentColor.copy(alpha = 0.14f) else GlassSurface.copy(alpha = 0.7f),
        shape = shape,
        border = BorderStroke(1.dp, borderColor),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(dotColor),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = if (active) TextPrimary else TextSecondary,
                maxLines = 1,
            )
        }
    }
}

@Composable
fun TacticalPrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    accent: Color = PoliceBlue,
    tag: String = "primary_action_button",
) {
    Button(
        onClick = onClick,
        modifier = modifier
            .testTag(tag)
            .height(48.dp),
        shape = RoundedCornerShape(10.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = accent,
            contentColor = Color(0xFF060B10),
        ),
        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 8.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (icon != null) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                )
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
        }
    }
}

@Composable
fun TacticalGaugeBar(
    label: String,
    valueText: String,
    fraction: Float,
    color: Color,
    modifier: Modifier = Modifier,
) {
    val clamped = fraction.coerceIn(0f, 1f)
    Box(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 2.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(text = label, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
            Text(text = valueText, style = MaterialTheme.typography.labelSmall, color = TextPrimary)
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 15.dp)
                .height(6.dp)
                .clip(RoundedCornerShape(3.dp))
                .background(Color(0xFF1D2A38)),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(clamped)
                    .height(6.dp)
                    .clip(RoundedCornerShape(3.dp))
                    .background(color),
            )
        }
    }
}

@Composable
fun FactionScoreBar(
    policeScore: Int,
    fireScore: Int,
    syndicateScore: Int,
    modifier: Modifier = Modifier,
) {
    val total = (policeScore + fireScore + syndicateScore).coerceAtLeast(1).toFloat()
    val pWeight = (policeScore / total).coerceAtLeast(0.08f)
    val fWeight = (fireScore / total).coerceAtLeast(0.08f)
    val sWeight = (syndicateScore / total).coerceAtLeast(0.08f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(6.dp)
            .clip(RoundedCornerShape(3.dp))
            .border(0.5.dp, GlassBorderBright, RoundedCornerShape(3.dp)),
    ) {
        Box(modifier = Modifier.weight(pWeight).height(6.dp).background(PoliceBlue))
        Box(modifier = Modifier.weight(fWeight).height(6.dp).background(FireRed))
        Box(modifier = Modifier.weight(sWeight).height(6.dp).background(SyndicateEmerald))
    }
}
