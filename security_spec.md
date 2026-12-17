# Security Specification — Justus ShiftDesk

## Data Invariants
1. Every `outletConfigs` and `schedules` document resides strictly under `/users/{userId}/...` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. Every document ID (`userId`, `outletId`, `scheduleId`) must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).
3. `ownerId` must always equal `request.auth.uid` on create and remain immutable on update.
4. `updatedAt` must always equal `request.time` (server timestamp).
5. All string fields enforce explicit `.size()` bounds matching `firebase-blueprint.json`.
6. All arrays (`divisionQuotas <= 30`, `shifts <= 15`) are strictly bounded in size.
7. Shadow/ghost fields are blocked via `keys().hasAll(...)` + `keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update.

## Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/{userId}/schedules/{scheduleId}`
2. Verified user attempting to read or write another user's `/users/{otherUserId}/schedules/{scheduleId}`
3. Unverified email user (`email_verified: false`) attempting write
4. Spoofed `ownerId` not matching `request.auth.uid`
5. Oversized `outletId` (> 64 chars) or invalid characters (`../etc`)
6. Shadow field injection (`isAdmin: true`) on `OutletConfig` or `DailySchedule`
7. Client-forged `updatedAt` timestamp not equal to `request.time`
8. Negative `staffInCharge`, `casualCount`, or `totalMp` values
9. Unbounded `divisionQuotas` array (> 30 entries) or `shifts` array (> 15 entries)
10. Oversized `notes` string (> 500 chars)
11. Mutating immutable `ownerId` or `scheduleId` during update
12. Invalid `dateKey` pattern (e.g. `not-a-date`)
