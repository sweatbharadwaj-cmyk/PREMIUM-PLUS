import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFileSize,
  formatOfflineDuration,
  isSupportedAudioFile,
  parseAudioFilename,
} from './offlineAudioStore';

test('isSupportedAudioFile accepts MP3, M4A, FLAC, WAV, OGG, AAC and rejects non-audio files', () => {
  assert.equal(isSupportedAudioFile('Kesariya.mp3'), true);
  assert.equal(isSupportedAudioFile('song.M4A'), true);
  assert.equal(isSupportedAudioFile('track.flac'), true);
  assert.equal(isSupportedAudioFile('recording.wav'), true);
  assert.equal(isSupportedAudioFile('podcast.ogg'), true);
  assert.equal(isSupportedAudioFile('voice.aac', 'audio/aac'), true);
  assert.equal(isSupportedAudioFile('photo.jpg', 'image/jpeg'), false);
  assert.equal(isSupportedAudioFile('document.pdf', 'application/pdf'), false);
});

test('parseAudioFilename extracts clean artist, title, and format while stripping track prefixes and site tags', () => {
  const a = parseAudioFilename('01 - Arijit Singh - Tum Hi Ho [320kbps].mp3');
  assert.equal(a.artist, 'Arijit Singh');
  assert.equal(a.title, 'Tum Hi Ho');
  assert.equal(a.format, 'MP3');

  const b = parseAudioFilename('05_Shreya_Ghoshal_-_Sun_Raha_Hai_(Official Audio).m4a');
  assert.equal(b.artist, 'Shreya Ghoshal');
  assert.equal(b.title, 'Sun Raha Hai');
  assert.equal(b.format, 'M4A');

  const c = parseAudioFilename('Hanuman Chalisa.flac');
  assert.equal(c.artist, 'Local Storage');
  assert.equal(c.title, 'Hanuman Chalisa');
  assert.equal(c.format, 'FLAC');
});

test('formatOfflineDuration and formatFileSize format values cleanly', () => {
  assert.equal(formatOfflineDuration(0), '0:00');
  assert.equal(formatOfflineDuration(195), '3:15');
  assert.equal(formatOfflineDuration(3725), '1:02:05');
  assert.equal(formatFileSize(4.5 * 1024 * 1024), '4.5 MB');
  assert.equal(formatFileSize(512 * 1024), '512 KB');
});
