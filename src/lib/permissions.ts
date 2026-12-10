import { Candidate, User, ShiftPreference, ProfileHandlingAccess, isAurrumRole } from '../types';
import { isAurrumRestrictedForUser } from './featureFlags';

/**
 * Evaluates whether a candidate's shift_preference satisfies a Compliance Head's
 * Profile Handling Access permission.
 *
 * Standards:
 * - 'Day Shift' | 'day_shift': Access strictly limited to Day Shift candidate profiles.
 * - 'Night Shift' | 'night_shift': Access strictly limited to Night Shift candidate profiles.
 * - 'All' | 'all': Access granted to both Day Shift and Night Shift candidate profiles (and all profiles).
 *
 * Backward-Compatible Safe Default:
 * If profileAccess is not set on a Compliance Head record, defaults to 'Day Shift'.
 * This prevents unintentionally granting access to all profiles.
 */
export function matchesProfileHandlingAccess(
  candidateShift: ShiftPreference | string | null | undefined,
  profileAccess: ProfileHandlingAccess | string | null | undefined
): boolean {
  const normalizedAccess = (profileAccess || 'Day Shift').trim().toLowerCase();

  // All Profiles grants access to both Day Shift and Night Shift candidate profiles
  if (normalizedAccess === 'all' || normalizedAccess === 'all profiles') {
    return true;
  }

  const normalizedShift = (candidateShift || '').trim().toLowerCase();

  if (normalizedAccess === 'day shift' || normalizedAccess === 'day_shift') {
    return normalizedShift === 'day shift';
  }

  if (normalizedAccess === 'night shift' || normalizedAccess === 'night_shift') {
    return normalizedShift === 'night shift';
  }

  // Safest backward-compatible fallback: Day shift only
  return normalizedShift === 'day shift';
}

/**
 * Evaluates whether a user is an authorized Proxy Person (explicit jpc_proxy role or designated proxy).
 */
export function isProxyUser(u: User | null | undefined): boolean {
  if (!u) return false;
  if (u.deleted_at) return false;

  // Explicit jpc_proxy role
  if (u.role === 'jpc_proxy') return true;

  const emailLower = u.email?.toLowerCase() || '';
  const usernameLower = u.username?.toLowerCase() || '';
  const displayNameLower = u.display_name?.toLowerCase() || '';

  // Nihal Khalyani (nihal.khalyani@auriic.co) is a resume person, not a proxy
  if (emailLower === 'nihal.khalyani@auriic.co' || usernameLower === 'nihal.khalyani') {
    return false;
  }

  // Nihal Proxy (nihalnx09@gmail.com) is explicitly a proxy
  if (emailLower === 'nihalnx09@gmail.com' || usernameLower === 'nihalnx09' || usernameLower === 'nihalnx') {
    return true;
  }

  // Dishant proxy checks
  if (
    usernameLower.includes('dishant') ||
    displayNameLower.includes('dishant') ||
    emailLower.includes('dishant') ||
    emailLower === 'auriicsservices@gmail.com'
  ) {
    return true;
  }

  // Rudraksh proxy checks
  if (usernameLower === 'rudraksh.rawal' || displayNameLower.includes('rudra')) {
    return true;
  }

  // General fallback for names containing "nihal" but ignoring resume email or resume user
  if (displayNameLower.includes('nihal')) {
    return true;
  }

  return false;
}

