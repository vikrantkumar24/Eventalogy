"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { deleteVenuePhoto, fetchVenuePhotoBlob, uploadVenuePhoto } from "./api";
import type { DesignPlan, VenuePhotoRef } from "./types";

const MAX_PHOTOS = 8;
const MAX_BYTES = 5 * 1024 * 1024;

interface VenuePhotosModalProps {
  open: boolean;
  plan: DesignPlan | null;
  getToken: () => Promise<string>;
  onClose: () => void;
  onPhotosChanged: (venuePhotos: VenuePhotoRef[]) => void;
}

function isAllowedFile(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

export default function VenuePhotosModal({
  open,
  plan,
  getToken,
  onClose,
  onPhotosChanged,
}: VenuePhotosModalProps) {
  const [photos, setPhotos] = useState<VenuePhotoRef[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const urlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    urlsRef.current = urls;
  }, [urls]);

  useEffect(() => {
    if (!open) {
      for (const url of Object.values(urlsRef.current)) URL.revokeObjectURL(url);
      urlsRef.current = {};
      setUrls({});
      return;
    }
    const initial = plan?.room?.venuePhotos || [];
    setPhotos(initial);
    setError(null);

    const designId = plan?.designId || "";
    if (!designId) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        for (const photo of initial) {
          if (cancelled || urlsRef.current[photo.id]) continue;
          try {
            const blob = await fetchVenuePhotoBlob(token, designId, photo.id);
            if (cancelled) continue;
            const url = URL.createObjectURL(blob);
            if (cancelled) {
              URL.revokeObjectURL(url);
              continue;
            }
            setUrls((prev) => ({ ...prev, [photo.id]: url }));
          } catch {
            // Thumbnail failed to load; keep the list entry and show the name.
          }
        }
      } catch {
        // Token failure is handled by upload attempts / parent screen.
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan?.designId]);

  useEffect(() => {
    return () => {
      for (const url of Object.values(urlsRef.current)) URL.revokeObjectURL(url);
    };
  }, []);

  if (!open) return null;

  const designId = plan?.designId || "";
  const remaining = Math.max(0, MAX_PHOTOS - photos.length);

  const handleFiles = async (fileList: FileList | null) => {
    if (!designId || !fileList || uploading) return;
    const selected = Array.from(fileList);
    if (selected.length === 0) return;
    if (photos.length >= MAX_PHOTOS) {
      setError(`A plan can hold up to ${MAX_PHOTOS} venue photos. Remove one first.`);
      return;
    }
    const accepted: File[] = [];
    for (const file of selected) {
      if (accepted.length >= remaining) break;
      if (!isAllowedFile(file)) {
        setError("Only JPEG, PNG or WebP photos are allowed.");
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError("Each photo must be 5 MB or smaller.");
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length === 0) return;

    setUploading(true);
    setError(null);
    let latest = photos;
    let failed = 0;
    try {
      const token = await getToken();
      for (const file of accepted) {
        try {
          const result = await uploadVenuePhoto(token, designId, file);
          latest = result.venuePhotos;
          setPhotos(latest);
          onPhotosChanged(latest);
          try {
            const blob = await fetchVenuePhotoBlob(token, designId, result.photo.id);
            const url = URL.createObjectURL(blob);
            setUrls((prev) => ({ ...prev, [result.photo.id]: url }));
          } catch {
            // Upload succeeded; preview can retry after reopening.
          }
        } catch {
          failed++;
        }
      }
      if (failed > 0) {
        setError(`${failed} photo${failed === 1 ? "" : "s"} could not be uploaded. Try smaller JPEG/PNG/WebP files.`);
      }
    } catch {
      setError("Could not upload photos. Sign in again and retry.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleRemove = async (photo: VenuePhotoRef) => {
    if (!designId || removingId || uploading) return;
    setRemovingId(photo.id);
    setError(null);
    try {
      const token = await getToken();
      const next = await deleteVenuePhoto(token, designId, photo.id);
      setPhotos(next);
      onPhotosChanged(next);
      const url = urlsRef.current[photo.id];
      if (url) URL.revokeObjectURL(url);
      setUrls((prev) => {
        const copy = { ...prev };
        delete copy[photo.id];
        return copy;
      });
    } catch {
      setError("Could not remove this photo. Try again.");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="venue-photos-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative my-6 w-full max-w-2xl rounded-3xl border border-[#3b3123] bg-[#15110d] p-5 text-[#f4eee2] shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-[#a19078] transition hover:bg-[#241d15] hover:text-white"
          aria-label="Close venue photos"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="pr-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#d6b25e]">Venue reference</p>
          <h2 id="venue-photos-title" className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8]">
            Venue photos
          </h2>
          <p className="mt-1.5 text-sm text-[#a99c88]">
            {photos.length} / {MAX_PHOTOS} added · optional photos of your venue, room or hall.
            These are planning references only — not measurements.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(event) => void handleFiles(event.target.files)}
          />
          <button
            type="button"
            disabled={uploading || remaining <= 0 || !designId}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#5a4626] bg-[#261d10] px-4 py-2 text-xs font-bold text-[#f0d28c] transition hover:border-[#d6b25e] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {uploading ? "Uploading…" : remaining > 0 ? "Add photos" : "Photo limit reached"}
          </button>
          <span className="text-[11px] text-[#807463]">JPEG, PNG or WebP · up to 5 MB each · max 8</span>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs text-[#ffb4bc]">
            {error}
          </div>
        )}

        {photos.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#3a3024] bg-[#110e0b] px-4 py-8 text-center text-sm text-[#9a8c77]">
            No venue photos attached yet. You can add photos when creating a plan or any time later.
          </div>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {photos.map((photo) => (
              <div key={photo.id} className="overflow-hidden rounded-2xl border border-[#342b20] bg-[#1a1510]">
                <div className="flex h-36 items-center justify-center bg-[#0f0c09]">
                  {urls[photo.id] ? (
                    <img src={urls[photo.id]} alt={photo.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="px-3 text-center text-[11px] text-[#807463]">Loading preview…</span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#e6d6b8]" title={photo.name}>
                      {photo.name}
                    </p>
                    <p className="text-[10px] text-[#807463]">
                      {photo.width} × {photo.height} · {Math.max(1, Math.round(photo.sizeBytes / 1024))} KB
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={removingId === photo.id || uploading}
                    onClick={() => void handleRemove(photo)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#4a3028] text-[#d79a8d] transition hover:border-[#b75f4e] hover:text-[#ffb4a6] disabled:opacity-40"
                    aria-label={`Remove ${photo.name}`}
                    title="Remove photo"
                  >
                    {removingId === photo.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="mt-4 text-[11px] leading-relaxed text-[#807463]">
          Photos stay private to your account and admins. Entered room dimensions remain the source of
          truth; photos never update the plan geometry or validation.
        </p>
      </div>
    </div>
  );
}
