import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_CATALOG_URL =
  "https://its-live-data.s3.amazonaws.com/datacubes/timeseries/cubes/catalog.json";

function toFetchUrl(url) {
  if (!url.startsWith("s3://")) return url;
  const [bucket, ...key] = url.slice("s3://".length).split("/");
  return `https://${bucket}.s3.amazonaws.com/${key.join("/")}`;
}

const sourceUrl = toFetchUrl(process.env.CATALOG_URL || DEFAULT_CATALOG_URL);
const response = await fetch(sourceUrl);

if (!response.ok) {
  throw new Error(
    `Failed to fetch catalog from ${sourceUrl}: ${response.status} ${response.statusText}`,
  );
}

const catalog = await response.json();

if (!Array.isArray(catalog.features)) {
  throw new Error(`Catalog at ${sourceUrl} does not contain a features array`);
}

const features = catalog.features
  .filter(
    (feature) =>
      feature?.properties?.zarr_url &&
      feature.properties.geometry_epsg &&
      feature.geometry,
  )
  .map((feature) => ({
    type: feature.type,
    properties: {
      geometry_epsg: feature.properties.geometry_epsg,
      zarr_url: feature.properties.zarr_url.replace(/^http:\/\//, "https://"),
      epsg: feature.properties.epsg,
    },
    geometry: feature.geometry,
  }));

const outputPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../src/geoJson/stripped_catalog.json",
);

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify({ type: catalog.type, features }));

console.log(`Fetched ${catalog.features.length} features from ${sourceUrl}`);
console.log(`Wrote ${features.length} features to ${outputPath}`);
