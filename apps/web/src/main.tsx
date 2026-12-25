import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './install';
import { AppProvider } from './state/AppContext';
import App from './App';
if ('serviceWorker' in navigator && import.meta.env.PROD)
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </StrictMode>,
);
