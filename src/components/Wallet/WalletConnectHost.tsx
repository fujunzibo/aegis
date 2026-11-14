import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { RootState } from '../../store';
import {
  approveWalletConnectProposal,
  approveWalletConnectRequest,
  describeWalletConnectRequest,
  disconnectWalletConnectSession,
  closeWalletConnectPanel,
  extractWalletConnectUri,
  getWalletConnectProjectId,
  getWalletConnectState,
  initWalletConnect,
  openWalletConnectPanel,
  pairWalletConnect,
  rejectWalletConnectProposal,
  rejectWalletConnectRequest,
  setWalletConnectAccounts,
  subscribeWalletConnect
} from '../../services/walletConnectService';
import { listEthereumWallets } from '../../services/evmWalletActions';

function useWalletConnectUi() {
  const { t } = useTranslation();
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const wallets = useSelector((state: RootState) => state.user.wallets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const [uri, setUri] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [, setTick] = useState(0);

  useEffect(() => subscribeWalletConnect(() => setTick((value) => value + 1)), []);

  useEffect(() => {
    setWalletConnectAccounts(wallets, selectedWallet);
  }, [wallets, selectedWallet]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (!getWalletConnectProjectId()) return;
    initWalletConnect().catch((error) => {
      setMessage(error instanceof Error ? error.message : t('walletConnect.initFailed'));
    });
  }, [isAuthenticated, t]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const fromLocation = extractWalletConnectUri(window.location.href);
    if (fromLocation) {
      setUri(fromLocation);
      openWalletConnectPanel();
    }
  }, [isAuthenticated]);

  const state = getWalletConnectState();
  const requestInfo = describeWalletConnectRequest(state.request);
  const ethWallets = listEthereumWallets(wallets);
  const dapp = state.proposal?.params?.proposer?.metadata;
  const requestDapp = state.request
    ? state.sessions.find((session) => session.topic === state.request?.topic)?.peer?.metadata
    : null;

  const run = async (label: string, task: () => Promise<void>) => {
    setBusy(label);
    setMessage('');
    try {
      await task();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('walletConnect.failed'));
    } finally {
      setBusy('');
    }
  };

  return {
    t,
    isAuthenticated,
    uri,
    setUri,
    busy,
    message,
    state,
    requestInfo,
    ethWallets,
    dapp,
    requestDapp,
    run
  };
}

export function WalletConnectButton() {
  const { t } = useTranslation();
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const [, setTick] = useState(0);
  useEffect(() => subscribeWalletConnect(() => setTick((value) => value + 1)), []);
  if (!isAuthenticated) return null;
  const sessionCount = getWalletConnectState().sessions.length;
  return (
    <button
      type="button"
      title={t('walletConnect.connectDapp')}
      aria-label={t('walletConnect.connectDapp')}
      onClick={() => openWalletConnectPanel()}
      className="relative inline-flex items-center justify-center p-2 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors"
    >
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6.7 8.4c3-2.94 7.6-2.94 10.6 0l.35.34a.4.4 0 0 1 0 .57l-1.2 1.18a.3.3 0 0 1-.42 0l-.49-.47c-2.1-2.05-5.5-2.05-7.6 0l-.52.5a.3.3 0 0 1-.42 0L6.35 9.3a.4.4 0 0 1 0-.57l.35-.34Zm13.07 2.42 1.07 1.05a.4.4 0 0 1 0 .57l-4.82 4.72a.42.42 0 0 1-.59 0l-3.42-3.35a.15.15 0 0 0-.21 0l-3.42 3.35a.42.42 0 0 1-.59 0L2.97 12.44a.4.4 0 0 1 0-.57l1.07-1.05a.42.42 0 0 1 .59 0l3.42 3.35a.15.15 0 0 0 .21 0l3.42-3.35a.42.42 0 0 1 .59 0l3.42 3.35a.42.42 0 0 1 .59 0Z"
          fill="currentColor"
        />
      </svg>
      {sessionCount > 0 && (
        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
      )}
    </button>
  );
}

