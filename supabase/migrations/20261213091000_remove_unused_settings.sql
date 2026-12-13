-- Remove settings nothing reads any more. jobs.al takes payments through PayPal,
-- so the old Stripe keys (including a secret key) should not sit in the database.
DELETE FROM public.admin_settings
WHERE key IN ('stripe_secret_key', 'stripe_publishable_key', 'stripe_webhook_secret',
              'smtp_host', 'smtp_port', 'from_email', 'support_email', 'currency',
              'primary_color', 'site_logo', 'ga_measurement_id', 'ga_enabled',
              'meta_title', 'meta_description', 'terms_url', 'privacy_url', 'contact_phone', 'whatsapp_number');
