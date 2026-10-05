import React from 'react';
import { Ionicons } from '@expo/vector-icons';

// Single icon family (Ionicons, outline style) for visual consistency.
export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export const Icon = ({ name, size = 24, color = '#111827' }: { name: IconName; size?: number; color?: string }) => (
  <Ionicons name={name} size={size} color={color} />
);
