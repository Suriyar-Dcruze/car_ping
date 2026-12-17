import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Icon } from './Icon';
import { Backdrop } from './Backdrop';
import { IconButton } from './IconButton';
import { PressableScale, Reveal } from './motion';
import { font, makeStyles, spacing, useTheme } from '../theme';

/**
 * Common frame for secondary screens: the Ambient canvas, a round back button and a large left-aligned title.
 * Tab screens (`tab`) drop the back button and leave room under the floating tab bar. `accessory` sits right of the title.
 */
export function ScreenShell({ title, children, scroll = true, back = true, tab = false, accessory, inline = false }: {
  title: string; children: React.ReactNode; scroll?: boolean; back?: boolean; tab?: boolean; accessory?: React.ReactNode;
  /** Compact header: a small round back arrow and the title on one row (accessory on the right). */
  inline?: boolean;
}) {
  const nav = useNavigation();
  const { colors } = useTheme();
  const s = useS();
  const Body = scroll ? ScrollView : View;
  const showBack = back && !tab && nav.canGoBack();
  return (
    <View style={s.root}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        {inline ? (
          <View style={s.inlineHead}>
            {showBack ? (
              <PressableScale onPress={() => nav.goBack()} scaleTo={0.9} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go back" style={s.back}>
                <Icon name="arrow-back" size={18} color={colors.text} />
              </PressableScale>
            ) : null}
            <Text style={s.inlineTitle} accessibilityRole="header" numberOfLines={1}>{title}</Text>
            {accessory}
          </View>
        ) : <View style={s.head}>
          {showBack ? <IconButton icon="chevron-back" label="Go back" onPress={() => nav.goBack()} /> : null}
          <View style={[s.titleRow, showBack && { marginTop: spacing.md }]}>
            <Text style={s.large} accessibilityRole="header">{title}</Text>
            {accessory}
          </View>
        </View>}
        <Body style={{ flex: 1 }} {...(scroll ? { contentContainerStyle: [s.body, tab && s.tabBody], keyboardShouldPersistTaps: 'handled' as const, showsVerticalScrollIndicator: false } : {})}>
          {scroll ? children : <View style={[s.body, tab && s.tabBody]}>{children}</View>}
        </Body>
      </SafeAreaView>
    </View>
  );
}

export function EmptyState({ icon, title, message, children }: { icon: React.ComponentProps<typeof Icon>['name']; title: string; message?: string; children?: React.ReactNode }) {
  const { colors } = useTheme();
  const s = useS();
  return (
    <Reveal style={s.empty}>
      <View style={s.emptyIcon}><Icon name={icon} size={34} color={colors.text} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      {message ? <Text style={s.emptyMsg}>{message}</Text> : null}
      {children ? <View style={{ marginTop: spacing.lg, alignSelf: 'stretch' }}>{children}</View> : null}
    </Reveal>
  );
}

const useS = makeStyles(({ colors, glass }) => ({
  inlineHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: spacing.sm, paddingBottom: 14 },
  back: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: glass.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  inlineTitle: { flex: 1, fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.6 },
  root: { flex: 1, backgroundColor: colors.bg },
  head: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, alignItems: 'flex-start' },
  titleRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  large: { flexShrink: 1, fontSize: 30, lineHeight: 38, fontWeight: '800', color: colors.text, letterSpacing: -0.8 },
  body: { padding: spacing.lg, paddingTop: spacing.sm, flexGrow: 1 },
  tabBody: { paddingBottom: 130 }, // clears the floating tab bar
  empty: { alignItems: 'center', paddingVertical: spacing.xl },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.tile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: spacing.md, fontSize: 20, fontWeight: '600', color: colors.text, textAlign: 'center' },
  emptyMsg: { marginTop: 6, fontSize: font.small, color: colors.muted, textAlign: 'center', lineHeight: 20 },
}));