export function canUserAccessCandidate(candidate: Candidate, user: User | null, teamUsers: User[] = []): boolean {
  if (!user) return true;

  // Account-specific restriction for Raj Lal (raj.lal@auriic.co)
  if (candidate.crm_brand === 'aurrum' && isAurrumRestrictedForUser(user)) {
    return false;
  }

  // Administrators, System Admins, Managers, and Aurrum Careers roles have access to Aurrum candidates
  if (
    user.role === 'administrator' ||
    user.role === 'jpc_sysadmin' ||
    user.role === 'jpc_manager' ||
    user.role === 'aurrum_admin' ||
    user.role === 'aurrum_sales' ||
    user.role === 'aurrum_team'
  ) {
    return true;
  }

  // Authorized Proxy Persons (explicit jpc_proxy role or designated proxies)
  if (user.role === 'jpc_proxy' || isProxyUser(user)) {
    return true;
  }

  // Candidates can only view their own candidate record
  if (user.role === 'candidate' || user.role === 'jpc_candidate') {
    if (user.candidate_id && String(candidate.id) === String(user.candidate_id)) return true;
    if (user.email && candidate.email && user.email.toLowerCase().trim() === candidate.email.toLowerCase().trim()) return true;
    if (user.username && (candidate.phone?.includes(user.username) || candidate.id === user.username)) return true;
    return false;
  }

  // Compliance Head (jpc_cs): Profile Handling Access strictly gates candidate accessibility
  if (user.role === 'jpc_cs') {
    const profileAccess = user.profile_handling_access || 'Day Shift';
    return matchesProfileHandlingAccess(candidate.shift_preference, profileAccess);
  }



  // Helper function to check if a field matches any user identifier (id, username, email, display_name)
  const userMatches = (targetVal: any): boolean => {
    if (targetVal === null || targetVal === undefined || targetVal === '') return false;
    const targetStr = String(targetVal).toLowerCase().trim();
    if (user.id && targetStr === String(user.id).toLowerCase().trim()) return true;
    if (user.username && targetStr === String(user.username).toLowerCase().trim()) return true;
    if (user.email && targetStr === String(user.email).toLowerCase().trim()) return true;
    if (user.display_name && targetStr === String(user.display_name).toLowerCase().trim()) return true;
    return false;
  };

  // Recruiter: strictly only candidates assigned directly to their own account
  // or previously assigned to them (preserving backout / historical visibility),
  // never unassigned leads or other recruiters' candidates under the same team leader.
  if (user.role === 'jpc_recruiter') {
    if (userMatches(candidate.assigned_recruiter)) return true;
    if (
      Array.isArray(candidate.previous_recruiters) &&
      candidate.previous_recruiters.some(
        (prev) => userMatches(prev.recruiter_id) || userMatches(prev.recruiter_name)
      )
    ) {
      return true;
    }
    return false;
  }

  // Check if candidate is unassigned / auto candidate (no explicit assignment set)
  const isUnassigned = 
    !candidate.assigned_recruiter && 
    !candidate.assigned_sales && 
    !candidate.assigned_cs && 
    !candidate.assigned_resume && 
    !candidate.assigned_marketing_leader && 
    !candidate.assigned_marketing && 
    !candidate.lead_generated_by;

  // If candidate is unassigned, all staff members can see and process auto candidates
  if (isUnassigned) return true;

  // 1. Lead Gen: created/generated the lead or unassigned
  if (user.role === 'jpc_lead_gen') {
    return userMatches(candidate.lead_generated_by);
  }

  // 2. Sales: assigned sales rep or generated lead
  if (user.role === 'jpc_sales') {
    return userMatches(candidate.assigned_sales) || userMatches(candidate.lead_generated_by);
  }

  // 3. Compliance Person: assigned CS or assigned sales
  if (user.role === 'jpc_compliance_person') {
    if (userMatches(candidate.assigned_cs) || userMatches(candidate.assigned_sales)) return true;
    if (user.leader_id) {
      if (String(candidate.assigned_cs) === String(user.leader_id) || userMatches(candidate.assigned_cs)) return true;
    }
    return false;
  }

  // 4. Resume Team: assigned resume member or any candidate in Marketing Active / Interviewing stages
  if (user.role === 'jpc_resume') {
    if (candidate.current_stage === 'marketing_active' || candidate.current_stage === 'interviewing') {
      return true;
    }
    return userMatches(candidate.assigned_resume);
  }

  // 5. Marketing Leader / Support:
  // - assigned marketing leader / assigned marketing
  // - assigned recruiter
  // - or any recruiter whose leader_id === user.id
  if (user.role === 'jpc_marketing' || user.role === 'jpc_marketing_support') {
    if (userMatches(candidate.assigned_marketing_leader)) return true;
    if (userMatches(candidate.assigned_marketing)) return true;
    if (userMatches(candidate.assigned_recruiter)) return true;
    
    // Check team recruiters under this leader
    if (candidate.assigned_recruiter && teamUsers.length > 0) {
      const isMyRecruiter = teamUsers.some(u => 
        (userMatches(u.leader_id) || String(u.leader_id) === String(user.id)) &&
        (String(u.id) === String(candidate.assigned_recruiter) || String(u.username) === String(candidate.assigned_recruiter))
      );
      if (isMyRecruiter) return true;
    }
    return false;
  }

  // 6. Recruiter: handled strictly above (assigned_recruiter only)

  return true;
}

