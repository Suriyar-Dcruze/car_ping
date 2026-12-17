import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { IconButton } from './IconButton';
import { getNotificationCounts } from '../api/home';
import { onNotification } from '../api/socket';

/** The bell on Home, with the number of unread alerts + notifications (refreshed on focus and when one arrives). */
export function NotificationButton({ onPress }: { onPress: () => void }) {
  const [unread, setUnread] = useState(0);
  const load = useCallback(() => { getNotificationCounts().then((c) => setUnread(c.total)).catch(() => {}); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => onNotification(() => setUnread((n) => n + 1)), []);
  return (
    <IconButton icon="notifications-outline" label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      onPress={onPress} badge={unread || undefined} />
  );
}
