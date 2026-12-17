import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from './Icon';
import { GlassSheet } from './GlassSheet';
import { PressableScale } from './motion';
import { makeStyles, useTheme } from '../theme';

type Props = { title?: string; visible: boolean; onClose: () => void; onCamera: () => void; onLibrary: () => void; onRemove?: () => void };

/** Frosted bottom sheet (works on iOS, Android and web) for choosing where a photo comes from (camera or library). */
export function PhotoSourceSheet({ title = 'Profile photo', visible, onClose, onCamera, onLibrary, onRemove }: Props) {
  const { colors } = useTheme();
  const s = useS();
  const Row = ({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) => (
    <PressableScale style={s.row} scaleTo={0.98} onPress={() => { onClose(); onPress(); }} accessibilityRole="button">
      <View style={[s.ic, danger && { backgroundColor: colors.errorBg }]}><Icon name={icon} size={22} color={danger ? colors.error : colors.link} /></View>
      <Text style={[s.label, danger && { color: colors.error }]}>{label}</Text>
    </PressableScale>
  );
  return (
    <GlassSheet visible={visible} onClose={onClose}>
      <Text style={s.title}>{title}</Text>
      <Row icon="camera-outline" label="Take Photo" onPress={onCamera} />
      <Row icon="images-outline" label="Choose from Library" onPress={onLibrary} />
      {onRemove ? <Row icon="trash-outline" label="Remove Photo" onPress={onRemove} danger /> : null}
      <PressableScale style={s.cancel} onPress={onClose} accessibilityRole="button"><Text style={s.cancelT}>Cancel</Text></PressableScale>
    </GlassSheet>
  );
}
const useS = makeStyles(({ colors }) => ({
  title: { fontSize: 20, fontWeight: '600', color: colors.text, marginBottom: 8, paddingHorizontal: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 16 },
  ic: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 17, color: colors.text, fontWeight: '500' },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 4, marginBottom: 6, borderRadius: 18, backgroundColor: colors.fill },
  cancelT: { fontSize: 17, fontWeight: '700', color: colors.link },
}));
