import { REGION_CATALOG } from './region-catalog.mjs';

export const REGIONS = REGION_CATALOG.regions;
export const PROVINCES = REGION_CATALOG.provinces;
export const REGION_SOURCE = { name: REGION_CATALOG.source, url: REGION_CATALOG.sourceUrl, downloadedAt: REGION_CATALOG.downloadedAt };
const byCode = new Map([...REGION_CATALOG.knownRegions, ...REGIONS].map(region => [region.code, region]));

export function findRegion(code) { return byCode.get(code); }
