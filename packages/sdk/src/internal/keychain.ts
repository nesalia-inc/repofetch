import keytar from 'keytar';

// Service name for repofetch
const SERVICE_NAME = 'nesalia-repofetch-github-token';
const TOKEN_ACCOUNT = 'github-token';

/**
 * Store a GitHub token securely in the OS keychain.
 */
export async function setToken(token: string): Promise<void> {
  await keytar.setPassword(SERVICE_NAME, TOKEN_ACCOUNT, token);
}

/**
 * Get the stored GitHub token from the OS keychain.
 * Returns null if no token is stored.
 */
export async function getToken(): Promise<string | null> {
  return await keytar.getPassword(SERVICE_NAME, TOKEN_ACCOUNT);
}

/**
 * Delete the stored GitHub token from the OS keychain.
 */
export async function deleteToken(): Promise<void> {
  await keytar.deletePassword(SERVICE_NAME, TOKEN_ACCOUNT);
}
