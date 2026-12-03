'use client';
import { useState } from 'react';

export default function Avatar({ url, name = '', size = 44 }) {
  const [broken, setBroken] = useState(false);
  const initials = String(name).trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
  const box = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (url && !broken) {
    return <img className="avatar" style={box} src={url} alt="" onError={() => setBroken(true)} />;
  }
  return <div className="avatar avatar-fallback" style={box} aria-hidden="true">{initials}</div>;
}
