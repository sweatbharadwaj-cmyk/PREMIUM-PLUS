export interface SavedGoogleAccount {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
  lastUsedAt: number;
}

/**
 * Adds or updates a Google account in the multi-account list (supports 5+ accounts),
 * placing the most recently used account first and deduplicating by uid or email.
 */
export function upsertSavedAccount(
  existing: SavedGoogleAccount[],
  incoming: Omit<SavedGoogleAccount, 'lastUsedAt'> & { lastUsedAt?: number },
  maxAccounts = 8
): SavedGoogleAccount[] {
  const emailNorm = incoming.email.trim().toLowerCase();
  const entry: SavedGoogleAccount = {
    uid: incoming.uid,
    name: incoming.name.trim() || incoming.email.split('@')[0] || 'Google User',
    email: incoming.email.trim(),
    photoURL: incoming.photoURL,
    lastUsedAt: incoming.lastUsedAt ?? Date.now(),
  };

  const filtered = existing.filter(
    (item) =>
      item.uid !== entry.uid &&
      item.email.trim().toLowerCase() !== emailNorm
  );

  return [entry, ...filtered].slice(0, maxAccounts);
}

/**
 * Removes a saved Google account by uid or email.
 */
export function removeSavedAccount(
  existing: SavedGoogleAccount[],
  uidOrEmail: string
): SavedGoogleAccount[] {
  const needle = uidOrEmail.trim().toLowerCase();
  return existing.filter(
    (item) => item.uid !== uidOrEmail && item.email.trim().toLowerCase() !== needle
  );
}

/**
 * Sorts saved accounts so the currently active account is first,
 * followed by remaining saved accounts in most-recently-used order.
 */
export function orderSavedAccounts(
  saved: SavedGoogleAccount[],
  activeUid: string | null | undefined
): SavedGoogleAccount[] {
  return [...saved].sort((a, b) => {
    if (activeUid) {
      if (a.uid === activeUid && b.uid !== activeUid) return -1;
      if (b.uid === activeUid && a.uid !== activeUid) return 1;
    }
    return b.lastUsedAt - a.lastUsedAt;
  });
}
