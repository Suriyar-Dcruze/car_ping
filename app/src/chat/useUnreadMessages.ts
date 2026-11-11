import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { getUnreadMessages } from '../api/messages';
import { onEvent } from '../api/socket';

/** Unread message count for the header badge: refreshed on focus and whenever a message arrives or a thread is read. */
export function useUnreadMessages() {
  const [count, setCount] = useState(0);
  const refresh = useCallback(() => { getUnreadMessages().then(setCount).catch(() => {}); }, []);
  useFocusEffect(refresh);
  useEffect(() => {
    const offs = [onEvent('message:new', refresh), onEvent('message:unread', refresh)];
    return () => offs.forEach((off) => off());
  }, [refresh]);
  return count;
}
