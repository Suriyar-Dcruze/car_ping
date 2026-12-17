import React from 'react';
import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { fonts } from '../theme';
import { etagLink } from '../utils/etag';

/** White or near-black text, whichever reads better on `hex` (same rule as the printed sticker on the server). */
export function inkOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#0B1120' : '#FFFFFF';
}

/**
 * The colourful QR sticker, drawn to scale (300 x 420 design units, like the print file the server makes in
 * server/src/services/sticker.js). `code` null shows a sample QR (blank stickers get their own code when ordered).
 */
export function Sticker({ width, background, accent, code, label }: { width: number; background: string; accent: string; code: string | null; label: string }) {
  const u = width / 300; // one design unit
  const ink = inkOn(background);
  const qr = 184 * u;
  const brandAccent = accent === background ? ink : accent;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Sticker preview: ${label}`}
      style={{ width, height: 420 * u, borderRadius: 30 * u, backgroundColor: background, padding: 8 * u }}
    >
      <View style={{ flex: 1, borderRadius: 24 * u, borderWidth: Math.max(1, 3 * u), borderColor: accent, alignItems: 'center', opacity: 1 }}>
        <Text style={{ marginTop: 22 * u, fontFamily: fonts.bold, fontSize: 30 * u, lineHeight: 36 * u, color: ink }} allowFontScaling={false}>
          Car<Text style={{ color: brandAccent }}>ping</Text>
        </Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: 12.5 * u, letterSpacing: 2.2 * u, color: ink, opacity: 0.92, marginTop: 2 * u }} allowFontScaling={false}>
          SCAN TO CONTACT OWNER
        </Text>
        <View style={{ marginTop: 10 * u, padding: 20 * u, borderRadius: 22 * u, backgroundColor: '#FFFFFF' }}>
          <QRCode value={etagLink(code ?? 'CRP-SAMPLE00')} size={qr} color="#0B1120" backgroundColor="#FFFFFF" quietZone={0} />
          {!code && width >= 140 ? (
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 6 * u, alignItems: 'center' }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 10 * u, color: '#FFFFFF', backgroundColor: 'rgba(11,17,32,0.72)', paddingHorizontal: 8 * u, paddingVertical: 2 * u, borderRadius: 6 * u, overflow: 'hidden' }} allowFontScaling={false}>
                Sample · your own code is printed
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ marginTop: 16 * u, width: 176 * u, height: 40 * u, borderRadius: 10 * u, backgroundColor: '#FFFFFF', borderWidth: Math.max(1, 3 * u), borderColor: accent === '#FFFFFF' ? '#0B1120' : accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.monoBold, fontSize: (label.length > 12 ? 15 : 19) * u, letterSpacing: 1.5 * u, color: '#0B1120' }} allowFontScaling={false}>
            {label}
          </Text>
        </View>
        <Text style={{ marginTop: 'auto', marginBottom: 14 * u, fontFamily: fonts.semibold, fontSize: 11 * u, color: ink, opacity: 0.85 }} allowFontScaling={false}>
          Private · No phone numbers shared
        </Text>
      </View>
    </View>
  );
}
