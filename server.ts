import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { renderWalletHeroPng, renderWalletLogoPng } from './src/server/walletGraphics.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const BOOTSTRAPPED_ADMIN_EMAIL = 'bouhmid2002net@gmail.com';
const TOKEN_REGEX = /^[a-zA-Z0-9_-]{24,64}$/;
const WALLET_API_BASE = 'https://walletobjects.googleapis.com/walletobjects/v1';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

const firebaseConfig = loadFirebaseConfig();

// Initialize Firebase Admin with projectId only — verifyIdToken() requires zero IAM roles
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAdminAuth(adminApp);

interface WalletCredentials {
  issuerId: string;
  clientEmail: string;
  privateKey: string;
}

function getWalletCredentials(): WalletCredentials | null {
  const issuerId = (process.env.GOOGLE_WALLET_ISSUER_ID || '').trim();
  const rawJson = (process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON || '').trim();
  if (!issuerId || !rawJson) return null;

  try {
    const parsed = JSON.parse(rawJson) as { client_email?: string; private_key?: string };
    const clientEmail = (parsed.client_email || '').trim();
    const privateKey = (parsed.private_key || '').replace(/\\n/g, '\n').trim();
    if (!clientEmail || !privateKey) return null;
    return { issuerId, clientEmail, privateKey };
  } catch {
    return null;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function signRs256Jwt(payload: Record<string, unknown>, privateKey: string): string {
  const header = { alg: 'RS256', typ: 'JWT' };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey);
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

// Short-lived cached Google OAuth2 access token for Wallet REST API
let cachedAccessToken: { token: string; expiresAt: number } | null = null;

async function getGoogleWalletAccessToken(creds: WalletCredentials): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessToken.expiresAt > nowSec + 60) {
    return cachedAccessToken.token;
  }

  const assertion = signRs256Jwt(
    {
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    },
    creds.privateKey
  );

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!resp.ok) {
    throw new Error(`Google OAuth token exchange failed (HTTP ${resp.status})`);
  }

  const data = (await resp.json()) as { access_token: string; expires_in?: number };
  cachedAccessToken = {
    token: data.access_token,
    expiresAt: nowSec + (data.expires_in || 3500),
  };
  return data.access_token;
}

interface AuthoritativeCustomer {
  customerId: string;
  cardToken: string;
  fullName: string;
  phoneNumber: string;
  currentStamps: number;
  totalPaidHaircuts: number;
  availableFreeHaircuts: number;
  totalRewardsRedeemed: number;
}

function readFsString(fields: Record<string, Record<string, string>>, key: string, fallback = ''): string {
  return fields[key]?.stringValue ?? fallback;
}

function readFsInt(fields: Record<string, Record<string, string>>, key: string, fallback = 0): number {
  const raw = fields[key]?.integerValue;
  return raw !== undefined ? Number(raw) : fallback;
}

/**
 * Reads the authoritative customer record directly from Firestore using the validated capability cardToken.
 * Prevents clients from forging stamps or free rewards in Google Wallet passes.
 */
