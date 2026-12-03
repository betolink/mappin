import * as zarr from "zarrita";
import { createZarrStore, openZarrArray } from "../utils/zarr";

function toHttpsUrl(url: string): string {
  if (!url.startsWith("s3://")) return url;
  const [bucket, ...key] = url.slice("s3://".length).split("/");
  return `https://${bucket}.s3.amazonaws.com/${key.join("/")}`;
}

/**
 * Fetches a single satellite image URL for a specific data point.
 *
 * @param zarrUrl - The zarr URL for the marker's timeseries data
 * @param originalIndex - The original zarr index (before filtering) for the data point
 * @returns Promise that resolves to the image URL string
 *
 */
export async function getImageUrl(
  zarrUrl: string,
  originalIndex: number
): Promise<string> {
  const store = createZarrStore(zarrUrl);
  const imageUrlZarr = await openZarrArray(store, "granule_url");
  const imageUrl = (await zarr.get(imageUrlZarr, [
    originalIndex,
  ])) as unknown as string;

  return toHttpsUrl(imageUrl).replace(/\.nc$/, ".png");
}
