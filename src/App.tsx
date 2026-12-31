import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { CustomerCardView } from './components/CustomerCardView';
import { LandingGateway } from './components/LandingGateway';
import { RegisterPage } from './components/RegisterPage';
import { dataService } from './lib/dataService';
import { auth } from './lib/firebase';
import { TRANSLATIONS } from './lib/i18n';
import { DEFAULT_SHOP_SETTINGS, LanguageCode, ShopSettings } from './types';

type RouteState =
  | { view: 'landing' }
  | { view: 'register' }
  | { view: 'card'; cardToken: string }
  | { view: 'admin' };

function parseRouteFromLocation(): RouteState {
  if (typeof window === 'undefined') return { view: 'landing' };
  const path = window.location.pathname.replace(/\/+$/, '') || '/';

  if (path === '/register') {
    return { view: 'register' };
  }
  if (path === '/admin') {
    return { view: 'admin' };
  }
  const cardMatch = path.match(/^\/card\/([a-zA-Z0-9_-]+)$/);
  if (cardMatch) {
    return { view: 'card', cardToken: cardMatch[1] };
  }
  return { view: 'landing' };
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());
  const [lang, setLang] = useState<LanguageCode>('en');
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = t.dir;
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
        // Fallback to Dish Barbershop default settings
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

  if (route.view === 'register') {
    return (
      <RegisterPage
        settings={settings}
        t={t}
        onBack={() => navigate('/', { view: 'landing' })}
        onRegistered={(customer) => {
          navigate(`/card/${customer.cardToken}`, { view: 'card', cardToken: customer.cardToken });
        }}
      />
    );
  }

  if (route.view === 'card') {
    return (
      <CustomerCardView
        cardToken={route.cardToken}
        isDemo={false}
        lang={lang}
        t={t}
        onBackHome={() => navigate('/', { view: 'landing' })}
      />
    );
  }

  if (route.view === 'admin') {
    return (
      <AdminDashboard
        authReady={authReady}
        authUser={authUser}
        t={t}
        onBackHome={() => navigate('/', { view: 'landing' })}
        onOpenCustomerCard={(cardToken) => {
          navigate(`/card/${cardToken}`, { view: 'card', cardToken });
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
      onGoRegister={() => navigate('/register', { view: 'register' })}
      onGoAdmin={() => navigate('/admin', { view: 'admin' })}
    />
  );
}
