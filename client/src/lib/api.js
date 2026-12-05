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
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu yêu cầu.',
  409: 'Dữ liệu này đã tồn tại.',
  413: 'Tệp quá lớn.',
  503: 'Máy chủ chưa gửi được email, thử lại sau.',
}

async function readBlobMessage(data) {
  if (!(data instanceof Blob)) return data
  try {
    return JSON.parse(await data.text())
  } catch {
    return null
  }
}

export function errorMessage(err, fallback = 'Có lỗi xảy ra, thử lại sau.') {
  if (!err?.response) return 'Không kết nối được máy chủ. Kiểm tra server đã chạy chưa.'
  const { status, data } = err.response
  const serverText = typeof data === 'string' ? data : data?.message || data?.detail
  return serverText || STATUS_MESSAGES[status] || fallback
}

export async function blobErrorMessage(err) {
  if (err?.response?.data instanceof Blob) {
    err.response.data = await readBlobMessage(err.response.data)
  }
  return errorMessage(err)
}

const data = (r) => r.data

export const api = {
  register: (body) => http.post('/auth/register', body).then(data),
  login: (body) => http.post('/auth/login', body).then(data),
  changeFirstPassword: (body) => http.post('/auth/change-password', body).then(data),

  me: () => http.get('/users/me').then(data),
  users: (q = '', page = 0, limit = 20) => http.get('/users', { params: { q, page, limit } }).then(data),
  presence: () => http.get('/users/presence').then(data),
  uploadAvatar: (file) => {
    const form = new FormData()
    form.append('file', file)
    return http.put('/users/me/avatar', form).then(data)
  },
  avatar: (userId) => http.get(`/users/${userId}/avatar`, { responseType: 'blob' }).then(data),
  changePassword: (body) => http.put('/users/me/password', body),

  conversations: () => http.get('/conversations').then(data),
  openDirect: (userId) => http.post('/conversations/direct', { userId }).then(data),
  createGroup: (name, memberIds) => http.post('/conversations/group', { name, memberIds }).then(data),
  state: (id) => http.get(`/conversations/${id}/state`).then(data),
  history: (id, beforeId, limit) =>
    http.get(`/conversations/${id}/messages`, { params: { beforeId, limit } }).then(data),
  send: (id, content) => http.post(`/conversations/${id}/messages`, { content }).then(data),
  sendFile: (id, file, content = '') => {
    const form = new FormData()
    form.append('file', file)
    form.append('content', content)
    return http.post(`/conversations/${id}/messages/attachment`, form).then(data)
  },
  attachment: (id, messageId) =>
    http.get(`/conversations/${id}/messages/${messageId}/attachment`, { responseType: 'blob' }).then(data),
  markRead: (id, messageId) => http.post(`/conversations/${id}/read`, { messageId }),
  pin: (id, messageId) => http.put(`/conversations/${id}/pin`, { messageId }),
  unpin: (id) => http.delete(`/conversations/${id}/pin`),

  addMember: (id, userId) => http.post(`/conversations/${id}/members`, { userId }),
  requestMember: (id, userId) => http.post(`/conversations/${id}/member-requests`, { userId }),
  reviewMember: (id, userId, approve) =>
    http.post(`/conversations/${id}/member-requests/${userId}/review`, { approve }),
  removeMember: (id, userId) => http.delete(`/conversations/${id}/members/${userId}`),
  deleteGroup: (id) => http.delete(`/conversations/${id}`),
}
