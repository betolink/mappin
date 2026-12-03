import * as zarr from "zarrita";
import { findClosestIndex } from "./findClosestIndex";
import { geoJsonLookup } from "./geoJsonLookup";
import {
  createZarrStore,
  getStringAt,
  openZarrArray,
  toDaysSinceEpoch,
  toNumberArray,
} from "../utils/zarr";
import { IMarker, ITimeseries } from "../types";

export async function getTimeseries(marker: IMarker): Promise<ITimeseries> {

  const datacubeUrls = geoJsonLookup(marker)

  const timeseriesForMarker: Array<ITimeseries> = await Promise.all(datacubeUrls.map(async (dc) => {
    const { zarrUrl, cartesianCoordinate } = dc
    const cachedMidDateArrJson = window.sessionStorage.getItem(`midDateArr:${zarrUrl}`)


    const store = createZarrStore(zarrUrl);

    const xArrayZarr = await openZarrArray(store, "x")
    const yArrayZarr = await openZarrArray(store, "y")

    const xArray = toNumberArray(
      (await zarr.get(xArrayZarr)).data as ArrayLike<number | bigint>,
    )
    const yArray = toNumberArray(
      (await zarr.get(yArrayZarr)).data as ArrayLike<number | bigint>,
    )

    const [xIndex, yIndex] = findClosestIndex(xArray, yArray, cartesianCoordinate)

    const midDateZarr = await openZarrArray(store, "date_center")
    const timeseriesArrZarr = await openZarrArray(store, "v")
    const dateDeltaZarr = await openZarrArray(store, "date_dt")
    const satellteZarr = await openZarrArray(store, "satellite_img1")

    const timeseriesArr = (
      await zarr.get(timeseriesArrZarr, [null, yIndex, xIndex])
    ).data as ArrayLike<number>

    let midDateArr: ArrayLike<number>

    if (cachedMidDateArrJson) {
      midDateArr = JSON.parse(cachedMidDateArrJson)
    }
    else {
      midDateArr = toDaysSinceEpoch(
        (await zarr.get(midDateZarr)).data as ArrayLike<number | bigint>,
        midDateZarr.attrs.units as string | undefined,
      )
      try {
        window.sessionStorage.setItem(`midDateArr:${zarrUrl}`, JSON.stringify(midDateArr, null, 0))
      }
      catch (e) {
        console.error(e)
        window.sessionStorage.clear()
      }
    }

    const dateDeltaArr = toNumberArray(
      (await zarr.get(dateDeltaZarr)).data as ArrayLike<number | bigint>,
    )
    const satelliteArr = (await zarr.get(satellteZarr)).data

    const velocityArray: Array<number> = []
    const midDateArray: Array<Date> = []
    const daysDeltaArray: Array<number> = []
    const satelliteArray: Array<string> = []
    const originalIndexArray: Array<number> = []
    // console.log(timeseriesArr.length);
    // console.log('bytelength ', timeseriesArr.byteLength);

    for (let i = 0; i < timeseriesArr.length; i++) {
      if (timeseriesArr[i] === -32767) {
        // console.log("SKIPPING");

        continue
      }
      velocityArray.push(timeseriesArr[i])
      /**
       * NOTE: Mid date array is in days since 1970-01-01 (EPOCH) which the Date constructor cannot handle
       * new Date(daysSinceEpochFloat * 86400000) -> converts to milliseconds since EPOCH which the Date constructor can handle
       **/
      midDateArray.push(new Date(midDateArr[i] * 86400000))
      daysDeltaArray.push(Math.round(dateDeltaArr[i]))
      originalIndexArray.push(i) // Preserve the original zarr index

      const satelliteShorthand = getStringAt(satelliteArr, i)
      const satelliteString = satelliteStrDict[satelliteShorthand as keyof typeof satelliteStrDict] ?? `Unknown (${satelliteShorthand})`;
      satelliteArray.push(satelliteString);
    }

    return {
      marker,
      zarrUrl,
      xIndex,
      yIndex,
      data: {
        midDateArray,
        velocityArray,
        daysDeltaArray,
        satelliteArray,
        originalIndexArray,
      },
    }
  }))

  if (timeseriesForMarker.length > 1) {
    // find timeseries with most pts
    return timeseriesForMarker.reduce((cur, acc) => cur.data.midDateArray.length > acc.data.midDateArray.length ? cur : acc, timeseriesForMarker[0])
  }
  return timeseriesForMarker[0]
}

const satelliteStrDict = {
  "1A": "Sentinel 1",
  "1B": "Sentinel 1",
  "1C": "Sentinel 1",
  "2A": "Sentinel 2",
  "2B": "Sentinel 2",
  "2C": "Sentinel 2",
  "4": "Landsat 4",
  "5": "Landsat 5",
  "7": "Landsat 7",
  "8": "Landsat 8",
  "9": "Landsat 9",
}