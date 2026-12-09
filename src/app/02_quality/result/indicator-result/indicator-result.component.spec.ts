import {ComponentFixture, TestBed} from '@angular/core/testing';

import {IndicatorResultComponent} from './indicator-result.component';
import {HttpErrorResponse, provideHttpClient} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {ErrorResponseJSON} from '../../types/ErrorResponseJSON';
import {indicatorResponseMock} from '../indicator.response.mock';
import {oqtApiMetadataResponseMock} from '../../oqt-api-metadata.response.mock';
import {beforeEach, describe, expect, it, vi} from "vitest";
import {provideHttpClientTesting} from '@angular/common/http/testing';

describe('IndicatorResultComponent', () => {
  let component: IndicatorResultComponent;
  let fixture: ComponentFixture<IndicatorResultComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IndicatorResultComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    })
      .compileComponents();

    fixture = TestBed.createComponent(IndicatorResultComponent);
    component = fixture.componentInstance;
    component.topicKey = 'building-area';
    component.indicator = {key: 'mapping-saturation', value: {params: null}};
    component.bpolys = {
      'features': [{
        'bbox': [
          8.6252588,
          49.3819766,
          8.7295724,
          49.4364995
        ],
        'geometry': {
          'coordinates': [
            [
              [
                8.6252588,
                49.3819766
              ],
              [
                8.7295724,
                49.3819766
              ],
              [
                8.7295724,
                49.4364995
              ],
              [
                8.6252588,
                49.4364995
              ],
              [
                8.6252588,
                49.3819766
              ]
            ]
          ],
          'type': 'Polygon'
        },
        'id': 'box 1',
        'properties': {
          'id': 'box 1'
        },
        'type': 'Feature'
      }
      ],
      'type': 'FeatureCollection'
    };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should send the clipped flag as a boolean to the oqapi backend', () => {
    expect((component as any).prepareRequestBody().clipped).toBe(false);

    fixture.componentRef.setInput('clipped', true);

    expect((component as any).prepareRequestBody().clipped).toBe(true);
  });

  it('should perform getIndicatorResults successfully', () => {

    vi.spyOn(component['oqtApi'], 'getIndicator').mockReturnValue(of(indicatorResponseMock));
    vi.spyOn(component as any, 'handleResponse').mockReturnValue(undefined);

    (component as any).getIndicatorResults();

    expect(component.isLoading).toBe(false);
    expect(component.error).toBeUndefined();
    // allow usage of any to access private method
    // eslint-disable-next-line  @typescript-eslint/no-explicit-any
    expect((component as any).handleResponse).toHaveBeenCalled();
  });

  it('should perform getIndicatorResults with error handling', () => {
    const oqapiError: ErrorResponseJSON = {
      apiVersion: '1.9.0',
      type: 'SizeRestrictionError',
      detail: [{msg: 'Some error'}]
    };
    const mockError = new HttpErrorResponse({status: 422, statusText: 'UnprocessableEntity', error: oqapiError});

    vi.spyOn(component['oqtApi'], 'getIndicator').mockReturnValue(throwError(() => mockError));

    // allow usage of any to access private method
    // eslint-disable-next-line  @typescript-eslint/no-explicit-any
    (component as any).getIndicatorResults();

    expect(component.isLoading).toBe(false);
    expect(component.error).toEqual(mockError.error);
  });

  it('should handle indicator results', () => {

    vi.spyOn(component['oqtApiMetadataProviderService'], 'getOqtApiMetadata').mockReturnValue(oqtApiMetadataResponseMock);
    vi.spyOn(component, 'createDisplayQualityLabel').mockReturnValue('Test Label');

    // allow usage of any to access private method
    // eslint-disable-next-line  @typescript-eslint/no-explicit-any
    (component as any).handleResponse(indicatorResponseMock);

    expect(component.plotlyDataLayoutConfig).toBeDefined();
    expect(component.label).toBe(indicatorResponseMock.result[0].result.label);
    expect(component.indicatorName).toBe(indicatorResponseMock.result[0].metadata.name);
    expect(component.indicatorResultDescription).toBe(indicatorResponseMock.result[0].result.description);
    expect(component.displayQualityLabel).toBe('Test Label');
  });

  it('should use auto tick mode for overlaying axes without explicit tickmode', () => {
    const figure = {
      data: [],
      layout: {
        yaxis: {title: {text: 'count'}},
        yaxis2: {overlaying: 'y', side: 'right'},
        yaxis3: {overlaying: 'y', tickmode: 'linear'},
      }
    };

    // allow usage of any to access private method
    // eslint-disable-next-line  @typescript-eslint/no-explicit-any
    (component as any).setChartData(figure);

    const layout = component.plotlyDataLayoutConfig?.layout as Record<string, {tickmode?: string}>;
    expect(layout['yaxis'].tickmode).toBeUndefined();
    expect(layout['yaxis2'].tickmode).toBe('auto');
    expect(layout['yaxis3'].tickmode).toBe('linear');
  });

  it('should return the correct display quality label', () => {

    // Mock the metadata provider service to return the mock metadata
    vi.spyOn(component['oqtApiMetadataProviderService'], 'getOqtApiMetadata').mockReturnValue(oqtApiMetadataResponseMock);

    // Set component properties needed for the method
    component.label = 'green';

    // Call the method
    const displayQualityLabel = component.createDisplayQualityLabel();

    // Assert the output
    const metadataMockResult = oqtApiMetadataResponseMock.result;
    const qualityDimensionKey = metadataMockResult.indicators[component.indicator.key]['qualityDimension'];
    const labelQualifier = component.labelMap[component.label];
    const labelName = metadataMockResult.qualityDimensions[qualityDimensionKey].name;
    expect(displayQualityLabel).toBe(`${labelQualifier} ${labelName}`);
  });


});
