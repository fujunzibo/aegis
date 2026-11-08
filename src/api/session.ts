import { UserState } from '../types/auth';
import { AUTO_LOCK_MS, isExtensionRuntime } from '../utils/autoLock';

function persistableSession(state: UserState) {
  const locked = !state.isAuthenticated;
  return {
    username: state.username,
    isAuthenticated: state.isAuthenticated,
    loginTimestamp: state.loginTimestamp,
    lastActivity: Date.now(),
    wallets: locked ? [] : state.wallets,
    selectedWallet: locked ? null : state.selectedWallet,
    assets: locked ? [] : state.assets,
    error: state.error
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
    if (isExtensionRuntime()) {
      return {
        ...parsed,
        isAuthenticated: false,
        wallets: [],
        selectedWallet: null,
        assets: []
      };
    }
    const lastActivity = parsed.lastActivity || parsed.loginTimestamp;
    if (parsed.isAuthenticated && lastActivity && Date.now() - lastActivity > AUTO_LOCK_MS) {
      return {
        ...parsed,
        isAuthenticated: false,
        wallets: [],
        selectedWallet: null,
        assets: []
      };
    }
    return parsed;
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