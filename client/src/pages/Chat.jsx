import { useAuth } from '../store/AuthContext'

// Tạm thời: màn hình chính sau khi đăng nhập. Giao diện chat sẽ làm ở bước sau.
export default function Chat() {
  const { user, logout } = useAuth()
  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Xin chào, {user.displayName}</h1>
        <p className="muted">Đăng nhập thành công (@{user.username}). Giao diện chat sẽ làm ở bước tiếp theo.</p>
        <button onClick={logout}>Đăng xuất</button>
      </div>
    </div>
  )
}