/**
 * Checks if a user has authority to enable, disable, and manage 15-day Free Trial status.
 * Allowed roles: CS (Compliance Team Head), Manager, Sales, Admin.
 */
export function canManageFreeTrial(user: User | null): boolean {
  if (!user) return false;
  return [
    'administrator',
    'jpc_sysadmin',
    'jpc_manager',
    'jpc_sales',
    'jpc_cs',
    'jpc_compliance_person',
    'aurrum_admin',
    'aurrum_sales',
    'aurrum_team',
  ].includes(user.role);
}

/**
 * Checks if a user has authority to manually assign, reassign, or override
 * the Sales Person on a lead.
 * Allowed roles: Admin, Sysadmin, Manager, Compliance Head, Compliance Person.
 * Lead Generation and others are strictly disallowed.
 */
export function canManageSalesAssignment(user: User | null): boolean {
  if (!user) return false;
  return [
    'administrator',
    'jpc_sysadmin',
    'jpc_manager',
    'jpc_cs',
    'jpc_compliance_person'
  ].includes(user.role);
}

/**
 * Checks if a user can toggle sales availability (Active / Deactive).
 * - Management (Admin, Sysadmin, Manager, Compliance Head) can toggle ANY sales person.
 * - Sales Persons can toggle THEMSELVES.
 * - Lead Generation and all other roles cannot toggle sales availability.
 */
export function canToggleSalesAvailability(user: User | null, targetUserId?: string | number): boolean {
  if (!user) return false;
  
  if (canManageSalesAssignment(user)) {
    return true;
  }
  
  if (user.role === 'jpc_sales') {
    if (!targetUserId) return true; // self toggle
    return String(user.id) === String(targetUserId);
  }
  
  return false;
}

/**
 * Checks if a user is the CS Head or in the Customer Service / Compliance leadership team.
 */
export function isCSHead(user: User | null): boolean {
  if (!user) return false;
  return (
    user.role === 'jpc_cs' ||
    user.role === 'jpc_compliance_person' ||
    user.username === 'care' ||
    String(user.display_name).toLowerCase().includes('faiz')
  );
}

/**
 * Checks if a user has management authority (Admin, Sysadmin, Manager).
 */
export function isManagementUser(user: User | null): boolean {
  if (!user) return false;
  return ['administrator', 'jpc_sysadmin', 'jpc_manager'].includes(user.role);
}

/**
 * Checks if a user can act as Team Leader (TL) to move forward or reject
 * requests in 'pending_tl' status across Resume Log and RTR Log.
 * - Marketing TLs (jpc_marketing)
 * - Customer Service Head (jpc_cs, jpc_compliance_person, Faiz / care)
 * - Management (administrator, jpc_sysadmin, jpc_manager)
 */
export function canActAsTLForRequest(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'jpc_marketing' || isCSHead(user) || isManagementUser(user);
}

/**
 * Checks if a user has Compliance Head authority to approve or reject
 * interview-to-offer transitions.
 * - Compliance Head (jpc_cs / Care / Faiz)
 * - Management (administrator, jpc_sysadmin, jpc_manager)
 */
export function isComplianceHead(user: User | null): boolean {
  if (!user) return false;
  return isCSHead(user) || isManagementUser(user);
}

/**
 * Checks if a user is a Recruiter Team Leader / Marketing Leader.
 */
export function isRecruiterTeamLeader(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'jpc_marketing' || user.role === 'jpc_marketing_support';
}

/**
 * Checks if a target user (e.g. recruiter) reports to the given Team Leader.
 */
