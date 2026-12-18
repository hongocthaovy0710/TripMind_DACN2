import axios from 'axios'
import { Platform } from 'react-native'

const webApiUrl = Platform.OS === 'web' ? process.env.EXPO_PUBLIC_WEB_API_URL?.trim() : undefined

const api = axios.create({
  baseURL: webApiUrl || process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://localhost:8080',
  timeout: 15_000,
})

export default api
