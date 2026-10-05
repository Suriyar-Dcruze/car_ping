import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, IconName } from './Icon';
import { colors } from '../theme';

type Props = { visible: boolean; onClose: () => void; onCamera: () => void; onLibrary: () => void; onRemove?: () => void };

/** Bottom sheet (works on iOS, Android and web) for choosing where a profile photo comes from. */
export function PhotoSourceSheet({ visible, onClose, onCamera, onLibrary, onRemove }: Props) {
  const Row = ({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) => (
    <Pressable style={({ pressed }) => [s.row, pressed && { backgroundColor: '#F3F4F6' }]} onPress={() => { onClose(); onPress(); }} accessibilityRole="button">
      <Icon name={icon} size={24} color={danger ? colors.error : colors.text} />
      <Text style={[s.label, danger && { color: colors.error }]}>{label}</Text>
    </Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <SafeAreaView edges={['bottom']} style={s.sheet}>
        <View style={s.grab} />
        <Text style={s.title}>Profile photo</Text>
        <Row icon="camera-outline" label="Take Photo" onPress={onCamera} />
        <Row icon="images-outline" label="Choose from Library" onPress={onLibrary} />
        {onRemove ? <Row icon="trash-outline" label="Remove Photo" onPress={onRemove} danger /> : null}
        <Pressable style={s.cancel} onPress={onClose} accessibilityRole="button"><Text style={s.cancelT}>Cancel</Text></Pressable>
      </SafeAreaView>
    </Modal>
  );
}
const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D1D5DB', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8, paddingHorizontal: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, paddingHorizontal: 8, borderRadius: 12 },
  label: { fontSize: 17, color: colors.text },
  cancel: { alignItems: 'center', paddingVertical: 16, marginBottom: 8 },
  cancelT: { fontSize: 17, fontWeight: '600', color: colors.muted },
});
