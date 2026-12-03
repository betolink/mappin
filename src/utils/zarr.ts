import * as zarr from "zarrita";

type ZarrStore = InstanceType<typeof zarr.FetchStore>;

type V3DataType = {
  name?: string;
  configuration?: { length_bytes?: number };
};

function normalizeDataType(dataType: unknown): unknown {
  if (!dataType || typeof dataType !== "object") return dataType;
  const dt = dataType as V3DataType;
  if (dt.name === "fixed_length_utf32") {
    return `v2:U${(dt.configuration?.length_bytes ?? 0) / 4}`;
  }
  if (dt.name === "fixed_length_utf8") {
    return `v2:S${dt.configuration?.length_bytes ?? 0}`;
  }
  if (
    dt.name === "variable_length_utf8" ||
    dt.name === "variable_length_bytes"
  ) {
    return "string";
  }
  return dataType;
}

export function createZarrStore(url: string): ZarrStore {
  const storeUrl = url.replace(/^http:\/\//, "https://");
  return new zarr.FetchStore(storeUrl, {
    fetch: async (request: Request) => {
      const response = await fetch(request);
      if (!response.ok || !request.url.endsWith("zarr.json")) {
        return response;
      }
      const metadata = await response.clone().json();
      const dataType = normalizeDataType(metadata?.data_type);
      if (dataType === metadata?.data_type) return response;
      metadata.data_type = dataType;
      return new Response(JSON.stringify(metadata), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });
}

export function openZarrArray(store: ZarrStore, path: string) {
  return zarr.open(zarr.root(store).resolve(path), { kind: "array" });
}

export function toNumberArray(data: ArrayLike<number | bigint>): Float64Array {
  const out = new Float64Array(data.length);
  for (let i = 0; i < data.length; i += 1) {
    out[i] = Number(data[i]);
  }
  return out;
}

export function toDaysSinceEpoch(
  data: ArrayLike<number | bigint>,
  units?: string,
): Float64Array {
  const values = toNumberArray(data);
  const normalizedUnits = (units ?? "").toLowerCase();
  let divisor = 1;
  if (normalizedUnits.includes("nanosecond")) {
    divisor = 86_400_000_000_000;
  } else if (normalizedUnits.includes("millisecond")) {
    divisor = 86_400_000;
  } else if (normalizedUnits.includes("second")) {
    divisor = 86_400;
  }
  if (divisor !== 1) {
    for (let i = 0; i < values.length; i += 1) {
      values[i] /= divisor;
    }
  }
  return values;
}

export function getStringAt(data: unknown, index: number): string {
  const strings = data as { get?: (index: number) => string } & ArrayLike<string>;
  if (typeof strings.get === "function") return strings.get(index);
  return strings[index] ?? "";
}