export function isTeamMemberOfLeader(
  targetUserId: string | number | null | undefined,
  leader: User | null,
  teamUsers: User[] = []
): boolean {
  if (!leader || !targetUserId || teamUsers.length === 0) return false;

  const targetStr = String(targetUserId).toLowerCase().trim();
  const leaderMatches = (val: any): boolean => {
    if (val === null || val === undefined || val === '') return false;
    const s = String(val).toLowerCase().trim();
    return (
      (leader.id !== undefined && leader.id !== null && s === String(leader.id).toLowerCase().trim()) ||
      (leader.username !== undefined && leader.username !== null && s === String(leader.username).toLowerCase().trim()) ||
      (leader.email !== undefined && leader.email !== null && s === String(leader.email).toLowerCase().trim()) ||
      (leader.display_name !== undefined && leader.display_name !== null && s === String(leader.display_name).toLowerCase().trim())
    );
  };

  const targetMember = teamUsers.find(u =>
    (u.id !== undefined && u.id !== null && String(u.id).toLowerCase().trim() === targetStr) ||
    (u.username && u.username.toLowerCase().trim() === targetStr) ||
    (u.email && u.email.toLowerCase().trim() === targetStr) ||
    (u.display_name && u.display_name.toLowerCase().trim() === targetStr)
  );

  if (!targetMember) return false;
  return leaderMatches(targetMember.leader_id);
}

/**
 * Checks if a user has authority to delete an Interview Support Request.
 * - Administrators, System Admins, Managers: Full delete access.
 * - Customer Service / Compliance Leaders (jpc_cs, jpc_compliance_person): Full delete access.
 * - Proxies (jpc_proxy): Allowed per existing Interview Support workflow.
 * - Direct Creator or Recruiter: Can delete their own interview requests.
 * - Recruiter Team Leader (jpc_marketing / jpc_marketing_support):
 *   Can delete interview requests belonging to their team:
 *   1. Recruiter or creator of the interview reports to this Team Leader.
 *   2. Candidate has this Team Leader assigned (assigned_marketing_leader / assigned_marketing).
 *   3. Candidate's assigned recruiter reports to this Team Leader.
 *   4. Direct ownership (request created by or assigned to the Team Leader).
 *   Strictly disallows deleting interviews outside their authorized team scope.
 */
export function canDeleteInterviewRequest(
  user: User | null,
  request: {
    recruiter_id?: string | number | null;
    created_by?: string | number | null;
    candidate_id?: string | number | null;
  } | null | undefined,
  candidate?: Candidate | null,
  teamUsers: User[] = [],
  options?: {
    isTodayOrUpcoming?: boolean;
    rounds?: Array<{ booked_slot_time?: string | null; interview_date?: string | null }>;
  }
): boolean {
  if (!user) return false;

  // Account-specific restriction for Raj Lal (raj.lal@auriic.co)
  if (candidate?.crm_brand === 'aurrum' && isAurrumRestrictedForUser(user)) {
    return false;
  }

  // 1. Management Roles & Proxy (Full delete access per existing system permissions)
  if (
    user.role === 'administrator' ||
    user.role === 'jpc_sysadmin' ||
    user.role === 'jpc_manager' ||
    user.role === 'jpc_cs' ||
    user.role === 'jpc_compliance_person' ||
    user.role === 'jpc_proxy'
  ) {
    return true;
  }

  if (!request) return false;

  const userMatches = (targetVal: any): boolean => {
    if (targetVal === null || targetVal === undefined || targetVal === '') return false;
    const targetStr = String(targetVal).toLowerCase().trim();
    if (user.id !== undefined && user.id !== null && targetStr === String(user.id).toLowerCase().trim()) return true;
    if (user.username && targetStr === String(user.username).toLowerCase().trim()) return true;
    if (user.email && targetStr === String(user.email).toLowerCase().trim()) return true;
    if (user.display_name && targetStr === String(user.display_name).toLowerCase().trim()) return true;
    return false;
  };

  // 2. Direct Ownership (Creator or assigned recruiter)
  const isDirectOwner = userMatches(request.created_by) || userMatches(request.recruiter_id);
  if (isDirectOwner) return true;

  // 3. Recruiter Team Leader / Marketing Leader (Auriic Team Leader)
  if (isRecruiterTeamLeader(user)) {
    // Strictly forbid Auriic Team Leaders from deleting Aurrum Careers interviews
    if (candidate?.crm_brand === 'aurrum') {
      return false;
    }

    // Team Leaders can delete all Auriic interviews inside Today and Upcoming
    if (options?.isTodayOrUpcoming) {
      return true;
    }
    if (options?.rounds && options.rounds.length > 0) {
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];
      const hasTodayOrUpcoming = options.rounds.some(r => {
        const d = r.booked_slot_time || r.interview_date;
        if (!d) return false;
        return d.startsWith(todayStr) || new Date(d) > now;
      });
      if (hasTodayOrUpcoming) return true;
    }

    // Check if the recruiter or creator of the interview belongs to this leader's team
    if (request.recruiter_id && isTeamMemberOfLeader(request.recruiter_id, user, teamUsers)) {
      return true;
    }
    if (request.created_by && isTeamMemberOfLeader(request.created_by, user, teamUsers)) {
      return true;
    }

    // Check candidate assignment if candidate object is provided
    if (candidate) {
      if (userMatches(candidate.assigned_marketing_leader) || userMatches(candidate.assigned_marketing)) {
        return true;
      }
      if (candidate.assigned_recruiter) {
        if (userMatches(candidate.assigned_recruiter)) return true;
        if (isTeamMemberOfLeader(candidate.assigned_recruiter, user, teamUsers)) {
          return true;
        }
      }
    }

    return false;
  }

  // Regular recruiter without ownership or other unauthorized roles cannot delete
  return false;
}

