/// <reference types="@angular/localize" />
import {importProvidersFrom, inject, provideAppInitializer} from "@angular/core";
import {bootstrapApplication, BrowserModule} from '@angular/platform-browser';
import {StateService} from "./app/singelton-services/state.service";
import {OhsomeApiMetadataProviderService} from "./app/ohsomeapi/ohsome-api-metadata-provider.service";
import {OqtApiMetadataProviderService} from "./app/02_quality/oqt-api-metadata-provider.service";
import {provideHttpClient, withInterceptors} from "@angular/common/http";
import {OqtModule} from "./app/02_quality/oqt.module";
import {AppComponent} from "./app/app.component";
import {AuthService} from "./app/singelton-services/auth.service";
import {
  ohsomeApiAnnouncementProviderFactory,
  ohsomeApiMetadataProviderFactory,
  oqtApiAttributeProviderFactory,
  oqtApiMetadataProviderFactory,
  translationsInitializerFactory,
} from './app-initializers';
import {authInterceptor} from './app/interceptors/auth.interceptor';
import {timeoutInterceptor} from './app/interceptors/timeout.interceptor';
import {prefetchPlotly} from './app/shared/components/plotly-chart/plotly-loader';


bootstrapApplication(AppComponent, {
  providers: [
    //TODO remove OSHDBModule
    importProvidersFrom(BrowserModule, /*OshdbModule,*/ OqtModule),
    provideAppInitializer(() => {
      const initializerFn = (translationsInitializerFactory)(inject(StateService));
      return initializerFn();
    }),
    provideAppInitializer(() => {
      const initializerFn = (ohsomeApiMetadataProviderFactory)(inject(OhsomeApiMetadataProviderService));
      return initializerFn();
    }),
    provideAppInitializer(() => {
      const initializerFn = (ohsomeApiAnnouncementProviderFactory)(inject(OhsomeApiMetadataProviderService));
      return initializerFn();
    }),
    provideAppInitializer(() => {
      const initializerFn = (oqtApiMetadataProviderFactory)(inject(OqtApiMetadataProviderService));
      return initializerFn();
    }),
    provideAppInitializer(() => {
      const initializerFn = (oqtApiAttributeProviderFactory)(inject(OqtApiMetadataProviderService));
      return initializerFn();
    }),
    provideAppInitializer(() => {
      const authService = inject(AuthService);
      return authService.initializeUser()
    }),
    provideHttpClient(withInterceptors([authInterceptor, timeoutInterceptor]))
  ]
})
  // once the app is rendered and its startup requests are done, load large libraries needed later in the background
  .then(appRef => appRef.whenStable())
  .then(() => prefetchPlotly())
  .catch(err => console.error(err));
