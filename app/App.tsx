import React from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { IBMPlexMono_400Regular, IBMPlexMono_500Medium, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/auth/AuthContext';
import { RootNavigator } from './src/navigation';
import { ThemeProvider, useThemeMode } from './src/theme';

// Every style gets Plus Jakarta Sans through the theme; on web also make it the page default (inputs, stray text).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const el = document.createElement('style');
  el.textContent = "html,body,#root,input,textarea,div{font-family:'PlusJakartaSans_400Regular',system-ui,sans-serif;-webkit-font-smoothing:antialiased}";
  document.head.appendChild(el);
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold,
    IBMPlexMono_400Regular, IBMPlexMono_500Medium, IBMPlexMono_600SemiBold,
  });
  if (!fontsLoaded && !fontError) return null; // a few ms; falls back to the system font if loading fails
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          {/* before the navigator, so the always-dark screens' own status bars take precedence */}
          <ThemedStatusBar />
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Light status-bar text on the dark theme, dark text on the light one (always-dark screens set their own). */
function ThemedStatusBar() {
  const { scheme } = useThemeMode();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}
