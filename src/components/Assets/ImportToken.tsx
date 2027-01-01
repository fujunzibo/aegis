import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Web3 from 'web3';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../../store';
import { updateAsset } from '../../store/slices/userSlice';
import { getWeb3Instance } from '../../services/walletService';
import { getTokenBalance } from '../../utils/rpcUtils';
import { saveImportedToken } from '../../services/importedTokens';
import { getNetworkSnapshot } from '../../services/customNetworks';
import { ALL_NETWORKS_ID } from '../NetworkSelector/networkConstants';
import { inferWalletNetwork } from '../../utils/walletAddress';

const TOKEN_ABI = [
  { constant: true, inputs: [], name: 'symbol', outputs: [{ name: '', type: 'string' }], type: 'function' },
  { constant: true, inputs: [], name: 'decimals', outputs: [{ name: '', type: 'uint8' }], type: 'function' },
  { constant: true, inputs: [], name: 'name', outputs: [{ name: '', type: 'string' }], type: 'function' }
] as const;

const NON_EVM = new Set(['SOLANA', 'BITCOIN', 'SUI']);

function isNonEvm(networkId: string) {
  const id = networkId.toUpperCase();
  if (NON_EVM.has(id)) return true;
  return id.startsWith('SOLANA_') || id.startsWith('BITCOIN_') || id.startsWith('SUI_');
}

function readText(web3: Web3, value: unknown) {
  const text = String(value ?? '').trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(text)) {
    return web3.utils.hexToUtf8(text).replace(/\u0000/g, '').trim();
  }
  return text;
}

interface ImportTokenProps {
  selectedNetwork: string;
  onClose: () => void;
  onImported: () => void;
}

export default function ImportToken({ selectedNetwork, onClose, onImported }: ImportTokenProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const wallet = useSelector((state: RootState) => state.user.selectedWallet);
  const evmNetworks = getNetworkSnapshot().visible.filter((network) => {
    if (isNonEvm(network.id)) return false;
    if (selectedNetwork === ALL_NETWORKS_ID && network.environment === 'testnet') return false;
    return true;
  });
  const lockedNetwork = selectedNetwork !== ALL_NETWORKS_ID && !isNonEvm(selectedNetwork)
    ? selectedNetwork.toUpperCase()
    : '';
  const [networkId, setNetworkId] = useState(lockedNetwork || evmNetworks[0]?.id || '');
  const [contract, setContract] = useState('');
  const [symbol, setSymbol] = useState('');
  const [decimals, setDecimals] = useState('18');
  const [name, setName] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeNetwork = lockedNetwork || networkId;
  const networkLabel = (network: { name: string; environment?: 'mainnet' | 'testnet' }) => {
    if (network.environment === 'testnet') return `${network.name} · ${t('common.testnet')}`;
    if (network.environment === 'mainnet') return `${network.name} · ${t('common.mainnet')}`;
    return network.name;
  };

  const lookup = async (address: string) => {
    if (!wallet || inferWalletNetwork(wallet.address) !== 'ETHEREUM') return;
    if (!activeNetwork || !Web3.utils.isAddress(address)) return;
    setLookingUp(true);
    setError('');
    try {
      const web3 = await getWeb3Instance(activeNetwork);
      const token = new web3.eth.Contract(TOKEN_ABI as any, address);
      const [rawSymbol, rawDecimals, rawName] = await Promise.all([
        token.methods.symbol().call().catch(() => ''),
        token.methods.decimals().call().catch(() => ''),
        token.methods.name().call().catch(() => '')
      ]);
      const nextSymbol = readText(web3, rawSymbol);
      const nextName = readText(web3, rawName);
      if (nextSymbol) setSymbol(nextSymbol.toUpperCase());
      if (nextName) setName(nextName);
      if (rawDecimals !== '' && rawDecimals !== undefined) setDecimals(String(Number(rawDecimals)));
      if (!nextSymbol) setError(t('assets.importLookupFailed'));
    } catch {
      setError(t('assets.importLookupFailed'));
    } finally {
      setLookingUp(false);
    }
  };

  const submit = async () => {
    if (!wallet) return;
    if (inferWalletNetwork(wallet.address) !== 'ETHEREUM') {
      setError(t('assets.importNotEvm'));
      return;
    }
    if (!activeNetwork || !Web3.utils.isAddress(contract.trim())) {
      setError(t('assets.importInvalid'));
      return;
    }
    const tokenDecimals = Number(decimals);
    if (!symbol.trim() || !Number.isInteger(tokenDecimals) || tokenDecimals < 0 || tokenDecimals > 36) {
      setError(t('assets.importInvalid'));
      return;
    }
    const address = Web3.utils.toChecksumAddress(contract.trim());
    const saved = saveImportedToken({
      address,
      symbol: symbol.trim(),
      name: name.trim() || symbol.trim(),
      decimals: tokenDecimals,
      network: activeNetwork,
      walletAddress: wallet.address
    });
    if (!saved.ok) {
      setError(t('assets.importDuplicate'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const web3 = await getWeb3Instance(activeNetwork);
      let balance = '0';
      try {
        balance = await getTokenBalance(web3, address, wallet.address, tokenDecimals, activeNetwork as any);
      } catch {
        balance = '0';
      }
      dispatch(updateAsset({
        symbol: symbol.trim().toUpperCase(),
        name: name.trim() || symbol.trim(),
        balance,
        network: activeNetwork,
        contractAddress: address,
        decimals: tokenDecimals,
        price: '0',
        walletAddress: wallet.address
      }));
      onImported();
    } catch {
      setError(t('assets.importLookupFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="import-token"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="import-token-title">{t('assets.importToken')}</div>
      {lockedNetwork ? (
        <div className="import-token-network">{networkLabel(evmNetworks.find((network) => network.id === lockedNetwork) || { name: lockedNetwork })}</div>
      ) : (
        <select value={networkId} onChange={(event) => setNetworkId(event.target.value)}>
          {evmNetworks.map((network) => (
            <option key={network.id} value={network.id}>{networkLabel(network)}</option>
          ))}
        </select>
      )}
      <input
        value={contract}
        onChange={(event) => setContract(event.target.value)}
        onBlur={() => void lookup(contract.trim())}
        placeholder={t('assets.contractAddress')}
        spellCheck={false}
      />
      <input value={symbol} onChange={(event) => setSymbol(event.target.value)} placeholder={t('assets.tokenSymbol')} />
      <input value={decimals} onChange={(event) => setDecimals(event.target.value)} inputMode="numeric" placeholder={t('assets.tokenDecimals')} />
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('assets.tokenName')} />
      {lookingUp && <p className="import-token-hint">{t('assets.lookingUpToken')}</p>}
      {error && <p className="import-token-error">{error}</p>}
      <div className="import-token-actions">
        <button type="button" className="import-token-cancel" onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" className="import-token-save" disabled={saving || lookingUp}>
          {saving ? t('common.processing') : t('assets.importToken')}
        </button>
      </div>
    </form>
  );
}
