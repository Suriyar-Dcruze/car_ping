import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Icon } from './Icon';
import { Glass } from './Glass';
import { Backdrop } from './Backdrop';
import { PressableScale, Reveal } from './motion';
import { colors, font, spacing } from '../theme';

/**
 * Common frame for secondary screens: sky backdrop, glass back button + title, scrollable body.
 * Tab screens (`tab`) get an iOS large title and room under the floating tab bar.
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
        {tab ? (
          <View style={s.largeHead}><Text style={s.large} accessibilityRole="header">{title}</Text></View>
        ) : (
          <View style={s.header}>
            {showBack ? (
              <PressableScale onPress={() => nav.goBack()} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}>
                <Glass radius={22} style={s.back}><Icon name="chevron-back" size={24} color={colors.text} /></Glass>
              </PressableScale>
            ) : <View style={s.back} />}
            <Text style={s.title} accessibilityRole="header">{title}</Text>
            <View style={s.back} />
          </View>
        )}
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
      <Glass radius={40} style={s.emptyIcon}><Icon name={icon} size={36} color={colors.link} /></Glass>
      <Text style={s.emptyTitle}>{title}</Text>
      {message ? <Text style={s.emptyMsg}>{message}</Text> : null}
      {children ? <View style={{ marginTop: spacing.lg, alignSelf: 'stretch' }}>{children}</View> : null}
    </Reveal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, height: 60 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },
  largeHead: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md },
  large: { fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: 0.3 },
  body: { padding: spacing.lg, paddingTop: spacing.sm, flexGrow: 1 },
  tabBody: { paddingBottom: 130 }, // clears the floating tab bar
  empty: { alignItems: 'center', paddingVertical: spacing.xl },
  emptyIcon: { width: 80, height: 80, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: spacing.md, fontSize: 20, fontWeight: '700', color: colors.text, textAlign: 'center' },
  emptyMsg: { marginTop: 6, fontSize: font.small, color: colors.muted, textAlign: 'center', lineHeight: 20 },
});
