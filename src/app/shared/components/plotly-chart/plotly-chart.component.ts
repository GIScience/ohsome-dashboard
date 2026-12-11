import {afterRenderEffect, ChangeDetectionStrategy, Component, ElementRef, input, viewChild} from '@angular/core';
import type {PlotlyDataLayoutConfig} from 'plotly.js-dist-min';
import Utils from '../../../../utils';
import {loadPlotly} from './plotly-loader';

@Component({
  selector: 'app-plotly-chart',
  templateUrl: './plotly-chart.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./plotly-chart.component.css']
})
export class PlotlyChartComponent {

  // 👇 signal-based input
  plotlyDataLayoutConfig = input.required<PlotlyDataLayoutConfig>();
  chartDiv = viewChild.required<ElementRef<HTMLDivElement>>('chart');

  // increases on every render, so a plotly load that finishes late does not draw an outdated config
  private renderRequest = 0;

  constructor() {
    afterRenderEffect(() => {
      const cfg = this.plotlyDataLayoutConfig();

      // make chart responsive
      Utils.setObjectProperty(cfg, 'config.responsive', true);
      Utils.setObjectProperty(cfg, 'layout.autosize', true);

      // make sure the title of yaxis has enough space
      Utils.setObjectProperty(cfg, 'layout.yaxis.automargin', true);

      if (!cfg || !this.chartDiv().nativeElement) return;

      const {data, layout, config} = cfg;
      const element = this.chartDiv().nativeElement;
      const request = ++this.renderRequest;

      loadPlotly().then(plotly => {
        if (request !== this.renderRequest) return;
        plotly.react(element, data, layout, config);
      });

    });
  }
}
