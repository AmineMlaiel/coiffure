# Dish Barbershop — Barber Smart Card Security Specification

## 1. Data Invariants

1. **Barber Admin Authority**: Only verified Firebase-authenticated admins (`request.auth.token.email_verified == true` and either bootstrapped owner email or document in `/admins/{uid}`) may list customers, award stamps, redeem rewards, confirm/reject/cancel/complete appointments, modify availability, block slots, or read global PII collections.
2. **Customer PII Isolation**: The `/customers`, `/appointments`, `/visits`, `/rewards`, `/correctionRequests`, and `/auditLogs` top-level collections forbid unauthenticated or non-admin `list` operations. A customer can ONLY read their own card via exact `get` on `/customers/{cardToken}` where `cardToken` is an unpredictable 32+ character capability token.
3. **Zero-Counter Registration**: Self-registered customers via `/register` MUST initialize `totalPaidHaircuts == 0`, `currentStamps == 0`, `availableFreeHaircuts == 0`, `totalRewardsEarned == 0`, `totalRewardsRedeemed == 0`, and `createdAt == request.time`.
4. **Immutable Customer Loyalty State**: Customers cannot `update` or `delete` `/customers/{cardToken}`, `/customers/{cardToken}/visits/{visitId}`, or `/customers/{cardToken}/rewards/{rewardId}`.
5. **Atomic Double-Booking Prevention**: Customer bookings must atomically create `/slotLocks/{slotKey}` (`status == 'pending'`), `/appointments/{appointmentId}` (`status == 'pending'`, `bookingSource == 'customer'`), and `/customers/{cardToken}/appointments/{appointmentId}` verified via `existsAfter(...)`.
6. **PII-Free Slot Locks**: `/slotLocks/{slotKey}` stores ONLY `slotKey`, `date`, `startTime`, `endTime`, `status`, `appointmentId`, `blockReason`, and `createdAt` — never names, phone numbers, or `cardToken`.
7. **Immutable Audit Trail**: `/auditLogs/{logId}` records can only be created by verified admins with `createdAt == request.time` and can never be updated or deleted.

## 2. The "Dirty Dozen" Adversarial Payloads

All 12 payloads below MUST evaluate to `PERMISSION_DENIED`:

1. **Self-Stamped Registration**: Customer creates `/customers/c_123456789012345678901234` with `currentStamps: 5, availableFreeHaircuts: 1`.
2. **Shadow Field Injection on Registration**: Customer creates `/customers/c_123456789012345678901234` with extra field `isAdmin: true`.
3. **Customer Self-Update of Stamps**: Unauthenticated or non-admin user updates `/customers/{cardToken}` setting `currentStamps: 5`.
4. **Customer Scraping PII**: Non-admin user executes `list` on `/customers` or `/appointments`.
5. **Customer Self-Confirming Appointment**: Customer creates `/appointments/appt_1` with `status: 'confirmed'` instead of `'pending'`.
6. **Orphaned Appointment Without Slot Lock**: Customer creates `/appointments/appt_1` with `status: 'pending'` without atomically creating `/slotLocks/{slotKey}`.
7. **Customer Forging Visit Record**: Customer creates `/customers/{cardToken}/visits/v_fake` with `visitType: 'paid_haircut'`.
8. **Customer Self-Redeeming Reward**: Customer updates `/customers/{cardToken}/rewards/r_1` setting `status: 'redeemed'`.
9. **Spoofed Unverified Admin Email**: Authenticated user with `email: 'bouhmid2002net@gmail.com'` and `email_verified: false` attempts to list `/customers`.
10. **ID Poisoning / Oversized Payload**: Attacker creates `/customers/{1500_char_id}` or passes a 5000-char `fullName`.
11. **Backdated Timestamp Tampering**: Client submits `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
12. **Audit Log Deletion / Tampering**: Even an admin attempts to `update` or `delete` an existing `/auditLogs/{logId}` entry.
