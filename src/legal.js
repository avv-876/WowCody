/**
 * Business & legal disclosure metadata for WowCody.
 * Values can be customized in .env without modifying application code.
 */

function getBusinessDetails() {
  return {
    brandName: String(process.env.BUSINESS_NAME || 'WowCody Studio').trim(),
    legalEntity: String(process.env.BUSINESS_ENTITY || 'WowCody Independent Software Studio').trim(),
    businessType: String(process.env.BUSINESS_TYPE || 'Independent Software & Developer Tooling Studio').trim(),
    supportEmail: String(process.env.BUSINESS_SUPPORT_EMAIL || 'support@wowcody.app').trim(),
    privacyEmail: String(process.env.BUSINESS_PRIVACY_EMAIL || 'privacy@wowcody.app').trim(),
    location: String(process.env.BUSINESS_LOCATION || 'United States (Remote Software Studio)').trim(),
    supportHours: String(process.env.BUSINESS_SUPPORT_HOURS || 'Monday – Friday, 09:00 – 17:00 UTC').trim(),
    policyVersion: '2026-12-16'
  };
}

const THIRD_PARTY_SDKS = [
  {
    name: 'Google Firebase Authentication JS SDK (v10.14.1)',
    origin: 'www.gstatic.com / identitytoolkit.googleapis.com',
    category: 'Strictly Necessary (Only when you sign in with Google or Firebase Email)',
    dataShared: 'Email address, display name, OAuth/ID token',
    loadedWhen: 'On-demand only when Firebase Auth is enabled and you initiate sign-in/sign-up',
    purpose: 'Account authentication and real Gmail address verification'
  },
  {
    name: 'Three.js (v0.160.0 via unpkg)',
    origin: 'unpkg.com',
    category: 'Functional / Visual Rendering (No cookies or tracking)',
    dataShared: 'Standard HTTP asset request headers (no user content or account data)',
    loadedWhen: 'On home stage for WebGL 3D sculpture rendering (degrades gracefully if blocked)',
    purpose: 'Client-side 3D WebGL geometry rendering'
  },
  {
    name: 'Google Fonts (DM Sans, Newsreader, JetBrains Mono)',
    origin: 'fonts.googleapis.com / fonts.gstatic.com',
    category: 'Optional Aesthetics (Disabled by default until consented)',
    dataShared: 'Standard HTTP font stylesheet request (IP address)',
    loadedWhen: 'Only if you enable Optional External Fonts in Cookie Settings',
    purpose: 'Optional web typography; local system fonts are used otherwise'
  },
  {
    name: 'Google Gemini / OpenAI APIs (Server-Side Only)',
    origin: 'generativelanguage.googleapis.com / api.openai.com',
    category: 'Core Service (Only when live AI mode is enabled & you submit a query)',
    dataShared: 'Your submitted code snippet, question, and attached code screenshots',
    loadedWhen: 'Server-side only when you click Analyze & Compare in live AI mode (never in Local Mode)',
    purpose: 'Generating multi-language code comparisons'
  },
  {
    name: 'Gmail SMTP (Server-Side Only)',
    origin: 'smtp.gmail.com',
    category: 'Strictly Necessary (Only when SMTP verification is configured)',
    dataShared: 'Recipient email address and 6-digit verification code',
    loadedWhen: 'Server-side only when requesting OTP verification email',
    purpose: 'Delivering one-time verification codes'
  }
];

module.exports = {
  getBusinessDetails,
  THIRD_PARTY_SDKS
};
