import test from 'node:test';
import assert from 'node:assert/strict';
import {
  orderSavedAccounts,
  removeSavedAccount,
  upsertSavedAccount,
  type SavedGoogleAccount,
} from './accountManager';

test('upsertSavedAccount stores 5+ distinct Google accounts and deduplicates by uid/email', () => {
  let list: SavedGoogleAccount[] = [];
  for (let i = 1; i <= 5; i++) {
    list = upsertSavedAccount(list, {
      uid: `uid-${i}`,
      name: `Account ${i}`,
      email: `user${i}@gmail.com`,
      lastUsedAt: i * 1000,
    });
  }
  assert.equal(list.length, 5);
  assert.equal(list[0].email, 'user5@gmail.com');

  // Re-adding an existing email updates it and moves it to top without duplicating
  list = upsertSavedAccount(list, {
    uid: 'uid-2',
    name: 'Account Two Updated',
    email: 'USER2@gmail.com',
    lastUsedAt: 9000,
  });
  assert.equal(list.length, 5);
  assert.equal(list[0].name, 'Account Two Updated');
});

test('orderSavedAccounts places active account first and removeSavedAccount deletes cleanly', () => {
  const list: SavedGoogleAccount[] = [
    { uid: 'a', name: 'Alpha', email: 'alpha@gmail.com', lastUsedAt: 100 },
    { uid: 'b', name: 'Beta', email: 'beta@gmail.com', lastUsedAt: 300 },
    { uid: 'c', name: 'Gamma', email: 'gamma@gmail.com', lastUsedAt: 200 },
  ];

  const ordered = orderSavedAccounts(list, 'a');
  assert.deepEqual(
    ordered.map((x) => x.uid),
    ['a', 'b', 'c']
  );

  const afterRemove = removeSavedAccount(ordered, 'beta@gmail.com');
  assert.deepEqual(
    afterRemove.map((x) => x.uid),
    ['a', 'c']
  );
});
