import {Observable} from 'rxjs';
import {FeaturesResponse, OhsomeApiV2Service} from '../../ohsomeapi/ohsome-api-v2.service';
import Papa, {UnparseConfig} from "papaparse";
import {PlotlyChartComponent} from '../../shared/components/plotly-chart/plotly-chart.component';
import Utils from '../../../utils';
import {unionFeatureDisplayNames, unionPolygonFeatures} from '../../shared/utils/boundaries.utils';
import {Feature, MultiPolygon, Polygon} from 'geojson';
import type {components, paths} from '../../ohsomeapi/ohsome-api-v2-types';
import {Layout, PlotlyDataLayoutConfig, ScatterData} from 'plotly.js-dist-min';
import {OqtApiMetadataProviderService} from '../../02_quality/oqt-api-metadata-provider.service';
import {getFilterFromFormValues, getMeasureLabel} from '../../shared/utils/form.utils';
import {QueryHandler, StatsFormValues} from './TimeSeriesHandler';
import {getCSVHeader} from '../result/result.utils';

type NoUndefinedField<T> = { [P in keyof T]-?: NoUndefinedField<NonNullable<T[P]>> };

export const groupByTagHandler: QueryHandler<FeaturesResponse> = {

  matches(formValues: StatsFormValues): boolean {
    console.log("GROUPBY", formValues.groupByTagKey);
    return !!formValues.groupByTagKey;
  },

  component: PlotlyChartComponent,

  execute(formValues: StatsFormValues, aoiFeatures: Feature<Polygon | MultiPolygon>[], api: OhsomeApiV2Service, oqtApiMetadataProviderService: OqtApiMetadataProviderService): Observable<any> {

    const start = formValues?.start?.trim() ? formValues.start : "earliest";

    const aoi = unionPolygonFeatures(aoiFeatures).geometry as components["schemas"]["Polygon"] | components["schemas"]["MultiPolygon"];

    const filter = getFilterFromFormValues(formValues, oqtApiMetadataProviderService);

    const groupBy: components["schemas"]["GroupByTag"] = {type: 'byTag', key: formValues.groupByTagKey};

    const body: paths['/stats/features/{measure}.json']['post']['requestBody']['content']['application/json'] = {
      filter,
      time: {
        start,
        end: formValues.end,
        interval: formValues.interval
      },
      aoi,
      clip: formValues.clip,
      groupBy
    }

    return api.features(formValues.measure, body);
  },

  toInputs(response: FeaturesResponse, formValues): { plotlyDataLayoutConfig: PlotlyDataLayoutConfig } {

    const groupByResult = response.result as NoUndefinedField<components['schemas']['TimeSeriesGroupedByResult']>

    let yAxisText = Utils.capitalizeFirstLetter(getMeasureLabel(formValues.measure));
    const unit = Utils.getUnitByMeasure(formValues.measure).trim()
    const hasUnit = !!unit;
    if (hasUnit) yAxisText += ` [${unit}]`

    const x = groupByResult.timestamp;
    const length = x.length;

    const traces: Partial<ScatterData>[] = Object.entries(groupByResult.group).map(([key, value]): Partial<ScatterData> => {
      return {
        x,
        y: value as number[],
        name: key,
        stackgroup: 'one',
        mode: 'none'
      }
    }).sort((traceA, traceB) => (traceB.y as number[])[length - 1] - (traceA.y as number[])[length - 1]);

    const hovermode: Layout['hovermode'] = traces.length <= 10 ? 'x unified' : 'closest';

    traces.push({
      x,
      y: response.result.value,
      name: $localize`Total ${yAxisText}`,
      mode: 'lines',
      line: {color: '#2185D0', width: 2}
    })

    return {
      "plotlyDataLayoutConfig": {
        data: traces,
        layout: {
          hovermode,
          xaxis: {
            showspikes: true,            // Enable the spike line
            spikemode: 'across+marker',  // Draw across plot area AND show target marker
            spikesnap: 'hovered data',         // Snap the line directly to your mouse pointer
            spikethickness: 1,           // Width of the line in pixels
            spikecolor: '#ff0000',       // Color of the line
            spikedash: 'dash',
          },
          yaxis: {
            rangemode: 'tozero',
            title: {
              text: yAxisText
            },

          }
        }
      }
    }
  },
// add layout and config props

  toCSV(response: FeaturesResponse): string {

    const groupByResult = response.result as NoUndefinedField<components['schemas']['TimeSeriesGroupedByResult']>

    const rows = groupByResult.timestamp.map((ts, i) => {
      const row = [ts, groupByResult.value[i]];
      Object.keys(groupByResult.group).forEach((key) => {
        row.push(groupByResult.group[key][i]);
      })
      return row;
    })

    const data = {
      fields: ["timestamp", "total", ...Object.keys(groupByResult.group)],
      data: rows
    }

    const unparseConfig: UnparseConfig = {
      delimiter: ";",
      quotes: true
    }
    return getCSVHeader(response.apiVersion, response.attribution) + Papa.unparse(data, unparseConfig);
  },

  toBoundaryLabel(formValues: StatsFormValues, aoiPolygons: Feature<Polygon | MultiPolygon, {
    id: any,
    display_name: string
  }>[]): string {
    return unionFeatureDisplayNames(aoiPolygons);
  }

}
