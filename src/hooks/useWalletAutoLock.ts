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
  const lastPingRef = useRef(0);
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
    const awaitingPassword = { current: false };

    const showPassword = () => {
      if (!isAuthenticated) return;
      dispatch(lockWallet());
      if (isInExtension()) {
        void lockExtensionWallet();
      }
    };

    const markActivity = () => {
      if (awaitingPassword.current) return;
      lastActivityRef.current = Date.now();
      if (!isInExtension() || !isAuthenticated) return;
      if (Date.now() - lastPingRef.current < 5000) return;
      lastPingRef.current = Date.now();
      void pingExtensionActivity();
    };

    const onIdleTick = () => {
      if (!isAuthenticated || awaitingPassword.current) return;
      if (!isInExtension()) {
        if (Date.now() - lastActivityRef.current > AUTO_LOCK_MS) {
          awaitingPassword.current = true;
        }
        return;
      }
      void getExtensionLockState().then((state) => {
        if (!state.unlocked) awaitingPassword.current = true;
      }).catch(() => {
        if (Date.now() - lastActivityRef.current > AUTO_LOCK_MS) {
          awaitingPassword.current = true;
        }
      });
    };

    const onUse = (event: Event) => {
      if (!awaitingPassword.current) {
        markActivity();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      showPassword();
    };

    const activityEvents: Array<keyof WindowEventMap> = ['pointermove', 'scroll', 'input'];
    const useEvents: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'click', 'touchstart', 'wheel'];
    activityEvents.forEach((event) => window.addEventListener(event, markActivity, { passive: true }));
    useEvents.forEach((event) => window.addEventListener(event, onUse, { capture: true }));
    const timer = window.setInterval(onIdleTick, 15000);
    markActivity();

    return () => {
      activityEvents.forEach((event) => window.removeEventListener(event, markActivity));
      useEvents.forEach((event) => window.removeEventListener(event, onUse, { capture: true }));
      window.clearInterval(timer);
    };
  }, [dispatch, isAuthenticated]);

  return { rememberedUsername: username };
}
