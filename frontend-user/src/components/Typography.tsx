import { BeVietnamPro_400Regular } from '@expo-google-fonts/be-vietnam-pro/400Regular'
import { BeVietnamPro_500Medium } from '@expo-google-fonts/be-vietnam-pro/500Medium'
import { BeVietnamPro_600SemiBold } from '@expo-google-fonts/be-vietnam-pro/600SemiBold'
import { BeVietnamPro_700Bold } from '@expo-google-fonts/be-vietnam-pro/700Bold'
import { BeVietnamPro_800ExtraBold } from '@expo-google-fonts/be-vietnam-pro/800ExtraBold'
import { PlayfairDisplay_500Medium_Italic } from '@expo-google-fonts/playfair-display/500Medium_Italic'
import { useFonts } from 'expo-font'
import { createContext, useContext, type ReactNode } from 'react'
import {
  StyleSheet, Text as NativeText, TextInput as NativeTextInput,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle,
} from 'react-native'

export const brandFont = {
  regular: 'BeVietnamRegular',
  medium: 'BeVietnamMedium',
  semibold: 'BeVietnamSemibold',
  bold: 'BeVietnamBold',
  display: 'BeVietnamEditorial',
  serif: 'PlayfairEditorialItalic',
} as const

const fontAssets = {
  [brandFont.regular]: BeVietnamPro_400Regular,
  [brandFont.medium]: BeVietnamPro_500Medium,
  [brandFont.semibold]: BeVietnamPro_600SemiBold,
  [brandFont.bold]: BeVietnamPro_700Bold,
  [brandFont.display]: BeVietnamPro_800ExtraBold,
  [brandFont.serif]: PlayfairDisplay_500Medium_Italic,
}
const ready = createContext(false)

export function TypographyProvider({ children }: { children: ReactNode }) {
  const [loaded] = useFonts(fontAssets)
  return <ready.Provider value={loaded}>{children}</ready.Provider>
}

export function useBrandFonts() { return useContext(ready) }

export function useBrandFontStyle(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  const loaded = useBrandFonts()
  if (!loaded) return style
  const { fontWeight, fontFamily, fontStyle } = StyleSheet.flatten(style) ?? {}
  if (fontFamily) return style
  if (fontStyle === 'italic') return [style, { fontFamily: brandFont.serif, fontStyle: 'normal', fontWeight: 'normal' }]
  const weight = fontWeight === 'bold' ? 700 : Number(fontWeight) || 400
  const family = weight >= 800 ? brandFont.display : weight >= 700 ? brandFont.bold
    : weight >= 600 ? brandFont.semibold : weight >= 500 ? brandFont.medium : brandFont.regular
  return [style, { fontFamily: family, fontWeight: 'normal' }]
}

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={useBrandFontStyle(style)} />
}

export function TextInput({ style, ...props }: TextInputProps) {
  return <NativeTextInput {...props} style={useBrandFontStyle(style)} />
}
