/**
 * Central branding configuration for the entire app.
 * Update developer details or contact phone here only — every screen and PDF reads from this file.
 */
export const APP_NAME = 'كهربجي';
export const APP_SUBTITLE = 'المحاكي والتصميم الهندسي الشامل';
export const DEVELOPER_NAME = 'إضاءة بلس - Light Plus';
export const APP_TAGLINE_AR = `من ${DEVELOPER_NAME}`;
export const APP_LOGO_PATH = '/assets/aistudio/kahrabji_logo_concepts_b3077df6.png';
export const APP_ICON_SVG_PATH = '/icon.svg';
export const CONTACT_PHONE = '07765466992';
export const ENABLE_SUBSCRIBER_HEADER_BRANDING = true; // Replace app logo & developer tagline with active subscriber's photo and name when subscribed.

export function getBrandingFooterText(): string {
  const base = `${APP_NAME} · ${DEVELOPER_NAME}`;
  return CONTACT_PHONE.trim() ? `${base} | للتواصل ${CONTACT_PHONE.trim()}` : base;
}

export function getDeveloperAttributionText(): string {
  return CONTACT_PHONE.trim()
    ? `${DEVELOPER_NAME} · للتواصل ${CONTACT_PHONE.trim()}`
    : DEVELOPER_NAME;
}
