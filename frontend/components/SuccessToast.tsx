"use client";

import { useEffect, useState } from "react";

interface SuccessToastProps {
  message: string;
  txHash?: string;
  onClose: () => void;
  duration?: number;
}

export function SuccessToast({ message, txHash, onClose, duration = 5000 }: SuccessToastProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 300); // Wait for fade out animation
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  if (!isVisible) return null;

  return (
    <div className="fixed top-24 right-4 z-50 animate-slide-in">
      <div className="bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-xl shadow-2xl p-5 min-w-[320px] max-w-md border-2 border-green-300">
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0">
            <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
              <span className="text-2xl">🎉</span>
            </div>
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-lg mb-1">Success!</h3>
            <p className="text-sm text-white/95 mb-2">{message}</p>
            {txHash && (
              <a
                href={`https://amoy.polygonscan.com/tx/${txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-white/90 underline hover:text-white inline-flex items-center gap-1"
              >
                View on Polygonscan →
              </a>
            )}
          </div>
          <button
            onClick={() => {
              setIsVisible(false);
              setTimeout(onClose, 300);
            }}
            className="text-white/80 hover:text-white text-xl leading-none"
          >
            ×
          </button>
        </div>
      </div>
    </div>
  );
}

