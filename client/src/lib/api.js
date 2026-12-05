import axios from 'axios'

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/+$/, '')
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
    const token = tokenStore.get()
    if (err.response?.status === 401 && token && err.config?.headers?.Authorization === `Bearer ${token}`
      && !err.config?.url?.startsWith('/auth/')) onUnauthorized()
    return Promise.reject(err)
  },
)

const STATUS_MESSAGES = {
  400: 'Thông tin chưa hợp lệ, kiểm tra lại các ô đã nhập.',
  401: 'Sai tài khoản hoặc mật khẩu.',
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
  firstPassword: (body) => http.post('/auth/change-password', body).then((r) => r.data),
  me: (signal) => http.get('/users/me', { signal }).then((r) => r.data),
  avatar: (id, version, signal) => http.get(`/users/${id}/avatar`, {
    responseType: 'blob', params: { v: version }, signal,
  }).then((r) => r.data),
  updateAvatar: (file) => {
    const body = new FormData()
    body.append('file', file)
    return http.put('/users/me/avatar', body).then((r) => r.data)
  },
  updatePassword: (body) => http.put('/users/me/password', body),
  presence: (signal) => http.get('/users/presence', { signal }).then((r) => r.data),
  searchUsers: (q, page, limit, signal) =>
    http.get('/users', { params: { q, page, limit }, signal }).then((r) => r.data),
  contacts: (signal) => http.get('/contacts', { signal }).then((r) => r.data),
  findContact: (identifier, signal) => http.get('/contacts/lookup', { params: { identifier }, signal }).then((r) => r.data),
  requestFriend: (id) => http.post(`/contacts/${id}/request`),
  acceptFriend: (id) => http.put(`/contacts/${id}/accept`),
  removeFriend: (id) => http.delete(`/contacts/${id}`),
  blockContact: (id) => http.put(`/contacts/${id}/block`),
  unblockContact: (id) => http.delete(`/contacts/${id}/block`),
  conversations: (signal) => http.get('/conversations', { signal }).then((r) => r.data),
  openDirect: (userId) => http.post('/conversations/direct', { userId }).then((r) => r.data),
  createGroup: (name, memberIds) => http.post('/conversations/group', { name, memberIds }).then((r) => r.data),
  state: (id, signal) => http.get(`/conversations/${id}/state`, { signal }).then((r) => r.data),
  history: (id, beforeId, limit = 15, signal) =>
    http.get(`/conversations/${id}/messages`, { params: { beforeId, limit }, signal }).then((r) => r.data),
  message: (id, messageId, signal) => http.get(`/conversations/${id}/messages/${messageId}`, { signal }).then((r) => r.data),
  hideMessage: (id, messageId) => http.delete(`/conversations/${id}/messages/${messageId}`),
  recallMessage: (id, messageId) => http.put(`/conversations/${id}/messages/${messageId}/recall`).then((r) => r.data),
  react: (id, messageId, emoji) => (emoji
    ? http.put(`/conversations/${id}/messages/${messageId}/reaction`, { emoji })
    : http.delete(`/conversations/${id}/messages/${messageId}/reaction`)).then((r) => r.data),
  browseMessages: (id, kind, q, beforeId, signal) => http.get(`/conversations/${id}/browse`, {
    params: { kind, q, beforeId, limit: 15 }, signal,
  }).then((r) => r.data),
  send: (id, content) => http.post(`/conversations/${id}/messages`, { content }).then((r) => r.data),
  sendAttachment: (id, file, content) => {
    const body = new FormData()
    body.append('file', file)
    body.append('content', content)
    return http.post(`/conversations/${id}/messages/attachment`, body).then((r) => r.data)
  },
  download: (id, messageId) => http.get(`/conversations/${id}/messages/${messageId}/attachment`, {
    responseType: 'blob',
  }).then((r) => r.data),
  markRead: (id, messageId) => http.post(`/conversations/${id}/read`, { messageId }),
  markDelivered: (id, messageId) => http.post(`/conversations/${id}/delivered`, { messageId }),
  renameGroup: (id, name) => http.put(`/conversations/${id}/name`, { name }),
  updateNickname: (id, nickname) => http.put(`/conversations/${id}/nickname`, { nickname }),
  muteConversation: (id, muted) => http.put(`/conversations/${id}/mute`, { muted }),
  pinChat: (id, pinned) => http.put(`/conversations/${id}/chat-pin`, { pinned }),
  clearChat: (id) => http.delete(`/conversations/${id}/history`),
  reopenChat: (id) => http.put(`/conversations/${id}/visibility`).then((r) => r.data),
  leaveGroup: (id) => http.delete(`/conversations/${id}/membership`),
  pin: (id, messageId) => http.put(`/conversations/${id}/pin`, { messageId }),
  unpin: (id) => http.delete(`/conversations/${id}/pin`),
  addMember: (id, userId) => http.post(`/conversations/${id}/members`, { userId }),
  requestMember: (id, userId) => http.post(`/conversations/${id}/member-requests`, { userId }),
  reviewMember: (id, userId, approve) => http.post(`/conversations/${id}/member-requests/${userId}/review`, { approve }),
  memberRole: (id, userId, role) => http.put(`/conversations/${id}/members/${userId}/role`, { role }),
  removeMember: (id, userId) => http.delete(`/conversations/${id}/members/${userId}`),
  deleteGroup: (id) => http.delete(`/conversations/${id}`),
  joinCall: (id, callId) => http.post(`/conversations/${id}/calls`, null, { params: { callId } }).then((r) => r.data),
  keepCallAlive: (id, callId) => http.put(`/conversations/${id}/calls/${callId}`),
  leaveCall: (id, callId) => http.delete(`/conversations/${id}/calls/${callId}`),
  declineCall: (id, callId) => http.post(`/conversations/${id}/calls/${callId}/decline`),
  callSignal: (id, callId, peer, type, data) =>
    http.post(`/conversations/${id}/calls/${callId}/signal`, { peer, type, data }),
}
