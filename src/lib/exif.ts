import exifr from 'exifr';

// Pull GPS + capture time out of a photo (§7). Runs in the browser on the
// selected File. Everything is best-effort — a photo with no EXIF just returns
// nulls and the UI falls back to device geolocation / now.
export interface PhotoMeta {
  lat: number | null;
  lng: number | null;
  takenAt: Date | null;
}

export async function extractPhotoMeta(file: File | Blob): Promise<PhotoMeta> {
  let lat: number | null = null;
  let lng: number | null = null;
  let takenAt: Date | null = null;

  try {
    const gps = await exifr.gps(file);
    if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude)) {
      lat = gps.latitude;
      lng = gps.longitude;
    }
  } catch {
    /* no GPS block — ignore */
  }

  try {
    const data = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate']);
    const dt: Date | undefined = data?.DateTimeOriginal || data?.CreateDate;
    if (dt instanceof Date && !isNaN(dt.getTime())) takenAt = dt;
  } catch {
    /* no datetime — ignore */
  }

  return { lat, lng, takenAt };
}
