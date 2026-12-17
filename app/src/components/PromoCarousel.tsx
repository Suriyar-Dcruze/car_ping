import React, { useEffect, useRef, useState } from 'react';
import { Animated, FlatList, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, View, useWindowDimensions } from 'react-native';
import { PromoBanner } from './PromoBanner';
import { Skeleton } from './LoadingState';
import { ErrorState } from './ErrorState';
import { makeStyles, useTheme } from '../theme';
import type { Banner } from '../api/home';
import type { ApiError } from '../api/client';

const GAP = 12;
const AUTO_MS = 4000;

type Props = { banners: Banner[] | null; loading: boolean; error: ApiError | null; onRetry: () => void; padding: number };

export function PromoCarousel({ banners, loading, error, onRetry, padding }: Props) {
  const { width: screen } = useWindowDimensions();
  const s = useS();
  const width = screen - padding * 2;
  const list = useRef<FlatList<Banner>>(null);
  const [index, setIndex] = useState(0);
  const touching = useRef(false);
  const count = banners?.length ?? 0;

  useEffect(() => {
    if (count < 2) return;
    const id = setInterval(() => {
      if (touching.current) return;
      setIndex((i) => {
        const n = (i + 1) % count;
        list.current?.scrollToOffset({ offset: n * (width + GAP), animated: true });
        return n;
      });
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [count, width]);

  if (loading) return <Skeleton height={92} radius={28} />;
  if (error) return <ErrorState error={error} onRetry={onRetry} compact />;
  if (!banners?.length) return null;

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    touching.current = false;
    setIndex(Math.round(e.nativeEvent.contentOffset.x / (width + GAP)));
  };

  return (
    <View>
      <FlatList
        ref={list}
        data={banners}
        horizontal
        keyExtractor={(b) => b.id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + GAP}
        decelerationRate="fast"
        ItemSeparatorComponent={() => <View style={{ width: GAP }} />}
        renderItem={({ item }) => <PromoBanner banner={item} width={width} />}
        onScrollBeginDrag={() => { touching.current = true; }}
        onMomentumScrollEnd={onEnd}
        getItemLayout={(_, i) => ({ length: width + GAP, offset: (width + GAP) * i, index: i })}
        style={{ overflow: 'visible' }}
        contentContainerStyle={{ paddingBottom: 12 }}
      />
      {count > 1 ? (
        <View style={s.dots} pointerEvents="none" accessibilityLabel={`Slide ${index + 1} of ${count}`}>
          {banners.map((b, i) => <Dot key={b.id} on={i === index} />)}
        </View>
      ) : null}
    </View>
  );
}
/** Pager dot that stretches into a pill when active. */
function Dot({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const s = useS();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(v, { toValue: on ? 1 : 0, damping: 15, stiffness: 180, useNativeDriver: false }).start(); }, [on, v]);
  return <Animated.View style={[s.dot, { width: v.interpolate({ inputRange: [0, 1], outputRange: [6, 18] }), backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [colors.dot, colors.primaryDeep] }) }]} />;
}

const useS = makeStyles(({ colors }) => ({
  // Pager tucks under the card's text, bottom-left.
  dots: { position: 'absolute', bottom: 24, left: 20, flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.dot },
}));
