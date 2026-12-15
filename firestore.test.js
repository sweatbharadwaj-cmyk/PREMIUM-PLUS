const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validProfile(uid, ts = new Date(Date.now() - 5000)) {
  return {
    userId: uid,
    displayName: "Aarav Sharma",
    email: "aarav@gmail.com",
    photoUrl: "https://lh3.googleusercontent.com/a/example",
    themeId: "crystal-azure",
    acousticPresetId: "8D Audio",
    pinnedTopics: ["AI & Future Tech", "Coding & Dev"],
    blockedChannels: [],
    favoriteRadioIds: ["air-vividh-bharati"],
    recentSearches: ["jetpack compose"],
    sponsorBlock: true,
    autoplayNext: true,
    backgroundAudio: true,
    playbackSpeed: 1.25,
    aspectMode: "fit",
    createdAt: ts,
    updatedAt: ts,
  };
}

function validHistory(uid, videoId, ts = new Date(Date.now() - 5000)) {
  return {
    userId: uid,
    videoId,
    title: "Kotlin & Jetpack Compose Deep Dive",
    channel: "Android Developers",
    channelAvatar: null,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration: "14:22",
    views: "240K views",
    publishedAt: "2 days ago",
    category: "Coding",
    kind: "video",
    liveStream: false,
    currentSec: 45,
    durationSec: 862,
    createdAt: ts,
    updatedAt: ts,
  };
}

function validQueue(uid, videoId, ts = new Date(Date.now() - 5000)) {
  return {
    userId: uid,
    videoId,
    title: "4K HDR Alpine Cinema",
    channel: "Scenic Earth",
    channelAvatar: "https://yt3.ggpht.com/avatar",
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration: "12:00",
    views: "1.2M views",
    publishedAt: "1 week ago",
    category: "4K Cinema",
    kind: "video",
    liveStream: false,
    createdAt: ts,
    updatedAt: ts,
  };
}

function validSub(uid, channelKey, ts = new Date(Date.now() - 5000)) {
  return {
    userId: uid,
    channelKey,
    name: "Android Developers",
    avatarUrl: null,
    createdAt: ts,
    updatedAt: ts,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated users are denied all reads and writes", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).set(validProfile(ALICE_UID)));
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("history").get());
  await assertFails(unauthDb.collection("other").doc("x").get());
});

test("Owner can create, read, partially update, and delete UserProfile; tampered/invalid updates fail", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ref = aliceDb.collection("users").doc(ALICE_UID);

  // Reject future timestamp on create
  await assertFails(ref.set(validProfile(ALICE_UID, new Date(Date.now() + 60000))));

  // Valid create
  await assertSucceeds(ref.set(validProfile(ALICE_UID)));
  await assertSucceeds(ref.get());

  // Listing /users is denied even to authenticated users
  await assertFails(aliceDb.collection("users").get());

  // Valid partial update
  await assertSucceeds(
    ref.update({
      themeId: "oled-obsidian",
      playbackSpeed: 1.5,
      sponsorBlock: false,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject immutable createdAt / userId / ghost field / out-of-range values
  await assertFails(
    ref.update({
      createdAt: new Date(Date.now() - 2000),
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    ref.update({
      userId: BOB_UID,
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    ref.update({
      isAdmin: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    ref.update({
      playbackSpeed: 9.0,
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    ref.update({
      aspectMode: "zoomed",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  await assertSucceeds(ref.delete());
});

test("Cross-user isolation blocks Bob from accessing Alice's profile and subcollections", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).set(validProfile(ALICE_UID)));
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("history")
      .doc("dQw4w9WgXcQ")
      .set(validHistory(ALICE_UID, "dQw4w9WgXcQ"))
  );

  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("history").get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).set(validProfile(ALICE_UID)));
  await assertFails(
    bobDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("history")
      .doc("dQw4w9WgXcQ")
      .update({ currentSec: 99, updatedAt: new Date(Date.now() - 500) })
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("history").doc("dQw4w9WgXcQ").delete()
  );
});

test("Owner CRUD and ordered list queries succeed for history, queue, and subscriptions", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();

  // History
  const histRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("history")
    .doc("dQw4w9WgXcQ");
  await assertSucceeds(histRef.set(validHistory(ALICE_UID, "dQw4w9WgXcQ")));
  await assertSucceeds(
    histRef.update({
      currentSec: 120,
      durationSec: 862,
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("history")
      .orderBy("updatedAt", "desc")
      .limit(50)
      .get()
  );
  // Negative checks
  await assertFails(histRef.update({ currentSec: -5, updatedAt: new Date(Date.now() - 500) }));
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("history")
      .doc("abc12345678")
      .set(validHistory(ALICE_UID, "MISMATCH_ID"))
  );
  await assertSucceeds(histRef.delete());

  // Queue
  const queueRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("queue")
    .doc("abc12345678");
  await assertSucceeds(queueRef.set(validQueue(ALICE_UID, "abc12345678")));
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("queue")
      .orderBy("updatedAt", "desc")
      .get()
  );
  await assertSucceeds(queueRef.delete());

  // Subscriptions
  const subRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("subscriptions")
    .doc("ch_android_dev");
  await assertSucceeds(subRef.set(validSub(ALICE_UID, "ch_android_dev")));
  await assertSucceeds(
    subRef.update({
      name: "Android Developers Official",
      avatarUrl: "https://yt3.ggpht.com/new",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("subscriptions")
      .orderBy("updatedAt", "desc")
      .get()
  );
  await assertFails(
    subRef.update({ verified: true, updatedAt: new Date(Date.now() - 500) })
  );
  await assertSucceeds(subRef.delete());
});