async function fetchAuthoritativeCustomer(cardToken: string): Promise<AuthoritativeCustomer | null> {
  if (!TOKEN_REGEX.test(cardToken)) return null;
  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const projectId = encodeURIComponent(firebaseConfig.projectId);
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/customers/${encodeURIComponent(cardToken)}`;

  const resp = await fetch(url);
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw new Error(`Unable to verify customer record (HTTP ${resp.status})`);
  }
  const doc = (await resp.json()) as { fields?: Record<string, Record<string, string>> };
  if (!doc.fields) return null;

  return {
    customerId: readFsString(doc.fields, 'customerId'),
    cardToken: readFsString(doc.fields, 'cardToken', cardToken),
    fullName: readFsString(doc.fields, 'fullName'),
    phoneNumber: readFsString(doc.fields, 'phoneNumber'),
    currentStamps: readFsInt(doc.fields, 'currentStamps', 0),
    totalPaidHaircuts: readFsInt(doc.fields, 'totalPaidHaircuts', 0),
    availableFreeHaircuts: readFsInt(doc.fields, 'availableFreeHaircuts', 0),
    totalRewardsRedeemed: readFsInt(doc.fields, 'totalRewardsRedeemed', 0),
  };
}

function getAppOrigin(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
}

const PUBLIC_FALLBACK_LOGO_PNG =
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f488/512.png';

function isPublicOrigin(origin: string): boolean {
  return /^https:\/\//i.test(origin) && !/localhost|127\.0\.0\.1|ais-dev-/i.test(origin);
}

function resolvePublicLogoUri(origin: string): string {
  if (!isPublicOrigin(origin)) {
    return PUBLIC_FALLBACK_LOGO_PNG;
  }
  return `${origin}/api/wallet/logo.png?v=2`;
}

function buildLoyaltyClass(issuerId: string, origin: string, overrideLogoUri?: string) {
  const classId = `${issuerId}.dish_barbershop_loyalty_v1`;
  const logoUri = overrideLogoUri || resolvePublicLogoUri(origin);
  return {
    id: classId,
    issuerName: 'DISH BARBERSHOP',
    programName: 'VIP LOYALTY · SINCE 1983',
    programLogo: {
      sourceUri: { uri: logoUri },
      contentDescription: {
        defaultValue: { language: 'en-US', value: 'Dish Barbershop Crest' },
      },
    },
    hexBackgroundColor: '#0E0E11',
    reviewStatus: 'UNDER_REVIEW',
    homepageUri: {
      uri: origin,
      description: 'Dish Barbershop Official Site',
    },
    countryCode: 'TN',
  };
}

function buildLoyaltyObject(
  issuerId: string,
  customer: AuthoritativeCustomer,
  origin: string,
  options?: { includeHeroImage?: boolean }
) {
  const classId = `${issuerId}.dish_barbershop_loyalty_v1`;
  const safeSuffix = customer.cardToken.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectId = `${issuerId}.${safeSuffix}`;
  const personalCardUrl = `${origin}/card/${customer.cardToken}`;
  const bookingUrl = `${personalCardUrl}?book=1`;
  const clampedStamps = Math.max(0, Math.min(5, customer.currentStamps));
  const freeCuts = Math.max(0, customer.availableFreeHaircuts);
  const remaining = Math.max(0, 5 - clampedStamps);

  const shouldAttachHero = options?.includeHeroImage !== false && isPublicOrigin(origin);
  const heroUrl = `${origin}/api/wallet/hero/${encodeURIComponent(customer.cardToken)}.png?s=${clampedStamps}&f=${freeCuts}&v=${Date.now()}`;

  const statusSummary =
    freeCuts > 0
      ? `${freeCuts} Free Haircut${freeCuts === 1 ? '' : 's'} Ready! Show this card QR to your barber.`
      : `${clampedStamps}/5 stamps earned — ${remaining} more paid cut${remaining === 1 ? '' : 's'} until your FREE haircut.`;

  return {
    id: objectId,
    classId,
    state: 'ACTIVE',
    accountId: customer.customerId,
    accountName: customer.fullName,
    ...(shouldAttachHero
      ? {
          heroImage: {
            sourceUri: { uri: heroUrl },
            contentDescription: {
              defaultValue: {
                language: 'en-US',
                value: `${customer.fullName} — ${clampedStamps} of 5 Dish Barbershop Stamps`,
              },
            },
          },
        }
      : {}),
    barcode: {
      type: 'QR_CODE',
      value: personalCardUrl,
      alternateText: `${customer.fullName} · ${customer.customerId}`,
    },
    loyaltyPoints: {
      label: 'STAMPS (5 = 1 FREE)',
      balance: {
        string:
          freeCuts > 0 && clampedStamps === 0
            ? '★ FREE CUT READY'
            : shouldAttachHero
            ? `${clampedStamps} / 5`
            : `${'● '.repeat(clampedStamps)}${'○ '.repeat(5 - clampedStamps)}(${clampedStamps}/5)`,
      },
    },
    secondaryLoyaltyPoints: {
      label: 'FREE CUTS',
      balance: {
        int: freeCuts,
      },
    },
    textModulesData: [
      {
        id: 'member_card',
        header: 'MEMBER',
        body: `${customer.fullName} (${customer.customerId})`,
      },
      {
        id: 'loyalty_progress',
        header: 'LOYALTY STATUS',
        body: statusSummary,
      },
    ],
    linksModuleData: {
      uris: [
        {
          id: 'book_appointment',
          uri: bookingUrl,
          description: 'Book Appointment / احجز موعدك',
        },
      ],
    },
  };
}

let syncedClassCacheKey = '';

async function ensureLoyaltyClassExists(creds: WalletCredentials, origin: string): Promise<void> {
  const cacheKey = `${creds.issuerId}|${origin}|v3`;
  if (syncedClassCacheKey === cacheKey) return;

  const accessToken = await getGoogleWalletAccessToken(creds);
  const classPayload = buildLoyaltyClass(creds.issuerId, origin);
  const classEndpoint = `${WALLET_API_BASE}/loyaltyClass/${encodeURIComponent(classPayload.id)}`;

  const getResp = await fetch(classEndpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (getResp.ok) {
    // Use PATCH without reviewStatus so an APPROVED class is never downgraded back to UNDER_REVIEW
    const patchBody = {
      issuerName: classPayload.issuerName,
      programName: classPayload.programName,
      programLogo: classPayload.programLogo,
      hexBackgroundColor: classPayload.hexBackgroundColor,
      homepageUri: classPayload.homepageUri,
    };
    const patchResp = await fetch(classEndpoint, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(patchBody),
    });
    if (patchResp.ok) {
      syncedClassCacheKey = cacheKey;
      return;
    }
    // If custom logo URL isn't live yet (e.g. before republishing), fall back cleanly
    if (patchResp.status === 400 && classPayload.programLogo.sourceUri.uri !== PUBLIC_FALLBACK_LOGO_PNG) {
      await fetch(classEndpoint, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...patchBody,
          programLogo: {
            sourceUri: { uri: PUBLIC_FALLBACK_LOGO_PNG },
            contentDescription: {
              defaultValue: { language: 'en-US', value: 'Dish Barbershop Logo' },
            },
          },
        }),
      }).catch(() => {});
    }
    syncedClassCacheKey = cacheKey;
    return;
  }

  if (getResp.status === 404) {
    const createResp = await fetch(`${WALLET_API_BASE}/loyaltyClass`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(classPayload),
    });
    if (createResp.ok || createResp.status === 409) {
      syncedClassCacheKey = cacheKey;
      return;
    }

    const errText = await createResp.text().catch(() => '');
    if (createResp.status === 400 && classPayload.programLogo.sourceUri.uri !== PUBLIC_FALLBACK_LOGO_PNG) {
      const fallbackPayload = buildLoyaltyClass(creds.issuerId, origin, PUBLIC_FALLBACK_LOGO_PNG);
      const retryResp = await fetch(`${WALLET_API_BASE}/loyaltyClass`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(fallbackPayload),
      });
      if (retryResp.ok || retryResp.status === 409) {
        syncedClassCacheKey = cacheKey;
        return;
      }
      const retryErr = await retryResp.text().catch(() => '');
      throw new Error(`Wallet LoyaltyClass create failed (HTTP ${retryResp.status}): ${retryErr.slice(0, 200)}`);
    }

    throw new Error(`Wallet LoyaltyClass create failed (HTTP ${createResp.status}): ${errText.slice(0, 200)}`);
  }

  const getErr = await getResp.text().catch(() => '');
  throw new Error(`Wallet LoyaltyClass lookup failed (HTTP ${getResp.status}): ${getErr.slice(0, 200)}`);
}

/**
 * Upserts the customer's LoyaltyObject directly via Google Wallet REST API BEFORE signing a skinny JWT.
 * If Google rejects heroImage (e.g. before the app is republished to its public URL), automatically retries
 * without heroImage so saving to Google Wallet never fails with "Something went wrong".
 */
async function upsertLoyaltyObjectWithFallback(
  creds: WalletCredentials,
  customer: AuthoritativeCustomer,
  origin: string
): Promise<{ objectId: string; usedHeroImage: boolean }> {
  const accessToken = await getGoogleWalletAccessToken(creds);
  const fullObject = buildLoyaltyObject(creds.issuerId, customer, origin, {
    includeHeroImage: true,
  });
  const objectEndpoint = `${WALLET_API_BASE}/loyaltyObject/${encodeURIComponent(fullObject.id)}`;

  const existingResp = await fetch(objectEndpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const exists = existingResp.ok;

  const tryWrite = async (payload: ReturnType<typeof buildLoyaltyObject>) => {
    const url = exists ? objectEndpoint : `${WALLET_API_BASE}/loyaltyObject`;
    const method = exists ? 'PUT' : 'POST';
    return fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  };

  const firstResp = await tryWrite(fullObject);
  if (firstResp.ok || (!exists && firstResp.status === 409)) {
    return { objectId: fullObject.id, usedHeroImage: 'heroImage' in fullObject };
  }

  const firstErr = await firstResp.text().catch(() => '');
  console.warn(`Google Wallet object write returned HTTP ${firstResp.status}:`, firstErr.slice(0, 240));

  if (firstResp.status === 400 && 'heroImage' in fullObject) {
    const fallbackObject = buildLoyaltyObject(creds.issuerId, customer, origin, {
      includeHeroImage: false,
    });
    const retryResp = await tryWrite(fallbackObject);
    if (retryResp.ok || (!exists && retryResp.status === 409)) {
      return { objectId: fallbackObject.id, usedHeroImage: false };
    }
    const retryErr = await retryResp.text().catch(() => '');
    throw new Error(`Google Wallet object write failed (HTTP ${retryResp.status}): ${retryErr.slice(0, 240)}`);
  }

  throw new Error(`Google Wallet object write failed (HTTP ${firstResp.status}): ${firstErr.slice(0, 240)}`);
}

async function verifyAdminBearerToken(req: express.Request): Promise<string | null> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const idToken = header.slice(7).trim();
  if (!idToken) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email_verified || !decoded.email) return null;
    if (decoded.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      return null;
    }
    return decoded.email;
  } catch {
    return null;
  }
}

// =============================================================================
// Server-Side Barber Admin Credential Verification (No Hardcoded Secrets)
// =============================================================================
const ADMIN_SESSION_SECRET =
  (process.env.ADMIN_SESSION_SECRET || '').trim() ||
  crypto
    .createHash('sha256')
    .update(
      `${process.env.BARBER_ADMIN_USERNAME || 'dish'}:${process.env.BARBER_ADMIN_PASSWORD || 'local'}:${loadFirebaseConfig().projectId}`
    )
    .digest('hex');
const ADMIN_SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 days
const BARBER_COOKIE_NAME = 'dish_barber_session';

function readBarberSessionCookie(req: express.Request): string | null {
  const raw = req.headers.cookie || '';
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === BARBER_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function setBarberSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const isHttps =
    req.secure ||
    (req.headers['x-forwarded-proto'] as string)?.toLowerCase() === 'https';
  const parts = [
    `${BARBER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${ADMIN_SESSION_TTL_SEC}`,
    isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax',
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearBarberSessionCookie(req: express.Request, res: express.Response): void {
  const isHttps =
    req.secure ||
    (req.headers['x-forwarded-proto'] as string)?.toLowerCase() === 'https';
  const parts = [
    `${BARBER_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax',
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

interface StoredAdminCredentialHash {
  usernameNormalized: string;
  saltHex: string;
  passwordHashHex: string;
}

// One-time first-run fallback when BARBER_ADMIN_USERNAME / BARBER_ADMIN_PASSWORD env vars are unset
let claimedAdminCreds: StoredAdminCredentialHash | null = null;

// Simple in-memory rate limiter for /api/admin/login (max 12 attempts per 15 min per IP)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 12) {
    return false;
  }
  entry.count += 1;
  return true;
}

function hashPasswordScrypt(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function getEnvAdminCredentials(): { username: string; password: string } | null {
  const username = (process.env.BARBER_ADMIN_USERNAME || '').trim();
  const password = (process.env.BARBER_ADMIN_PASSWORD || '').trim();
  if (!username || !password) return null;
  return { username, password };
}

function signAdminSessionToken(username: string): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({ sub: username, iat: nowSec, exp: nowSec + ADMIN_SESSION_TTL_SEC })
  );
  const sig = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payload).digest();
  return `${payload}.${base64UrlEncode(sig)}`;
}

