export type WeatherVisualState =
  | 'clear-day'
  | 'clear-night'
  | 'partly-cloudy-day'
  | 'partly-cloudy-night'
  | 'cloudy'
  | 'overcast'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'thunderstorm'
  | 'snow'
  | 'heavy-snow'
  | 'fog'
  | 'sleet'
  | 'unknown'

export type WeatherTheme = {
  top: string
  middle: string
  bottom: string
  ink: string
  muted: string
  glass: string
  glassBorder: string
  accent: string
  tone: 'light' | 'dark'
}

export function resolveWeatherVisualState(
  code: number,
  isDay: boolean,
  cloudCover?: number | null,
  precipitation?: number | null,
): WeatherVisualState {
  if (!Number.isFinite(code)) return 'unknown'
  if (code === 0) return isDay ? 'clear-day' : 'clear-night'
  if (code === 1 || code === 2) return isDay ? 'partly-cloudy-day' : 'partly-cloudy-night'
  if (code === 3) return Number.isFinite(cloudCover) && cloudCover! >= 85 ? 'overcast' : 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code === 51 || code === 53 || code === 55) return 'drizzle'
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'sleet'
  if (code === 61 || code === 63 || code === 80 || code === 81) {
    return Number.isFinite(precipitation) && precipitation! >= 7.5 ? 'heavy-rain' : 'rain'
  }
  if (code === 65 || code === 82) return 'heavy-rain'
  if (code === 71 || code === 73 || code === 77 || code === 85) return 'snow'
  if (code === 75 || code === 86) return 'heavy-snow'
  if (code === 95 || code === 96 || code === 99) return 'thunderstorm'
  return 'unknown'
}

export function resolveWeatherTheme(state: WeatherVisualState, isDay: boolean): WeatherTheme {
  const day = {
    ink: '#123B50', muted: '#315D70', glass: '#FFFFFF8C', glassBorder: '#FFFFFFCC',
    accent: '#E07837', tone: 'light' as const,
  }
  const night = {
    ink: '#FFFFFF', muted: '#D5E4EE', glass: '#0A1A2E7A', glassBorder: '#FFFFFF40',
    accent: '#FFD18B', tone: 'dark' as const,
  }
  switch (state) {
    case 'clear-day': return { ...day, top: '#55BCE6', middle: '#94D7F0', bottom: '#E2F6F6' }
    case 'partly-cloudy-day': return { ...day, top: '#4D9DC5', middle: '#9BC8D9', bottom: '#E8F2EE' }
    case 'clear-night': return { ...night, top: '#07162C', middle: '#132C50', bottom: '#263E60' }
    case 'partly-cloudy-night': return { ...night, top: '#11263F', middle: '#324C68', bottom: '#687D90' }
    case 'cloudy': return isDay
      ? { ...day, top: '#6B8796', middle: '#A2B5BC', bottom: '#E3E9E5' }
      : { ...night, top: '#293B50', middle: '#53697A', bottom: '#758995' }
    case 'overcast': return isDay
      ? { ...day, top: '#71818A', middle: '#A8B3B6', bottom: '#DEE3DF' }
      : { ...night, top: '#243243', middle: '#495B6C', bottom: '#73828B' }
    case 'fog': return isDay
      ? { ...day, top: '#8EA8AF', middle: '#C0D0D1', bottom: '#E6ECE7' }
      : { ...night, top: '#253748', middle: '#4F6878', bottom: '#82969D' }
    case 'drizzle': return isDay
      ? { ...night, top: '#405D70', middle: '#617C8C', bottom: '#92A9B4' }
      : { ...night, top: '#15283B', middle: '#2E465A', bottom: '#526B7C' }
    case 'rain': return isDay
      ? { ...night, top: '#304A60', middle: '#4B667A', bottom: '#738B9A' }
      : { ...night, top: '#111F32', middle: '#263C52', bottom: '#465E71' }
    case 'heavy-rain': case 'thunderstorm': return isDay
      ? { ...night, top: '#202B3E', middle: '#39495D', bottom: '#607383' }
      : { ...night, top: '#0B1426', middle: '#1C2A40', bottom: '#384B5D' }
    case 'snow': case 'heavy-snow': return isDay
      ? { ...day, top: '#91B9CC', middle: '#C1DAE2', bottom: '#EFF6F4' }
      : { ...night, top: '#192D48', middle: '#465E78', bottom: '#889BA9' }
    case 'sleet': return isDay
      ? { ...night, top: '#435B6D', middle: '#667F8F', bottom: '#9AADB4' }
      : { ...night, top: '#17273B', middle: '#354B61', bottom: '#647988' }
    default: return { ...day, top: '#526D7A', middle: '#8298A1', bottom: '#CFD9D9' }
  }
}

export function buildTravelWeatherAdvice(state: WeatherVisualState, temperature: number): string[] {
  const advice: string[] = []
  if (state === 'drizzle' || state === 'rain' || state === 'heavy-rain' || state === 'thunderstorm' || state === 'sleet') {
    advice.push('Mang theo ô hoặc áo mưa.', 'Ưu tiên điểm tham quan trong nhà và kiểm tra đường đi trước khi khởi hành.')
  } else if (state === 'snow' || state === 'heavy-snow') {
    advice.push('Chuẩn bị áo giữ nhiệt và giày có độ bám tốt.', 'Kiểm tra tình trạng giao thông tại điểm đến trước khi di chuyển.')
  } else if (state === 'fog') {
    advice.push('Tầm nhìn có thể hạn chế; di chuyển chậm và kiểm tra điều kiện đi lại.')
  } else if (state === 'clear-day' || state === 'partly-cloudy-day') {
    advice.push('Mang theo nước uống, mũ và kem chống nắng cho hoạt động ngoài trời.')
  } else if (state !== 'unknown') {
    advice.push('Chuẩn bị thêm một lớp áo nhẹ và kiểm tra dự báo trước khi ra ngoài.')
  }
  if (Number.isFinite(temperature) && temperature <= 12) advice.push('Nhiệt độ thấp, nên mang áo khoác ấm.')
  if (Number.isFinite(temperature) && temperature >= 30) advice.push('Trời nóng, hãy uống đủ nước và nghỉ ở nơi râm mát.')
  return advice
}
