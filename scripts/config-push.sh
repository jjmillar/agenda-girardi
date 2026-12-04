#!/usr/bin/env bash
# Sube la configuración de Auth (correos, SMTP) a Supabase. La clave de envío se lee de ~/.secrets, nunca del repo.
set -euo pipefail
cd "$(dirname "$0")/.."
RESEND_SMTP_KEY=$(grep "^RESEND_SMTP_KEY=" "$HOME/.secrets/agenda-girardi.env" | cut -d= -f2- | tr -d '\r')
export RESEND_SMTP_KEY
npx supabase config push --yes
