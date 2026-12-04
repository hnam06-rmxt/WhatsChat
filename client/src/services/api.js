import axios from 'axios'

const api = axios.create({ baseURL: 'http://localhost:8080/api' })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

/** Lấy thông báo lỗi từ server ({message}) hoặc báo lỗi kết nối. */
export function errorMessage(err) {
  if (err.response) return err.response.data?.message || 'Có lỗi xảy ra, thử lại sau'
  return 'Không kết nối được máy chủ'
}

export default api
