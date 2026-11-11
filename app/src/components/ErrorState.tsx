import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Icon } from './Icon';
import { Glass } from './Glass';
import { PressableScale, Reveal } from './motion';
import { colors, font } from '../theme';
import { ApiError } from '../api/client';

export const errorText = (e: ApiError | null) =>
  !e ? '' : e.status === 0 ? 'Unable to connect. Please check your internet connection.'
  : e.status >= 500 ? 'Something went wrong. Please try again.' : e.message;

export function ErrorState({ error, message, onRetry, compact }: {
  error?: ApiError | null; message?: string; onRetry?: () => void; compact?: boolean;
}) {
  return (
    <Reveal>
      <Glass tone="danger" radius={20} style={[s.box, compact && { padding: 12 }]}>
        <Icon name="alert-circle-outline" size={compact ? 20 : 28} color={colors.error} />
        <Text style={s.text} accessibilityRole="alert">{message ?? errorText(error ?? null)}</Text>
        {onRetry ? (
          <PressableScale onPress={onRetry} accessibilityRole="button" style={s.retry}><Text style={s.retryT}>Retry</Text></PressableScale>
        ) : null}
      </Glass>
    </Reveal>
  );
}
const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 8, padding: 20 },
  text: { color: colors.error, fontSize: font.small, textAlign: 'center' },
  retry: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(248,113,113,0.4)' },
  retryT: { color: colors.error, fontWeight: '700', fontSize: font.small },
});
