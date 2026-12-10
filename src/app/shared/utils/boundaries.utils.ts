import {BBox, Feature, MultiPolygon, Polygon, Position} from 'geojson';
import {featureCollection, polygon} from '@turf/helpers';
import {default as bbox2geojson} from '@turf/bbox-polygon';
import union from '@turf/union';
import truncate from '@turf/truncate';
import area from '@turf/area';
import length from '@turf/length';
import {Bboxes, Bpolys} from './aoi';

const UNION_COORDINATE_PRECISION = 6;

// Neighbouring boundaries that were simplified independently do not share their border exactly.
// Their union then might contains thin gaps along the former border.
// Holes that are smaller than
// UNION_GAP_MIN_AREA_M2, or crack-shaped (low compactness and narrow), are removed.
const UNION_GAP_MIN_AREA_M2 = 500;

// Polsby-Popper compactness 4πA/P² (the isoperimetric quotient): 1 for a circle, close to 0 for long thin cracks.
// Source: D. D. Polsby, R. D. Popper (1991): "The Third Criterion: Compactness as a Procedural Safeguard
// Against Partisan Gerrymandering", Yale Law & Policy Review 9(2), 301–353.
// Based on: Joseph E. Schwartzberg,
// Reapportionment, Gerrymanders, and the Notion of Compactness, 50 MINN. L.
// REV. 443 (1966).
// Available at: https://doi.org/10.24926/265535.2601
// See also https://en.wikipedia.org/wiki/Polsby%E2%80%93Popper_test
const UNION_GAP_MAX_COMPACTNESS = 0.1;

// mean width 2A/P, approximately the width of a long thin crack
const UNION_GAP_MAX_WIDTH_M = 50;


/**
 * parses bpolys or bboxes pipe separated strings to objects
 * @param input
 */
export function parseBoundaryLists(
  input: string,
): { ids?: string[]; values: number[][] } {
  const ids: string[] = [];

  const values = input.split('|').map(entry => {
    const colon = entry.indexOf(':');

    if (colon != -1) {
      ids.push(entry.substring(0, colon));
      entry = entry.substring(colon + 1);
    }

    return entry.split(',').map(Number);
  });

  return {
    values: values,
    ids: ids.length ? ids : undefined,
  };
}

/**
 * Transforms a flat coordinate list like from bpolys into a GeoJson Polygon
 * @param coords
 */
export function flatCoordsToPolygon(coords: number[]) {
  const ring = Array.from(
    {length: coords.length / 2},
    (_, i) => [coords[i * 2], coords[i * 2 + 1]] as [number, number]
  );

  return polygon([ring]);
}


/**
 * Normalizes form values (bboxes / bpolys) to boundary GeoJSON Feature[] with own or artificial ids for labelling
 */
export function toPolygonFeatures(formValues: Partial<{
  bpolys?: string;
  bboxes?: string;
}>): Feature<Polygon | MultiPolygon, {
  id: any,
  display_name: string
}>[] {
  const {bpolys, bboxes} = formValues;

  if (bboxes) {
    const bboxesInstance = new Bboxes().parse(bboxes);
    const features: Feature<Polygon, { id: string, display_name: string }>[] = bboxesInstance.boundaries.map(
      (bbox, index) => {
        const id = (bbox.id) ? String(bbox.id) : `box ${index + 1}`;
        const coords: BBox = bbox.geometry.split(',').map(Number) as BBox;
        return bbox2geojson(coords, {properties: {id, display_name: id}, id}) as unknown as Feature<Polygon, {
          id: string,
          display_name: string
        }>;
      }
    );

    return features;
  }

  if (bpolys) {
    // bpolys can be a geojson OR an ohsomeApi bpoly format
    if (Bpolys.isBPolysString(bpolys)) {
      const bpolysInstance = new Bpolys().parse(bpolys);
      const features: Feature<Polygon, {
        id: string,
        display_name: string
      }>[] = bpolysInstance.boundaries.map((bpoly, index) => {
        const id = (bpoly.id) ? String(bpoly.id) : `area ${index + 1}`;
        const coords1d: number[] = bpoly.geometry.split(',').map(Number);

        // transform array of numbers into array of pairs of numbers (coordinates)
        const coords2d: number[][] = [];
        while (coords1d.length) {
          coords2d.push(coords1d.splice(0, 2));
        }
        return polygon([coords2d], {id, display_name: id}, {id});
      });

      return features;
    } else {
      // geojson
      return (JSON.parse(bpolys).features as Feature<Polygon | MultiPolygon>[])
        .map((f, index) => toLabeledFeature(f, getLabel(f, `area ${index + 1}`)));
    }
  }

  throw Error("Form Values do not contain boundaries (bpolys or bboxes)");
}