export default function WalletConnectHost() {
  const {
    t, isAuthenticated, uri, setUri, busy, message, state,
    requestInfo, ethWallets, dapp, requestDapp, run
  } = useWalletConnectUi();

  if (!isAuthenticated) return null;

  return (
    <>
      {state.panelOpen && (
        <div className="fixed inset-0 z-[10000] bg-black/50 flex items-center justify-center p-3">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold">{t('walletConnect.connectDapp')}</h2>
              <button type="button" className="text-sm text-gray-500 hover:text-gray-800" onClick={() => closeWalletConnectPanel()}>{t('common.close')}</button>
            </div>
            <p className="text-sm text-gray-600 mb-3">{t('walletConnect.subtitle')}</p>
            {!state.projectId && (
              <p className="text-sm text-red-600 mb-3">{t('walletConnect.missingProjectId')}</p>
            )}
            {!ethWallets.length && (
              <p className="text-sm text-red-600 mb-3">{t('walletConnect.needEthWallet')}</p>
            )}
            <textarea
              className="w-full border rounded-lg p-2 text-sm font-mono mb-3"
              rows={3}
              placeholder="wc:..."
              value={uri}
              onChange={(event) => setUri(event.target.value)}
            />
            <button
              type="button"
              disabled={Boolean(busy) || !state.projectId || !ethWallets.length}
              className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50 mb-4"
              onClick={() => run('pair', async () => {
                await pairWalletConnect(uri);
                setUri('');
              })}
            >
              {busy === 'pair' ? t('common.processing') : t('walletConnect.pair')}
            </button>
            <h3 className="font-semibold mb-2">{t('walletConnect.sessions')}</h3>
            {!state.sessions.length && <p className="text-sm text-gray-500 mb-2">{t('walletConnect.noSessions')}</p>}
            <ul className="space-y-2 mb-3">
              {state.sessions.map((session) => (
                <li key={session.topic} className="border rounded-lg p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{session.peer.metadata.name || session.peer.metadata.url}</div>
                    <div className="text-xs text-gray-500 truncate">{session.peer.metadata.url}</div>
                  </div>
                  <button
                    type="button"
                    className="text-sm text-red-600 shrink-0"
                    onClick={() => run('disconnect', () => disconnectWalletConnectSession(session.topic))}
                  >
                    {t('walletConnect.disconnect')}
                  </button>
                </li>
              ))}
            </ul>
            {message && <p className="text-sm text-red-600">{message}</p>}
          </div>
        </div>
      )}

      {state.proposal && (
        <div className="fixed inset-0 z-[10001] bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5">
            <h2 className="text-lg font-bold mb-2">{t('walletConnect.sessionRequest')}</h2>
            <p className="text-sm text-gray-700 mb-1">{dapp?.name}</p>
            <p className="text-xs text-gray-500 break-all mb-3">{dapp?.url}</p>
            <p className="text-sm mb-4">{t('walletConnect.sessionHint')}</p>
            <div className="flex gap-3">
              <button type="button" className="flex-1 px-4 py-2 border rounded-lg" onClick={() => run('rejectProposal', rejectWalletConnectProposal)}>
                {t('common.cancel')}
              </button>
              <button type="button" className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg" onClick={() => run('approveProposal', approveWalletConnectProposal)}>
                {busy === 'approveProposal' ? t('common.processing') : t('common.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {state.request && (
        <div className="fixed inset-0 z-[10002] bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold mb-2">{requestInfo.title}</h2>
            {requestDapp && <p className="text-sm text-gray-700 mb-1">{requestDapp.name}</p>}
            {requestInfo.chainId && <p className="text-xs text-gray-500 mb-2">{requestInfo.chainId}</p>}
            <pre className="text-xs bg-gray-100 rounded-lg p-3 whitespace-pre-wrap break-all mb-4">{requestInfo.body}</pre>
            <div className="flex gap-3">
              <button type="button" className="flex-1 px-4 py-2 border rounded-lg" onClick={() => run('rejectRequest', rejectWalletConnectRequest)}>
                {t('common.cancel')}
              </button>
              <button type="button" className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg" onClick={() => run('approveRequest', approveWalletConnectRequest)}>
                {busy === 'approveRequest' ? t('common.processing') : t('common.confirm')}
              </button>
            </div>
            {message && <p className="text-sm text-red-600 mt-3">{message}</p>}
          </div>
        </div>
      )}
    </>
  );
}
