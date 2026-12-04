import { IMarker } from "../types";
import { appProj4 } from "./proj4Projections";

const LEGACY_COMPOSITE_VERSION = "v2-updated-september2025";
const LEGACY_COMPOSITE_TILE_SIZE = 100_000;

function regionFromLonLat(lon: number, lat: number): string {
  const latBand = Math.floor(Math.abs(lat) / 10) * 10;
  const lonBand = Math.floor(Math.abs(lon) / 10) * 10;
  const latPart = `${lat >= 0 ? "N" : "S"}${String(latBand).padStart(2, "0")}`;
  const lonPart = `${lon >= 0 ? "E" : "W"}${String(lonBand).padStart(3, "0")}`;
  return `${latPart}${lonPart}`;
}

function getLegacyCompositeUrl(zarrUrl: string, marker: IMarker): string {
  const epsgMatch = zarrUrl.match(/_EPSG(\d+)_/);
  if (!epsgMatch) return "";
  const epsg = epsgMatch[1];

  let projected: [number, number];
  try {
    projected = appProj4("EPSG:4326", `EPSG:${epsg}`).forward([
      marker.latLon.lon,
      marker.latLon.lat,
    ]) as [number, number];
  } catch (e) {
    console.error(e);
    return "";
  }

  const tileX =
    Math.floor(projected[0] / LEGACY_COMPOSITE_TILE_SIZE) *
      LEGACY_COMPOSITE_TILE_SIZE +
    LEGACY_COMPOSITE_TILE_SIZE / 2;
  const tileY =
    Math.floor(projected[1] / LEGACY_COMPOSITE_TILE_SIZE) *
      LEGACY_COMPOSITE_TILE_SIZE +
    LEGACY_COMPOSITE_TILE_SIZE / 2;

  let tileCenterLonLat: [number, number];
  try {
    tileCenterLonLat = appProj4(`EPSG:${epsg}`, "EPSG:4326").forward([
      tileX,
      tileY,
    ]) as [number, number];
  } catch (e) {
    console.error(e);
    return "";
  }

  const region = regionFromLonLat(tileCenterLonLat[0], tileCenterLonLat[1]);
  return (
    `https://its-live-data.s3.amazonaws.com/composites/annual/` +
    `${LEGACY_COMPOSITE_VERSION}/${region}/` +
    `ITS_LIVE_velocity_EPSG${epsg}_120m_X${tileX}_Y${tileY}.zarr`
  );
}

/**
 * Derives the annual composite zarr URL from a regular datacube zarr URL.
 *
 * Old cubes map directly to the matching composites:
 * - datacubes/ → composites/annual/
 * - v2-updated-october2024 → v2-updated-september2025
 * - ITS_LIVE_vel_ → ITS_LIVE_velocity_
 * - G0120 → 120m
 *
 * Timeseries cubes have no matching composites yet. Until they are generated,
 * fall back to the legacy composite tile covering the marker.
 */
export function getCompositeUrl(zarrUrl: string, marker?: IMarker): string {
  if (zarrUrl.includes("/datacubes/timeseries/")) {
    return marker ? getLegacyCompositeUrl(zarrUrl, marker) : "";
  }
  return zarrUrl
    .replace("datacubes/", "composites/annual/")
    .replace("v2-updated-october2024", LEGACY_COMPOSITE_VERSION)
    .replace("ITS_LIVE_vel_", "ITS_LIVE_velocity_")
    .replace("G0120", "120m");
}
