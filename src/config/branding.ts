/**
 * Central branding configuration for the entire app.
 * Update developer details or contact phone here only — every screen and PDF reads from this file.
 */
export const APP_NAME = 'كهربجي';
export const APP_SUBTITLE = 'المحاكي والتصميم الهندسي الشامل';
export const DEVELOPER_NAME = 'إضاءة بلس - Light Plus';
export const APP_TAGLINE_AR = `من ${DEVELOPER_NAME}`;
export const APP_LOGO_PATH = '/assets/aistudio/1797796549756_7b55820f.jpg';
export const APP_ICON_SVG_PATH = '/icon.svg';
export const CONTACT_PHONE = '07765466992';
export const ENABLE_SUBSCRIBER_HEADER_BRANDING = true; // Replace app logo & developer tagline with active subscriber's photo and name when subscribed.

const SUB_BRANDING_KEY = 'electrician_sub_branding_v1';

export interface CustomSubscriberBranding {
  enabled: boolean;
  name: string;
  phone: string;
}

export function loadCustomSubscriberBranding(): CustomSubscriberBranding {
  try {
    const raw = localStorage.getItem(SUB_BRANDING_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CustomSubscriberBranding>;
      return {
        enabled: Boolean(parsed.enabled),
        name: typeof parsed.name === 'string' ? parsed.name.trim() : '',
        phone: typeof parsed.phone === 'string' ? parsed.phone.trim() : '',
      };
    }
  } catch {
    // ignore
  }
  return { enabled: false, name: '', phone: '' };
}

export function saveCustomSubscriberBranding(data: CustomSubscriberBranding): void {
  try {
    localStorage.setItem(SUB_BRANDING_KEY, JSON.stringify({
      enabled: Boolean(data.enabled),
      name: data.name.trim(),
      phone: data.phone.trim(),
    }));
  } catch {
    // ignore
  }
}

export function getActiveBrandingOwner(): { name: string; phone: string; isCustom: boolean } {
  const custom = loadCustomSubscriberBranding();
  if (custom.enabled && (custom.name || custom.phone)) {
    return {
      name: custom.name || DEVELOPER_NAME,
      phone: custom.phone || '',
      isCustom: true,
    };
  }
  return { name: DEVELOPER_NAME, phone: CONTACT_PHONE.trim(), isCustom: false };
}

export function getBrandingFooterText(): string {
  const owner = getActiveBrandingOwner();
  const base = `${APP_NAME} · ${owner.name}`;
  return owner.phone ? `${base} | للتواصل ${owner.phone}` : base;
}

export function getDeveloperAttributionText(): string {
  const owner = getActiveBrandingOwner();
  return owner.phone ? `${owner.name} · للتواصل ${owner.phone}` : owner.name;
}
