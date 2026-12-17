import React from 'react';
import { Ambient } from './Ambient';

/** Screen canvas: the Ambient light, in the current theme. Opaque, so stack transitions never show through. */
export function Backdrop(_: { map?: boolean }) {
  return <Ambient />;
}
