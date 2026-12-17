import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Icon } from './Icon';
import { Glass } from './Glass';
import { PressableScale, Reveal } from './motion';
import { font, makeStyles, useTheme } from '../theme';
import { ApiError } from '../api/client';

export const errorText = (e: ApiError | null) =>
  !e ? '' : e.status === 0 ? 'Unable to connect. Please check your internet connection.'
  : e.status >= 500 ? 'Something went wrong. Please try again.' : e.message;

export function ErrorState({ error, message, onRetry, compact }: {
  error?: ApiError | null; message?: string; onRetry?: () => void; compact?: boolean;
}) {
  const { colors } = useTheme();
  const s = useS();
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
const useS = makeStyles(({ colors }) => ({
  box: { alignItems: 'center', gap: 8, padding: 20 },
  text: { color: colors.error, fontSize: font.small, textAlign: 'center' },
  retry: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.errorLine },
  retryT: { color: colors.error, fontWeight: '700', fontSize: font.small },
}));
