import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from './Icon';
import { colors, font, radius } from '../theme';
import { ApiError } from '../api/client';

export const errorText = (e: ApiError | null) =>
  !e ? '' : e.status === 0 ? 'Unable to connect. Please check your internet connection.'
  : e.status >= 500 ? 'Something went wrong. Please try again.' : e.message;

export function ErrorState({ error, message, onRetry, compact }: {
  error?: ApiError | null; message?: string; onRetry?: () => void; compact?: boolean;
}) {
  return (
    <View style={[s.box, compact && { padding: 12 }]} accessibilityRole="alert">
      <Icon name="alert-circle-outline" size={compact ? 20 : 28} color={colors.error} />
      <Text style={s.text}>{message ?? errorText(error ?? null)}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={s.retry} accessibilityRole="button"><Text style={s.retryT}>Retry</Text></Pressable>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 8, padding: 20, backgroundColor: colors.errorBg, borderRadius: radius },
  text: { color: colors.error, fontSize: font.small, textAlign: 'center' },
  retry: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: colors.error },
  retryT: { color: colors.error, fontWeight: '600', fontSize: font.small },
});
