import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { getStickerSvg, StickerLook } from '../api/shop';
import { useTheme } from '../theme';

/**
 * A QR sticker as it will be printed: the server draws the SVG (server/src/services/sticker.js) and the app shows
 * it, so the preview always matches the print. `code` null shows a sample code (blank stickers get their own).
 * While a new look loads, the previous one stays on screen (no flicker when tapping through colours).
 */
export function Sticker({ width, style, background, accent, code, label }: StickerLook & { width: number }) {
  const { colors } = useTheme();
  const [xml, setXml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const height = Math.round(width * 1.4);

  useEffect(() => {
    let alive = true;
    getStickerSvg({ style, background, accent, code, label })
      .then((svg) => { if (alive) { setXml(svg.replace(/\swidth="50mm"\sheight="70mm"/, '')); setFailed(false); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [style, background, accent, code, label]);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Sticker preview${label ? `: ${label}` : ''}`}
      style={{ width, height, borderRadius: width * 0.1, overflow: 'hidden', backgroundColor: xml ? 'transparent' : colors.tile, alignItems: 'center', justifyContent: 'center' }}>
      {xml ? <SvgXml xml={xml} width={width} height={height} /> : failed ? null : <ActivityIndicator color={colors.muted} />}
    </View>
  );
}
