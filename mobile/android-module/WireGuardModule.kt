package com.roamvpn.mobile

import android.app.Activity
import android.content.Intent
import android.net.VpnService
import android.util.Log
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.wireguard.android.backend.BackendException
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import java.io.ByteArrayInputStream
import java.nio.charset.StandardCharsets

/**
 * WireGuardModule — exposes connect/disconnect/getStatistics to JavaScript.
 *
 * This is the canonical GoBackend integration pattern (the same one the
 * WireGuard Android app uses). Copy this file plus WireGuardPackage.kt into
 * android/app/src/main/java/com/roamvpn/mobile/ after `npx expo prebuild`,
 * then follow the manifest/gradle steps in mobile/README.md.
 */
class WireGuardModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var pendingPromise: Promise? = null
    private var pendingName: String? = null
    private var pendingConfig: String? = null

    companion object {
        private const val TAG = "WireGuardModule"
        private const val REQUEST_CODE_VPN_PERMISSION = 9001
        private var backend: GoBackend? = null
        private val tunnels = HashMap<String, Tunnel>()
    }

    private val activityListener: ActivityEventListener =
        object : BaseActivityEventListener() {
            override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
                if (requestCode != REQUEST_CODE_VPN_PERMISSION) return
                val name = pendingName
                val config = pendingConfig
                val promise = pendingPromise
                pendingName = null
                pendingConfig = null
                pendingPromise = null
                if (resultCode == Activity.RESULT_OK && name != null && config != null) {
                    connect(name, config, promise)
                } else {
                    promise?.reject("PERMISSION_DENIED", "VPN permission was not granted")
                }
            }
        }

    init {
        reactContext.addActivityEventListener(activityListener)
    }

    override fun getName(): String = "WireGuardModule"

    private fun ensureBackend(): GoBackend? {
        if (backend == null) {
            backend = try {
                GoBackend(reactApplicationContext.applicationContext)
            } catch (e: Exception) {
                Log.e(TAG, "backend init failed", e)
                null
            }
        }
        return backend
    }

    private fun tunnelFor(name: String): Tunnel =
        tunnels.getOrPut(name) { object : Tunnel {
            override fun getName(): String = name
            override fun onStateChange(newState: Tunnel.State) {
                Log.d(TAG, "tunnel $name -> $newState")
            }
        } }

    @ReactMethod
    fun connect(name: String, configText: String, promise: Promise) {
        val backend = ensureBackend()
        if (backend == null) {
            promise.reject("BACKEND_ERROR", "WireGuard backend failed to initialize")
            return
        }
        val intent = VpnService.prepare(reactApplicationContext)
        if (intent != null) {
            val activity = reactApplicationContext.currentActivity
            if (activity == null) {
                promise.reject("ACTIVITY_ERROR", "No activity available to request VPN permission")
                return
            }
            pendingName = name
            pendingConfig = configText
            pendingPromise = promise
            activity.startActivityForResult(intent, REQUEST_CODE_VPN_PERMISSION)
            return
        }
        val config = try {
            Config.parse(ByteArrayInputStream(configText.toByteArray(StandardCharsets.UTF_8)))
        } catch (e: Exception) {
            promise.reject("CONFIG_ERROR", "Invalid WireGuard config: ${e.message}")
            return
        }
        Thread {
            try {
                backend.setState(tunnelFor(name), Tunnel.State.UP, config)
                promise.resolve("CONNECTED")
            } catch (e: BackendException) {
                Log.e(TAG, "connect failed", e)
                promise.reject("CONNECT_FAIL", "Backend error: ${e.reason}")
            } catch (e: Exception) {
                Log.e(TAG, "connect failed", e)
                promise.reject("CONNECT_FAIL", e.message ?: "unknown error")
            }
        }.start()
    }

    @ReactMethod
    fun disconnect(name: String, promise: Promise) {
        val backend = ensureBackend()
        if (backend == null) {
            promise.reject("BACKEND_ERROR", "WireGuard backend not initialized")
            return
        }
        Thread {
            try {
                backend.setState(tunnelFor(name), Tunnel.State.DOWN, null)
                promise.resolve("DISCONNECTED")
            } catch (e: Exception) {
                Log.e(TAG, "disconnect failed", e)
                promise.reject("DISCONNECT_FAIL", e.message ?: "unknown error")
            }
        }.start()
    }

    @ReactMethod
    fun getStatistics(name: String, promise: Promise) {
        val backend = ensureBackend()
        if (backend == null) {
            promise.reject("BACKEND_ERROR", "WireGuard backend not initialized")
            return
        }
        try {
            val stats = backend.getStatistics(tunnelFor(name))
            val map = Arguments.createMap()
            map.putDouble("totalRx", stats.totalRx().toDouble())
            map.putDouble("totalTx", stats.totalTx().toDouble())
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("STATS_ERROR", e.message ?: "unknown error")
        }
    }
}
