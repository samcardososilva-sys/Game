package com.example.platform

import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material.icons.rounded.VideocamOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.ui.theme.FireRed
import com.example.ui.theme.GlassBorderBright
import com.example.ui.theme.ScrimDark
import com.example.ui.theme.SyndicateEmerald
import com.example.ui.theme.TextPrimary
import com.example.ui.theme.TextSecondary

/**
 * Compact on-demand CameraX Bodycam PIP (320x240 low-bandwidth tactical target).
 * Gracefully falls back when permission is absent or camera hardware is unavailable.
 */
@Composable
fun BodycamPipView(
    unitLabel: String,
    camPermissionGranted: Boolean,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var cameraFailed by remember { mutableStateOf(false) }

    Box(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(ScrimDark)
            .border(1.dp, GlassBorderBright, RoundedCornerShape(10.dp)),
    ) {
        if (camPermissionGranted && !cameraFailed) {
            val previewView = remember {
                PreviewView(context).apply {
                    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                    scaleType = PreviewView.ScaleType.FILL_CENTER
                }
            }
            DisposableEffect(lifecycleOwner, camPermissionGranted) {
                val future = ProcessCameraProvider.getInstance(context)
                var boundProvider: ProcessCameraProvider? = null
                future.addListener({
                    runCatching {
                        val provider = future.get()
                        boundProvider = provider
                        val resSelector = ResolutionSelector.Builder()
                            .setResolutionStrategy(
                                ResolutionStrategy(
                                    Size(320, 240),
                                    ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER,
                                )
                            )
                            .build()
                        val preview = Preview.Builder()
                            .setResolutionSelector(resSelector)
                            .build()
                            .also { it.surfaceProvider = previewView.surfaceProvider }
                        provider.unbindAll()
                        provider.bindToLifecycle(
                            lifecycleOwner,
                            CameraSelector.DEFAULT_BACK_CAMERA,
                            preview,
                        )
                    }.onFailure {
                        cameraFailed = true
                    }
                }, ContextCompat.getMainExecutor(context))

                onDispose {
                    runCatching { boundProvider?.unbindAll() }
                }
            }
            AndroidView(
                factory = { previewView },
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Icon(
                    imageVector = if (cameraFailed) Icons.Rounded.VideocamOff else Icons.Rounded.Videocam,
                    contentDescription = "Status Bodycam",
                    tint = TextSecondary,
                    modifier = Modifier.size(20.dp),
                )
                Text(
                    text = if (cameraFailed) "FEED STANDBY" else "PERMISSÃO REQ.",
                    style = MaterialTheme.typography.labelSmall,
                    color = TextSecondary,
                )
            }
        }

        Row(
            modifier = Modifier
                .align(Alignment.TopStart)
                .background(ScrimDark)
                .padding(horizontal = 6.dp, vertical = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(6.dp)
                    .clip(CircleShape)
                    .background(if (camPermissionGranted && !cameraFailed) FireRed else SyndicateEmerald),
            )
            Text(
                text = "BODYCAM: $unitLabel",
                style = MaterialTheme.typography.labelSmall,
                color = TextPrimary,
            )
        }
    }
}
