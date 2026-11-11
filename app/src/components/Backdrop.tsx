import React from 'react';
import { Ambient } from './Ambient';

/** Screen canvas: the premium dark Ambient light (same as sign-in). Opaque, so stack transitions never show through. */
export function Backdrop(_: { map?: boolean }) {
  return <Ambient />;
}
