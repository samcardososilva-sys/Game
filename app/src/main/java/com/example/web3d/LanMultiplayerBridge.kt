package com.example.web3d

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Pure-Kotlin Native Android LAN Discovery & Relay Engine (zero extra Gradle dependencies).
 *
 * Allows TWO Android phones running this APK on the SAME Wi-Fi or mobile Hotspot to:
 * 1) Automatically discover each other via NsdManager (mDNS "_protocolocinza._tcp.") AND UDP Broadcast (port 8766).
 * 2) Relay real-time JSON gameplay packets over a TCP Socket ServerSocket hosted on the Host phone (port 8765+),
 *    completely bypassing WebView HTTPS->WS mixed-content blocks.
 */
class LanMultiplayerBridge(
    private val context: Context,
    private val onPacketReceived: (String) -> Unit,
    private val onRoomsUpdated: (String) -> Unit,
    private val onStatusEvent: (String) -> Unit,
) {
    companion object {
        private const val TAG = "LanMultiplayerBridge"
        private const val SERVICE_TYPE = "_protocolocinza._tcp."
        private const val DEFAULT_TCP_PORT = 8765
        private const val UDP_DISCOVERY_PORT = 8766
        private const val BEACON_PREFIX = "PV3D"
    }

    data class DiscoveredLanRoom(
        val roomCode: String,
        val hostName: String,
        val hostIp: String,
        val port: Int,
        val players: Int,
        val lastSeenMs: Long,
    )

    private val runningHost = AtomicBoolean(false)
    private val runningClient = AtomicBoolean(false)
    private val discovering = AtomicBoolean(false)

    private var serverSocket: ServerSocket? = null
    private var clientSocket: Socket? = null
    private var clientWriter: BufferedWriter? = null
    private val hostClients = CopyOnWriteArrayList<ClientSession>()

    private var udpBeaconSocket: DatagramSocket? = null
    private var udpListenSocket: DatagramSocket? = null
    private var multicastLock: WifiManager.MulticastLock? = null

    private val nsdManager: NsdManager? =
        context.getSystemService(Context.NSD_SERVICE) as? NsdManager
    private var registrationListener: NsdManager.RegistrationListener? = null
    private var discoveryListener: NsdManager.DiscoveryListener? = null

    private val discoveredRooms = ConcurrentHashMap<String, DiscoveredLanRoom>()
    private var activeHostRoomCode: String = "PV-7777"
    private var activeHostName: String = "HOST"
    private var activeHostPort: Int = DEFAULT_TCP_PORT

    private class ClientSession(
        val socket: Socket,
        val writer: BufferedWriter,
    )

    fun getLocalIpv4Address(): String {
        return try {
            val interfaces = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
            for (ni in interfaces) {
                if (!ni.isUp || ni.isLoopback) continue
                val addrs = ni.inetAddresses.toList()
                for (addr in addrs) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val ip = addr.hostAddress ?: continue
                        if (ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172.")) {
                            return ip
                        }
                    }
                }
            }
            for (ni in interfaces) {
                if (!ni.isUp || ni.isLoopback) continue
                for (addr in ni.inetAddresses.toList()) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        return addr.hostAddress ?: continue
                    }
                }
            }
            "127.0.0.1"
        } catch (e: Exception) {
            Log.w(TAG, "Failed to get LAN IP", e)
            "127.0.0.1"
        }
    }

    fun startHost(roomCode: String, hostName: String): String {
        stopConnection()
        val cleanRoom = roomCode.trim().uppercase().replace("|", "").ifBlank { "PV-7777" }
        val cleanName = hostName.trim().replace("|", "").ifBlank { "HOST" }
        activeHostRoomCode = cleanRoom
        activeHostName = cleanName

        val ss = try {
            ServerSocket(DEFAULT_TCP_PORT)
        } catch (_: Exception) {
            ServerSocket(0)
        }
        serverSocket = ss
        activeHostPort = ss.localPort
        runningHost.set(true)

        val localIp = getLocalIpv4Address()

        // Accept incoming TCP clients concurrently and relay packets to everyone else
        Thread({
            while (runningHost.get()) {
                try {
                    val sock = ss.accept()
                    sock.tcpNoDelay = true
                    val writer = BufferedWriter(OutputStreamWriter(sock.getOutputStream(), Charsets.UTF_8))
                    val session = ClientSession(sock, writer)
                    hostClients.add(session)
                    emitStatus("CONECTADO", "Novo jogador conectado ao Host! (${hostClients.size + 1} na sala)")
                    handleHostClientLoop(session)
                } catch (_: Exception) {
                    if (!runningHost.get()) break
                }
            }
        }, "lan-host-accept").start()

        // Register mDNS NsdService so nearby Android devices find the room cleanly
        registerNsdService(cleanRoom, activeHostPort)

        // Start UDP broadcast beacon every 1.4s (works on routers & hotspots where mDNS may be slow)
        startUdpBeacon(cleanRoom, cleanName, localIp, activeHostPort)

        val result = JSONObject()
            .put("ok", true)
            .put("roomCode", cleanRoom)
            .put("ip", localIp)
            .put("port", activeHostPort)
            .put("players", 1 + hostClients.size)
        return result.toString()
    }

    private fun handleHostClientLoop(session: ClientSession) {
        Thread({
            try {
                val reader = BufferedReader(InputStreamReader(session.socket.getInputStream(), Charsets.UTF_8))
                while (runningHost.get()) {
                    val line = reader.readLine() ?: break
                    if (line.isBlank()) continue
                    // Deliver to host WebView
                    onPacketReceived(line)
                    // Relay to all other connected guests
                    for (other in hostClients) {
                        if (other === session) continue
                        synchronized(other.writer) {
                            try {
                                other.writer.write(line)
                                other.writer.newLine()
                                other.writer.flush()
                            } catch (_: Exception) {
                                hostClients.remove(other)
                            }
                        }
                    }
                }
            } catch (_: Exception) {
                // client disconnected
            } finally {
                hostClients.remove(session)
                try {
                    session.socket.close()
                } catch (_: Exception) {
                }
                if (runningHost.get()) {
                    emitStatus("HOST_ATIVO", "Jogador desconectou. (${hostClients.size + 1} na sala)")
                }
            }
        }, "lan-host-client").start()
    }

    fun connectToHost(hostIp: String, port: Int, roomCode: String): String {
        stopConnection()
        val ip = hostIp.trim()
        val p = if (port in 1..65535) port else DEFAULT_TCP_PORT
        if (ip.isBlank()) {
            return JSONObject().put("ok", false).put("message", "IP do Host inválido.").toString()
        }

        runningClient.set(true)
        Thread({
            try {
                val sock = Socket(ip, p)
                sock.tcpNoDelay = true
                clientSocket = sock
                val writer = BufferedWriter(OutputStreamWriter(sock.getOutputStream(), Charsets.UTF_8))
                clientWriter = writer
                emitStatus("CONNECTED", "Conectado ao Host LAN $roomCode ($ip:$p)!")

                val reader = BufferedReader(InputStreamReader(sock.getInputStream(), Charsets.UTF_8))
                while (runningClient.get()) {
                    val line = reader.readLine() ?: break
                    if (line.isNotBlank()) {
                        onPacketReceived(line)
                    }
                }
            } catch (e: Exception) {
                if (runningClient.get()) {
                    emitStatus("ERROR", "Falha ao conectar em $ip:$p — ${e.message ?: "rede indisponível"}")
                }
            } finally {
                runningClient.set(false)
                clientWriter = null
                try {
                    clientSocket?.close()
                } catch (_: Exception) {
                }
                clientSocket = null
            }
        }, "lan-client-conn").start()

        return JSONObject()
            .put("ok", true)
            .put("ip", ip)
            .put("port", p)
            .put("roomCode", roomCode)
            .toString()
    }

    fun sendPacket(jsonPayload: String): Boolean {
        if (jsonPayload.isBlank()) return false
        val line = jsonPayload.replace("\n", " ").replace("\r", " ")
        if (runningHost.get()) {
            var sentAny = false
            for (session in hostClients) {
                synchronized(session.writer) {
                    try {
                        session.writer.write(line)
                        session.writer.newLine()
                        session.writer.flush()
                        sentAny = true
                    } catch (_: Exception) {
                        hostClients.remove(session)
                    }
                }
            }
            return sentAny
        }
        if (runningClient.get()) {
            val w = clientWriter ?: return false
            synchronized(w) {
                return try {
                    w.write(line)
                    w.newLine()
                    w.flush()
                    true
                } catch (_: Exception) {
                    false
                }
            }
        }
        return false
    }

    fun startDiscovery() {
        if (discovering.getAndSet(true)) {
            pushRoomsToJs()
            return
        }
        acquireMulticastLock()
        startUdpListener()
        startNsdDiscovery()
        // Periodically prune stale rooms (> 6s without beacon)
        Thread({
            while (discovering.get()) {
                try {
                    Thread.sleep(2000)
                } catch (_: InterruptedException) {
                    break
                }
                val now = System.currentTimeMillis()
                val removed = discoveredRooms.entries.removeIf { now - it.value.lastSeenMs > 6500 }
                if (removed) pushRoomsToJs()
            }
        }, "lan-prune").start()
    }

    fun stopDiscovery() {
        discovering.set(false)
        try {
            discoveryListener?.let { nsdManager?.stopServiceDiscovery(it) }
        } catch (_: Exception) {
        }
        discoveryListener = null
        try {
            udpListenSocket?.close()
        } catch (_: Exception) {
        }
        udpListenSocket = null
        releaseMulticastLock()
    }

    fun stopConnection() {
        runningHost.set(false)
        runningClient.set(false)
        try {
            registrationListener?.let { nsdManager?.unregisterService(it) }
        } catch (_: Exception) {
        }
        registrationListener = null
        try {
            udpBeaconSocket?.close()
        } catch (_: Exception) {
        }
        udpBeaconSocket = null
        for (s in hostClients) {
            try {
                s.socket.close()
            } catch (_: Exception) {
            }
        }
        hostClients.clear()
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        serverSocket = null
        clientWriter = null
        try {
            clientSocket?.close()
        } catch (_: Exception) {
        }
        clientSocket = null
    }

    fun dispose() {
        stopConnection()
        stopDiscovery()
    }

    private fun startUdpBeacon(roomCode: String, hostName: String, ip: String, port: Int) {
        Thread({
            try {
                val ds = DatagramSocket()
                ds.broadcast = true
                udpBeaconSocket = ds
                val broadcastAddr = InetAddress.getByName("255.255.255.255")
                while (runningHost.get()) {
                    val players = 1 + hostClients.size
                    val msg = "$BEACON_PREFIX|$roomCode|$hostName|$ip|$port|$players".toByteArray(Charsets.UTF_8)
                    val pkt = DatagramPacket(msg, msg.size, broadcastAddr, UDP_DISCOVERY_PORT)
                    try {
                        ds.send(pkt)
                    } catch (_: Exception) {
                    }
                    try {
                        Thread.sleep(1400)
                    } catch (_: InterruptedException) {
                        break
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "UDP beacon stopped", e)
            }
        }, "lan-udp-beacon").start()
    }

    private fun startUdpListener() {
        Thread({
            try {
                val ds = DatagramSocket(UDP_DISCOVERY_PORT)
                ds.broadcast = true
                ds.soTimeout = 1500
                udpListenSocket = ds
                val buf = ByteArray(512)
                val myIp = getLocalIpv4Address()
                while (discovering.get()) {
                    val pkt = DatagramPacket(buf, buf.size)
                    try {
                        ds.receive(pkt)
                        val text = String(pkt.data, pkt.offset, pkt.length, Charsets.UTF_8)
                        val parts = text.split("|")
                        if (parts.size >= 6 && parts[0] == BEACON_PREFIX) {
                            val roomCode = parts[1]
                            val hostName = parts[2]
                            val hostIp = if (parts[3].isBlank() || parts[3] == "127.0.0.1") {
                                pkt.address?.hostAddress ?: continue
                            } else {
                                parts[3]
                            }
                            if (hostIp == myIp && runningHost.get()) continue
                            val port = parts[4].toIntOrNull() ?: DEFAULT_TCP_PORT
                            val players = parts[5].toIntOrNull() ?: 1
                            val key = "$hostIp:$port"
                            discoveredRooms[key] = DiscoveredLanRoom(
                                roomCode = roomCode,
                                hostName = hostName,
                                hostIp = hostIp,
                                port = port,
                                players = players,
                                lastSeenMs = System.currentTimeMillis(),
                            )
                            pushRoomsToJs()
                        }
                    } catch (_: SocketTimeoutException) {
                        // continue loop
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "UDP discovery listener unavailable: ${e.message}")
            }
        }, "lan-udp-listen").start()
    }

    private fun registerNsdService(roomCode: String, port: Int) {
        val mgr = nsdManager ?: return
        val info = NsdServiceInfo().apply {
            serviceName = "PV3D_$roomCode"
            serviceType = SERVICE_TYPE
            setPort(port)
        }
        val listener = object : NsdManager.RegistrationListener {
            override fun onServiceRegistered(serviceInfo: NsdServiceInfo?) {
                Log.d(TAG, "NSD registered: ${serviceInfo?.serviceName}")
            }

            override fun onRegistrationFailed(serviceInfo: NsdServiceInfo?, errorCode: Int) {
                Log.w(TAG, "NSD register failed: $errorCode")
            }

            override fun onServiceUnregistered(serviceInfo: NsdServiceInfo?) {}
            override fun onUnregistrationFailed(serviceInfo: NsdServiceInfo?, errorCode: Int) {}
        }
        registrationListener = listener
        try {
            mgr.registerService(info, NsdManager.PROTOCOL_DNS_SD, listener)
        } catch (e: Exception) {
            Log.w(TAG, "registerService error", e)
        }
    }

    private fun startNsdDiscovery() {
        val mgr = nsdManager ?: return
        val myIp = getLocalIpv4Address()
        val listener = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(regType: String?) {}
            override fun onServiceFound(service: NsdServiceInfo?) {
                if (service == null) return
                if (!service.serviceName.startsWith("PV3D_")) return
                try {
                    mgr.resolveService(
                        service,
                        object : NsdManager.ResolveListener {
                            override fun onResolveFailed(serviceInfo: NsdServiceInfo?, errorCode: Int) {}
                            override fun onServiceResolved(serviceInfo: NsdServiceInfo?) {
                                val ip = serviceInfo?.host?.hostAddress ?: return
                                if (ip == myIp && runningHost.get()) return
                                val port = serviceInfo.port
                                val roomCode = serviceInfo.serviceName.removePrefix("PV3D_")
                                val key = "$ip:$port"
                                discoveredRooms[key] = DiscoveredLanRoom(
                                    roomCode = roomCode,
                                    hostName = "HOST_LAN",
                                    hostIp = ip,
                                    port = port,
                                    players = 1,
                                    lastSeenMs = System.currentTimeMillis(),
                                )
                                pushRoomsToJs()
                            }
                        }
                    )
                } catch (_: Exception) {
                }
            }

            override fun onServiceLost(service: NsdServiceInfo?) {}
            override fun onDiscoveryStopped(serviceType: String?) {}
            override fun onStartDiscoveryFailed(serviceType: String?, errorCode: Int) {
                Log.w(TAG, "NSD startDiscoveryFailed: $errorCode")
            }

            override fun onStopDiscoveryFailed(serviceType: String?, errorCode: Int) {}
        }
        discoveryListener = listener
        try {
            mgr.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener)
        } catch (e: Exception) {
            Log.w(TAG, "discoverServices error", e)
        }
    }

    private fun acquireMulticastLock() {
        try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            if (multicastLock == null) {
                multicastLock = wm?.createMulticastLock("protocolo_cinza_lan")?.apply {
                    setReferenceCounted(false)
                }
            }
            multicastLock?.acquire()
        } catch (_: Exception) {
        }
    }

    private fun releaseMulticastLock() {
        try {
            if (multicastLock?.isHeld == true) multicastLock?.release()
        } catch (_: Exception) {
        }
    }

    private fun pushRoomsToJs() {
        val arr = JSONArray()
        for (r in discoveredRooms.values) {
            arr.put(
                JSONObject()
                    .put("roomCode", r.roomCode)
                    .put("hostName", r.hostName)
                    .put("hostIp", r.hostIp)
                    .put("port", r.port)
                    .put("players", r.players)
            )
        }
        onRoomsUpdated(arr.toString())
    }

    private fun emitStatus(status: String, message: String) {
        val obj = JSONObject()
            .put("status", status)
            .put("message", message)
            .toString()
        onStatusEvent(obj)
    }
}
