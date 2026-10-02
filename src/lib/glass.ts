import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform } from 'react-native';

// iOS 26 Liquid Glass. Elsewhere (Android, older iOS) the app falls back to solid Libredesk styling.
export const hasGlass = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
