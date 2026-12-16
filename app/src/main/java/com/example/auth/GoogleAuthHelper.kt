package com.example.auth

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.util.Log
import androidx.compose.runtime.Immutable
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.example.R
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

@Immutable
@Serializable
data class AuthUserInfo(
    val uid: String,
    val displayName: String,
    val email: String,
    val photoUrl: String? = null,
    val isGuest: Boolean = false
)

fun FirebaseUser.toAuthUserInfo(): AuthUserInfo = AuthUserInfo(
    uid = uid,
    displayName = displayName?.takeIf { it.isNotBlank() } ?: email?.substringBefore("@") ?: "Google User",
    email = email.orEmpty(),
    photoUrl = photoUrl?.toString(),
    isGuest = false
)

tailrec fun Context?.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

object GoogleAuthHelper {
    private const val TAG = "GoogleAuthHelper"

    private fun resolveWebClientId(context: Context): String {
        val resId = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
        if (resId == 0) return ""
        return runCatching { context.getString(resId).trim() }.getOrDefault("")
    }

    fun isGoogleSignInConfigured(context: Context): Boolean =
        resolveWebClientId(context).isNotBlank()

    fun createGuestProfile(): AuthUserInfo = AuthUserInfo(
        uid = "guest_local",
        displayName = "Guest",
        email = "",
        photoUrl = null,
        isGuest = true
    )

    /**
     * Interactive Google Sign-In using Jetpack Credential Manager and Firebase Auth.
     * Fails cleanly with an actionable error instead of synthesizing fake unauthenticated sessions.
     */
    suspend fun signInWithGoogle(activity: Activity): Result<AuthUserInfo> {
        val webClientId = resolveWebClientId(activity)
        if (webClientId.isBlank()) {
            return Result.failure(IllegalStateException("Google Sign-In client ID is not configured."))
        }

        val credentialManager = CredentialManager.create(activity)

        val response = try {
            val signInOption = GetSignInWithGoogleOption.Builder(webClientId).build()
            val request = GetCredentialRequest.Builder()
                .addCredentialOption(signInOption)
                .build()
            credentialManager.getCredential(context = activity, request = request)
        } catch (e: CancellationException) {
            throw e
        } catch (_: GetCredentialCancellationException) {
            return Result.failure(IllegalStateException("Sign-in cancelled"))
        } catch (primaryErr: GetCredentialException) {
            Log.w(TAG, "Primary Sign-In button flow failed (${primaryErr.type}), trying GoogleIdOption fallback", primaryErr)
            try {
                val fallbackOption = GetGoogleIdOption.Builder()
                    .setServerClientId(webClientId)
                    .setFilterByAuthorizedAccounts(false)
                    .setAutoSelectEnabled(false)
                    .build()
                val fallbackRequest = GetCredentialRequest.Builder()
                    .addCredentialOption(fallbackOption)
                    .build()
                credentialManager.getCredential(context = activity, request = fallbackRequest)
            } catch (e: CancellationException) {
                throw e
            } catch (_: GetCredentialCancellationException) {
                return Result.failure(IllegalStateException("Sign-in cancelled"))
            } catch (_: NoCredentialException) {
                return Result.failure(
                    IllegalStateException("No Google account found on this device. Add a Google account in Android Settings or continue in Guest Mode.")
                )
            } catch (fallbackErr: GetCredentialException) {
                Log.e(TAG, "Credential Manager fallback error: ${fallbackErr.type}", fallbackErr)
                return Result.failure(
                    IllegalStateException(fallbackErr.errorMessage?.toString() ?: "Google Sign-In failed. Please try again.")
                )
            }
        } catch (e: Exception) {
            Log.e(TAG, "Unexpected sign-in failure", e)
            return Result.failure(IllegalStateException(e.localizedMessage ?: "Google Sign-In failed."))
        }

        return try {
            val userInfo = exchangeCredential(response.credential)
            Result.success(userInfo)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Failed to process Google credential", e)
            Result.failure(IllegalStateException(e.localizedMessage ?: "Could not complete Google Sign-In."))
        }
    }

    suspend fun signOut(context: Context) {
        withContext(NonCancellable) {
            runCatching {
                Firebase.auth.signOut()
            }.onFailure { Log.w(TAG, "Firebase signOut error", it) }
            runCatching {
                CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
            }.onFailure { Log.w(TAG, "ClearCredentialState error", it) }
        }
    }

    private suspend fun exchangeCredential(credential: androidx.credentials.Credential): AuthUserInfo {
        if (credential !is CustomCredential ||
            credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
        ) {
            throw IllegalStateException("Unsupported credential type: ${credential.type}")
        }

        val idTokenCredential = try {
            GoogleIdTokenCredential.createFrom(credential.data)
        } catch (e: GoogleIdTokenParsingException) {
            throw IllegalStateException("Invalid Google ID token received.", e)
        }

        val tokenEmail = idTokenCredential.id.trim()
        val tokenName = idTokenCredential.displayName
            ?.takeIf { it.isNotBlank() }
            ?: tokenEmail.substringBefore("@").ifBlank { "Google User" }
        val tokenPhoto = idTokenCredential.profilePictureUri?.toString()

        val firebaseCred = GoogleAuthProvider.getCredential(idTokenCredential.idToken, null)
        val firebaseUser = Firebase.auth.signInWithCredential(firebaseCred).await().user
            ?: throw IllegalStateException("Firebase authentication did not return a valid session.")

        return AuthUserInfo(
            uid = firebaseUser.uid,
            displayName = firebaseUser.displayName?.takeIf { it.isNotBlank() } ?: tokenName,
            email = firebaseUser.email?.takeIf { it.isNotBlank() } ?: tokenEmail,
            photoUrl = firebaseUser.photoUrl?.toString()?.takeIf { it.isNotBlank() } ?: tokenPhoto,
            isGuest = false
        )
    }
}
