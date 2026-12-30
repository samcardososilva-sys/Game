package com.example.web3d

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.game3d.Game3DScreen
import com.example.model.DayCycle
import com.example.model.OperatorClass
import com.example.model.SensorState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.io.ByteArrayInputStream

private const val VIRTUAL_HOST = "game.local"
private const val ENTRY_URL = "https://$VIRTUAL_HOST/web3d/index.html"
private const val TAG = "ThreeJsGameScreen"

/**
 * Fullscreen WebView host for the bundled Three.js + React 3D game (app/src/main/assets/web3d/).
 * Uses a secure virtual origin (https://game.local/) so ES modules, WebGL2, WebRTC, mic, camera,
 * and geolocation work cleanly. If WebView WebGL fails (e.g., headless software emulator image),
 * it seamlessly falls back to the native OpenGL ES 2.0 3D engine (Game3DScreen) — zero white screen.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun ThreeJsGameScreen(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()

    var useNativeOpenGlFallback by remember { mutableStateOf(false) }
    var fallbackReason by remember { mutableStateOf<String?>(null) }

    var pendingWebPermission by remember { mutableStateOf<PermissionRequest?>(null) }
    var pendingGeoCallback by remember { mutableStateOf<GeolocationPermissions.Callback?>(null) }
    var pendingGeoOrigin by remember { mutableStateOf<String?>(null) }
    var pendingFileCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }

    // Zero-permission Android Storage Access Framework (SAF) audio picker for <input type="file" accept="audio/*" multiple>
    val audioFilePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        val cb = pendingFileCallback
        pendingFileCallback = null
        if (cb != null) {
            if (uris.isNotEmpty()) {
                cb.onReceiveValue(uris.toTypedArray())
            } else {
                cb.onReceiveValue(null)
            }
        }
    }

    val mediaPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val req = pendingWebPermission
        if (req != null) {
            val grantedResources = req.resources.filter { res ->
                when (res) {
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE ->
                        results[Manifest.permission.RECORD_AUDIO] == true ||
                            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE ->
                        results[Manifest.permission.CAMERA] == true ||
                            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                    else -> false
                }
            }.toTypedArray()

            if (grantedResources.isNotEmpty()) req.grant(grantedResources) else req.deny()
            pendingWebPermission = null
        }
    }

    val geoPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val granted = results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        pendingGeoCallback?.invoke(pendingGeoOrigin, granted, false)
        pendingGeoCallback = null
        pendingGeoOrigin = null
    }

    if (useNativeOpenGlFallback) {
        Log.w(TAG, "Switching to native OpenGL ES 2.0 3D engine: $fallbackReason")
        Game3DScreen(
            actNumber = 1,
            operatorClass = OperatorClass.BOMBEIRO,
            dayCycle = DayCycle.NOITE_CHUVA,
            sensorState = SensorState(
                gpsGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED,
                micGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED,
                camGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED,
            ),
            bodycamOpen = false,
            callsign = "BOMBEIRO-01",
            onToggleBodycam = {},
            onPttHeld = {},
            onExit = { _, _, _, _ ->
                useNativeOpenGlFallback = false
            },
        )
        return
    }

    val triggerFallback: (String) -> Unit = { reason ->
        scope.launch(Dispatchers.Main) {
            if (!useNativeOpenGlFallback) {
                fallbackReason = reason
                useNativeOpenGlFallback = true
            }
        }
    }

    val webViewRef = remember { arrayOfNulls<WebView>(1) }
    val lanBridge = remember(context) {
        LanMultiplayerBridge(
            context = context,
            onPacketReceived = { json ->
                scope.launch(Dispatchers.Main) {
                    val quoted = org.json.JSONObject.quote(json)
                    webViewRef[0]?.evaluateJavascript(
                        "window.__onLanPacket && window.__onLanPacket($quoted);",
                        null
                    )
                }
            },
            onRoomsUpdated = { roomsJson ->
                scope.launch(Dispatchers.Main) {
                    val quoted = org.json.JSONObject.quote(roomsJson)
                    webViewRef[0]?.evaluateJavascript(
                        "window.__onLanRooms && window.__onLanRooms($quoted);",
                        null
                    )
                }
            },
            onStatusEvent = { statusJson ->
                scope.launch(Dispatchers.Main) {
                    val quoted = org.json.JSONObject.quote(statusJson)
                    webViewRef[0]?.evaluateJavascript(
                        "window.__onLanStatus && window.__onLanStatus($quoted);",
                        null
                    )
                }
            },
        )
    }

    val webView = remember(context) {
        WebView.setWebContentsDebuggingEnabled(true)
        WebView(context).apply {
            webViewRef[0] = this
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            // Keep default compositor layer (LAYER_TYPE_NONE) so Chromium chooses optimal GPU/SwiftShader path
            setBackgroundColor(Color.parseColor("#070D17"))
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = android.view.View.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = true
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                cacheMode = WebSettings.LOAD_DEFAULT
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
            }

            addJavascriptInterface(
                object {
                    @JavascriptInterface
                    fun onWebGlFallback(reason: String) {
                        Log.e(TAG, "Three.js WebGL fallback requested: $reason")
                        triggerFallback(reason)
                    }

                    @JavascriptInterface
                    fun copyToClipboard(text: String): Boolean {
                        return try {
                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            cm.setPrimaryClip(ClipData.newPlainText("Protocolo Cinza", text))
                            true
                        } catch (e: Exception) {
                            Log.w(TAG, "Clipboard copy failed", e)
                            false
                        }
                    }

                    @JavascriptInterface
                    fun getLocalLanIp(): String = lanBridge.getLocalIpv4Address()

                    @JavascriptInterface
                    fun lanStartHost(roomCode: String, hostName: String): String =
                        lanBridge.startHost(roomCode, hostName)

                    @JavascriptInterface
                    fun lanConnectHost(hostIp: String, port: Int, roomCode: String): String =
                        lanBridge.connectToHost(hostIp, port, roomCode)

                    @JavascriptInterface
                    fun lanSend(jsonPayload: String): Boolean =
                        lanBridge.sendPacket(jsonPayload)

                    @JavascriptInterface
                    fun lanStartDiscovery() {
                        lanBridge.startDiscovery()
                    }

                    @JavascriptInterface
                    fun lanStopDiscovery() {
                        lanBridge.stopDiscovery()
                    }

                    @JavascriptInterface
                    fun lanStop() {
                        lanBridge.stopConnection()
                    }
                },
                "AndroidBridge"
            )

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val uri = request?.url ?: return null
                    if (uri.host != VIRTUAL_HOST) return null
                    val path = uri.path?.removePrefix("/") ?: return null
                    return loadAssetResponse(context, path)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    return request?.url?.host != VIRTUAL_HOST
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame == true) {
                        val desc = error?.description?.toString() ?: "Main frame load error"
                        Log.e(TAG, "WebView main frame error: $desc")
                        triggerFallback(desc)
                    }
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?
                ): Boolean {
                    val crashed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) detail?.didCrash() == true else true
                    Log.e(TAG, "WebView render process gone (didCrash=$crashed)")
                    triggerFallback("Render process gone")
                    return true
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                    if (consoleMessage != null) {
                        val msg = "[JS ${consoleMessage.messageLevel()}] ${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                        Log.d(TAG, msg)
                    }
                    return true
                }

                override fun onPermissionRequest(request: PermissionRequest) {
                    val needed = mutableListOf<String>()
                    val autoGrant = mutableListOf<String>()

                    for (res in request.resources) {
                        when (res) {
                            PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                                if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO)
                                    == PackageManager.PERMISSION_GRANTED
                                ) autoGrant.add(res) else needed.add(Manifest.permission.RECORD_AUDIO)
                            }
                            PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                                if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA)
                                    == PackageManager.PERMISSION_GRANTED
                                ) autoGrant.add(res) else needed.add(Manifest.permission.CAMERA)
                            }
                        }
                    }

                    if (needed.isEmpty()) {
                        if (autoGrant.isNotEmpty()) request.grant(autoGrant.toTypedArray()) else request.deny()
                    } else {
                        pendingWebPermission = request
                        mediaPermissionLauncher.launch(needed.toTypedArray())
                    }
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    pendingFileCallback?.onReceiveValue(null)
                    pendingFileCallback = filePathCallback
                    return try {
                        val acceptTypes = fileChooserParams?.acceptTypes
                            ?.flatMap { it.split(',') }
                            ?.map { it.trim() }
                            ?.filter { it.contains('/') }
                            ?.distinct()
                            ?.toTypedArray()
                            ?.ifEmpty { arrayOf("audio/*") }
                            ?: arrayOf("audio/*")
                        audioFilePickerLauncher.launch(acceptTypes)
                        true
                    } catch (e: Exception) {
                        Log.e(TAG, "Failed to open SAF audio picker", e)
                        pendingFileCallback?.onReceiveValue(null)
                        pendingFileCallback = null
                        false
                    }
                }

                override fun onGeolocationPermissionsShowPrompt(
                    origin: String,
                    callback: GeolocationPermissions.Callback
                ) {
                    val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    if (fine || coarse) {
                        callback.invoke(origin, true, false)
                    } else {
                        pendingGeoOrigin = origin
                        pendingGeoCallback = callback
                        geoPermissionLauncher.launch(
                            arrayOf(
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION
                            )
                        )
                    }
                }
            }
        }
    }

    DisposableEffect(lifecycleOwner, webView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> webView.onResume()
                Lifecycle.Event.ON_PAUSE -> webView.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        webView.post {
            if (webView.url == null) {
                webView.loadUrl(ENTRY_URL)
            }
        }
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            lanBridge.dispose()
            webView.stopLoading()
            webView.destroy()
        }
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(androidx.compose.ui.graphics.Color(0xFF070D17))
    ) {
        AndroidView(
            factory = { webView },
            modifier = Modifier
                .fillMaxSize()
                .testTag("threejs_webview")
        )
    }
}

private fun loadAssetResponse(context: Context, rawPath: String): WebResourceResponse {
    val cleanPath = Uri.parse(rawPath).path?.replace("..", "")?.trimStart('/') ?: "web3d/index.html"
    val finalPath = if (cleanPath.isBlank() || cleanPath == "web3d") "web3d/index.html" else cleanPath

    return try {
        val stream = context.assets.open(finalPath)
        val mime = guessMimeType(finalPath)
        WebResourceResponse(
            mime,
            "UTF-8",
            200,
            "OK",
            mapOf(
                "Access-Control-Allow-Origin" to "*",
                "Cache-Control" to "no-store",
                "X-Content-Type-Options" to "nosniff"
            ),
            stream
        )
    } catch (_: Exception) {
        WebResourceResponse(
            "text/plain",
            "UTF-8",
            404,
            "Not Found",
            mapOf("Access-Control-Allow-Origin" to "*"),
            ByteArrayInputStream(ByteArray(0))
        )
    }
}

private fun guessMimeType(path: String): String = when {
    path.endsWith(".html", ignoreCase = true) -> "text/html"
    path.endsWith(".js", ignoreCase = true) || path.endsWith(".mjs", ignoreCase = true) -> "text/javascript"
    path.endsWith(".css", ignoreCase = true) -> "text/css"
    path.endsWith(".json", ignoreCase = true) -> "application/json"
    path.endsWith(".svg", ignoreCase = true) -> "image/svg+xml"
    path.endsWith(".png", ignoreCase = true) -> "image/png"
    path.endsWith(".jpg", ignoreCase = true) || path.endsWith(".jpeg", ignoreCase = true) -> "image/jpeg"
    path.endsWith(".webp", ignoreCase = true) -> "image/webp"
    path.endsWith(".glb", ignoreCase = true) -> "model/gltf-binary"
    path.endsWith(".gltf", ignoreCase = true) -> "model/gltf+json"
    else -> "application/octet-stream"
}
