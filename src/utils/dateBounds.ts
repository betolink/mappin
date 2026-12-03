import { ITimeseries } from "../types";

export type TimeseriesDateBounds = {
  min: Date;
  max: Date;
};

export function getTimeseriesDateBounds(
  timeseriesArr: Array<ITimeseries>,
): TimeseriesDateBounds | null {
  let min: Date | null = null;
  let max: Date | null = null;
  for (const timeseries of timeseriesArr) {
    for (const date of timeseries.data.midDateArray) {
      const time = date.getTime();
      if (min === null || time < min.getTime()) min = date;
      if (max === null || time > max.getTime()) max = date;
    }
  }
  return min && max ? { min, max } : null;
}

export function formatMonthYear(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatDateBounds(bounds: TimeseriesDateBounds): string {
  return `Data from ${formatMonthYear(bounds.min)} to ${formatMonthYear(bounds.max)}`;
}
