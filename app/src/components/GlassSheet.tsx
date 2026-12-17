import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glass } from './Glass';
import { makeStyles } from '../theme';

/** Bottom sheet: the dim backdrop fades while a frosted panel springs up; closing plays the reverse before unmounting. */
export function GlassSheet({ visible, onClose, children, maxHeight }: { visible: boolean; onClose: () => void; children: React.ReactNode; maxHeight?: number | `${number}%` }) {
  const { height } = useWindowDimensions();
  const s = useS();
  const [mounted, setMounted] = useState(visible);
  const fade = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(height)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.spring(y, { toValue: 0, damping: 20, stiffness: 190, mass: 0.9, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(fade, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(y, { toValue: height, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      ]).start(() => setMounted(false));
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = useCallback(() => onClose(), [onClose]);
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={close} statusBarTranslucent>
      <Animated.View style={[s.backdrop, { opacity: fade }]}><Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" /></Animated.View>
      <View style={s.end} pointerEvents="box-none">
        <Animated.View style={[s.sheetWrap, { transform: [{ translateY: y }] }]}>
          <Glass tone="dark" radius={32} style={[s.sheet, maxHeight != null && { maxHeight }]}>
            <SafeAreaView edges={['bottom']}>
              <View style={s.grab} />
              {children}
            </SafeAreaView>
          </Glass>
        </Animated.View>
      </View>
    </Modal>
  );
}

const useS = makeStyles(({ colors }) => ({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  end: { flex: 1, justifyContent: 'flex-end' },
  sheetWrap: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 8 },
  sheet: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.dot, marginBottom: 12 },
}));