/**
 * Determines whether a user role has permission to edit candidate basic contact info:
 * 1. Candidate Name (full_name)
 * 2. Email Address (email)
 * 3. Phone Number (phone)
 * 4. WhatsApp Number (whatsapp)
 *
 * Authorized roles:
 * - Lead Generation (jpc_lead_gen)
 * - Sales Representative (jpc_sales)
 * - Administrator (administrator)
 * - Top-Level Management (jpc_manager)
 * - CS / Compliance Head (jpc_cs)
 * - Compliance Person (jpc_compliance_person)
 * - System Admin (jpc_sysadmin)
 */
export function canEditCandidateBasicInfo(role?: string | null): boolean {
  if (!role) return false;
  return [
    'administrator',
    'jpc_sysadmin',
    'jpc_manager',
    'jpc_lead_gen',
    'jpc_sales',
    'jpc_cs',
    'jpc_compliance_person'
  ].includes(role);
}

/**
 * Checks whether a user has authority to manage the Centralised Holiday Calendar:
 * create, edit, delete holidays, configure weekly off-days, and manage Google Calendar sync.
 *
 * Authorized:
 * - Administrator (administrator)
 * - System Administrator (jpc_sysadmin)
 * - Operations Manager (jpc_manager)
 * - Customer Service / Compliance Head (jpc_cs)
 * - Compliance Person (jpc_compliance_person)
 * - Aurrum Admin (aurrum_admin)
 * - Authorized Proxies with explicit can_manage_calendar permission
 */
export function canManageHolidayCalendar(user: User | null): boolean {
  if (!user) return false;
  
  if ([
    'administrator',
    'jpc_sysadmin',
    'jpc_manager',
    'jpc_cs',
    'jpc_compliance_person',
    'aurrum_admin'
  ].includes(user.role)) {
    return true;
  }

  // Authorized proxy with explicit permission
  if (user.role === 'jpc_proxy' && user.can_manage_calendar === true) {
    return true;
  }

  return false;
}

/**
 * Checks whether a user can view the Office Holiday Calendar and upcoming office closures.
 * Accessible in view-only mode to all internal CRM team members (Recruiters, Sales,
 * Lead Gen, Marketing, Resume Team, Proxies, etc.).
 * Full management (create, edit, delete, toggle) remains strictly restricted to Higher Authorities via canManageHolidayCalendar.
 * Excludes candidates and unauthenticated visitors.
 */
export function canViewHolidayCalendar(user: User | null): boolean {
  if (!user) return false;
  return user.role !== 'candidate' && user.role !== 'jpc_candidate';
}

/**
 * Checks whether a user has authority to execute a Higher Authority Working Day Override
 * or Weekly Off configuration overhaul.
 */
