import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Icon } from './Icon';
import { colors, font, spacing } from '../theme';

/** Common frame for secondary screens: back button + title + (scrollable) body. */
export function ScreenShell({ title, children, scroll = true, back = true }: {
  title: string; children: React.ReactNode; scroll?: boolean; back?: boolean;
}) {
  const nav = useNavigation();
  const Body = scroll ? ScrollView : View;
  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right']}>
      <View style={s.header}>
        {back && nav.canGoBack() ? (
          <Pressable onPress={() => nav.goBack()} style={s.back} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}>
            <Icon name="chevron-back" size={26} color={colors.text} />
          </Pressable>
        ) : <View style={s.back} />}
        <Text style={s.title} accessibilityRole="header">{title}</Text>
        <View style={s.back} />
      </View>
      <Body style={{ flex: 1 }} {...(scroll ? { contentContainerStyle: s.body, keyboardShouldPersistTaps: 'handled' as const } : {})}>
        {scroll ? children : <View style={s.body}>{children}</View>}
      </Body>
    </SafeAreaView>
  );
}

export function EmptyState({ icon, title, message, children }: { icon: React.ComponentProps<typeof Icon>['name']; title: string; message?: string; children?: React.ReactNode }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><Icon name={icon} size={36} color={colors.text} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      {message ? <Text style={s.emptyMsg}>{message}</Text> : null}
      {children ? <View style={{ marginTop: spacing.lg, alignSelf: 'stretch' }}>{children}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, height: 56 },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '700', color: colors.text },
  body: { padding: spacing.lg, flexGrow: 1 },
  empty: { alignItems: 'center', paddingVertical: spacing.xl },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#E0F2FE', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: spacing.md, fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center' },
  emptyMsg: { marginTop: 6, fontSize: font.small, color: colors.muted, textAlign: 'center' },
});
