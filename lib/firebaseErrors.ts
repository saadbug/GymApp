/**
 * Maps Firebase / network errors to human-readable copy for demos and production.
 */
export function friendlyFirebaseMessage(error: unknown, fallback: string): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: string }).code ?? '')
      : '';
  const msg = error instanceof Error ? error.message : '';

  if (code === 'auth/admin-restricted-operation' || msg.includes('admin-restricted-operation')) {
    return 'Cloud sign-in is turned off for this project (anonymous accounts are disabled in Firebase). Your data can still be saved on this device.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'This sign-in method is not enabled in Firebase Authentication settings.';
  }
  if (code === 'auth/network-request-failed' || msg.toLowerCase().includes('network')) {
    return 'Network problem — check your connection and try again.';
  }
  if (code === 'permission-denied' || msg.includes('permission-denied')) {
    return 'You do not have permission to write this data. Ask the project owner to update Firestore rules.';
  }
  if (code === 'unavailable' || msg.includes('unavailable')) {
    return 'The service is temporarily unavailable. Try again in a moment.';
  }
  if (code === 'failed-precondition') {
    return 'This action needs a database index or configuration change on the server.';
  }
  if (msg) {
    return msg;
  }
  return fallback;
}
