package com.example.data

import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

enum class OperationType(val value: String) {
    CREATE("create"),
    UPDATE("update"),
    DELETE("delete"),
    LIST("list"),
    GET("get"),
    WRITE("write")
}

@Serializable
private data class FirestoreProviderInfo(
    val providerId: String,
    val displayName: String? = null,
    val email: String? = null,
    val photoUrl: String? = null
)

@Serializable
private data class FirestoreAuthInfo(
    val userId: String? = null,
    val email: String? = null,
    val emailVerified: Boolean? = null,
    val isAnonymous: Boolean? = null,
    val tenantId: String? = null,
    val providerInfo: List<FirestoreProviderInfo> = emptyList()
)

@Serializable
private data class FirestoreErrorPayload(
    val error: String,
    val operationType: String,
    val path: String?,
    val authInfo: FirestoreAuthInfo
)

private val firestoreErrorJson = Json { encodeDefaults = true }

fun handleFirestoreError(
    error: Throwable,
    operationType: OperationType,
    path: String?
) {
    val user = runCatching { Firebase.auth.currentUser }.getOrNull()
    val payload = FirestoreErrorPayload(
        error = error.message ?: error.toString(),
        operationType = operationType.value,
        path = path,
        authInfo = FirestoreAuthInfo(
            userId = user?.uid,
            email = user?.email,
            emailVerified = user?.isEmailVerified,
            isAnonymous = user?.isAnonymous,
            tenantId = user?.tenantId,
            providerInfo = user?.providerData?.map { p ->
                FirestoreProviderInfo(
                    providerId = p.providerId,
                    displayName = p.displayName,
                    email = p.email,
                    photoUrl = p.photoUrl?.toString()
                )
            }.orEmpty()
        )
    )
    Log.e("FirestoreError", firestoreErrorJson.encodeToString(payload), error)
}
