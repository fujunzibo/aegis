import React, { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Wallet } from 'ethers';
import { RootState } from '../../store';
import { getMnemonic } from '../../api/auth';
import {
  SHIELD_NETWORKS,
  ShieldKeys,
  ShieldNetworkId,
  ShieldNote,
  ShieldPoolState,
  deriveShieldKeys,
  readShieldPool,
  scanShieldNotes,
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

function shieldError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (/insufficient funds/i.test(message)) return '支付网络费的账户余额不足';
  if (/屏蔽交易没有成功|Plugin has marked/i.test(message)) return message;
  const first = message.split('(')[0].trim();
  return first || '屏蔽操作失败';
}

const ShieldPanel: React.FC = () => {
  const user = useSelector((state: RootState) => state.user);
  const [password, setPassword] = useState('');
  const [keys, setKeys] = useState<ShieldKeys | null>(null);
  const [showSpend, setShowSpend] = useState(false);
  const [network, setNetwork] = useState<ShieldNetworkId>('AEGIS');
  const [pool, setPool] = useState<ShieldPoolState | null>(null);
  const [notes, setNotes] = useState<ShieldNote[]>([]);
  const [amount, setAmount] = useState('0.000000001');
  const [memo, setMemo] = useState('');
  const [recipient, setRecipient] = useState('');
  const [selectedNote, setSelectedNote] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');

  const payer = useMemo(() => {
    const wallets = user.wallets as Array<typeof user.wallets[number] & { networkType?: string }>;
    const preferred = network === 'AEGIS_MAINNET'
      ? ['AEGIS_MAINNET', 'AEGIS', 'AEG']
      : ['AEGIS', 'AEG', 'AEGIS_MAINNET'];
    const match = preferred
      .map((type) => wallets.find((wallet) => wallet.networkType === type && signingKey(wallet.privateKey)))
      .find(Boolean)
      || wallets.find((wallet) => /^AEG/i.test(wallet.name) && signingKey(wallet.privateKey))
      || (user.selectedWallet && signingKey(user.selectedWallet.privateKey) ? user.selectedWallet : null)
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
      setError(shieldError(err));
    } finally {
      setBusy('');
    }
  };

  const unlock = () => run('正在导出屏蔽密钥', async () => {
    if (!user.username) throw new Error('请先登录');
    const mnemonic = await getMnemonic(user.username, password);
    const next = await deriveShieldKeys(mnemonic);
    setKeys(next);
    setRecipient(next.address);
    setPassword('');
  });

  const refreshPool = () => run('正在读取屏蔽池', async () => {
    setPool(await readShieldPool(network));
  });

  const applyNotes = (found: ShieldNote[]) => {
    setNotes(found);
    const first = found.find((note) => !note.spent);
    setSelectedNote(first?.record || '');
  };

  const scan = () => run('正在扫描屏蔽票据', async () => {
    if (!keys) throw new Error('请先导出屏蔽密钥');
    applyNotes(await scanShieldNotes(network, keys));
    setPool(await readShieldPool(network));
  });

  const shield = () => run('正在生成屏蔽证明', async () => {
    if (!keys || !payer?.privateKey) throw new Error('请先导出屏蔽密钥，并确认有可支付网络费的账户');
    const hash = await shieldAeg(network, keys, payer.privateKey, keys.address, amount, memo);
    setResult(hash);
    applyNotes(await scanShieldNotes(network, keys));
    setPool(await readShieldPool(network));
  });

  const transfer = () => run('正在生成转账证明', async () => {
    if (!keys || !payer?.privateKey) throw new Error('请先导出屏蔽密钥');
    const note = notes.find((item) => item.record === selectedNote);
    if (!note) throw new Error('请选择一张未花费的票据');
    const hash = await transferShielded(network, keys, payer.privateKey, note, recipient.trim());
    setResult(hash);
    applyNotes(await scanShieldNotes(network, keys));
    setPool(await readShieldPool(network));
  });

  const unshield = () => run('正在生成取出证明', async () => {
    if (!keys || !payer?.privateKey || !payer.address) throw new Error('请先导出屏蔽密钥');
    const note = notes.find((item) => item.record === selectedNote);
    if (!note) throw new Error('请选择一张未花费的票据');
    const hash = await unshieldAeg(network, keys, payer.privateKey, note, payer.address);
    setResult(hash);
    applyNotes(await scanShieldNotes(network, keys));
    setPool(await readShieldPool(network));
  });

  return (
    <div className="bg-white rounded-lg shadow p-4 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">屏蔽账户</h2>
        <p className="text-sm text-gray-600 mt-1">屏蔽密钥由当前钱包的助记词导出。证明在本机生成，交易发给屏蔽池。</p>
      </div>

      {!keys && (
        <div className="space-y-2">
          <label className="block text-sm text-gray-700">钱包密码</label>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full border rounded-lg px-3 py-2"
            placeholder="输入密码以导出屏蔽密钥"
          />
          <button
            onClick={unlock}
            disabled={!!busy || !password}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
          >
            导出屏蔽密钥
          </button>
        </div>
      )}

      {keys && (
        <div className="space-y-2 text-sm break-all">
          <p><span className="text-gray-500">屏蔽地址 </span>{keys.address}</p>
          <p><span className="text-gray-500">查看密钥 </span>{keys.view}</p>
          <p><span className="text-gray-500">收款查看密钥 </span>{keys.incoming}</p>
          <button onClick={() => setShowSpend((value) => !value)} className="text-blue-600">
            {showSpend ? '隐藏花费密钥' : '显示花费密钥'}
          </button>
          {showSpend && <p><span className="text-gray-500">花费密钥 </span>{keys.spend}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(Object.keys(SHIELD_NETWORKS) as ShieldNetworkId[]).map((id) => (
          <button
            key={id}
            onClick={() => { setNetwork(id); setPool(null); setNotes([]); }}
            className={`px-3 py-1 rounded-lg text-sm ${network === id ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            {SHIELD_NETWORKS[id].label}
          </button>
        ))}
        <button onClick={refreshPool} disabled={!!busy} className="px-3 py-1 rounded-lg text-sm bg-gray-100">
          读取根和前沿
        </button>
      </div>

      {pool && (
        <div className="text-sm break-all space-y-1">
          <p><span className="text-gray-500">根 </span>{pool.root}</p>
          <p><span className="text-gray-500">前沿 </span>{pool.frontier}</p>
        </div>
      )}

      {keys && SHIELD_NETWORKS[network].pool && (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={amount} onChange={(event) => setAmount(event.target.value)} className="border rounded-lg px-3 py-2" placeholder="屏蔽数量，单位 AEG" />
            <input value={memo} onChange={(event) => setMemo(event.target.value)} className="border rounded-lg px-3 py-2" placeholder="备注" />
          </div>
          <button onClick={shield} disabled={!!busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">屏蔽</button>

          <button onClick={scan} disabled={!!busy} className="ml-2 px-4 py-2 bg-gray-800 text-white rounded-lg disabled:opacity-50">扫描票据</button>
          <p className="text-sm text-gray-700">可花费屏蔽余额：{shieldUnitsToAeg(shieldedBalance.toString())} AEG</p>

          <div className="space-y-2">
            {notes.length === 0 && <p className="text-sm text-gray-500">还没有扫描到票据。</p>}
            {notes.map((note) => (
              <label key={note.record} className="flex items-start gap-2 text-sm border rounded-lg p-2">
                <input
                  type="radio"
                  name="shield-note"
                  checked={selectedNote === note.record}
                  disabled={note.spent}
                  onChange={() => setSelectedNote(note.record)}
                />
                <span>
                  {shieldUnitsToAeg(note.value)} AEG
                  {note.memo ? ` · ${note.memo}` : ''}
                  {note.spent ? ' · 已花费' : ' · 未花费'}
                </span>
              </label>
            ))}
          </div>

          <input value={recipient} onChange={(event) => setRecipient(event.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder="收款屏蔽地址" />
          <div className="flex flex-wrap gap-2">
            <button onClick={transfer} disabled={!!busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">屏蔽转账</button>
            <button onClick={unshield} disabled={!!busy} className="px-4 py-2 bg-gray-800 text-white rounded-lg disabled:opacity-50">取回到公开地址</button>
          </div>
          {payer?.address && <p className="text-sm text-gray-500">网络费和取出地址：{payer.address}</p>}
        </div>
      )}

      {network === 'AEGIS_MAINNET' && !SHIELD_NETWORKS.AEGIS_MAINNET.pool && (
        <p className="text-sm text-gray-600">主网屏蔽池还没有部署。密钥可以先导出，交易要等主网部署后再发。</p>
      )}

      {busy && <p className="text-sm text-blue-700">{busy}…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {result && <p className="text-sm text-green-700 break-all">交易已确认：{result}</p>}
    </div>
  );
};

export default ShieldPanel;
