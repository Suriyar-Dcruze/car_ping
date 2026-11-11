import React from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts, Unbounded_700Bold } from '@expo-google-fonts/unbounded';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/auth/AuthContext';
import { RootNavigator } from './src/navigation';

// iOS renders San Francisco by default (SF Pro Text/Display switch automatically by size). On web, ask for it by name,
// falling back to the platform UI font. Android keeps Roboto: Apple's licence doesn't allow bundling SF there.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const el = document.createElement('style');
  el.textContent = "html,body,#root,input,textarea,div{font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','SF Pro Display','Helvetica Neue',system-ui,sans-serif;-webkit-font-smoothing:antialiased}";
  document.head.appendChild(el);
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Unbounded_700Bold });
  if (!fontsLoaded && !fontError) return null; // a few ms; falls back to the system font if loading fails
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
        <StatusBar style="light" />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
