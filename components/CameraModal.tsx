import React, { useEffect, useRef, useState } from 'react';
import { Attachment } from '../types';

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (attachment: Attachment) => void;
}

const CameraModal: React.FC<CameraModalProps> = ({ isOpen, onClose, onCapture }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setError('');

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (active) setError('Camera access was denied or no camera was found.');
      });

    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1] || '';

    onCapture({
      id: `cam-${Date.now()}`,
      name: `camera-${new Date().toLocaleTimeString().replace(/[: ]/g, '-')}.jpg`,
      mimeType: 'image/jpeg',
      data: base64,
      previewUrl: dataUrl,
      size: Math.round((base64.length * 3) / 4),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <h3 className="font-space font-semibold text-white">Show Aura with Camera</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
            aria-label="Close camera"
          >
            ✕
          </button>
        </div>

        <div className="p-4">
          {error ? (
            <div className="h-64 flex items-center justify-center text-center text-sm text-rose-300 bg-rose-500/10 rounded-xl border border-rose-500/20 p-4">
              {error}
            </div>
          ) : (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-video">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 px-5 py-3.5 border-t border-white/10 bg-white/[0.02]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm text-slate-300 hover:bg-white/10 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={Boolean(error)}
            onClick={handleSnap}
            className="px-5 py-2 rounded-xl text-sm font-medium bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white transition-colors"
          >
            Capture Photo
          </button>
        </div>
      </div>
    </div>
  );
};

export default CameraModal;

