import {ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, input, Input, OnInit} from '@angular/core';
import {FeatureCollection, MultiPolygon, Polygon} from 'geojson';
import {OqtApiService} from '../../oqt-api.service';
import {IndicatorLabel, IndicatorParams, IndicatorResponseJSON} from '../../types/types';
import {PlotlyDataLayoutConfig} from 'plotly.js-dist-min';
import {OqtApiMetadataProviderService} from '../../oqt-api-metadata-provider.service';
import Utils from '../../../../utils';
import {ErrorResponseJSON} from '../../types/ErrorResponseJSON';
import {NgClass} from '@angular/common';
import {PlotlyChartComponent} from '../../../shared/components/plotly-chart/plotly-chart.component';


@Component({
    selector: 'app-indicator-result',
    templateUrl: './indicator-result.component.html',
    styleUrls: ['./indicator-result.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, PlotlyChartComponent]
})
export class IndicatorResultComponent implements OnInit {
  private oqtApi = inject(OqtApiService);
  private oqtApiMetadataProviderService = inject(OqtApiMetadataProviderService);
  private changeDetectorRef = inject(ChangeDetectorRef);


  @Input() topicKey: string;
  topicTitle= input<string>()
  topicFilter= input<string>()
  measure= input<string>()
  clipped= input<boolean>(false)
  @Input() bpolys: FeatureCollection<Polygon | MultiPolygon>;// Feature<Polygon | MultiPolygon>;
  @Input() indicator!: IndicatorParams;

  isLoading = true;
  plotlyDataLayoutConfig: PlotlyDataLayoutConfig | null | undefined;
  label: IndicatorLabel = 'undefined';
  indicatorResultDescription: string;

  error: ErrorResponseJSON | undefined = undefined;

  labelMap: { [K in IndicatorLabel]: string } = {
    green: $localize`high`,
    yellow: $localize`medium`,
    red: $localize`low`,
    'undefined': $localize`undefined`
  };
  // displayQualityLabel - displayed in the ribbon in the top left corner
  displayQualityLabel: string;
  // display the indicator name on top of all as header
  indicatorName: string;

  ngOnInit(): void {
    // add additional request parameters from attributes that have attributeParams like attribute-completeness
    const body = this.prepareRequestBody();
    this.getIndicatorResults(body);
  }

  private prepareRequestBody() {
    let body = {
      topic: this.topicKey,
      bpolys: this.bpolys,
      clipped: this.clipped(),
    }


    if (this.indicator.value.params) {
      Object.entries(this.indicator.value.params).forEach(([key, value]) => {

        // convert parameterNames from kebab-case to lower camelCase, eg: attribute-title to attrbuteTitle
        const paramName: string = key.split('-').map((part, index) => {
          if (index === 0) {
            return part;
          } else {
            return part.charAt(0).toUpperCase() + part.slice(1)
          }
        }).join('')

        body[paramName] = value;

        return body;

      })
    }

    if(this.topicKey === 'custom-topic') {
        // delete body.topic
      body['topicTitle'] = this.topicTitle();
      body['topicFilter'] = this.topicFilter();
      body['measure'] = this.measure();
    }

    return body;
  }

  private getIndicatorResults(body: {
    topic: string;
    bpolys: FeatureCollection<Polygon | MultiPolygon>;
    [otherIndicatorParams: string]: any;
  }) {

    this.oqtApi.getIndicator(this.indicator.key, body).subscribe({
      next: this.handleResponse.bind(this),
      error: (err) => {
        console.log(err);
        this.isLoading = false;
        this.error = err.error;
        this.changeDetectorRef.detectChanges();
      },
      complete: () => {
        this.isLoading = false;
        this.changeDetectorRef.detectChanges();
      }
    });
  }

  private handleResponse(response: IndicatorResponseJSON) {
    const {result, metadata} = response.result[0];
    const {
      figure: rawPlotlyDataLayoutConfig,
      label,
      description
    } = result;

    this.setChartData(rawPlotlyDataLayoutConfig);
    this.label = label;
    this.indicatorName = metadata.name;

    this.indicatorResultDescription = description;

    if (metadata.qualityDimension === 'none') {
      this.displayQualityLabel = '';
    }
    else {
      this.displayQualityLabel = this.createDisplayQualityLabel();
    }
  }


  public createDisplayQualityLabel(): string {
    const metaDataResult = this.oqtApiMetadataProviderService.getOqtApiMetadata().result;
    const qualityDimensionKey = metaDataResult.indicators[this.indicator.key]['qualityDimension'];
    const lowerCaseQualityDimensionName = metaDataResult['qualityDimensions'][qualityDimensionKey].name;
    return `${this.labelMap[this.label]} ${lowerCaseQualityDimensionName}`;
  }

  private setChartData(rawPlotlyDataLayoutConfig: PlotlyDataLayoutConfig | null) {

    if (rawPlotlyDataLayoutConfig == undefined) {
      return;
    }

    // customize chart properties

    // make chart responsive
    Utils.setObjectProperty(rawPlotlyDataLayoutConfig, 'config.responsive', true);
    Utils.setObjectProperty(rawPlotlyDataLayoutConfig, 'layout.autosize', true);

    // remove layout title and it's reserved space
    delete rawPlotlyDataLayoutConfig.layout?.title;
    Utils.setObjectProperty(rawPlotlyDataLayoutConfig, 'layout.margin.t', 25);

    // make sure the title of yaxis has enough space
    Utils.setObjectProperty(rawPlotlyDataLayoutConfig, 'layout.yaxis.automargin', true);

    // since plotly.js v4 overlaying axes default to tickmode 'sync', which aligns their ticks
    // with the base axis and produces unrounded tick values; keep the previous 'auto' behaviour
    // can be removed if ohsome quality api sets the tickmode properly
    const layout = rawPlotlyDataLayoutConfig.layout ?? {};
    for (const [key, axis] of Object.entries(layout)) {
      if (/^[xy]axis\d*$/.test(key) && axis?.overlaying && axis.tickmode === undefined) {
        axis.tickmode = 'auto';
      }
    }

    this.plotlyDataLayoutConfig = rawPlotlyDataLayoutConfig;
  }
}
