// Public build settings, never credentials. A production build defaults to demo.
export const supportEmail = (import.meta.env.VITE_SUPPORT_EMAIL ?? "").trim();
export const hasSupportEmail = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(supportEmail)
  && !/@example\.(com|org|net)$/i.test(supportEmail)
  && !/\.invalid$/i.test(supportEmail);

export const releaseMode = import.meta.env.DEV
  ? (import.meta.env.VITE_RELEASE_MODE ?? "live")
  : (import.meta.env.VITE_RELEASE_MODE ?? "demo");

// This is a frontend rollout switch, not a database access control.
export const liveReleaseEnabled = releaseMode === "live" &&
  (import.meta.env.DEV || (hasSupportEmail && import.meta.env.VITE_PUBLIC_BETA_READY === "true"));

export function supportMailto(subject: string, body: string) {
  if (!hasSupportEmail) return null;
  return `mailto:${supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