export function canOverrideWorkingDay(user: User | null): boolean {
  if (!user) return false;
  return [
    'administrator',
    'jpc_sysadmin',
    'jpc_manager',
    'jpc_cs'
  ].includes(user.role);
}

/**
 * Checks whether a user has authority to Clear All Holidays.
 * Strictly limited to Higher Authorities and Administrators.
 */
export function canClearAllHolidays(user: User | null): boolean {
  if (!user) return false;
  return [
    'administrator',
    'jpc_sysadmin',
    'jpc_manager',
    'jpc_cs',
    'aurrum_admin'
  ].includes(user.role);
}

/**
 * Checks whether a user can view the CRM Team -> Marketing Load Distribution section
 * (recruiter-wise assigned profile names and counts under each Team Leader).
 * Allowed: Team Leaders (jpc_marketing), Specialist/Proxy team members (isProxyUser),
 * and Higher Authorities (Administrator, SysAdmin, Manager, CS Head, Compliance Person).
 */
export function canViewTeamProfileDistribution(user: User | null | undefined): boolean {
  if (!user || Boolean(user.deleted_at) || isAurrumRole(user.role)) return false;

  if (
    [
      'administrator',
      'jpc_sysadmin',
      'jpc_manager',
      'jpc_cs',
      'jpc_compliance_person',
      'jpc_marketing',
    ].includes(user.role)
  ) {
    return true;
  }

  return isProxyUser(user);
}

/**
 * Checks whether a user can reassign profiles from a recruiter in Team Profile Distribution.
 * Allowed: Higher Authorities (Administrator, SysAdmin, Manager, CS Head) and
 * Marketing Leaders for recruiters inside their own cluster.
 * Specialist/Proxy team members and Compliance Persons have view-only access.
 */
export function canReassignTeamProfiles(
  user: User | null | undefined,
  recruiter?: User | null
): boolean {
  if (!user || Boolean(user.deleted_at) || isAurrumRole(user.role)) return false;

  if (['administrator', 'jpc_sysadmin', 'jpc_manager', 'jpc_cs'].includes(user.role)) {
    return true;
  }

  if (user.role === 'jpc_marketing') {
    if (!recruiter) return true;
    return String(recruiter.leader_id || '') === String(user.id);
  }

  return false;
}

/**
 * Checks whether a user can access the Profile Progress Data List sidebar menu and page.
 * Allowed strictly for higher-authority roles (Administrator, SysAdmin, Manager, CS Head)
 * and active Pratik Shah (whose assigned profiles this view reports), excluding Raj Lal specifically
 * and all Aurrum Careers team members (roles, crm_brand: 'aurrum', and @aurrumcareers.com accounts).
 * All other lower-level roles are strictly denied.
 */
export function canViewProfileProgressList(user: User | null | undefined): boolean {
  if (!user || Boolean(user.deleted_at) || isAurrumRole(user.role)) return false;

  const userId = String(user.id ?? '').trim();
  const role = String(user.role ?? '').trim().toLowerCase();
  const crmBrand = String(user.crm_brand ?? '').trim().toLowerCase();
  const email = (user.email || '').trim().toLowerCase();
  const username = (user.username || '').trim().toLowerCase();

  // Strictly block all Aurrum Careers team members (by role prefix, CRM brand, or domain)
  if (
    role.startsWith('aurrum_') ||
    crmBrand === 'aurrum' ||
    email.endsWith('@aurrumcareers.com') ||
    username.endsWith('@aurrumcareers.com')
  ) {
    return false;
  }

  // Account-specific exclusion for Raj Lal (raj.lal@auriic.co)
  if (
    userId === '4kCuf125tBPEb3HYqTLfK8tnDHv2' ||
    email === 'raj.lal@auriic.co' ||
    username === 'raj.lal@auriic.co' ||
    username === 'raj.lal'
  ) {
    return false;
  }

  if (['administrator', 'jpc_sysadmin', 'jpc_manager', 'jpc_cs'].includes(user.role)) {
    return true;
  }

  return (
    userId === 'TT5LnBooArQdm58r7TNledXSyf42' ||
    email === 'pratik.shah@auriic.co' ||
    username === 'pratik.shah'
  );
}






