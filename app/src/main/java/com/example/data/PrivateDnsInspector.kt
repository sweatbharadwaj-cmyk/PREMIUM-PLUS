package com.example.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import androidx.compose.runtime.Immutable

enum class PrivateDnsMode { ACTIVE_CUSTOM, AUTOMATIC, OFF, NO_NETWORK, LEGACY_ANDROID }

@Immutable
data class PrivateDnsStatus(
    val mode: PrivateDnsMode,
    val serverName: String? = null,
    val networkLabel: String = "Unknown"
)

object PrivateDnsInspector {
    fun inspect(context: Context): PrivateDnsStatus {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return PrivateDnsStatus(PrivateDnsMode.NO_NETWORK, networkLabel = "Unavailable")
        val network = cm.activeNetwork
            ?: return PrivateDnsStatus(PrivateDnsMode.NO_NETWORK, networkLabel = "Offline")
        val caps = cm.getNetworkCapabilities(network)
        val netLabel = when {
            caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true -> "Wi-Fi"
            caps?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true -> "Mobile Data"
            caps?.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) == true -> "Ethernet"
            caps?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true -> "VPN"
            else -> "Connected"
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            return PrivateDnsStatus(
                mode = PrivateDnsMode.LEGACY_ANDROID,
                serverName = null,
                networkLabel = netLabel
            )
        }

        val linkProps = cm.getLinkProperties(network)
            ?: return PrivateDnsStatus(PrivateDnsMode.OFF, networkLabel = netLabel)

        val isPrivateActive = linkProps.isPrivateDnsActive
        val server = linkProps.privateDnsServerName?.takeIf { it.isNotBlank() }

        return when {
            isPrivateActive && server != null -> PrivateDnsStatus(
                mode = PrivateDnsMode.ACTIVE_CUSTOM,
                serverName = server,
                networkLabel = netLabel
            )
            isPrivateActive -> PrivateDnsStatus(
                mode = PrivateDnsMode.AUTOMATIC,
                serverName = null,
                networkLabel = netLabel
            )
            else -> PrivateDnsStatus(
                mode = PrivateDnsMode.OFF,
                serverName = null,
                networkLabel = netLabel
            )
        }
    }
}
