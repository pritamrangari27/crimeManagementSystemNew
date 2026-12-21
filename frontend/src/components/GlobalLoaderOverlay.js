import React, { useEffect, useState } from 'react';

const GlobalLoaderOverlay = () => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const onLoadingChange = (e) => {
      setCount(e?.detail?.count || 0);
    };
    window.addEventListener('cm-loading-change', onLoadingChange);
    return () => window.removeEventListener('cm-loading-change', onLoadingChange);
  }, []);

  if (count <= 0) return null;

  return (
    <div className="cm-global-blur-loader" role="status" aria-live="polite" aria-label="Loading">
      <div className="cm-global-spinner" />
      <style>{`
        .cm-global-blur-loader {
          position: fixed;
          inset: 0;
          z-index: 99999;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(15, 23, 42, 0.22);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          cursor: wait;
        }
        .cm-global-spinner {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          border: 4px solid rgba(255, 255, 255, 0.35);
          border-top-color: #1D4ED8;
          animation: cmGlobalSpin 0.75s linear infinite;
          box-shadow: 0 6px 24px rgba(15, 23, 42, 0.25);
        }
        @keyframes cmGlobalSpin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default GlobalLoaderOverlay;
