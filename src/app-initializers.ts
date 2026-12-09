import {OqtApiMetadataProviderService} from './app/02_quality/oqt-api-metadata-provider.service';
import {catchError, EMPTY} from 'rxjs';
import {OhsomeApiMetadataProviderService} from './app/ohsomeapi/ohsome-api-metadata-provider.service';
import {StateService} from './app/singelton-services/state.service';
import {loadTranslations} from '@angular/localize';

export function ohsomeApiMetadataProviderFactory(provider: OhsomeApiMetadataProviderService) {
  return () => provider.loadOhsomeMetadata().pipe(
    catchError(() => EMPTY)
  );
}

export function ohsomeApiAnnouncementProviderFactory(provider: OhsomeApiMetadataProviderService) {
  return () => provider.loadOhsomeApiAnnouncement();
}

export function oqtApiMetadataProviderFactory(provider: OqtApiMetadataProviderService) {
  return () => provider.loadOqtApiMetadata().pipe(
    catchError(() => EMPTY)
  )
}

export function oqtApiAttributeProviderFactory(provider: OqtApiMetadataProviderService) {
  return () => provider.loadAttributes().pipe(
    catchError(() => EMPTY)
  )
}

export function translationsInitializerFactory(provider: StateService) {
  return async () => {

    const documentLanguage = document.querySelector('html')?.getAttribute('lang');
    const appLanguage = documentLanguage ?? "en";
    provider.updatePartialState({appLanguage});

    localStorage.setItem('locale', appLanguage);

    if (appLanguage === 'en') return;

    try {
      const translationsModule = await import(`./locale/messages.${appLanguage}.json`);
      const translations = translationsModule.default.translations || translationsModule.default;

      loadTranslations(translations);
      console.log(`Loaded translations for locale: ${appLanguage}`);
    } catch (err) {
      console.warn(`Could not load translation file for locale: ${appLanguage}`, err);
    }
  };
}
