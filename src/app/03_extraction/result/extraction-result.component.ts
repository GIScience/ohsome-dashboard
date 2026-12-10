import {afterNextRender, Component, ComponentRef, computed, HostBinding, inject, input} from '@angular/core';
import {environment} from '../../../environments/environment';
import {ExtractionFormData} from '../query-form/types';
import {paths} from '../../ohsomeapi/ohsome-api-v2-types';
import {OqtApiMetadataProviderService} from '../../02_quality/oqt-api-metadata-provider.service';
import {ViewportScroller} from '@angular/common';
import {StateService} from '../../singelton-services/state.service';

@Component({
  selector: 'app-extraction-result',
  imports: [],
  templateUrl: './extraction-result.component.html',
  styleUrl: './extraction-result.component.css',
})
export class ExtractionResultComponent {
  viewportScroller = inject(ViewportScroller);
  oqtApiMetadataProviderService = inject(OqtApiMetadataProviderService);
  stateService = inject(StateService);

  topics = this.oqtApiMetadataProviderService.getOqtApiMetadata().result.topics;

  @HostBinding('id') public divId: string = 'result' + '_' + Date.now().toString();
  componentRef: ComponentRef<ExtractionResultComponent>;
  formValues = input.required<ExtractionFormData & { displayName: string }>();

  // intit on creation
  readonly permalink: string = window.location.href;

  utcIsoTimestamp = computed(() => {
    return this.formValues().time + 'Z';
  });

  // utcTimestamp = computed(() => {
  //   return new Date(this.formValues().timestamp).toUTCString();
  // })
  //localTimestamp
  //new Date(this.utcIsoTimestamp()).toLocaleString() + ` (${Intl.DateTimeFormat().resolvedOptions().timeZone})`


  private downloadParams = computed(() => {
    return this.buildDownloadParams(this.formValues());
  })

  constructor() {
    this.viewportScroller.setOffset([0, 100]);

    afterNextRender(() => {
      this.viewportScroller.scrollToAnchor(this.divId);
    })
  }

  getDownloadUrl(format: 'parquet' | 'arrow') {
    // normalize trailing slash
    const ohsomeApiRootUrl = environment.ohsomeApiRootUrl.endsWith('/') ? environment.ohsomeApiRootUrl : `${environment.ohsomeApiRootUrl}/`

    const pathUrl = new URL(`extraction/features.${format}`, ohsomeApiRootUrl);
    this.downloadParams().forEach((value, key) => {
      pathUrl.searchParams.set(key, value);
    })
    return new URL(pathUrl).toString();
  }

  close(): void {
    this.componentRef.destroy();
  }

  buildDownloadParams(formValues: ExtractionFormData) {
    type ExtractionQueryParams = paths['/extraction/features.parquet']['get']['parameters']['query'];
    const params: ExtractionQueryParams = {
      aoi: formValues.aoi as string,
      clip: formValues.clip,
      time: formValues.time,
      filter: this.getFilterFromFormVaulues(formValues),
    }
    // @ts-expect-error URLSearchParams expects string values
    return new URLSearchParams(params);

  }

  getFilterFromFormVaulues(formValues: ExtractionFormData) {
    if (formValues.topic === 'custom-topic') {
      return formValues['topic-filter']
    }

    return this.oqtApiMetadataProviderService.getTopicFilter(formValues.topic) ?? '';
  }

  getAoiLabel(): string {
    const label = this.formValues().displayName;
    if (!label) {
      return '';
    }
    return `BBOX of ${label}`;
  }

  showPermalink(event): void {
    event.preventDefault();
    this.stateService.openPermalinkDialog(this.permalink);
  }

}
