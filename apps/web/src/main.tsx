import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './install';
import { native, startNative } from './native';
import { AppProvider } from './state/AppContext';
import App from './App';
if (!native && 'serviceWorker' in navigator && import.meta.env.PROD)
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
const start = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProvider>
        <App />
      </AppProvider>
    </StrictMode>,
  );
if (native) void startNative().then(start);
else start();
