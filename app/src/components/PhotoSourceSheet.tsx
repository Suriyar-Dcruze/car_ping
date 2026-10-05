import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from './Icon';
import { GlassSheet } from './GlassSheet';
import { PressableScale } from './motion';
import { colors } from '../theme';

type Props = { visible: boolean; onClose: () => void; onCamera: () => void; onLibrary: () => void; onRemove?: () => void };

/** Frosted bottom sheet (works on iOS, Android and web) for choosing where a profile photo comes from. */
export function PhotoSourceSheet({ visible, onClose, onCamera, onLibrary, onRemove }: Props) {
  const Row = ({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) => (
    <PressableScale style={s.row} scaleTo={0.98} onPress={() => { onClose(); onPress(); }} accessibilityRole="button">
      <View style={[s.ic, danger && { backgroundColor: 'rgba(254,226,226,0.8)' }]}><Icon name={icon} size={22} color={danger ? colors.error : colors.link} /></View>
      <Text style={[s.label, danger && { color: colors.error }]}>{label}</Text>
    </PressableScale>
  );
  return (
    <GlassSheet visible={visible} onClose={onClose}>
      <Text style={s.title}>Profile photo</Text>
      <Row icon="camera-outline" label="Take Photo" onPress={onCamera} />
      <Row icon="images-outline" label="Choose from Library" onPress={onLibrary} />
      {onRemove ? <Row icon="trash-outline" label="Remove Photo" onPress={onRemove} danger /> : null}
      <PressableScale style={s.cancel} onPress={onClose} accessibilityRole="button"><Text style={s.cancelT}>Cancel</Text></PressableScale>
    </GlassSheet>
  );
}
const s = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 8, paddingHorizontal: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 16 },
  ic: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(224,242,254,0.9)', alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 17, color: colors.text, fontWeight: '500' },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 4, marginBottom: 6, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.7)' },
  cancelT: { fontSize: 17, fontWeight: '700', color: colors.link },
});
