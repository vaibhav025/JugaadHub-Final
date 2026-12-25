"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, X, CheckCircle2, Loader2, RefreshCcw, ShieldCheck } from "lucide-react";
import { api, errorMessage } from "@/lib/api";

interface Props {
  rentalId: string;
  type: "before" | "after"; 
  onClose: () => void;
  onSuccess: () => void;
}

export default function LiveCameraProof({ rentalId, type, onClose, onSuccess }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Ref (not state) so the unmount cleanup always sees the live stream
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [now, setNow] = useState(() => new Date());

  // Attach the stream once the <video> is mounted (also after a retake)
  useEffect(() => {
    if (isStreaming && !capturedPhoto && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [isStreaming, capturedPhoto]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false,
      });
      // Closed before permission resolved: release the camera immediately
      if (!mountedRef.current) {
        mediaStream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = mediaStream;
      setIsStreaming(true);
    } catch {
      setCameraError("Camera access denied. Please allow permissions.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setIsStreaming(false);
  };

  useEffect(() => {
    mountedRef.current = true;
    // Async camera request: state only changes after getUserMedia resolves, not synchronously
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startCamera();
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => {
      mountedRef.current = false;
      clearInterval(tick);
      stopCamera();
    };
  }, []);

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Keep the photo well under the upload limit, whatever the camera's resolution
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const watermarkText = `JugaadHub ${type.toUpperCase()} Proof: ${timestamp}`;
    ctx.fillStyle = "rgba(27, 46, 31, 0.78)"; 
    ctx.fillRect(0, canvas.height - 50, canvas.width, 50);
    ctx.font = "bold 18px Arial";
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.fillText(watermarkText, canvas.width / 2, canvas.height - 20);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    setCapturedPhoto(dataUrl);
    stopCamera();
  };

  // The server checks who may add which photo, validates the image and stores it.
  // Releasing the deposit is a separate, owner-only step ("Confirm return" on the Wallet page).
  const uploadPhoto = async () => {
    if (!capturedPhoto) return;
    setIsUploading(true);
    setUploadError("");

    try {
      const blob = await (await fetch(capturedPhoto)).blob();
      const form = new FormData();
      form.append("type", type);
      form.append("file", blob, `${type}.jpg`);
      await api(`/api/rentals/${rentalId}/proof`, { form });

      setTimeout(() => {
        onSuccess();
        onClose();
      }, 600);
    } catch (error) {
      setUploadError(errorMessage(error, "Failed to save the photo. Please try again."));
    } finally {
      setIsUploading(false);
    }
  };

  const isBefore = type === "before";
  const timestamp = now.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false });

  return (
    <div role="dialog" aria-modal="true" aria-label={`${isBefore ? "Handover" : "Return"} condition proof`} className="dark fixed inset-0 z-[100] flex flex-col bg-background text-foreground animate-fade-in">
      {/* Header */}
      <div className="absolute inset-x-0 top-0 z-20 p-3 sm:p-4">
        <div className="surface-raised mx-auto flex max-w-3xl items-center justify-between rounded-2xl px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-primary">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-foreground">{isBefore ? "Handover Proof" : "Return Proof"}</h2>
              <p className="text-[11px] text-muted-foreground">Capture the item clearly inside the frame</p>
            </div>
          </div>
          <button onClick={onClose} disabled={isUploading} className="icon-btn" aria-label="Close camera">
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-3 pb-3 pt-20 sm:px-6 sm:pt-24">
        <div className="relative h-full w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-black shadow-lg">
          {cameraError ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/10 text-destructive-text">
                <CameraOff className="h-7 w-7" />
              </span>
              <p className="mb-5 max-w-xs text-sm text-muted-foreground">{cameraError}</p>
              <div className="flex gap-3">
                <button onClick={() => { setCameraError(""); startCamera(); }} className="btn-primary">Try again</button>
                <button onClick={onClose} className="btn-outline">Close</button>
              </div>
            </div>
          ) : capturedPhoto ? (
            <img src={capturedPhoto} alt="Captured proof" className="h-full w-full object-contain animate-scale-in" />
          ) : (
            <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
          )}

          {/* Scan overlay (live view only) */}
          {!cameraError && !capturedPhoto && (
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="absolute inset-0 bg-[linear-gradient(oklch(var(--primary)/0.18)_1px,transparent_1px),linear-gradient(90deg,oklch(var(--primary)/0.18)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_80%)]" />
              {/* Corner brackets */}
              <div className="absolute inset-6 sm:inset-10">
                <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-2 border-t-2 border-primary" />
                <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-2 border-t-2 border-primary" />
                <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-2 border-l-2 border-primary" />
                <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-2 border-r-2 border-primary" />
                {/* Sweeping scan line */}
                <span className="absolute inset-x-2 h-0.5 animate-scan rounded-full bg-primary shadow-[0_0_10px_oklch(var(--primary)/0.5)]" />
              </div>
              {/* Centre reticle */}
              <span className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2">
                <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-primary/70" />
                <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-primary/70" />
              </span>
            </div>
          )}

          {/* HUD chips */}
          {!cameraError && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
              {capturedPhoto ? (
                <span className="chip border-primary/40 bg-black/60 text-white">
                  <CheckCircle2 className="h-3 w-3" /> Captured · review before confirming
                </span>
              ) : (
                <span className="chip border-destructive/40 bg-black/60 text-white">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-destructive" /> LIVE · {isBefore ? "BEFORE" : "AFTER"}
                </span>
              )}
              <span className="chip border-border bg-black/60 font-mono text-white">{timestamp} IST</span>
            </div>
          )}
        </div>
        <canvas ref={canvasRef} className="hidden" />
      </div>

      {uploadError && (
        <p role="alert" className="mx-auto mb-2 w-[calc(100%-1.5rem)] max-w-3xl rounded-lg border border-destructive/40 bg-destructive/15 px-3 py-2 text-center text-sm text-destructive-text">
          {uploadError}
        </p>
      )}

      {/* Controls */}
      <div className="px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
        <div className="surface-raised mx-auto flex max-w-3xl items-center justify-center gap-10 rounded-2xl px-6 py-5">
          {capturedPhoto ? (
            <>
              <button
                onClick={() => { setCapturedPhoto(null); startCamera(); }}
                disabled={isUploading}
                className="flex flex-col items-center gap-1.5 text-muted-foreground transition hover:text-foreground disabled:opacity-50"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-border bg-muted transition hover:bg-secondary">
                  <RefreshCcw className="h-6 w-6" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-widest">Retake</span>
              </button>
              <button onClick={uploadPhoto} disabled={isUploading} className="flex flex-col items-center gap-1.5 text-primary disabled:opacity-80">
                <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-primary bg-primary/15 transition hover:bg-primary/25">
                  {isUploading ? <Loader2 className="h-8 w-8 animate-spin" /> : <CheckCircle2 className="h-10 w-10" />}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-widest">{isUploading ? "Syncing…" : "Confirm"}</span>
              </button>
            </>
          ) : (
            <button
              onClick={capturePhoto}
              disabled={!isStreaming}
              aria-label="Capture photo"
              className="group relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-foreground/30 transition-all active:scale-90 disabled:opacity-40"
            >
              <span aria-hidden className="absolute -inset-1 rounded-full border-2 border-primary opacity-0 transition-opacity group-hover:opacity-100" />
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-foreground text-background shadow-xl transition-transform group-hover:scale-95">
                <Camera className="h-8 w-8" />
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
