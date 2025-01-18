import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/Select';
import { hideAuthModal, setSelectedAddress } from '../../store/slices/walletAuthSlice';
import { walletRPCService } from '../../services/rpcService';
import { RootState } from '../../store';

export const WalletAuthModal: React.FC = () => {
  const dispatch = useDispatch();
  const { isOpen, appId, appName } = useSelector((state: RootState) => state.walletAuth);
  const wallets = useSelector((state: RootState) => state.wallet.wallets);
  const selectedAddress = useSelector((state: RootState) => state.walletAuth.selectedAddress);

  const handleAddressSelect = (address: string) => {
    dispatch(setSelectedAddress(address));
  };

  const handleApprove = () => {
    if (selectedAddress && appId) {
      walletRPCService.handleAuthResponse(appId, true, selectedAddress);
      dispatch(hideAuthModal());
    }
  };

  const handleReject = () => {
    if (appId) {
      walletRPCService.handleAuthResponse(appId, false, '');
      dispatch(hideAuthModal());
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={() => dispatch(hideAuthModal())}>
      <DialogContent className="z-[50]">
        <DialogHeader>
          <DialogTitle>连接请求</DialogTitle>
          <DialogDescription>
            {appName} 请求连接到您的钱包
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <h4 className="font-medium">选择要连接的钱包地址</h4>
            <Select
              value={selectedAddress}
              onValueChange={handleAddressSelect}
            >
              <SelectTrigger>
                <SelectValue placeholder="选择钱包地址" />
              </SelectTrigger>
              <SelectContent>
                {wallets.map((wallet) => (
                  <SelectItem key={wallet.address} value={wallet.address}>
                    {wallet.name || wallet.address.substring(0, 6) + '...' + wallet.address.substring(38)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-between space-x-4">
            <Button
              variant="outline"
              onClick={handleReject}
              className="flex-1"
            >
              拒绝
            </Button>
            <Button
              onClick={handleApprove}
              className="flex-1"
              disabled={!selectedAddress}
            >
              授权连接
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default WalletAuthModal;