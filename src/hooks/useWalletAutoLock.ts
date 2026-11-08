import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { getWallets } from '../api/auth';
import {
  getExtensionLockState,
  isInExtension,
  lockExtensionWallet,
  pingExtensionActivity
} from '../api/extensionApiBridge';
import { RootState } from '../store';
import { lockWallet, setUser, setWallets } from '../store/slices/userSlice';
import { AUTO_LOCK_MS, isExtensionRuntime } from '../utils/autoLock';

export function useWalletAutoLock() {
  const dispatch = useDispatch();
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const username = useSelector((state: RootState) => state.user.username);
  const lastActivityRef = useRef(Date.now());
  const readyRef = useRef(false);

  useEffect(() => {
    if (!isExtensionRuntime()) {
      readyRef.current = true;
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const state = await getExtensionLockState();
        if (cancelled) return;
        if (state.unlocked && state.username) {
          dispatch(setUser({ username: state.username }));
          const wallets = await getWallets(state.username);
          if (!cancelled) dispatch(setWallets(wallets));
        } else if (isAuthenticated) {
          dispatch(lockWallet());
        }
      } catch {
        if (!cancelled && isAuthenticated) dispatch(lockWallet());
      } finally {
        readyRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const lockNow = () => {
      if (!isAuthenticated) return;
      dispatch(lockWallet());
      if (isInExtension()) {
        void lockExtensionWallet();
      }
    };

    const markActivity = () => {
      lastActivityRef.current = Date.now();
      if (isInExtension() && isAuthenticated) {
        void pingExtensionActivity();
      }
    };

    const onIdleTick = () => {
      if (!isAuthenticated) return;
      if (Date.now() - lastActivityRef.current >= AUTO_LOCK_MS) {
        lockNow();
      }
    };

    const events: Array<keyof WindowEventMap> = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach((event) => window.addEventListener(event, markActivity, { passive: true }));
    const timer = window.setInterval(onIdleTick, 15000);
    markActivity();

    return () => {
      events.forEach((event) => window.removeEventListener(event, markActivity));
      window.clearInterval(timer);
    };
  }, [dispatch, isAuthenticated]);

  return { rememberedUsername: username };
}
