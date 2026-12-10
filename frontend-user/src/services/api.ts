import axios from 'axios'

const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://localhost:8080',
  timeout: 15_000,
})

export default api
