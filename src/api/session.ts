import { UserState } from '../types/auth';

function persistableSession(state: UserState) {
  return {
    username: state.username,
    isAuthenticated: false,
    loginTimestamp: state.loginTimestamp,
    lastActivity: Date.now(),
    wallets: [],
    selectedWallet: null,
    assets: [],
    error: null
  };
}

export const saveSessionState = (state: UserState): void => {
  try {
    localStorage.setItem('userSession', JSON.stringify(persistableSession(state)));
  } catch (error) {
    console.error('Error saving session state:', error);
  }
};

export const loadSessionState = (): UserState | null => {
  try {
    const sessionData = localStorage.getItem('userSession');
    if (!sessionData) return null;
    const parsed = JSON.parse(sessionData) as UserState & { lastActivity?: number };
    const safe: UserState = {
      username: parsed.username,
      isAuthenticated: false,
      wallets: [],
      selectedWallet: null,
      assets: [],
      error: null,
      loginTimestamp: parsed.loginTimestamp
    };
    localStorage.setItem('userSession', JSON.stringify(safe));
    return safe;
  } catch (error) {
    console.error('Error loading session state:', error);
  }
  return null;
};

export const clearSessionState = (): void => {
  try {
    localStorage.removeItem('userSession');
  } catch (error) {
    console.error('Error clearing session state:', error);
  }
};