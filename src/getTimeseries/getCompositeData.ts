import * as zarr from "zarrita";
import { ICompositeData, IMarker } from "../types";
import { getCompositeUrl } from "./getCompositeUrl";
import { findClosestIndex } from "./findClosestIndex";
import { appProj4 } from "./proj4Projections";
import {
  createZarrStore,
  openZarrArray,
  toDaysSinceEpoch,
  toNumberArray,
} from "../utils/zarr";

const V_FILL_VALUE = -32767
const V_AMP_PHASE_FILL_VALUE = 32767

/**
 * Fetches composite data (v, v_amp, v_phase) from the annual composite zarr store.
 * The nearest x/y grid point is resolved against the composite's own grid so
 * legacy composites can serve cubes generated on a different grid.
 */
export async function getCompositeData(
  zarrUrl: string,
  marker: IMarker
): Promise<ICompositeData | null> {
  const compositeUrl = getCompositeUrl(zarrUrl, marker)
  if (!compositeUrl) return null

  const epsgMatch = zarrUrl.match(/_EPSG(\d+)_/)
  if (!epsgMatch) return null
  const epsg = epsgMatch[1]

  let projected: [number, number]
  try {
    projected = appProj4("EPSG:4326", `EPSG:${epsg}`).forward([
      marker.latLon.lon,
      marker.latLon.lat,
    ]) as [number, number]
  } catch (e) {
    console.error(e)
    return null
  }

  try {
    const store = createZarrStore(compositeUrl)

    // Open coordinate arrays so we can find the closest grid point for this marker
    const xZarr = await openZarrArray(store, "x")
    const yZarr = await openZarrArray(store, "y")
    const xArr = toNumberArray(
      (await zarr.get(xZarr)).data as ArrayLike<number | bigint>,
    )
    const yArr = toNumberArray(
      (await zarr.get(yZarr)).data as ArrayLike<number | bigint>,
    )
    const [xIndex, yIndex] = findClosestIndex(xArr, yArr, projected)

    // Open data arrays
    const vZarr = await openZarrArray(store, "v")
    const vAmpZarr = await openZarrArray(store, "v_amp")
    const vPhaseZarr = await openZarrArray(store, "v_phase")
    const timeZarr = await openZarrArray(store, "time")

    // Fetch data at the grid point
    // v is [time, y, x], so we get all time values at this point
    const vRaw = (await zarr.get(vZarr, [null, yIndex, xIndex]))
      .data as Float32Array

    // v_amp and v_phase are [y, x]
    const vAmpRaw = (await zarr.get(vAmpZarr, [yIndex, xIndex])) as number
    const vPhaseRaw = (await zarr.get(vPhaseZarr, [yIndex, xIndex])) as number

    const timeRaw = toDaysSinceEpoch(
      (await zarr.get(timeZarr)).data as ArrayLike<number | bigint>,
      timeZarr.attrs.units as string | undefined,
    )

    // Filter out no-data values and convert to arrays
    const v: number[] = []
    const time: Date[] = []

    for (let i = 0; i < vRaw.length; i++) {
      if (vRaw[i] !== V_FILL_VALUE) {
        v.push(vRaw[i])
        // Convert days since epoch to Date
        time.push(new Date(timeRaw[i] * 86400000))
      }
    }

    // Check if v_amp and v_phase are valid
    const vAmp = vAmpRaw === V_AMP_PHASE_FILL_VALUE ? NaN : vAmpRaw
    const vPhase = vPhaseRaw === V_AMP_PHASE_FILL_VALUE ? NaN : vPhaseRaw

    return { v, vAmp, vPhase, time }
  } catch (error) {
    console.error("Failed to fetch composite data:", error)
    return null
  }
}
