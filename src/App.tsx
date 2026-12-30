import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { CustomerCardView } from './components/CustomerCardView';
import { LandingGateway } from './components/LandingGateway';
import { RegisterPage } from './components/RegisterPage';
import { dataService } from './lib/dataService';
import { loadDemoStore } from './lib/demoData';
import { auth } from './lib/firebase';
import { TRANSLATIONS } from './lib/i18n';
import { DEFAULT_SHOP_SETTINGS, LanguageCode, ShopSettings } from './types';

type RouteState =
  | { view: 'landing' }
  | { view: 'register'; demo: boolean }
  | { view: 'card'; cardToken: string; demo: boolean }
  | { view: 'admin'; demo: boolean };

function parseRouteFromLocation(): RouteState {
  if (typeof window === 'undefined') return { view: 'landing' };
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const demo = params.get('demo') === '1';

  if (path === '/register') {
    return { view: 'register', demo };
  }
  if (path === '/admin') {
    return { view: 'admin', demo };
  }
  const cardMatch = path.match(/^\/card\/([a-zA-Z0-9_-]+)$/);
  if (cardMatch) {
    return { view: 'card', cardToken: cardMatch[1], demo };
  }
  return { view: 'landing' };
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());
  const [lang, setLang] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem('dish_barbershop_lang') as LanguageCode | null;
      if (saved === 'en' || saved === 'fr' || saved === 'ar') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);

  const t = TRANSLATIONS[lang];

  // Sync HTML lang & RTL direction for Arabic
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = t.dir;
    try {
      localStorage.setItem('dish_barbershop_lang', lang);
    } catch {
      // ignore
    }
  }, [lang, t.dir]);

  // Auth Readiness Gate (Firebase Auth)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load public shop settings once
  useEffect(() => {
    dataService
      .getSettings(false)
      .then((res) => setSettings(res.settings))
      .catch(() => {
        // Fallback to Dish Barbershop default settings if settings/shop isn't initialized yet
      });
  }, []);

  // Browser back/forward support
  useEffect(() => {
    const handlePop = () => setRoute(parseRouteFromLocation());
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const navigate = useCallback((nextPath: string, nextRoute: RouteState) => {
    window.history.pushState({}, '', nextPath);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const demoCustomersList = useMemo(() => {
    return loadDemoStore().customers.map((c) => ({
      cardToken: c.cardToken,
      fullName: c.fullName,
      customerId: c.customerId,
    }));
  }, [route]);

  if (route.view === 'register') {
    return (
      <RegisterPage
        isDemo={route.demo}
        settings={settings}
        t={t}
        onBack={() => navigate('/', { view: 'landing' })}
        onRegistered={(customer) => {
          const url = `/card/${customer.cardToken}${route.demo ? '?demo=1' : ''}`;
          navigate(url, { view: 'card', cardToken: customer.cardToken, demo: route.demo });
        }}
      />
    );
  }

  if (route.view === 'card') {
    return (
      <CustomerCardView
        cardToken={route.cardToken}
        isDemo={route.demo}
        lang={lang}
        t={t}
        onBackHome={() => navigate('/', { view: 'landing' })}
        demoCustomersList={route.demo ? demoCustomersList : undefined}
        onSwitchDemoCustomer={(newToken) =>
          navigate(`/card/${newToken}?demo=1`, { view: 'card', cardToken: newToken, demo: true })
        }
      />
    );
  }

  if (route.view === 'admin') {
    return (
      <AdminDashboard
        isDemo={route.demo}
        onToggleDemo={(demo) =>
          navigate(demo ? '/admin?demo=1' : '/admin', { view: 'admin', demo })
        }
        authReady={authReady}
        authUser={authUser}
        t={t}
        onBackHome={() => navigate('/', { view: 'landing' })}
        onOpenCustomerCard={(cardToken) => {
          const url = `/card/${cardToken}${route.demo ? '?demo=1' : ''}`;
          navigate(url, { view: 'card', cardToken, demo: route.demo });
        }}
      />
    );
  }

  return (
    <LandingGateway
      settings={settings}
      lang={lang}
      onChangeLang={setLang}
      t={t}
      onGoRegister={(demo) =>
        navigate(demo ? '/register?demo=1' : '/register', { view: 'register', demo })
      }
      onOpenCard={(cardToken, demo) =>
        navigate(`/card/${cardToken}${demo ? '?demo=1' : ''}`, {
          view: 'card',
          cardToken,
          demo,
        })
      }
      onGoAdmin={(demo) =>
        navigate(demo ? '/admin?demo=1' : '/admin', { view: 'admin', demo })
      }
    />
  );
}
