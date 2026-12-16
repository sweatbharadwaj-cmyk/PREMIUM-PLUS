# Alpha Premium Plus (Web)

React + TypeScript + Express media browser, video player, music hub, and live radio application rewritten from the Android Jetpack Compose app.

## Features
- **Home Feed & Smart Watch Algorithm**: YouTube InnerTube browse/search feeds across 17 categories and 6 Live subtopics, personalized ranking based on watch history, channel frequency, completion ratio, pinned topics, and channel blocking.
- **Cinema Video Player (`VideoWatchScreen`)**: HTML5 + HLS (`hls.js`) playback with MX-style touch/pointer gestures (double-tap ±10s, hold 2.0x boost, horizontal scrub preview, vertical brightness/volume HUDs), quality switching, SponsorBlock segment auto-skipping, chapters, and Up Next queue.
- **Music & Audio Hub (`YtMusicScreen`)**: 4 curated hubs (`Crystal Music`, `Podcasts`, `Devotional`, `Focus & Lo-Fi`), LRCLIB synced karaoke lyrics with click-to-seek, sleep timer, and 12 Acoustic FX presets powered by Web Audio API (`BiquadFilterNode` 5-band EQ + bass shelf + 8D circular panning + 20-bar spectrum visualizer).
- **Live Radio Hub (`RadioHubScreen`)**: Radio Browser + curated station directory with favorites pinning and playlist URL resolution.
- **21 Crystal Glass Themes**: Light and dark crystal glassmorphism themes across 6 families (`Night`, `Prism`, `Quartz`, `Warm`, `Botanical`, `Silk`), persisted in `localStorage`.
- **Unified Menu & Private DNS Presets**: Quick search across Videos/Music/Radio with autocomplete, settings, queue, watch history, algorithm controls, and copyable DoT/DoH DNS hostnames.

## Web Adaptations
- Replaces Android `ConnectivityManager` Private DNS inspection and system connectivity intents with copyable DoT/DoH DNS presets (`navigator.clipboard`).
- Replaces ExoPlayer, Media3 foreground service, and `AudioEffect` EQ/Virtualizer with `<video>`/`<audio>`, `hls.js`, Media Session API, and Web Audio API DSP nodes routed through `/api/stream-proxy` for Range seeking and CORS compatibility.
- Uses `localStorage` for guest library persistence instead of Android DataStore/Firestore.