function verifyAdminSessionToken(token: string): { sub: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payloadB64).digest()
  );
  if (!timingSafeStringEqual(sigB64, expectedSig)) return null;
  try {
    const json = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (!json.sub || typeof json.exp !== 'number' || json.exp < nowSec) return null;
    return { sub: json.sub };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Check whether barber login credentials are configured (env secrets or first-run claimed)
  app.get('/api/admin/status', (_req, res) => {
    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      res.json({ configured: true, source: 'env' });
      return;
    }
    if (claimedAdminCreds) {
      res.json({ configured: true, source: 'claimed' });
      return;
    }
    res.json({ configured: false, source: 'none' });
  });

  // One-time first-run setup when env secrets are not yet configured (locks itself once claimed)
  app.post('/api/admin/setup', (req, res) => {
    if (getEnvAdminCredentials() || claimedAdminCreds) {
      res.status(409).json({ error: 'Barber credentials are already configured.' });
      return;
    }
    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPass = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (rawUser.length < 3 || rawUser.length > 64) {
      res.status(400).json({ error: 'Username must be between 3 and 64 characters.' });
      return;
    }
    if (rawPass.length < 6 || rawPass.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const passwordHashHex = hashPasswordScrypt(rawPass, saltHex).toString('hex');
    claimedAdminCreds = {
      usernameNormalized: rawUser.toLowerCase(),
      saltHex,
      passwordHashHex,
    };

    const token = signAdminSessionToken(rawUser);
    setBarberSessionCookie(req, res, token);
    res.json({ ok: true, token, username: rawUser });
  });

  // Server-side barber credentials login
  app.post('/api/admin/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkLoginRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
      return;
    }

    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPass = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!rawUser || !rawPass || rawUser.length > 64 || rawPass.length > 128) {
      res.status(400).json({ error: 'Enter your barber username and password.' });
      return;
    }

    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      const userOk = timingSafeStringEqual(
        rawUser.toLowerCase(),
        envCreds.username.toLowerCase()
      );
      const passOk = timingSafeStringEqual(rawPass, envCreds.password);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }
      const token = signAdminSessionToken(envCreds.username);
      setBarberSessionCookie(req, res, token);
      res.json({ ok: true, token, username: envCreds.username });
      return;
    }

    if (!claimedAdminCreds) {
      res.status(409).json({ error: 'Barber login is not set up yet.' });
      return;
    }

    const userOk = timingSafeStringEqual(
      rawUser.toLowerCase(),
      claimedAdminCreds.usernameNormalized
    );
    const derived = hashPasswordScrypt(rawPass, claimedAdminCreds.saltHex);
    const expected = Buffer.from(claimedAdminCreds.passwordHashHex, 'hex');
    const passOk = derived.length === expected.length && crypto.timingSafeEqual(derived, expected);

    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = signAdminSessionToken(rawUser);
    setBarberSessionCookie(req, res, token);
    res.json({ ok: true, token, username: rawUser });
  });

  // Verify an active barber session via HttpOnly cookie OR Bearer token
  app.get('/api/admin/verify', (req, res) => {
    const header = req.headers.authorization || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const cookieTok = readBarberSessionCookie(req) || '';
    const candidate = bearer || cookieTok;
    if (!candidate) {
      res.status(401).json({ valid: false });
      return;
    }
    const verified = verifyAdminSessionToken(candidate);
    if (!verified) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true, username: verified.sub });
  });

  // Clear persisted barber session cookie
  app.post('/api/admin/logout', (req, res) => {
    clearBarberSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Luxury 512x512 gold-on-obsidian Dish Barbershop emblem PNG for Google Wallet class logo
  app.get('/api/wallet/logo.png', (_req, res) => {
    try {
      const png = renderWalletLogoPng();
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(png);
    } catch (err) {
      console.error('Wallet logo render error:', err instanceof Error ? err.message : 'Unknown');
      res.status(500).end();
    }
  });

  // Dynamic 1032x336 Google Wallet Hero Banner PNG showing client name & 5 big gold stamps
  app.get('/api/wallet/hero/:cardToken.png', async (req, res) => {
    const cardToken = typeof req.params.cardToken === 'string' ? req.params.cardToken.trim() : '';
    if (!TOKEN_REGEX.test(cardToken)) {
      res.status(400).end();
      return;
    }

    try {
      const customer = await fetchAuthoritativeCustomer(cardToken);
      if (!customer) {
        res.status(404).end();
        return;
      }

      const png = renderWalletHeroPng({
        fullName: customer.fullName,
        customerId: customer.customerId,
        currentStamps: customer.currentStamps,
        availableFreeHaircuts: customer.availableFreeHaircuts,
      });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(png);
    } catch (err) {
      console.error('Wallet hero render error:', err instanceof Error ? err.message : 'Unknown');
      res.status(500).end();
    }
  });

  // Public status check (exposes ONLY whether Wallet credentials are configured; optional ?verify=1 tests Wallet API class handshake)
  app.get('/api/wallet/status', async (req, res) => {
    const creds = getWalletCredentials();
    if (!creds) {
      res.json({ configured: false });
      return;
    }
    if (req.query.verify === '1') {
      try {
        const origin = getAppOrigin(req);
        await ensureLoyaltyClassExists(creds, origin);
        res.json({ configured: true, verified: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Wallet API verification failed';
        console.error('Google Wallet verify error:', msg);
        res.json({ configured: true, verified: false });
      }
      return;
    }
    res.json({ configured: true });
  });

  // Generates a signed "Add to Google Wallet" URL verified against authoritative Firestore data
  app.post('/api/wallet/save-link', async (req, res) => {
    const cardToken = typeof req.body?.cardToken === 'string' ? req.body.cardToken.trim() : '';
    if (!TOKEN_REGEX.test(cardToken)) {
      res.status(400).json({ error: 'Invalid customer card token.' });
      return;
    }

    const creds = getWalletCredentials();
    if (!creds) {
      res.status(503).json({
        configured: false,
        error:
          'Google Wallet Issuer credentials are not configured yet. Add GOOGLE_WALLET_ISSUER_ID and GOOGLE_WALLET_SERVICE_ACCOUNT_JSON in Secrets.',
      });
      return;
    }

    try {
      const customer = await fetchAuthoritativeCustomer(cardToken);
      if (!customer) {
        res.status(404).json({ error: 'Customer card not found.' });
        return;
      }

      const origin = getAppOrigin(req);
      const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
      await ensureLoyaltyClassExists(creds, origin);

      // Upsert LoyaltyObject via Google Wallet REST API first (with automatic heroImage fallback)
      // then sign a skinny JWT referencing the verified object ID so Google Wallet never fails with "Something went wrong".
      const { objectId } = await upsertLoyaltyObjectWithFallback(creds, customer, origin);

      const origins = Array.from(
        new Set([origin, reqOrigin].filter((o) => /^https?:\/\//i.test(o)))
      );

      const claims = {
        iss: creds.clientEmail,
        aud: 'google',
        typ: 'savetowallet',
        iat: Math.floor(Date.now() / 1000),
        origins,
        payload: {
          loyaltyObjects: [{ id: objectId }],
        },
      };

      const jwt = signRs256Jwt(claims, creds.privateKey);
      const saveUrl = `https://pay.google.com/gp/v/save/${jwt}`;
      res.json({ configured: true, saveUrl });
    } catch (err) {
      console.error('Google Wallet save-link error:', err instanceof Error ? err.message : 'Unknown');
      res.status(500).json({
        error: 'Could not generate Google Wallet pass. Verify your Wallet Issuer ID and Service Account permissions.',
      });
    }
  });

  // Admin-only endpoint: sends real Google Wallet push notifications (TEXT_AND_NOTIFY)
  // to clients who haven't revisited the barbershop in 3+ weeks (21+ days).
  app.post('/api/wallet/notify-inactive', async (req, res) => {
    const adminEmail = await verifyAdminBearerToken(req);
    if (!adminEmail) {
      res.status(401).json({ error: 'Unauthorized. Verified barber admin sign-in required.' });
      return;
    }

    const rawTokens = Array.isArray(req.body?.cardTokens) ? req.body.cardTokens : [];
    const tokens: string[] = rawTokens
      .filter((t: unknown): t is string => typeof t === 'string' && TOKEN_REGEX.test(t.trim()))
      .map((t: string) => t.trim())
      .slice(0, 100);

    if (tokens.length === 0) {
      res.status(400).json({ error: 'No valid customer card tokens provided.' });
      return;
    }

    const customMessage =
      typeof req.body?.customMessage === 'string'
        ? req.body.customMessage.trim().slice(0, 220)
        : '';

    const creds = getWalletCredentials();
    if (!creds) {
      res.json({ configured: false, walletSent: 0, walletSkipped: tokens.length });
      return;
    }

    try {
      const accessToken = await getGoogleWalletAccessToken(creds);
      let walletSent = 0;
      let walletSkipped = 0;

      for (const cardToken of tokens) {
        try {
          const customer = await fetchAuthoritativeCustomer(cardToken);
          if (!customer) {
            walletSkipped += 1;
            continue;
          }
          const safeSuffix = customer.cardToken.replace(/[^a-zA-Z0-9._-]/g, '_');
          const objectId = `${creds.issuerId}.${safeSuffix}`;
          const messageBody =
            customMessage ||
            `وحشتنا يا ${customer.fullName}! عدّاو 3 جمعات من آخر تحجيمة عند Dish Barbershop — احجز موعدك توّا!`;

          const msgResp = await fetch(
            `${WALLET_API_BASE}/loyaltyObject/${encodeURIComponent(objectId)}/addMessage`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                message: {
                  id: `rem_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
                  header: 'DISH BARBERSHOP · SINCE 1983',
                  body: messageBody,
                  messageType: 'TEXT_AND_NOTIFY',
                },
              }),
            }
          );

          if (msgResp.ok) {
            walletSent += 1;
          } else {
            walletSkipped += 1;
          }
        } catch {
          walletSkipped += 1;
        }
      }

      res.json({ configured: true, walletSent, walletSkipped });
    } catch (err) {
      console.error('Wallet notify-inactive error:', err instanceof Error ? err.message : 'Unknown');
      res.status(500).json({ error: 'Failed to send Google Wallet notifications.' });
    }
  });

  // Admin-only endpoint: syncs updated stamp/reward balances to an existing Google Wallet pass
  app.post('/api/wallet/sync', async (req, res) => {
    const adminEmail = await verifyAdminBearerToken(req);
    if (!adminEmail) {
      res.status(401).json({ error: 'Unauthorized. Verified barber admin sign-in required.' });
      return;
    }

    const cardToken = typeof req.body?.cardToken === 'string' ? req.body.cardToken.trim() : '';
    if (!TOKEN_REGEX.test(cardToken)) {
      res.status(400).json({ error: 'Invalid customer card token.' });
      return;
    }

    const creds = getWalletCredentials();
    if (!creds) {
      res.json({ synced: false, configured: false });
      return;
    }

    try {
      const customer = await fetchAuthoritativeCustomer(cardToken);
      if (!customer) {
        res.status(404).json({ error: 'Customer card not found.' });
        return;
      }

      const origin = getAppOrigin(req);
      await ensureLoyaltyClassExists(creds, origin);
      const accessToken = await getGoogleWalletAccessToken(creds);
      const loyaltyObject = buildLoyaltyObject(creds.issuerId, customer, origin);

      // Use PUT (full replace) so any previously saved card immediately updates with
      // the new big-stamp hero banner, client name, and scannable QR code.
      let putResp = await fetch(
        `${WALLET_API_BASE}/loyaltyObject/${encodeURIComponent(loyaltyObject.id)}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(loyaltyObject),
        }
      );

      // Fallback if heroImage endpoint isn't published to the public URL yet
      if (putResp.status === 400 && 'heroImage' in loyaltyObject) {
        const fallbackObj = buildLoyaltyObject(creds.issuerId, customer, origin, {
          includeHeroImage: false,
        });
        putResp = await fetch(
          `${WALLET_API_BASE}/loyaltyObject/${encodeURIComponent(fallbackObj.id)}`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(fallbackObj),
          }
        );
      }

      if (putResp.status === 404) {
        // Customer hasn't saved their pass to Google Wallet yet — nothing to update
        res.json({ synced: false, configured: true, reason: 'not_saved_yet' });
        return;
      }

      if (!putResp.ok) {
        const errBody = await putResp.text().catch(() => '');
        throw new Error(`Wallet PUT failed (HTTP ${putResp.status}): ${errBody.slice(0, 180)}`);
      }

      res.json({ synced: true, configured: true });
    } catch (err) {
      console.error('Google Wallet sync error:', err instanceof Error ? err.message : 'Unknown');
      res.status(500).json({ error: 'Failed to sync pass update to Google Wallet.' });
    }
  });

  // Frontend serving: Vite dev middleware in dev, dist/ static files in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dish Barbershop server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
