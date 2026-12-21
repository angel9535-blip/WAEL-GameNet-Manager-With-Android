import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { MobileApp } from './MobileApp';

const isNativeCapacitor =
  typeof window !== 'undefined' &&
  Boolean((window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

if (
  !isNativeCapacitor &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./mobile-sw.js', { scope: '/' }).catch(() => {
      // Ignore SW registration failure in restricted preview frames
    });
  });
}

createRoot(document.getElementById('mobile-root')!).render(
  <StrictMode>
    <MobileApp />
  </StrictMode>
);
