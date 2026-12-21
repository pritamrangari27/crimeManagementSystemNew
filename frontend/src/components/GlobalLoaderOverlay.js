import React, { useEffect, useState, useRef } from 'react';

const SLOW_REQUEST_DELAY_MS = 2500;

const GlobalLoaderOverlay = () => {
  const [count, setCount] = useState(0);
  const [showBlur, setShowBlur] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    const onLoadingChange = (e) => {
      const nextCount = e?.detail?.count || 0;
      setCount(nextCount);

      if (nextCount > 0) {
        if (!timerRef.current) {
          timerRef.current = setTimeout(() => {
            setShowBlur(true);
            timerRef.current = null;
          }, SLOW_REQUEST_DELAY_MS);
        }
      } else {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        setShowBlur(false);
      }
    };

    window.addEventListener('cm-loading-change', onLoadingChange);
    return () => {
      window.removeEventListener('cm-loading-change', onLoadingChange);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (count <= 0) return null;

  return (
    <>
      {/* Subtle non-blocking top progress bar for fast/normal requests */}
      <div className="cm-top-progress" aria-hidden="true">
        <div className="cm-top-progress-bar" />
      </div>

      {/* Full-screen blurred loader only if request hangs / slow connection (>2.5s) */}
      {showBlur && (
        <div className="cm-global-blur-loader" role="status" aria-live="polite" aria-label="Loading">
          <div className="cm-global-loader-card">
            <div className="cm-global-spinner" />
            <div className="cm-global-loader-text">Connecting to server…</div>
            <div className="cm-global-loader-sub">Please wait, this is taking a bit longer than usual.</div>
          </div>
        </div>
      )}

      <style>{`
        .cm-top-progress {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          height: 3px;
          z-index: 100000;
          background: rgba(29, 78, 216, 0.14);
          overflow: hidden;
          pointer-events: none;
        }
        .cm-top-progress-bar {
          position: absolute;
          top: 0;
          left: 0;
          height: 100%;
          width: 40%;
          background: linear-gradient(90deg, #1D4ED8 0%, #60A5FA 100%);
          border-radius: 999px;
          animation: cmTopBarSlide 1.1s ease-in-out infinite;
        }
        @keyframes cmTopBarSlide {
          0%   { left: -40%; width: 35%; }
          50%  { left: 35%;  width: 45%; }
          100% { left: 100%; width: 30%; }
        }
        .cm-global-blur-loader {
          position: fixed;
          inset: 0;
          z-index: 99999;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(15, 23, 42, 0.28);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          cursor: wait;
        }
        .cm-global-loader-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
          padding: 22px 28px;
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.94);
          border: 1.5px solid #CBD5E1;
          box-shadow: 0 12px 36px rgba(15, 23, 42, 0.22);
          text-align: center;
        }
        .cm-global-spinner {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          border: 4px solid #DBEAFE;
          border-top-color: #1D4ED8;
          animation: cmGlobalSpin 0.75s linear infinite;
        }
        .cm-global-loader-text {
          font-size: 0.92rem;
          font-weight: 700;
          color: #0F172A;
        }
        .cm-global-loader-sub {
          font-size: 0.76rem;
          color: #64748B;
        }
        @keyframes cmGlobalSpin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </>
  );
};

export default GlobalLoaderOverlay;
