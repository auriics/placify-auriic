/**
 * Centralized Feature Flags
 * 
 * Controlled exclusively via .env variables:
 * - DISABLE_OFFER_STAGE: boolean (true/false)
 * - DISABLE_COMPLETED_STAGE: boolean (true/false)
 * - DISABLE_PAYMENTS_REVENUE: boolean (true/false)
 * - DISABLE_PIPELINE_APP_TRACKING / DISABLE_APP_TRACKING_STAGE: boolean (true/false)
 * - DISABLE_AURRUM_CAREERS_FOR_RAJ: boolean (true/false)
 * - DISABLE_INTERVIEW_PROXY_SUPPORT: boolean (true/false)
 * - DISABLE_PROXY_CENTRAL_AURIIC: boolean (true/false)
 * - DISABLE_PROXY_CENTRAL_AURRUM_CAREERS: boolean (true/false)
 * - HIDE_INTERVIEW_PROXY_TERMINOLOGY: boolean (true/false)
 * - HIDE_INTERVIEW_SUPPORT_STAFF_IDENTITIES: boolean (true/false)
 * - HIDE_INTERVIEW_SUPPORT_CONTACT_DETAILS: boolean (true/false)
 * - ENABLE_SIMPLIFIED_INTERVIEW_DETAILS: boolean (true/false)
 * 
 * Works seamlessly across both Vite client-side (import.meta.env)
 * and Node.js server environments (process.env).
 */

const parseBool = (val: unknown): boolean => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    return trimmed === 'true' || trimmed === '1' || trimmed === 'yes';
  }
  return false;
};

const getEnvVar = (name: string): unknown => {
  // 1. Try import.meta.env (Vite client)
  try {
    const metaEnv = (import.meta as any)?.env;
    if (metaEnv && (metaEnv[name] !== undefined || metaEnv[`VITE_${name}`] !== undefined)) {
      return metaEnv[name] ?? metaEnv[`VITE_${name}`];
    }
  } catch {}

  // 2. Try process.env (Node.js backend or test runner)
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env[name] ?? process.env[`VITE_${name}`];
    }
  } catch {}

  return undefined;
};

/**
 * Checks whether the Offer stage is disabled via .env
 */
export const isOfferStageDisabled = (): boolean => {
  return parseBool(getEnvVar('DISABLE_OFFER_STAGE'));
};

/**
 * Checks whether the Completed stage is disabled via .env
 */
export const isCompletedStageDisabled = (): boolean => {
  return parseBool(getEnvVar('DISABLE_COMPLETED_STAGE'));
};

/**
 * Checks whether Payments and Revenue functionality is disabled via .env
 */
export const isPaymentsRevenueDisabled = (): boolean => {
  return parseBool(getEnvVar('DISABLE_PAYMENTS_REVENUE'));
};

/**
 * Checks whether Application Tracking should be hidden from the Pipeline board via .env.
 * Supported variables:
 * - DISABLE_PIPELINE_APP_TRACKING: boolean (true/false) - explicitly toggles pipeline visibility
 * - DISABLE_APP_TRACKING_STAGE: boolean (true/false) - stage-level toggle
 */
export const isPipelineAppTrackingDisabled = (): boolean => {
  return parseBool(getEnvVar('DISABLE_PIPELINE_APP_TRACKING')) || parseBool(getEnvVar('DISABLE_APP_TRACKING_STAGE'));
};

/**
 * Checks whether Application Tracking stage is disabled system-wide via .env
 */
export const isAppTrackingStageDisabled = (): boolean => {
  return parseBool(getEnvVar('DISABLE_APP_TRACKING_STAGE'));
};

/**
 * Checks whether Aurrum Careers is disabled for Raj Lal (raj.lal@auriic.co) via .env
 */
export const isAurrumDisabledForRaj = (): boolean => {
  return parseBool(getEnvVar('DISABLE_AURRUM_CAREERS_FOR_RAJ'));
};

/**
 * Checks whether Aurrum Careers functionality should be restricted for a specific user
 * (Active only when DISABLE_AURRUM_CAREERS_FOR_RAJ=true and the user account is raj.lal@auriic.co)
 */
export const isAurrumRestrictedForUser = (
  userOrEmail?: string | { email?: string | null; username?: string | null } | null
): boolean => {
  if (!isAurrumDisabledForRaj()) return false;
  if (!userOrEmail) return false;
  const email = typeof userOrEmail === 'string'
    ? userOrEmail
    : (userOrEmail.email || userOrEmail.username || '');
  return email.toLowerCase().trim() === 'raj.lal@auriic.co';
};

/**
 * Checks whether a specific stage is disabled by active feature flags
 */
export const isStageDisabled = (stageKey: string): boolean => {
  if (stageKey === 'offer' && isOfferStageDisabled()) return true;
  if (stageKey === 'completed' && isCompletedStageDisabled()) return true;
  if (stageKey === 'application_tracking' && isAppTrackingStageDisabled()) return true;
  return false;
};

/**
 * Master switch: Checks whether Interview Proxy Support is disabled via .env
 */
export const isInterviewProxySupportDisabled = (): boolean => {
  return parseBool(getEnvVar('DISABLE_INTERVIEW_PROXY_SUPPORT'));
};

/**
 * Checks whether Proxy Central in Auriic CRM is disabled via .env
 */
export const isProxyCentralAuriicDisabled = (): boolean => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar('DISABLE_PROXY_CENTRAL_AURIIC'));
};

/**
 * Checks whether Proxy Central in Aurrum Careers is disabled via .env
 */
