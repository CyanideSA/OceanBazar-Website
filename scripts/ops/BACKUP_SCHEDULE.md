# BloomingBuy backup schedule (ops)

# Hetzner / Windows host: register a daily Task Scheduler job, e.g.:
#   schtasks /Create /TN "BloomingBuy-Daily-Backup" /SC DAILY /ST 02:30 /TR "powershell -File D:\path\to\scripts\ops\backup-all.ps1"
#
# Linux cron example:
#   30 2 * * * /usr/bin/pwsh /opt/bloomingbuy/scripts/ops/backup-all.ps1 >> /var/log/bloomingbuy-backup.log 2>&1
#
# Monthly: restore a dump to staging with scripts/ops/restore-postgres.ps1 and verify admin login + a product list.
#
# Admin 2FA: never set ADMIN_2FA_ONBOARDING_BYPASS=true in production (bypass is already gated to NODE_ENV!==production).
