import { enableOffline } from './background';
import './styles.css';
import './explore.css';
import './story.css';
import { findElements, LANG_KEY, mountApp } from './app';
import { detectLocale } from './i18n';

function savedLanguage(): string | null {
  try {
    return localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

// The page works in English at once; another language swaps in as soon as it loads.
enableOffline();
const app = mountApp(findElements());
const locale = detectLocale(savedLanguage(), navigator.languages ?? [navigator.language]);
if (locale !== 'en') void app.setLanguage(locale);
