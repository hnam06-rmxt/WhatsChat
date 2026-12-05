import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { useTheme } from '@/lib/theme'
import LoginPage from '@/pages/LoginPage'
import ChatPage from '@/pages/ChatPage'
import ProfilePage from '@/pages/ProfilePage'

export default function App() {
  const { token, user, loadError, retry, logout } = useAuth()
  const theme = useTheme()
  const location = useLocation()

  if (token && !user) {
    return (
      <div className="grid h-dvh place-items-center p-6 text-center text-sm text-muted-foreground">
        {loadError ? (
          <div className="space-y-3">
            <p>Không kết nối được máy chủ. Kiểm tra server đã chạy chưa.</p>
            <div className="flex justify-center gap-2">
              <Button onClick={retry}>Thử lại</Button>
              <Button variant="outline" onClick={logout}>
                Đăng xuất
              </Button>
            </div>
          </div>
        ) : (
          'Đang tải…'
        )}
      </div>
    )
  }

  return (
    <Routes>
      <Route path="/login" element={user
        ? <Navigate to={location.state?.next === '/profile' ? '/profile' : '/'} replace />
        : <LoginPage theme={theme} />} />
      <Route element={user ? <ChatPage key={user.id} theme={theme} />
        : <Navigate to="/login" state={{ next: location.pathname }} replace />}>
        <Route index element={null} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
