'use client';

import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export default function BackButton() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = App.addListener('backButton', ({ canGoBack }) => (canGoBack ? history.back() : App.exitApp()));
    return () => void handle.then((h) => h.remove());
  }, []);
  return null;
}
