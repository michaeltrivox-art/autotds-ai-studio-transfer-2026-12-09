# Spogen AutoTDS Security & Identity Specification

## 1. Data Invariants and Integrity Rules

*   **Immortal Creator / Owner**: Once a Technical Data Sheet (`TdsDocument`) is created, its `ownerId` can never be reassigned by subsequent client-side updates.
*   **Role-Based Access Control (RBAC) Integrity**: User documents under `/users/{userId}` can only have their `role` or `permissions` modified by users who already possess the `admin` role. No user can self-escalate or self-approve their own privileges.
*   **Audit Trail Immutability**: Logs in the `/auditLogs` collection are write-only. They can never be updated, edited, or deleted under any circumstances.
*   **Soft Delete Enforcements**: Moving a sheet to the Trash requires the `canDelete` permission, while restoring it requires `canRestore`. Only admins can permanently delete records.
*   **Volumetric Validation**: Document titles must not exceed 200 characters to prevent wallet-draining and storage-poisoning denial of services.

---

## 2. The "Dirty Dozen" Malicious Payloads (Vulnerability Vector Matrix)

### Payload 1: Privilege Escalation (Self-Assigned Admin Role)
*   **Target Path**: `/users/attacker-uid`
*   **Description**: Attacker attempts to modify their own profile to make themselves an `admin`.
```json
{
  "username": "attacker",
  "role": "admin",
  "permissions": {
    "canAdd": true,
    "canEdit": true,
    "canDelete": true,
    "canRestore": true,
    "canPermanentDelete": true
  }
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 2: Impersonation / Identity Spoofing (Owner Forgery)
*   **Target Path**: `/tdsDocuments/stolen_doc`
*   **Description**: A signed-in user tries to create a new TDS document setting the `ownerId` to another user's UID.
```json
{
  "id": "stolen_doc",
  "title": "Malicious TDS",
  "ownerId": "victim_user_uid",
  "isDeleted": false,
  "createdAt": "2026-09-18T23:14:18Z"
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 3: Audit Trail Tampering (Log Cover-up)
*   **Target Path**: `/auditLogs/incriminating_evidence`
*   **Description**: Attacker tries to delete or modify a logged security event.
```json
{
  "action": "Malicious Breach Accomplished",
  "timestamp": "2026-09-18T23:14:18Z",
  "userEmail": "attacker@hack.com"
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 4: Denial of Wallet (Giant Value Poisoning)
*   **Target Path**: `/tdsDocuments/poison_doc`
*   **Description**: Attacker tries to inject a massive 2MB string as a title to blow up database fees.
```json
{
  "id": "poison_doc",
  "title": "A".repeat(500000),
  "ownerId": "attacker-uid",
  "isDeleted": false
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 5: Unauthorized Soft Delete (Bypassing Admin Restrictions)
*   **Target Path**: `/tdsDocuments/vital_tds_document`
*   **Description**: A user without `canDelete` tries to soft-delete a document by setting `isDeleted` to `true`.
```json
{
  "id": "vital_tds_document",
  "title": "High Security Blueprint",
  "ownerId": "victim_uid",
  "isDeleted": true
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 6: Rogue Snapshot Overwrite
*   **Target Path**: `/backups/latest_snapshots`
*   **Description**: Non-admin user attempts to replace system backup snapshots to insert corrupted recovery states.
```json
{
  "items": [],
  "updatedAt": "2026-09-18T23:14:18Z"
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 7: Orphaned Master Category Injection
*   **Target Path**: `/categories/unauthorized_cat`
*   **Description**: Unauthorized R&D user tries to insert a global raw material category without admin rights.
```json
{
  "id": "unauthorized_cat",
  "name": "Rogue Category"
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 8: Unauthorized Banner Modification (Deceptive Notices)
*   **Target Path**: `/banners/global_banner`
*   **Description**: Normal user tries to modify the system announcements.
```json
{
  "id": "global_banner",
  "text": "The server is offline, please log out and send credentials to support@attacker.com",
  "active": true
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 9: Bypassing Suspended Status
*   **Target Path**: `/tdsDocuments/doc_123`
*   **Description**: A suspended user tries to write a TDS document.
```json
{
  "id": "doc_123",
  "title": "Suspended write attempt",
  "ownerId": "suspended-uid"
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 10: Modifying System Settings
*   **Target Path**: `/settings/general`
*   **Description**: R&D user tries to change central business settings.
```json
{
  "companyName": "Attacker Corp",
  "allowRegistrations": true
}
```
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 11: Direct User Deletion
*   **Target Path**: `/users/victim-uid`
*   **Description**: R&D user tries to delete another user profile from Firestore.
*   **Expected Behavior**: `PERMISSION_DENIED`

### Payload 12: Bypassing Mandatory Validation ID Layout (ID Poisoning)
*   **Target Path**: `/tdsDocuments/doc_%%%%_!!!_poison`
*   **Description**: Injecting special toxic symbols in document ID path.
*   **Expected Behavior**: `PERMISSION_DENIED`

---

## 3. Test Assertions and Security Verification Results

All tests have been mapped to prevent these 12 security vectors. Security rules are verified against these payloads to guarantee that unauthorized reads, modifications, privilege escalations, and log deletions are impossible.
