import { useState } from 'react'
import { Bell, BellOff, Ellipsis, File, Image, Link2, LogOut, Pencil, Phone, Pin, PinOff, Search, ShieldBan, Trash2, UserMinus, UserPlus, UsersRound } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, errorMessage } from '@/lib/api'

const itemClass = 'flex cursor-default items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:opacity-50 [&>svg]:size-4'

function Option({ icon: Icon, onSelect, children, disabled }) {
  return <DropdownMenu.Item className={itemClass} onSelect={onSelect} disabled={disabled}><Icon />{children}</DropdownMenu.Item>
}

export default function ConversationMenu({ conversation, openPanel, onCall, callAvailable, onChanged, onClosed, sidebar = false }) {
  const [confirm, setConfirm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { id, peerId, muted, contactStatus, pinnedAt, role } = conversation
  const group = conversation.type === 'GROUP'
  const canCall = group || contactStatus === 'FRIEND'

  async function run(action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
      setConfirm(null)
      onChanged(id)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function ask(title, description, action) {
    setError('')
    setConfirm({ title, description, action })
  }

  return (
    <>
      {error && !confirm && <p role="alert" className="max-w-40 text-xs text-destructive">{error}</p>}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button size="icon" variant="ghost" className={sidebar ? 'size-8 shrink-0' : undefined}
            aria-label={sidebar ? `Tùy chọn ${conversation.name}` : 'Tùy chọn cuộc trò chuyện'} disabled={busy}><Ellipsis /></Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={7}
            className="z-40 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-52 overflow-y-auto rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg">
            <Option icon={pinnedAt ? PinOff : Pin} onSelect={() => run(() => api.pinChat(id, !pinnedAt))}>
              {pinnedAt ? 'Bỏ ghim cuộc trò chuyện' : group ? 'Ghim nhóm' : 'Ghim bạn bè'}
            </Option>
            <Option icon={muted ? Bell : BellOff} onSelect={() => run(() => api.muteConversation(id, !muted))}>
              {muted ? 'Bật thông báo' : 'Tắt thông báo'}
            </Option>
            <Option icon={Phone} onSelect={onCall} disabled={!canCall || !callAvailable}>{group ? 'Gọi thoại nhóm' : 'Gọi điện'}</Option>
            {group ? <Option icon={UsersRound} onSelect={() => openPanel('group')}>Quản lý nhóm</Option>
              : <Option icon={Pencil} onSelect={() => openPanel('nickname')}>Đặt biệt danh</Option>}
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <Option icon={Image} onSelect={() => openPanel('IMAGES')}>Ảnh đã gửi</Option>
            <Option icon={File} onSelect={() => openPanel('FILES')}>Tệp đã gửi</Option>
            <Option icon={Link2} onSelect={() => openPanel('LINKS')}>Liên kết đã gửi</Option>
            <Option icon={Search} onSelect={() => openPanel('SEARCH')}>Tìm tin nhắn</Option>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            {group && role !== 'OWNER' && <Option icon={LogOut} onSelect={() => ask('Rời nhóm',
              'Bạn sẽ mất quyền truy cập tin nhắn của nhóm.', async () => { await api.leaveGroup(id); onClosed(id) })}>Rời nhóm</Option>}
            {!group && <>
              {contactStatus === 'FRIEND' && <Option icon={UserMinus} onSelect={() => ask('Xóa kết bạn',
                'Lịch sử chat vẫn còn. Hai người cần kết bạn lại để nhắn tin.', () => api.removeFriend(peerId))}>Xóa kết bạn</Option>}
              {contactStatus === 'NONE' && <Option icon={UserPlus} onSelect={() => run(() => api.requestFriend(peerId))}>Gửi lời mời kết bạn</Option>}
              {contactStatus === 'INCOMING' && <Option icon={UserPlus} onSelect={() => run(() => api.acceptFriend(peerId))}>Chấp nhận kết bạn</Option>}
              {contactStatus === 'BLOCKED' ? <Option icon={ShieldBan} onSelect={() => run(() => api.unblockContact(peerId))}>Bỏ chặn</Option>
                : <Option icon={ShieldBan} onSelect={() => ask('Chặn người này',
                  'Thao tác này hủy kết bạn và ngừng tin nhắn, cuộc gọi riêng.', () => api.blockContact(peerId))}>Chặn</Option>}
            </>}
            <Option icon={Trash2} onSelect={() => ask('Xóa đoạn chat',
              'Lịch sử hiện tại sẽ bị xóa khỏi tài khoản của bạn. Tin nhắn mới sẽ hiện lại trong danh sách.',
              async () => { await api.clearChat(id); onClosed(id) })}>Xóa đoạn chat</Option>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {confirm && <Dialog open onOpenChange={(open) => { if (!open && !busy) setConfirm(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm.title}</DialogTitle>
            <DialogDescription>{confirm.description}</DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Hủy</Button>
            <Button variant="destructive" disabled={busy} onClick={() => run(confirm.action)}>Xác nhận</Button>
          </div>
        </DialogContent>
      </Dialog>}
    </>
  )
}
