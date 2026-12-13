import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePublishedAgeMinutes, sortVideosByRecency } from './videoRecency.ts';

test('parsePublishedAgeMinutes accurately ranks live, minutes, hours, days, weeks, months, and years', () => {
  const live = parsePublishedAgeMinutes('LIVE', true);
  const mins = parsePublishedAgeMinutes('42 minutes ago');
  const hour = parsePublishedAgeMinutes('1 hour ago');
  const streamedHours = parsePublishedAgeMinutes('Streamed 5 hours ago');
  const days = parsePublishedAgeMinutes('3 days ago');
  const weeks = parsePublishedAgeMinutes('2 weeks ago');
  const months = parsePublishedAgeMinutes('3 months ago');
  const years = parsePublishedAgeMinutes('6 years ago');
  const unknown = parsePublishedAgeMinutes('');

  assert.equal(live, 0);
  assert.ok(live < mins);
  assert.ok(mins < hour);
  assert.ok(hour < streamedHours);
  assert.ok(streamedHours < days);
  assert.ok(days < weeks);
  assert.ok(weeks < months);
  assert.ok(months < years);
  assert.ok(years < unknown);
});

test('sortVideosByRecency places 1-hour and recent uploads strictly ahead of months and 6-year old videos', () => {
  const mixed = [
    { id: 'old6y', publishedAt: '6 years ago' },
    { id: 'mid3m', publishedAt: '3 months ago' },
    { id: 'fresh1h', publishedAt: '1 hour ago' },
    { id: 'days4', publishedAt: '4 days ago' },
    { id: 'unknown', publishedAt: '' },
    { id: 'fresh25m', publishedAt: '25 minutes ago' },
    { id: 'weeks2', publishedAt: '2 weeks ago' },
  ];

  const sorted = sortVideosByRecency(mixed);
  assert.deepEqual(
    sorted.map((v) => v.id),
    ['fresh25m', 'fresh1h', 'days4', 'weeks2', 'mid3m', 'old6y', 'unknown']
  );
});
