import React, { useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Button from '@mui/material/Button';

function UnclosableDialog() {
  const [open, setOpen] = useState(false);

  const handleClickOpen = () => {
    setOpen(true);
  };

  const handleClose = () => {
    // 在这里添加关闭对话框的条件，例如：
    // 如果用户完成某个操作，则调用setOpen(false)
  };

  return (
    <div>
      <Button onClick={handleClickOpen}>打开不可关闭对话框</Button>
      <Dialog
        open={open}
        onClose={handleClose} // 这个 onClose 不会立即关闭
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-description"
      >
        <DialogContent>
          <DialogTitle id="alert-dialog-title">
            请完成以下操作
          </DialogTitle>
          <div onClick={(e) => e.stopPropagation()}>{/* 防止背景点击关闭 */}
            {/* 对话框内容 */}
            <Button onClick={handleClose}>完成并关闭</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}