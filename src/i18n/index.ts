import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import zhTranslation from './locales/zh.json';
import enTranslation from './locales/en.json';
import jaTranslation from './locales/ja.json';
import koTranslation from './locales/ko.json';
import deTranslation from './locales/de.json';
import arTranslation from './locales/ar.json';
import frTranslation from './locales/fr.json';

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        translation: enTranslation
      },
      zh: {
        translation: zhTranslation
      },
      ja: {
        translation: jaTranslation
      },
      ko: {
        translation: koTranslation
      },
      de: {
        translation: deTranslation
      },
      ar: {
        translation: arTranslation
      },
      fr: {
        translation: frTranslation
      }
    },
    lng: localStorage.getItem('i18nextLng') || 'zh', // 默认语言，从localStorage读取
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false
    }
  });

export default i18n;