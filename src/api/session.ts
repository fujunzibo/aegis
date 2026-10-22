import { UserState } from '../types/auth';

// Session storage helper functions
export const saveSessionState = (state: UserState): void => {
  try {
    localStorage.setItem('userSession', JSON.stringify({
      username: state.username,
      isAuthenticated: state.isAuthenticated,
      loginTimestamp: state.loginTimestamp,
      wallets: state.wallets,
      selectedWallet: state.selectedWallet,
      assets: state.assets,
      error: state.error
    }));
  } catch (error) {
    console.error('Error saving session state:', error);
  }
};

export const loadSessionState = (): UserState | null => {
  try {
    const sessionData = localStorage.getItem('userSession');
    if (sessionData) {
      return JSON.parse(sessionData);
    }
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