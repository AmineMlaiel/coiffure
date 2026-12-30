/**
 * Security Rule Verification Spec for Dish Barbershop — Barber Smart Card
 * Documents the Dirty Dozen adversarial payloads and expected PERMISSION_DENIED outcomes
 * against firestore.rules when executed under @firebase/rules-unit-testing.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  actor: 'anonymous' | 'unverified_spoof_admin' | 'non_admin_user' | 'verified_admin';
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_SECURITY_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Self-Stamped Customer Registration',
    actor: 'anonymous',
    operation: 'create',
    path: '/customers/c_aaaaaaaaaaaaaaaaaaaaaaaaaa',
    payload: {
      customerId: 'DSH-9999',
      cardToken: 'c_aaaaaaaaaaaaaaaaaaaaaaaaaa',
      fullName: 'Malicious Client',
      phoneNumber: '+216 55 000 000',
      totalPaidHaircuts: 5,
      currentStamps: 5,
      availableFreeHaircuts: 1,
      totalRewardsEarned: 1,
      totalRewardsRedeemed: 0,
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidCustomerInitialCounters(incoming())',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Registration',
    actor: 'anonymous',
    operation: 'create',
    path: '/customers/c_bbbbbbbbbbbbbbbbbbbbbbbbbb',
    payload: {
      customerId: 'DSH-8888',
      cardToken: 'c_bbbbbbbbbbbbbbbbbbbbbbbbbb',
      fullName: 'Shadow Client',
      phoneNumber: '+216 55 111 111',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidCustomer -> data.keys().hasOnly([...])',
  },
  {
    id: 3,
    name: 'Customer Self-Updating Stamps',
    actor: 'non_admin_user',
    operation: 'update',
    path: '/customers/c_validtoken1234567890123456',
    payload: { currentStamps: 5 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow update: if isAdmin() && ...',
  },
  {
    id: 4,
    name: 'Unauthenticated Scraping of Customer PII',
    actor: 'anonymous',
    operation: 'list',
    path: '/customers',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow list: if isAdmin()',
  },
  {
    id: 5,
    name: 'Customer Self-Confirming Appointment',
    actor: 'anonymous',
    operation: 'create',
    path: '/appointments/appt_fake_confirm',
    payload: {
      appointmentId: 'appt_fake_confirm',
      slotKey: '2027-01-15_10-00',
      status: 'confirmed',
      bookingSource: 'customer',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "incoming().status == 'pending' && existsAfter(slotLocks/...)",
  },
  {
    id: 6,
    name: 'Orphaned Appointment Without Slot Lock',
    actor: 'anonymous',
    operation: 'create',
    path: '/appointments/appt_no_lock',
    payload: {
      appointmentId: 'appt_no_lock',
      slotKey: '2027-01-15_11-00',
      status: 'pending',
      bookingSource: 'customer',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'existsAfter(/databases/$(database)/documents/slotLocks/$(incoming().slotKey))',
  },
  {
    id: 7,
    name: 'Customer Forging Haircut Visit Record',
    actor: 'non_admin_user',
    operation: 'create',
    path: '/customers/c_validtoken1234567890123456/visits/visit_forged',
    payload: { visitType: 'paid_haircut', stampEarned: 1 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow create: if isAdmin() && ...',
  },
  {
    id: 8,
    name: 'Customer Self-Redeeming Free Reward',
    actor: 'non_admin_user',
    operation: 'update',
    path: '/customers/c_validtoken1234567890123456/rewards/rew_1',
    payload: { status: 'redeemed' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow update: if isAdmin() && ...',
  },
  {
    id: 9,
    name: 'Unverified Email Spoofing Admin',
    actor: 'unverified_spoof_admin',
    operation: 'list',
    path: '/appointments',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerified() -> request.auth.token.email_verified == true',
  },
  {
    id: 10,
    name: 'ID Poisoning / Oversized Document ID',
    actor: 'anonymous',
    operation: 'create',
    path: `/customers/${'x'.repeat(200)}`,
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidToken(cardToken) -> token.size() <= 64',
  },
  {
    id: 11,
    name: 'Backdated Client Timestamp Forgery',
    actor: 'anonymous',
    operation: 'create',
    path: '/customers/c_cccccccccccccccccccccccccc',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 12,
    name: 'Admin Tampering With Immutable Audit Log',
    actor: 'verified_admin',
    operation: 'delete',
    path: '/auditLogs/log_001',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow update, delete: if false;',
  },
];
