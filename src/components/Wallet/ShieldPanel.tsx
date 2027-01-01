import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'ethers';
import { RootState } from '../../store';
import { getMnemonic } from '../../api/auth';
import {
  SHIELD_NETWORKS,
  ShieldKeys,
  ShieldNetworkId,
  ShieldNote,
  deriveShieldKeys,
  recipientKind,
  scanShieldNotes,
  selectShieldNotes,
  shieldAeg,
  shieldUnitsToAeg,
  transferShielded,
  unshieldAeg
} from '../../services/shieldService';

function signingKey(privateKey?: string): string {
  if (!privateKey) return '';
  const key = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
  return /^0x[0-9a-fA-F]{64}$/.test(key) ? key : '';
}

function signingAddress(privateKey?: string): string {
  const key = signingKey(privateKey);
  if (!key) return '';
  try {
    return new Wallet(key).address;
  } catch {
    return '';
  }
}

function initialNetwork(networkType?: string): ShieldNetworkId {
  return networkType === 'AEGIS_MAINNET' ? 'AEGIS_MAINNET' : 'AEGIS';
}

const ERROR_KEYS: Record<string, string> = {
  '助记词无效': 'privacy.errors.invalidMnemonic',
  '助记词不能导出隐私种子': 'privacy.errors.seedFailed',
  '这条链还没有部署隐私池': 'privacy.errors.noPool',
  '隐私池前沿返回无效': 'privacy.errors.badFrontier',
  '隐私池合约不在这条链上': 'privacy.errors.noCode',
  '数量要大于 0': 'privacy.errors.amountPositive',
  '隐私数量最小单位是 0.000000001 AEG': 'privacy.errors.amountUnit',
  '数量超出范围': 'privacy.errors.amountRange',
  '支付网络费的私钥无效': 'privacy.errors.badFeeKey',
  '隐私交易没有成功': 'privacy.errors.txFailed',
  '这张票据已经花掉': 'privacy.errors.noteSpent',
  '扫描到的前沿和隐私池当前前沿不一致': 'privacy.errors.frontierMismatch',
  '隐私余额不足': 'privacy.errors.insufficientShielded',
  '没有可花费的隐私余额': 'privacy.errors.insufficientShielded',
  '收款地址要是隐私地址或公开地址': 'privacy.errors.badRecipient',
  '一次最多花费 8 张票据，请先把较小的金额转给自己合并': 'privacy.errors.tooManyNotes',
  '公开地址无效': 'privacy.errors.badRecipient',
  '请先登录': 'privacy.needLogin',
  '请先导出隐私密钥': 'privacy.needKeys',
  '请先导出隐私密钥，并确认有可支付网络费的账户': 'privacy.needKeysAndPayer'
};

function shieldError(err: unknown, t: (key: string) => string): string {
  const message = err instanceof Error ? err.message : String(err);
  if (/insufficient funds/i.test(message)) return t('privacy.insufficientFee');
  if (/隐私交易没有成功|Plugin has marked/i.test(message)) return t('privacy.errors.txFailed');
  if (/could not coalesce|maximum RPC range limit|Requested range exceeds/i.test(message)) {
    return t('privacy.errors.scanFailed');
  }
  const first = message.split('(')[0].trim();
  const key = ERROR_KEYS[message] || ERROR_KEYS[first];
  if (key) return t(key);
  return first || t('privacy.failed');
}

