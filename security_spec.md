# Firestore Security Specification (Mafiya — Tungi Shahar)

## 1. Data Invariants
- Secret game state (roles, night kill votes, doctor targets, mafia chat) is **never** written to Firestore by clients; it resides strictly in the authoritative Node.js server engine.
- `/users/{userId}` can only be read, created, and updated by the verified owning user (`request.auth.uid == userId`).
- `/users/{userId}/matches/{matchId}` requires the parent `/users/{userId}` document to exist (Master Gate), is immutable once created, and can only be read/listed by the owning user.
- `/rooms/{roomCode}` holds only public room lifecycle metadata (`status`, `playerCount`, `maxPlayers`, `hostUid`). Only the verified host can create, update, or delete their own room. Once `status == 'finished'`, no further updates are allowed (terminal state lock).
- `/test/connection` allows read-only connectivity checks; writes are denied.

## 2. The "Dirty Dozen" Attack Payloads (All MUST return PERMISSION_DENIED)
1. **Cross-user profile read**: User B attempts `get /users/userA`.
2. **Shadow field on profile create**: User A creates `/users/userA` with extra `isAdmin: true`.
3. **Owner spoofing**: User A creates `/users/userA` with `ownerId: "userB"`.
4. **Unverified email write**: Unverified token (`email_verified: false`) creates `/users/userA`.
5. **Oversized nickname**: User A updates `/users/userA` with `name: "A".repeat(200)`.
6. **Fake timestamp**: User A creates `/users/userA` with client-supplied `createdAt: 2020-01-01`.
7. **Orphaned match record**: User A creates `/users/userA/matches/m1` before `/users/userA` exists.
8. **Invalid role injection**: User A creates match record with `role: "don"` or `role: "detective"`.
9. **Mutating match history**: User A attempts `update /users/userA/matches/m1` to change `won: true`.
10. **Non-host room tamper**: User B updates `/rooms/ABC123` belonging to `hostUid: userA`.
11. **Post-finish room reopen**: Host updates `/rooms/ABC123` when `status` is already `'finished'`.
12. **Secret role shadow field in room**: Host adds `roles: { userA: "mafia" }` to `/rooms/ABC123`.
