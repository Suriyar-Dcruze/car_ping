import React from 'react';
import { IconButton } from './IconButton';

export function NotificationButton({ onPress }: { onPress: () => void }) {
  return <IconButton icon="notifications-outline" label="Notifications" onPress={onPress} />;
}