const ShieldPanel: React.FC = () => {
  const { t } = useTranslation();
  const user = useSelector((state: RootState) => state.user);
  const selectedType = (user.selectedWallet as { networkType?: string } | null)?.networkType;
  const [password, setPassword] = useState('');
  const [keys, setKeys] = useState<ShieldKeys | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [network, setNetwork] = useState<ShieldNetworkId>(() => initialNetwork(selectedType));
  const [notes, setNotes] = useState<ShieldNote[]>([]);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositMemo, setDepositMemo] = useState('');
  const [sendAmount, setSendAmount] = useState('');
  const [sendMemo, setSendMemo] = useState('');
  const [recipient, setRecipient] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');

  const payer = useMemo(() => {
    const wallets = user.wallets as Array<typeof user.wallets[number] & { networkType?: string }>;
    const selected = user.selectedWallet && signingKey(user.selectedWallet.privateKey) ? user.selectedWallet : null;
    const preferred = network === 'AEGIS_MAINNET'
      ? ['AEGIS_MAINNET', 'AEGIS', 'AEG']
      : ['AEGIS', 'AEG', 'AEGIS_MAINNET'];
    const match = (selected && selected.address?.startsWith('0x') ? selected : null)
      || preferred
        .map((type) => wallets.find((wallet) => wallet.networkType === type && signingKey(wallet.privateKey)))
        .find(Boolean)
      || wallets.find((wallet) => /^AEG/i.test(wallet.name) && signingKey(wallet.privateKey))
      || wallets.find((wallet) => signingKey(wallet.privateKey) && wallet.address.startsWith('0x'))
      || null;
    if (!match) return null;
    const address = signingAddress(match.privateKey);
    return address ? { ...match, address, privateKey: signingKey(match.privateKey) } : null;
  }, [network, user.wallets, user.selectedWallet]);

  const spendable = notes.filter((note) => !note.spent);
  const shieldedBalance = spendable.reduce((sum, note) => sum + BigInt(note.value), 0n);

  const run = async (label: string, action: () => Promise<void>) => {
    setBusy(label);
    setError('');
    setResult('');
    try {
      await action();
    } catch (err) {
      setError(shieldError(err, t));
    } finally {
      setBusy('');
    }
  };

  const refreshNotes = async (active: ShieldKeys, activeNetwork: ShieldNetworkId) => {
    setNotes(await scanShieldNotes(activeNetwork, active));
  };

  const unlock = () => run(t('privacy.exporting'), async () => {
    if (!user.username) throw new Error('请先登录');
    const mnemonic = await getMnemonic(user.username, password);
    const next = await deriveShieldKeys(mnemonic);
    setKeys(next);
    setPassword('');
    setBusy(t('privacy.scanning'));
    await refreshNotes(next, network);
  });

  const scan = () => run(t('privacy.scanning'), async () => {
    if (!keys) throw new Error('请先导出隐私密钥');
    await refreshNotes(keys, network);
  });

  useEffect(() => {
    if (!keys) return;
    let cancelled = false;
    setNotes([]);
    run(t('privacy.scanning'), async () => {
      const found = await scanShieldNotes(network, keys);
      if (!cancelled) setNotes(found);
    });
    return () => { cancelled = true; };
  }, [network]);

  const shield = () => run(t('privacy.provingShield'), async () => {
    if (!keys || !payer?.privateKey) throw new Error('请先导出隐私密钥，并确认有可支付网络费的账户');
    const hash = await shieldAeg(network, keys, payer.privateKey, keys.address, depositAmount, depositMemo);
    setResult(hash);
    await refreshNotes(keys, network);
  });

  const send = () => run(t('privacy.provingTransfer'), async () => {
    if (!keys || !payer?.privateKey) throw new Error('请先导出隐私密钥，并确认有可支付网络费的账户');
    const kind = recipientKind(recipient);
    const picked = selectShieldNotes(notes, sendAmount);
    const payout = recipient.trim().startsWith('0x') ? recipient.trim() : `0x${recipient.trim()}`;
    const hash = kind === 'public'
      ? await unshieldAeg(network, keys, payer.privateKey, picked, payout, sendAmount)
      : await transferShielded(network, keys, payer.privateKey, picked, recipient.trim(), sendAmount, sendMemo);
    setResult(hash);
    await refreshNotes(keys, network);
  });

  return (
    <div className="bg-white rounded-lg shadow p-4 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">{t('privacy.title')}</h2>
        <p className="text-sm text-gray-600 mt-1">{t('privacy.intro')}</p>
      </div>

      {!keys && (
        <div className="space-y-2">
          <label className="block text-sm text-gray-700">{t('privacy.password')}</label>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full border rounded-lg px-3 py-2"
            placeholder={t('privacy.passwordPlaceholder')}
          />
          <button
            onClick={unlock}
            disabled={!!busy || !password}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
          >
            {t('privacy.exportKeys')}
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(Object.keys(SHIELD_NETWORKS) as ShieldNetworkId[]).map((id) => (
          <button
            key={id}
            onClick={() => { setNetwork(id); setNotes([]); setResult(''); setError(''); }}
            className={`px-3 py-1 rounded-lg text-sm ${network === id ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            {id === 'AEGIS_MAINNET' ? t('privacy.mainnet') : t('privacy.testnet')}
          </button>
        ))}
      </div>

      {keys && SHIELD_NETWORKS[network].pool && (
        <div className="space-y-3">
          <p className="text-sm break-all"><span className="text-gray-500">{t('privacy.address')} </span>{keys.address}</p>
          <button onClick={() => setShowKeys((value) => !value)} className="text-sm text-blue-600">
            {showKeys ? t('privacy.hideKeys') : t('privacy.showKeys')}
          </button>
          {showKeys && (
            <div className="space-y-1 text-sm break-all">
              <p><span className="text-gray-500">{t('privacy.viewKey')} </span>{keys.view}</p>
              <p><span className="text-gray-500">{t('privacy.incomingKey')} </span>{keys.incoming}</p>
              <p><span className="text-gray-500">{t('privacy.spendKey')} </span>{keys.spend}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-gray-700">{t('privacy.spendable', { amount: shieldUnitsToAeg(shieldedBalance.toString()) })}</p>
            <button onClick={scan} disabled={!!busy} className="px-3 py-1 rounded-lg text-sm bg-gray-100">{t('privacy.refresh')}</button>
          </div>

          <div className="space-y-2 border rounded-lg p-3">
            <p className="text-sm font-medium text-gray-800">{t('privacy.depositTitle')}</p>
            <input value={depositAmount} onChange={(event) => setDepositAmount(event.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder={t('privacy.amountPlaceholder')} />
            <input value={depositMemo} onChange={(event) => setDepositMemo(event.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder={t('privacy.memoPlaceholder')} />
            <button onClick={shield} disabled={!!busy || !depositAmount} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">{t('privacy.shield')}</button>
          </div>

          <div className="space-y-2 border rounded-lg p-3">
            <p className="text-sm font-medium text-gray-800">{t('privacy.sendTitle')}</p>
            <input value={recipient} onChange={(event) => setRecipient(event.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder={t('privacy.recipientPlaceholder')} />
            <input value={sendAmount} onChange={(event) => setSendAmount(event.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder={t('privacy.amountPlaceholder')} />
            <input value={sendMemo} onChange={(event) => setSendMemo(event.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder={t('privacy.memoPlaceholder')} />
            <button onClick={send} disabled={!!busy || !recipient || !sendAmount} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">{t('privacy.transfer')}</button>
            <p className="text-sm text-gray-500">{t('privacy.sendHint')}</p>
          </div>

          {payer?.address && <p className="text-sm text-gray-500">{t('privacy.payer', { address: payer.address })}</p>}
        </div>
      )}

      {network === 'AEGIS_MAINNET' && !SHIELD_NETWORKS.AEGIS_MAINNET.pool && (
        <p className="text-sm text-gray-600">{t('privacy.mainnetUndeployed')}</p>
      )}

      {busy && <p className="text-sm text-blue-700">{busy}…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {result && <p className="text-sm text-green-700 break-all">{t('privacy.confirmed', { hash: result })}</p>}
    </div>
  );
};

export default ShieldPanel;
