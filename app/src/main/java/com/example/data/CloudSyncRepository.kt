package com.example.data

import android.content.Context
import androidx.annotation.Keep
import com.example.R
import com.example.auth.AuthUserInfo
import com.example.model.MediaPrefs
import com.example.model.SubscribedChannel
import com.example.model.VideoItem
import com.example.model.WatchProgressEntry
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest

@Keep
@IgnoreExtraProperties
data class UserProfileDoc(
    val userId: String = "",
    val displayName: String? = null,
    val email: String? = null,
    val photoUrl: String? = null,
    val themeId: String = "rainbow-crystal",
    val acousticPresetId: String = "8D Audio",
    val pinnedTopics: List<String> = emptyList(),
    val blockedChannels: List<String> = emptyList(),
    val favoriteRadioIds: List<String> = emptyList(),
    val recentSearches: List<String> = emptyList(),
    val sponsorBlock: Boolean = true,
    val autoplayNext: Boolean = true,
    val backgroundAudio: Boolean = true,
    val playbackSpeed: Double = 1.0,
    val aspectMode: String = "fit",
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class WatchHistoryDoc(
    val userId: String = "",
    val videoId: String = "",
    val title: String = "",
    val channel: String = "",
    val channelAvatar: String? = null,
    val thumbnail: String = "",
    val duration: String = "HD",
    val views: String = "YouTube",
    val publishedAt: String = "Recent",
    val category: String = "For You",
    val kind: String = "video",
    val liveStream: Boolean = false,
    val currentSec: Long = 0L,
    val durationSec: Long = 0L,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class QueueDoc(
    val userId: String = "",
    val videoId: String = "",
    val title: String = "",
    val channel: String = "",
    val channelAvatar: String? = null,
    val thumbnail: String = "",
    val duration: String = "HD",
    val views: String = "YouTube",
    val publishedAt: String = "Recent",
    val category: String = "For You",
    val kind: String = "video",
    val liveStream: Boolean = false,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class SubscriptionDoc(
    val userId: String = "",
    val channelKey: String = "",
    val name: String = "",
    val avatarUrl: String? = null,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

data class CloudUserState(
    val profile: UserProfileDoc? = null,
    val watchHistory: List<VideoItem> = emptyList(),
    val watchProgress: Map<String, WatchProgressEntry> = emptyMap(),
    val savedQueue: List<VideoItem> = emptyList(),
    val subscriptions: List<SubscribedChannel> = emptyList(),
    val syncError: String? = null
)

class CloudSyncRepository(context: Context) {
    private val db: FirebaseFirestore? = runCatching {
        if (FirebaseApp.getApps(context).isNotEmpty()) {
            FirebaseFirestore.getInstance(context.getString(R.string.firestore_database_id))
        } else {
            null
        }
    }.getOrNull()

    private fun isFirebaseSessionMatching(expectedUid: String): Boolean {
        if (db == null) return false
        return runCatching { Firebase.auth.currentUser?.uid == expectedUid }.getOrDefault(false)
    }

    private fun requireDb(): FirebaseFirestore =
        db ?: throw IllegalStateException("Firebase Firestore is not initialized")

    private fun requireUserId(expectedUid: String? = null): String {
        val current = runCatching { Firebase.auth.currentUser?.uid }.getOrNull()
            ?: throw IllegalStateException("User not signed in")
        if (expectedUid != null && current != expectedUid) {
            throw IllegalStateException("Active user mismatch")
        }
        return current
    }

    private fun userDocRef(uid: String) = requireDb().collection("users").document(uid)
    private fun historyCol(uid: String) = userDocRef(uid).collection("history")
    private fun queueCol(uid: String) = userDocRef(uid).collection("queue")
    private fun subsCol(uid: String) = userDocRef(uid).collection("subscriptions")

    fun observeUserCloudState(uid: String): Flow<CloudUserState> {
        val profileFlow: Flow<Pair<UserProfileDoc?, String?>> = userDocRef(uid)
            .snapshots()
            .map { snap ->
                val doc = snap.toObject(UserProfileDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                Pair(doc, null as String?)
            }
            .catch { error ->
                val fsErr = unwrapFirestoreException(error)
                if (fsErr != null) {
                    handleFirestoreError(fsErr, OperationType.GET, "users/$uid")
                    emit(Pair(null, fsErr.localizedMessage ?: "Profile sync error"))
                } else if (error is CancellationException) {
                    throw error
                } else {
                    handleFirestoreError(error, OperationType.GET, "users/$uid")
                    emit(Pair(null, error.localizedMessage ?: "Profile sync error"))
                }
            }

        val historyFlow: Flow<Triple<List<VideoItem>, Map<String, WatchProgressEntry>, String?>> =
            historyCol(uid)
                .orderBy("updatedAt", Query.Direction.DESCENDING)
                .limit(60)
                .snapshots()
                .map { snap ->
                    val items = mutableListOf<VideoItem>()
                    val progress = mutableMapOf<String, WatchProgressEntry>()
                    for (docSnap in snap.documents) {
                        val d = docSnap.toObject(
                            WatchHistoryDoc::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        ) ?: continue
                        val vid = d.videoId.ifBlank { docSnap.id }
                        if (vid.isBlank()) continue
                        items.add(
                            VideoItem(
                                id = vid,
                                title = d.title.ifBlank { "YouTube Video" },
                                channel = d.channel.ifBlank { "YouTube" },
                                channelAvatar = d.channelAvatar,
                                views = d.views.ifBlank { "YouTube" },
                                publishedAt = d.publishedAt.ifBlank { "Recent" },
                                duration = d.duration.ifBlank { "HD" },
                                category = d.category.ifBlank { "For You" },
                                thumbnail = d.thumbnail.ifBlank { "https://i.ytimg.com/vi/$vid/hqdefault.jpg" },
                                kind = if (d.kind == "music") "music" else "video",
                                isLive = d.liveStream
                            )
                        )
                        if (d.currentSec > 0L || d.durationSec > 0L) {
                            progress[vid] = WatchProgressEntry(
                                currentSec = d.currentSec,
                                durationSec = d.durationSec,
                                updatedAt = d.updatedAt?.toDate()?.time ?: System.currentTimeMillis()
                            )
                        }
                    }
                    Triple(items.toList(), progress.toMap(), null as String?)
                }
                .catch { error ->
                    val fsErr = unwrapFirestoreException(error)
                    if (fsErr != null) {
                        handleFirestoreError(fsErr, OperationType.LIST, "users/$uid/history")
                        emit(Triple(emptyList<VideoItem>(), emptyMap<String, WatchProgressEntry>(), fsErr.localizedMessage))
                    } else if (error is CancellationException) {
                        throw error
                    } else {
                        handleFirestoreError(error, OperationType.LIST, "users/$uid/history")
                        emit(Triple(emptyList<VideoItem>(), emptyMap<String, WatchProgressEntry>(), error.localizedMessage))
                    }
                }

        val queueFlow: Flow<Pair<List<VideoItem>, String?>> = queueCol(uid)
            .orderBy("updatedAt", Query.Direction.DESCENDING)
            .limit(80)
            .snapshots()
            .map { snap ->
                val list = snap.documents.mapNotNull { docSnap ->
                    val d = docSnap.toObject(
                        QueueDoc::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ) ?: return@mapNotNull null
                    val vid = d.videoId.ifBlank { docSnap.id }
                    if (vid.isBlank()) return@mapNotNull null
                    VideoItem(
                        id = vid,
                        title = d.title.ifBlank { "YouTube Video" },
                        channel = d.channel.ifBlank { "YouTube" },
                        channelAvatar = d.channelAvatar,
                        views = d.views.ifBlank { "YouTube" },
                        publishedAt = d.publishedAt.ifBlank { "Recent" },
                        duration = d.duration.ifBlank { "HD" },
                        category = d.category.ifBlank { "For You" },
                        thumbnail = d.thumbnail.ifBlank { "https://i.ytimg.com/vi/$vid/hqdefault.jpg" },
                        kind = if (d.kind == "music") "music" else "video",
                        isLive = d.liveStream
                    )
                }
                Pair(list, null as String?)
            }
            .catch { error ->
                val fsErr = unwrapFirestoreException(error)
                if (fsErr != null) {
                    handleFirestoreError(fsErr, OperationType.LIST, "users/$uid/queue")
                    emit(Pair(emptyList(), fsErr.localizedMessage))
                } else if (error is CancellationException) {
                    throw error
                } else {
                    handleFirestoreError(error, OperationType.LIST, "users/$uid/queue")
                    emit(Pair(emptyList(), error.localizedMessage))
                }
            }

        val subsFlow: Flow<Pair<List<SubscribedChannel>, String?>> = subsCol(uid)
            .orderBy("updatedAt", Query.Direction.DESCENDING)
            .limit(100)
            .snapshots()
            .map { snap ->
                val list = snap.documents.mapNotNull { docSnap ->
                    val d = docSnap.toObject(
                        SubscriptionDoc::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ) ?: return@mapNotNull null
                    val key = d.channelKey.ifBlank { docSnap.id }
                    if (key.isBlank() || d.name.isBlank()) return@mapNotNull null
                    SubscribedChannel(
                        id = key,
                        name = d.name,
                        avatarUrl = d.avatarUrl,
                        subscribedAt = d.updatedAt?.toDate()?.time ?: System.currentTimeMillis()
                    )
                }
                Pair(list, null as String?)
            }
            .catch { error ->
                val fsErr = unwrapFirestoreException(error)
                if (fsErr != null) {
                    handleFirestoreError(fsErr, OperationType.LIST, "users/$uid/subscriptions")
                    emit(Pair(emptyList(), fsErr.localizedMessage))
                } else if (error is CancellationException) {
                    throw error
                } else {
                    handleFirestoreError(error, OperationType.LIST, "users/$uid/subscriptions")
                    emit(Pair(emptyList(), error.localizedMessage))
                }
            }

        return combine(profileFlow, historyFlow, queueFlow, subsFlow) { prof, hist, queue, subs ->
            CloudUserState(
                profile = prof.first,
                watchHistory = hist.first,
                watchProgress = hist.second,
                savedQueue = queue.first,
                subscriptions = subs.first,
                syncError = prof.second ?: hist.third ?: queue.second ?: subs.second
            )
        }
    }

    suspend fun ensureUserProfile(
        user: AuthUserInfo,
        fallbackPrefs: MediaPrefs,
        themeId: String,
        acousticPresetId: String
    ): Result<Unit> {
        val path = "users/${user.uid}"
        return try {
            val uid = requireUserId(user.uid)
            val ref = userDocRef(uid)
            val existing = ref.get().await()
            if (!existing.exists()) {
                val payload = mapOf(
                    "userId" to uid,
                    "displayName" to user.displayName.take(120),
                    "email" to user.email.take(254),
                    "photoUrl" to user.photoUrl?.take(1024),
                    "themeId" to themeId.ifBlank { "rainbow-crystal" }.take(64),
                    "acousticPresetId" to acousticPresetId.ifBlank { "8D Audio" }.take(64),
                    "pinnedTopics" to emptyList<String>(),
                    "blockedChannels" to emptyList<String>(),
                    "favoriteRadioIds" to emptyList<String>(),
                    "recentSearches" to emptyList<String>(),
                    "sponsorBlock" to fallbackPrefs.sponsorBlock,
                    "autoplayNext" to fallbackPrefs.autoplayNext,
                    "backgroundAudio" to fallbackPrefs.backgroundAudio,
                    "playbackSpeed" to fallbackPrefs.playbackSpeed.toDouble().coerceIn(0.25, 3.0),
                    "aspectMode" to safeAspectMode(fallbackPrefs.aspectMode),
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                ref.set(payload).await()
            } else {
                ref.update(
                    mapOf(
                        "displayName" to user.displayName.take(120),
                        "email" to user.email.take(254),
                        "photoUrl" to user.photoUrl?.take(1024),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun updateProfileFields(uid: String, fields: Map<String, Any?>): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val path = "users/$uid"
        return try {
            val activeUid = requireUserId(uid)
            val payload = fields.toMutableMap()
            payload["updatedAt"] = FieldValue.serverTimestamp()
            userDocRef(activeUid).update(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun upsertWatchHistory(
        uid: String,
        video: VideoItem,
        currentSec: Long = 0L,
        durationSec: Long = 0L
    ): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val safeId = sanitizeDocId(video.id)
        val path = "users/$uid/history/$safeId"
        return try {
            val activeUid = requireUserId(uid)
            val ref = historyCol(activeUid).document(safeId)
            val existing = ref.get().await()
            val clampedCur = currentSec.coerceIn(0L, 864000L)
            val clampedDur = durationSec.coerceIn(0L, 864000L)
            if (existing.exists()) {
                ref.update(
                    mapOf(
                        "title" to video.title.ifBlank { "YouTube Video" }.take(300),
                        "channel" to video.channel.ifBlank { "YouTube" }.take(160),
                        "channelAvatar" to video.channelAvatar?.take(1024),
                        "thumbnail" to video.thumbnail.ifBlank { video.fallbackThumbnail }.take(1024),
                        "duration" to video.duration.take(32),
                        "views" to video.views.take(64),
                        "publishedAt" to video.publishedAt.take(64),
                        "category" to video.category.take(64),
                        "kind" to if (video.kind == "music") "music" else "video",
                        "liveStream" to video.isLive,
                        "currentSec" to clampedCur,
                        "durationSec" to clampedDur,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            } else {
                ref.set(
                    mapOf(
                        "userId" to activeUid,
                        "videoId" to safeId,
                        "title" to video.title.ifBlank { "YouTube Video" }.take(300),
                        "channel" to video.channel.ifBlank { "YouTube" }.take(160),
                        "channelAvatar" to video.channelAvatar?.take(1024),
                        "thumbnail" to video.thumbnail.ifBlank { video.fallbackThumbnail }.take(1024),
                        "duration" to video.duration.take(32),
                        "views" to video.views.take(64),
                        "publishedAt" to video.publishedAt.take(64),
                        "category" to video.category.take(64),
                        "kind" to if (video.kind == "music") "music" else "video",
                        "liveStream" to video.isLive,
                        "currentSec" to clampedCur,
                        "durationSec" to clampedDur,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun updateHistoryProgress(
        uid: String,
        videoId: String,
        currentSec: Long,
        durationSec: Long
    ): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val safeId = sanitizeDocId(videoId)
        val path = "users/$uid/history/$safeId"
        return try {
            val activeUid = requireUserId(uid)
            historyCol(activeUid).document(safeId).update(
                mapOf(
                    "currentSec" to currentSec.coerceIn(0L, 864000L),
                    "durationSec" to durationSec.coerceIn(0L, 864000L),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun clearWatchHistory(uid: String): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val path = "users/$uid/history"
        return try {
            val activeUid = requireUserId(uid)
            val snap = historyCol(activeUid).limit(100).get().await()
            if (!snap.isEmpty) {
                val batch = requireDb().batch()
                snap.documents.forEach { batch.delete(it.reference) }
                batch.commit().await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    suspend fun addQueueItem(uid: String, video: VideoItem): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val safeId = sanitizeDocId(video.id)
        val path = "users/$uid/queue/$safeId"
        return try {
            val activeUid = requireUserId(uid)
            val ref = queueCol(activeUid).document(safeId)
            val existing = ref.get().await()
            if (existing.exists()) {
                ref.update(
                    mapOf(
                        "title" to video.title.ifBlank { "YouTube Video" }.take(300),
                        "channel" to video.channel.ifBlank { "YouTube" }.take(160),
                        "channelAvatar" to video.channelAvatar?.take(1024),
                        "thumbnail" to video.thumbnail.ifBlank { video.fallbackThumbnail }.take(1024),
                        "duration" to video.duration.take(32),
                        "views" to video.views.take(64),
                        "publishedAt" to video.publishedAt.take(64),
                        "category" to video.category.take(64),
                        "kind" to if (video.kind == "music") "music" else "video",
                        "liveStream" to video.isLive,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            } else {
                ref.set(
                    mapOf(
                        "userId" to activeUid,
                        "videoId" to safeId,
                        "title" to video.title.ifBlank { "YouTube Video" }.take(300),
                        "channel" to video.channel.ifBlank { "YouTube" }.take(160),
                        "channelAvatar" to video.channelAvatar?.take(1024),
                        "thumbnail" to video.thumbnail.ifBlank { video.fallbackThumbnail }.take(1024),
                        "duration" to video.duration.take(32),
                        "views" to video.views.take(64),
                        "publishedAt" to video.publishedAt.take(64),
                        "category" to video.category.take(64),
                        "kind" to if (video.kind == "music") "music" else "video",
                        "liveStream" to video.isLive,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun removeQueueItem(uid: String, videoId: String): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val safeId = sanitizeDocId(videoId)
        val path = "users/$uid/queue/$safeId"
        return try {
            val activeUid = requireUserId(uid)
            queueCol(activeUid).document(safeId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    suspend fun clearQueue(uid: String): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val path = "users/$uid/queue"
        return try {
            val activeUid = requireUserId(uid)
            val snap = queueCol(activeUid).limit(100).get().await()
            if (!snap.isEmpty) {
                val batch = requireDb().batch()
                snap.documents.forEach { batch.delete(it.reference) }
                batch.commit().await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    suspend fun addSubscription(uid: String, channel: SubscribedChannel): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val key = safeChannelDocId(channel.id.ifBlank { channel.name })
        val path = "users/$uid/subscriptions/$key"
        return try {
            val activeUid = requireUserId(uid)
            val ref = subsCol(activeUid).document(key)
            val existing = ref.get().await()
            if (existing.exists()) {
                ref.update(
                    mapOf(
                        "name" to channel.name.ifBlank { "Creator" }.take(160),
                        "avatarUrl" to channel.avatarUrl?.take(1024),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            } else {
                ref.set(
                    mapOf(
                        "userId" to activeUid,
                        "channelKey" to key,
                        "name" to channel.name.ifBlank { "Creator" }.take(160),
                        "avatarUrl" to channel.avatarUrl?.take(1024),
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun removeSubscription(uid: String, rawChannelKey: String): Result<Unit> {
        if (!isFirebaseSessionMatching(uid)) return Result.success(Unit)
        val key = safeChannelDocId(rawChannelKey)
        val path = "users/$uid/subscriptions/$key"
        return try {
            val activeUid = requireUserId(uid)
            subsCol(activeUid).document(key).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    private fun unwrapFirestoreException(error: Throwable): FirebaseFirestoreException? =
        generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()

    companion object {
        private val VALID_ID_REGEX = Regex("^[a-zA-Z0-9_-]{1,128}$")

        fun sanitizeDocId(raw: String): String {
            val cleaned = raw.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(128)
            return if (cleaned.isNotEmpty() && VALID_ID_REGEX.matches(cleaned)) cleaned else sha1Short(raw)
        }

        fun safeChannelDocId(raw: String): String {
            val trimmed = raw.trim()
            if (VALID_ID_REGEX.matches(trimmed)) return trimmed
            val slug = trimmed.lowercase()
                .replace(Regex("[^a-z0-9]+"), "_")
                .trim('_')
                .take(40)
            val hash = sha1Short(trimmed.lowercase())
            return if (slug.isNotEmpty()) "ch_${slug}_$hash" else "ch_$hash"
        }

        fun safeAspectMode(mode: String): String =
            if (mode in setOf("fit", "fill", "stretch")) mode else "fit"

        private fun sha1Short(value: String): String {
            val digest = MessageDigest.getInstance("SHA-1").digest(value.toByteArray())
            return digest.take(6).joinToString("") { "%02x".format(it) }
        }
    }
}
