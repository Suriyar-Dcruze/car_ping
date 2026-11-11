import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Icon } from './Icon';
import { Backdrop } from './Backdrop';
import { IconButton } from './IconButton';
import { Reveal } from './motion';
import { colors, font, fonts, spacing } from '../theme';

/**
 * Common frame for secondary screens: the dark Ambient canvas, a round back button and a large left-aligned title.
 * Tab screens (`tab`) drop the back button and leave room under the floating tab bar.
 */
export function ScreenShell({ title, children, scroll = true, back = true, tab = false }: {
  title: string; children: React.ReactNode; scroll?: boolean; back?: boolean; tab?: boolean;
}) {
  const nav = useNavigation();
  const Body = scroll ? ScrollView : View;
  const showBack = back && !tab && nav.canGoBack();
  return (
    <View style={s.root}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <View style={s.head}>
          {showBack ? <IconButton icon="chevron-back" label="Go back" onPress={() => nav.goBack()} /> : null}
          <Text style={[s.large, showBack && { marginTop: spacing.md }]} accessibilityRole="header">{title}</Text>
        </View>
        <Body style={{ flex: 1 }} {...(scroll ? { contentContainerStyle: [s.body, tab && s.tabBody], keyboardShouldPersistTaps: 'handled' as const, showsVerticalScrollIndicator: false } : {})}>
          {scroll ? children : <View style={[s.body, tab && s.tabBody]}>{children}</View>}
        </Body>
      </SafeAreaView>
    </View>
  );
}

export function EmptyState({ icon, title, message, children }: { icon: React.ComponentProps<typeof Icon>['name']; title: string; message?: string; children?: React.ReactNode }) {
  return (
    <Reveal style={s.empty}>
      <View style={s.emptyIcon}><Icon name={icon} size={34} color={colors.text} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      {message ? <Text style={s.emptyMsg}>{message}</Text> : null}
      {children ? <View style={{ marginTop: spacing.lg, alignSelf: 'stretch' }}>{children}</View> : null}
    </Reveal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  head: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, alignItems: 'flex-start' },
  large: { fontFamily: fonts.display, fontSize: 28, lineHeight: 36, color: colors.text, letterSpacing: -0.8 },
  body: { padding: spacing.lg, paddingTop: spacing.sm, flexGrow: 1 },
  tabBody: { paddingBottom: 130 }, // clears the floating tab bar
  empty: { alignItems: 'center', paddingVertical: spacing.xl },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: spacing.md, fontSize: 20, fontWeight: '600', color: colors.text, textAlign: 'center' },
  emptyMsg: { marginTop: 6, fontSize: font.small, color: colors.muted, textAlign: 'center', lineHeight: 20 },
});
