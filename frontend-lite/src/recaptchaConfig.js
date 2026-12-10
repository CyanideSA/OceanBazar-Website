/** reCAPTCHA Enterprise site key — same as live storefront. */
function recaptchaSiteKey() {
  return (
    process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY ||
    process.env.RECAPTCHA_SITE_KEY ||
    '6LeXgl0tAAAAAJP4H-8VX2gfrkDJn3Y5QW26ioUF'
  ).trim();
}

function recaptchaEnabled() {
  return Boolean(recaptchaSiteKey());
}

module.exports = { recaptchaSiteKey, recaptchaEnabled };