export const isProxyCentralAurrumDisabled = (): boolean => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar('DISABLE_PROXY_CENTRAL_AURRUM_CAREERS'));
};

/**
 * Checks whether proxy-related terminology should be hidden/sanitized throughout the CRM interface
 */
export const isInterviewProxyTerminologyHidden = (): boolean => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar('HIDE_INTERVIEW_PROXY_TERMINOLOGY'));
};

/**
 * Checks whether recruiter, proxy, and internal staff identities should be hidden from interview views
 */
export const isInterviewStaffIdentitiesHidden = (): boolean => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar('HIDE_INTERVIEW_SUPPORT_STAFF_IDENTITIES'));
};

/**
 * Checks whether candidate and staff contact details should be hidden from interview views
 */
export const isInterviewContactDetailsHidden = (): boolean => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar('HIDE_INTERVIEW_SUPPORT_CONTACT_DETAILS'));
};

/**
 * Checks whether the simplified candidate interview details view is enabled
 */
export const isSimplifiedInterviewDetailsEnabled = (): boolean => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar('ENABLE_SIMPLIFIED_INTERVIEW_DETAILS'));
};

/**
 * Checks whether the interviewing stage column should be hidden from the Pipeline Kanban board
 */
export const isPipelineInterviewingDisabled = (): boolean => {
  return parseBool(getEnvVar('DISABLE_PIPELINE_INTERVIEWING')) || 
         parseBool(getEnvVar('HIDE_INTERVIEW_FROM_PIPELINE')) || 
         isInterviewProxySupportDisabled();
};

/**
 * Checks whether interview action buttons (Reassign Proxy, Trigger Reschedule) should be hidden.
 * Covered directly by HIDE_INTERVIEW_PROXY_TERMINOLOGY and master DISABLE_INTERVIEW_PROXY_SUPPORT.
 */
export const isInterviewActionButtonsHidden = (): boolean => {
  return isInterviewProxyTerminologyHidden();
};

/**
 * Sanitizes status labels when proxy terminology is hidden
 */
export const formatSanitizedInterviewStatus = (status?: string | null): string => {
  if (!status) return 'Pending';
  if (isInterviewProxyTerminologyHidden()) {
    if (status === 'proxy_assigned') return 'Scheduled';
    if (status === 'candidate_slot_selected') return 'Slot Selected';
    if (status === 'interviewing') return 'Client Session';
  }
  return status.replace(/_/g, ' ');
};

/**
 * Sanitizes round and session labels when proxy terminology is hidden
 */
export const sanitizeRoundLabel = (label?: string | null): string => {
  if (!label) return isInterviewProxyTerminologyHidden() ? 'Session' : 'Round';
  if (!isInterviewProxyTerminologyHidden()) return label;
  return label
    .replace(/\binterview\b/gi, 'Session')
    .replace(/\binterviews\b/gi, 'Sessions')
    .replace(/\bround\b/gi, 'Session')
    .replace(/\brounds\b/gi, 'Sessions')
    .replace(/\bproxy\b/gi, 'Specialist')
    .replace(/\bsupport\b/gi, 'Coordination')
    .replace(/\bSession\s+Session\b/gi, 'Session');
};

/**
 * Returns scheduling window message, sanitized when proxy terminology is hidden
 */
export const getSchedulingWindowMessage = (): string => {
  if (isInterviewProxyTerminologyHidden()) {
    return 'SCHEDULING WINDOW: 4:15 AM – 5:15 PM EST. ALL SESSIONS MUST BE SCHEDULED WITHIN THIS TIME.';
  }
  return 'INTERVIEW SCHEDULING WINDOW: 4:15 AM – 5:15 PM EST. ALL INTERVIEWS MUST BE SCHEDULED WITHIN THIS TIME.';
};

/**
 * Checks whether interview-related logs and chats should be hidden from Activity Logs via .env
 */
export const isInterviewActivityLogHidden = (): boolean => {
  return isInterviewProxyTerminologyHidden() || parseBool(getEnvVar('HIDE_INTERVIEW_ACTIVITY_LOGS'));
};

/**
 * Checks whether an activity log item is interview/proxy/round/support related
 * and should be hidden from Activity Logs when interview activity log hiding is active.
 */
export const isInterviewRelatedActivityLog = (action?: string | null, details?: string | null, type?: string | null): boolean => {
  if (!isInterviewActivityLogHidden()) return false;
  const text = `${action || ''} ${details || ''} ${type || ''}`.toLowerCase();
  return (
    text.includes('interview') ||
    text.includes('proxy') ||
    text.includes('round') ||
    text.includes('booking') ||
    text.includes('support request') ||
    text.includes('mock') ||
    text.includes('cs assigned automatically')
  );
};

/**
 * Checks whether the "Edit Schedule" / "Set Schedule" link should be hidden
 * from the Candidate Discussion frontend.
 * Covered directly by existing HIDE_INTERVIEW_PROXY_TERMINOLOGY and DISABLE_INTERVIEW_PROXY_SUPPORT.
 */
export const isEditScheduleLinkHidden = (): boolean => {
  return isInterviewProxyTerminologyHidden();
};

/**
 * Checks whether interview round details (e.g. "Part 1: Technical", "Part 2: Screening")
 * should be hidden from the Candidate Discussion CRM frontend.
 * Covered directly by existing HIDE_INTERVIEW_PROXY_TERMINOLOGY and DISABLE_INTERVIEW_PROXY_SUPPORT.
 */
export const isInterviewRoundDetailsHidden = (): boolean => {
  return isInterviewProxyTerminologyHidden();
};




