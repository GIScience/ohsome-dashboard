import {describe, expect, it} from 'vitest';
import {Feature, FeatureCollection, GeoJsonProperties, Point, Polygon} from 'geojson';
import {getAvailablePropertyOrId, toPolygonFeatures, unionPolygonFeatures} from './boundaries.utils';

describe('bonudaries.utils', () => {

  it('unionPolygonFeatures(features) should return a unified polygon', () => {
    const geojson: FeatureCollection<Polygon> = {
      "type": "FeatureCollection", "features": [{
        "type": "Feature", "id": "one", "properties": {}, "geometry": {
          "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]], "type": "Polygon"
        }
      }, {
        "type": "Feature", "id": "two", "properties": {}, "geometry": {
          "coordinates": [[[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]]], "type": "Polygon"
        }
      }]
    };

    const expected: Feature<Polygon, GeoJsonProperties> = {
      "type": "Feature", "id": "one + two", "properties": {"id": "one + two", "display_name": "one + two",}, "geometry": {
        "coordinates": [[[0, 0], [2, 0], [2, 1], [0, 1], [0, 0]]], "type": "Polygon"
      }
    };

    const result = unionPolygonFeatures(geojson.features);

    expect(result).toEqual(expected);

  });

  it('unionPolygonFeatures(features) should produce clean, noded coordinates for adjacent boundaries with mismatched simplification', () => {
    // regression test for old bug, where a simplified and not simplified boundary caused an error when unioned
    const p1: [number, number] = [7.065792, 52.241233];
    const p2: [number, number] = [7.059722, 52.245102];
    const p3: [number, number] = [7.061772, 52.243796];
    const p4: [number, number] = [7.063702, 52.242565];

    const simplified: Feature<Polygon> = {
      type: 'Feature', id: 'simplified', properties: {},
      geometry: {type: 'Polygon', coordinates: [[p1, p2, [7.05, 52.235], p1]]},
    };
    const nonSimplified: Feature<Polygon> = {
      type: 'Feature', id: 'detailed', properties: {},
      geometry: {type: 'Polygon', coordinates: [[p3, p4, [7.075, 52.25], p3]]},
    };

    const result = unionPolygonFeatures([simplified, nonSimplified]);

    const coordinates = (result.geometry as Polygon).coordinates[0];
    for (const [lon, lat] of coordinates) {
      expect(lon).toBe(Number(lon.toFixed(6)));
      expect(lat).toBe(Number(lat.toFixed(6)));
    }
    // the crossing introduced by the mismatched simplification must resolve to the
    // original, exact vertex rather than a numerically-nearby but distinct one
    expect(coordinates).toContainEqual(p4);
  });

  describe('unionPolygonFeatures(features) gaps between neighbouring boundaries', () => {
    // left and right block with a vertical gap of gapWidth degrees in between,
    // closed by a strip on top and bottom, so the gap becomes a hole of the union (~52°N)
    function featuresAroundGap(gapWidth: number, gapHeight: number): Feature<Polygon>[] {
      const rect = (id: string, x1: number, y1: number, x2: number, y2: number): Feature<Polygon> => ({
        type: 'Feature', id, properties: {},
        geometry: {type: 'Polygon', coordinates: [[[x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]]]},
      });
      const top = 52 + gapHeight;
      return [
        rect('left', 7, 52, 7.01, top),
        rect('right', 7.01 + gapWidth, 52, 7.02, top),
        rect('top', 7, top, 7.02, top + 0.001),
        rect('bottom', 7, 51.999, 7.02, 52),
      ];
    }

    const holes = (feature: Feature) => (feature.geometry as Polygon).coordinates.slice(1);

    it('removes a long thin crack (~1.4 m x 1.1 km)', () => {
      const result = unionPolygonFeatures(featuresAroundGap(0.00002, 0.01));
      expect(result.geometry.type).toBe('Polygon');
      expect(holes(result)).toHaveLength(0);
    });

    it('removes a small hole below the minimum area (~14 m x 33 m)', () => {
      const result = unionPolygonFeatures(featuresAroundGap(0.0002, 0.0003));
      expect(holes(result)).toHaveLength(0);
    });

    it('keeps a wide hole that is not crack-shaped (~140 m x 1.1 km)', () => {
      const result = unionPolygonFeatures(featuresAroundGap(0.002, 0.01));
      expect(holes(result)).toHaveLength(1);
    });
  });

  function makeFeature(properties: Record<string, unknown> | null, id?: string | number): Feature<Point> {
    return {
      type: 'Feature',
      id,
      properties: properties as any,
      geometry: {type: 'Point', coordinates: [0, 0]},
    };
  }

  describe('getAvailablePropertyOrId()', () => {
    it('returns the value of the first matching property', () => {
      const feature = makeFeature({name: 'Berlin', display_name: 'Berlin, DE'});
      expect(getAvailablePropertyOrId(feature, ['name', 'display_name'], 'fallback')).toBe('Berlin');
    });

    it('skips properties that are undefined and returns the next available one', () => {
      const feature = makeFeature({display_name: 'Berlin, DE'});
      expect(getAvailablePropertyOrId(feature, ['name', 'display_name'], 'fallback')).toBe('Berlin, DE');
    });

    it('skips properties that are null', () => {
      const feature = makeFeature({name: null, display_name: 'Berlin, DE'});
      expect(getAvailablePropertyOrId(feature, ['name', 'display_name'], 'fallback')).toBe('Berlin, DE');
    });

    it('skips properties that are empty strings', () => {
      const feature = makeFeature({name: '', display_name: 'Berlin, DE'});
      expect(getAvailablePropertyOrId(feature, ['name', 'display_name'], 'fallback')).toBe('Berlin, DE');
    });

    it('respects the order of propertyNames, not the order of properties on the object', () => {
      const feature = makeFeature({display_name: 'Berlin, DE', name: 'Berlin'});
      expect(getAvailablePropertyOrId(feature, ['display_name', 'name'], 'fallback')).toBe('Berlin, DE');
    });

    it('coerces a non-string property value to a string', () => {
      const feature = makeFeature({count: 42});
      expect(getAvailablePropertyOrId(feature, ['count'], 'fallback')).toBe('42');
    });

    it('treats numeric 0 as a valid property value (not skipped)', () => {
      const feature = makeFeature({count: 0});
      expect(getAvailablePropertyOrId(feature, ['count'], 'fallback')).toBe('0');
    });

    it('treats boolean false as a valid property value (not skipped)', () => {
      const feature = makeFeature({active: false});
      expect(getAvailablePropertyOrId(feature, ['active'], 'fallback')).toBe('false');
    });

    it('falls back to feature.id when no property matches', () => {
      const feature = makeFeature({other: 'value'}, 'area-1');
      expect(getAvailablePropertyOrId(feature, ['name'], 'fallback')).toBe('area-1');
    });

    it('falls back to feature.id when properties is null', () => {
      const feature = makeFeature(null, 'area-1');
      expect(getAvailablePropertyOrId(feature, ['name'], 'fallback')).toBe('area-1');
    });

    it('falls back to feature.id when propertyNames is empty', () => {
      const feature = makeFeature({name: 'Berlin'}, 'area-1');
      expect(getAvailablePropertyOrId(feature, [], 'fallback')).toBe('area-1');
    });

    it('coerces a numeric feature.id to a string', () => {
      const feature = makeFeature({}, 42);
      expect(getAvailablePropertyOrId(feature, ['name'], 'fallback')).toBe('42');
    });

    it('treats id 0 as a valid id (not skipped)', () => {
      const feature = makeFeature({}, 0);
      expect(getAvailablePropertyOrId(feature, ['name'], 'fallback')).toBe('0');
    });

    it('falls back to defaultValue when no property matches and id is undefined', () => {
      const feature = makeFeature({other: 'value'});
      expect(getAvailablePropertyOrId(feature, ['name'], 'fallback')).toBe('fallback');
    });

    it('falls back to defaultValue when no property matches and id is null', () => {
      const feature = makeFeature({}, undefined);
      feature.id = null as unknown as string | number | undefined;
      expect(getAvailablePropertyOrId(feature, ['name'], 'fallback')).toBe('fallback');
    });

    it('falls back to defaultValue when properties is null and id is undefined', () => {
      const feature = makeFeature(null);
      expect(getAvailablePropertyOrId(feature, ['name'], 'fallback')).toBe('fallback');
    });
  });

  describe('toPolygonFeatures()', () => {

    function isFeature(feature: Feature) {
      return feature.type === 'Feature';
    }

    it('should create a feature from a bbox', () => {
      const formValuesMock = {
        bboxes: "8.6252588,49.3819766,8.7295724,49.4364995"
      }

      const result = toPolygonFeatures(formValuesMock);

      expect(isFeature(result[0])).toBe(true);
    });

    it('should create a feature from a bpoly string', () => {
      const formValuesMock = {
        bpolys: '8.33,49.30,8.33,49.28,8.35,49.28,8.36,49.29,8.35,49.30,8.33,49.30'
      }

      const result = toPolygonFeatures(formValuesMock);

      expect(isFeature(result[0])).toBe(true);
    });

    it('should create a feature from a bpoly geojson string', () => {
      const formValuesMock = {
        bpolys: `{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "id": "area 1",
      "properties": {
        "id": "area 1"
      },
      "geometry": {
        "type": "Polygon",
        "coordinates": [ [ [ 8.33, 49.3 ], [ 8.33, 49.28 ], [ 8.35, 49.28 ], [ 8.36, 49.29 ], [ 8.35, 49.3 ], [ 8.33, 49.3 ] ] ]
      }
    }
  ]
}`
      }

      const result = toPolygonFeatures(formValuesMock);

      expect(isFeature(result[0])).toBe(true);
    });

  })
});
