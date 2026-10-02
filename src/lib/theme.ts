// Libredesk's design tokens (frontend/shared-ui/assets/styles/main.scss), light and dark.
import { useColorScheme } from 'react-native';

export const palette = {
  light: {
    background: '#FDFDFD',
    foreground: '#030303',
    card: '#FFFFFF',
    primary: '#2F6A4E',
    primaryForeground: '#FFFFFF',
    secondary: '#F5F5F5',
    muted: '#F5F5F5',
    mutedForeground: '#454545',
    foregroundLighter: '#696969',
    accent: '#F2F2F2',
    border: '#E8E8E8',
    input: '#D9D9D9',
    destructive: '#AC423E',
    success: '#1AA24C',
    warning: '#CB8A10',
    warningText: '#A26107',
    private: '#FDF2E2',
    link: '#0066CC',
    sparkle: '#FFAE2C',
  },
  dark: {
    background: '#131413',
    foreground: '#ECEEED',
    card: '#191A19',
    primary: '#46CE8E',
    primaryForeground: '#131413',
    secondary: '#1E201F',
    muted: '#202221',
    mutedForeground: '#BCBDBC',
    foregroundLighter: '#989A99',
    accent: '#252726',
    border: '#282A29',
    input: '#2F3130',
    destructive: '#FA8880',
    success: '#4DCB7B',
    warning: '#F2AF4A',
    warningText: '#F2AF4A',
    private: '#3E2E1E',
    link: '#5AA8F6',
    sparkle: '#FFAE2C',
  },
};

export type Colors = typeof palette.light;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? palette.dark : palette.light;
}

export const fonts = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
};

export const radius = { sm: 6, md: 8, lg: 12, full: 999 };
