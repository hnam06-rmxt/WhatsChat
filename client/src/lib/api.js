import axios from 'axios'

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080'
const TOKEN_KEY = 'whatschat.token'

let currentToken = localStorage.getItem(TOKEN_KEY)

export const tokenStore = {
  get: () => currentToken,
  set: (token) => {
    currentToken = token
    localStorage.setItem(TOKEN_KEY, token)
  },
  clear: () => {
    currentToken = null
    localStorage.removeItem(TOKEN_KEY)
  },
}

const http = axios.create({ baseURL: `${API_URL}/api` })

http.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let onUnauthorized = () => {}
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn
}

http.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config.url.startsWith('/auth/')) onUnauthorized()
    return Promise.reject(err)
  },
)

const STATUS_MESSAGES = {
  400: 'Thông tin chưa hợp lệ, kiểm tra lại các ô đã nhập.',
  401: 'Sai tên đăng nhập hoặc mật khẩu.',
  403: 'Bạn không có quyền xem cuộc trò chuyện này.',
  404: 'Không tìm thấy dữ liệu yêu cầu.',
  409: 'Tên đăng nhập này đã có người dùng.',
}

export function errorMessage(err, fallback = 'Có lỗi xảy ra, thử lại sau.') {
  if (!err.response) return 'Không kết nối được máy chủ. Kiểm tra server đã chạy chưa.'
  const { status, data } = err.response
  const serverText = typeof data === 'string' ? data : data?.message || data?.detail
  return serverText || STATUS_MESSAGES[status] || fallback
}

export const api = {
  register: (body) => http.post('/auth/register', body).then((r) => r.data),
  login: (body) => http.post('/auth/login', body).then((r) => r.data),
  me: () => http.get('/users/me').then((r) => r.data),
  searchUsers: (q) => http.get('/users', { params: { q } }).then((r) => r.data),
  conversations: () => http.get('/conversations').then((r) => r.data),
  openDirect: (userId) => http.post('/conversations/direct', { userId }).then((r) => r.data),
  createGroup: (name, memberIds) => http.post('/conversations/group', { name, memberIds }).then((r) => r.data),
  history: (id, beforeId, limit = 30) =>
    http.get(`/conversations/${id}/messages`, { params: { beforeId, limit } }).then((r) => r.data),
  send: (id, content) => http.post(`/conversations/${id}/messages`, { content }).then((r) => r.data),
  markRead: (id, messageId) => http.post(`/conversations/${id}/read`, { messageId }),
}
