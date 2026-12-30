import React, { createContext, useContext, useEffect, useCallback, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Language, getTranslation } from '@/lib/i18n';
import { langFromPath, localizePath } from '@/lib/router';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
  /** Pick the Albanian or English text for the current page. */
  L: (sq: string, en: string) => string;
}

const PREF_KEY = 'jobs-al-language';
const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const readPref = (): Language | null => {
  try {
    const v = localStorage.getItem(PREF_KEY);
    return v === 'sq' || v === 'en' ? v : null;
  } catch {
    return null;
  }
};
const savePref = (v: Language) => {
  try { localStorage.setItem(PREF_KEY, v); } catch { /* private mode */ }
};

/** Visitors outside Albania and Kosovo whose browser is not set to Albanian. */
const looksAbroad = () => {
  try {
    const langs = (navigator.languages?.length ? navigator.languages : [navigator.language]).map((l) => l.toLowerCase());
    if (langs.some((l) => l.startsWith('sq'))) return false;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return !['Europe/Tirane', 'Europe/Belgrade', 'Europe/Skopje', 'Europe/Podgorica'].includes(tz);
  } catch {
    return false;
  }
};

// Bots and link previews must always see the page they asked for.
const isBot = () => /bot|crawl|spider|slurp|inspectiontool|lighthouse|facebookexternalhit|preview/i.test(navigator.userAgent || '');

// The language always comes from the address: /en/... is English, everything else Albanian.
// The visitor's choice is remembered; on a first visit from abroad we open the English page.
export function LanguageProvider({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const language: Language = langFromPath(pathname);

  // The admin is always English, so tell the browser that (stops Chrome offering to translate it).
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  useEffect(() => {
    document.documentElement.lang = isAdmin ? 'en' : language;
  }, [language, isAdmin]);

  useEffect(() => {
    if (pathname.startsWith('/admin') || pathname.startsWith('/go/') || isBot()) return;
    const pref = readPref();
    const wanted = pref ?? (looksAbroad() ? 'en' : null);
    if (!pref && wanted) savePref(wanted);
    if (wanted === 'en' && language === 'sq' && !pref) {
      navigate(localizePath(pathname, 'en') + search + hash, { replace: true });
    }
    // Only on the first page of a visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    savePref(lang);
    navigate(localizePath(pathname, lang) + search + hash);
  }, [navigate, pathname, search, hash]);

  const t = useCallback((key: string) => getTranslation(key, language), [language]);
  const L = useCallback((sq: string, en: string) => (language === 'sq' ? sq : en), [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, L }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

// Admin language is scoped, so visiting admin never changes the public preference.
export function AdminLanguageProvider({ children }: { children: ReactNode }) {
  return (
    <LanguageContext.Provider value={{ language: 'en', setLanguage: () => {}, t: (key) => getTranslation(key, 'en'), L: (_sq, en) => en }}>
      {children}
    </LanguageContext.Provider>
  );
}