export function getAvailablePropertyOrId(
  feature: Feature,
  propertyNames: string[],
  defaultValue: string
): string {
  // return first available property
  for (const propertyName of propertyNames) {
    const value = feature.properties?.[propertyName];

    if (value !== undefined && value !== null && value !== '') {
      return String(value);
    }
  }

  // 1st fallback return id
  if (feature.id !== undefined && feature.id !== null) {
    return String(feature.id);
  }

  // 2nd fallback return user-defined fallback
  return defaultValue;
}

function toLabeledFeature(feature, label): Feature<Polygon | MultiPolygon, { id: any, display_name: string }> {
  const id = feature.id || feature.properties?.["id"];
  const propId = feature.properties?.["id"]
  feature.id = id ?? label;
  feature.properties = {};
  feature.properties['id'] = propId ?? id ?? label;
  feature.properties['display_name'] = label;
  return feature;
}

function getLabel(feature, defaultValue) {
  return getAvailablePropertyOrId(feature, ["display_name"], defaultValue);
}

export function unionFeatureDisplayNames(features: Feature<Polygon | MultiPolygon, {
  id: any,
  display_name: string
}>[]): string {
  if (features.length === 0) return '';
  return features
    .reduce(
      (previousValue, currentValue, currentIndex) => {
        if (currentIndex === 0) return previousValue;
        return [previousValue, getLabel(currentValue, `area ${currentIndex + 1}`)].join(' + ');
      },
      getLabel(features[0], 'area 1'),
    );
}

/**
 * Union features to a single feature with unioned label (display_name)
 * @param features use output of toPolygonFeatures()
 */
export function unionPolygonFeatures(
  features: Feature<Polygon | MultiPolygon>[]
): Feature<Polygon | MultiPolygon, { id: any, display_name: string }> {
  if(features.length === 0) throw new Error("No features were provided to be unioned");

  const labelledFeatures = features.map((feature, index) => {
    const label = getLabel(feature, `area ${index + 1}`);
    return toLabeledFeature(feature, label);
  });
  const unionedFeature = (features.length === 1) ? labelledFeatures[0] : unionWithConsistentPrecision(features);
  if (unionedFeature) {
    const displayName = unionFeatureDisplayNames(labelledFeatures);
    return toLabeledFeature(unionedFeature, displayName);
  } else {
    throw new Error("Couldn't union the given PolygonFeatures");
  }
}

function unionWithConsistentPrecision(
  features: Feature<Polygon | MultiPolygon>[]
): Feature<Polygon | MultiPolygon> | null {
  const normalizedFeatures = features.map(
    feature => truncate(feature, {precision: UNION_COORDINATE_PRECISION, mutate: false})
  );

  let unionedFeature: Feature<Polygon | MultiPolygon> | null;
  try {
    unionedFeature = union(featureCollection(normalizedFeatures));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Couldn't union the given PolygonFeatures: ${message}`, {cause: error});
  }

  return unionedFeature && truncate(removeUnionGaps(unionedFeature), {precision: UNION_COORDINATE_PRECISION, mutate: true});
}

/**
 * Removes holes that are gaps between the unioned boundaries rather than real holes
 * (see UNION_GAP_* constants).
 */
function removeUnionGaps(feature: Feature<Polygon | MultiPolygon>): Feature<Polygon | MultiPolygon> {
  const withoutGaps = (rings: Position[][]) => [rings[0], ...rings.slice(1).filter(hole => !isUnionGap(hole))];
  const geometry = feature.geometry;
  switch (geometry.type) {
    case 'Polygon':
      feature.geometry = {...geometry, coordinates: withoutGaps(geometry.coordinates)};
      break;
    case 'MultiPolygon':
      feature.geometry = {...geometry, coordinates: geometry.coordinates.map(withoutGaps)};
      break;
  }
  return feature;
}

function isUnionGap(hole: Position[]): boolean {
  const holePolygon = polygon([hole]);
  const holeArea = area(holePolygon); // m²
  if (holeArea < UNION_GAP_MIN_AREA_M2) return true;
  const perimeter = length(holePolygon, {units: 'meters'});
  const compactness = 4 * Math.PI * holeArea / (perimeter * perimeter);
  const meanWidth = 2 * holeArea / perimeter;
  return compactness < UNION_GAP_MAX_COMPACTNESS && meanWidth < UNION_GAP_MAX_WIDTH_M;
}
