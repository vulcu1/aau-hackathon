import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
// Fonts are bundled with the app (OFL-1.1), so no visitor data goes to a font CDN.
import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
