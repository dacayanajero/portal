# Database Backup and Recovery

## 1. Purpose and scope

This document describes the manual logical backup procedure for the RTU Pasig Academic Services Portal's Supabase PostgreSQL database. It supports Phase 6, Section 6.5 of the capstone deployment documentation.

The procedure uses native PostgreSQL command-line tools on Windows, without Docker, WSL, virtualization, BIOS changes, or a paid backup subscription. It exports the application's **public schema** (definitions and table data) into a custom-format archive. It does not change the deployed application or write to the source database.

This is a documented procedure, not proof that a backup or restoration has already been completed.

## 2. Prerequisites

- Authorized access to the Supabase project and its database credentials.
- PostgreSQL command-line tools (`pg_dump` and `pg_restore`), using a supported client version at least as recent as the source PostgreSQL major version (17 at the time of review).
- Internet connectivity and a secure, access-controlled backup location outside the repository.

In Windows PowerShell, locate the installed utility:

```powershell
Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter pg_dump.exe |
  Select-Object FullName
```

Set the path to the installed bin directory. Replace the example path with the actual path found above.

```powershell
$pgBin = "C:\Program Files\PostgreSQL\17\bin"
& "$pgBin\pg_dump.exe" --version
& "$pgBin\pg_restore.exe" --version
```

Use matching client utilities for export and archive inspection. Do not use an older pg_dump major version than the server.

## 3. Obtain the database connection

In the Supabase dashboard, open the RTU_Scheduling project and select **Connect → Direct (connection string) → Session pooler**. View the connection parameters. Use the session-mode endpoint, not the transaction-mode endpoint.

Copy the host and username from the dashboard. The session pooler normally uses port 5432 and database postgres; verify both values. The database password is not the dashboard login password. Never put passwords, keys, or connection strings containing credentials into source code or this public repository.

## 4. Create a manual backup

Run the following in PowerShell on an authorized workstation. Keep the backup outside the Git working tree and in encrypted, access-controlled storage.

```powershell
$backupDir = Join-Path $HOME "RTU_Backup"
New-Item -ItemType Directory -Force $backupDir | Out-Null
Set-Location $backupDir

$dbHost = Read-Host "Session pooler host"
$dbUser = Read-Host "Session pooler username"
$env:PGSSLMODE = "require"
$backup = "RTU_Database_$(Get-Date -Format yyyyMMdd_HHmmss).backup"

& "$pgBin\pg_dump.exe" -h $dbHost -p 5432 -U $dbUser -d postgres -W --schema=public --format=custom --verbose --file=$backup
if ($LASTEXITCODE -ne 0) {
    throw "Backup failed. Do not treat the partial archive as a valid backup."
}
```

Enter the database password at the PostgreSQL password prompt. It is not echoed. Adjust the port or database name if the dashboard shows different values. TLS is required by the command; for server identity verification configure the trusted CA and use verify-full as described in the provider's SSL documentation.

The timestamped archive avoids overwriting older backups. Review all warnings. A file created by a failed export must not be treated as recoverable.

## 5. Verify the archive

Run in the same PowerShell session after a successful export:

```powershell
$file = Get-Item $backup -ErrorAction Stop
if ($file.Length -le 0) { throw "Empty backup archive." }

& "$pgBin\pg_restore.exe" --list $file.FullName
if ($LASTEXITCODE -ne 0) { throw "Archive listing failed." }

$file | Select-Object Name, Length, LastWriteTime
Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256
```

An archive listing checks that the archive catalog can be read; it does not prove that every record can be restored. Keep the checksum privately with the backup and verify it before recovery.

For capstone evidence, capture only the filename, nonzero size, timestamp, and successful verification status. Do not include table contents, student identifiers, account credentials, or passwords.

Suggested figure caption: *Manual Database Backup Using PostgreSQL pg_dump.*

## 6. Recovery procedure

**Never test restoration against the live production database.** A public-schema archive is not a complete Supabase disaster recovery image. Before a recovery exercise:

1. Select a separate, authorized and access-restricted recovery environment with a compatible PostgreSQL version, extensions, required roles, and Supabase-managed dependencies. Use a fresh compatible target and review existing objects for conflicts.
2. Verify the archive checksum and inspect the archive catalog. Review exported definitions before execution; restore only trusted archives.
3. Prepare dependencies such as Auth user references, role grants, and extension schemas separately. The public schema alone does not recreate these dependencies.
4. Restore only after confirming the destination is isolated. Use the following example with the recovery target's own host, port, username, and database name, never the production connection values:

```powershell
$testHost = Read-Host "ISOLATED recovery host"
$testUser = Read-Host "ISOLATED recovery username"
$testPort = Read-Host "ISOLATED recovery port"
$testDb = Read-Host "ISOLATED recovery database"
& "$pgBin\pg_restore.exe" -h $testHost -p $testPort -U $testUser -d $testDb -W --single-transaction --exit-on-error --verbose $backup
if ($LASTEXITCODE -ne 0) { throw "Recovery test failed." }
```

This example assumes the target is already prepared and compatible. Do not add destructive flags such as --clean to bypass conflicts. If restore fails, resolve missing dependencies or target conflicts in isolation before retrying. Do not weaken production access controls.

5. Compare expected table structures and record counts from the backup period, verify primary and foreign keys, RLS policies and grants, and test student/staff access and key workflows using approved test accounts.
6. Record the outcome, date, and any errors. A successful archive export or listing is not a completed recovery test. Production recovery requires a separate authorized plan and approval.

## 7. Backup schedule and security

Recommended practice: create a backup weekly and before significant database changes; retain dated copies according to the team's approved retention policy. Keep an encrypted independent copy, restrict access to authorized maintainers, and securely dispose of expired backups. A custom-format archive is not inherently encrypted at rest.

Do not commit .backup, .dump, exported SQL containing live records, credentials, or other private backup artifacts to GitHub. GitHub preserves source code and schema script history, not live database data.

## 8. Limitations and status

- Scope: public-schema logical export, not a full platform backup or point-in-time recovery.
- Supabase Auth records, managed schemas, storage objects/files, cluster-level roles, project configuration, and secrets require separate approved backup and recovery arrangements. Cross-schema references may prevent standalone restoration.
- Backup execution and recovery testing have not been independently verified as of this documentation change. Record actual outcomes after each authorized operation.
- No application source, database settings, or live records are modified by adding this document.

## References

- [PostgreSQL pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html)
- [PostgreSQL pg_restore](https://www.postgresql.org/docs/current/app-pgrestore.html)
- [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres)
