import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import { List } from 'react-window';
import {
  Activity,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Filter,
  Layers,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import {
  Application,
  Candidate,
  FollowUp,
  InterviewSupportRequest,
  ResumeChangeRequest,
  TargetReductionRequest,
  User,
} from '../types';
import { cn, getEasternDate } from '../lib/utils';
import { useDebounce } from '../lib/hooks';
import {
  isInterviewProxyTerminologyHidden,
  isPaymentsRevenueDisabled,
} from '../lib/featureFlags';
import {
  canUserAccessCandidate,
  canViewProfileProgressList,
} from '../lib/permissions';
import {
  ONBOARDING_MILESTONES,
  PratikDateFilterPreset,
  ProfileProgressRecord,
  STAGE_ORDER,
  buildHigherAuthorityProfileProgressRecords,
  buildPratikProfileProgressRecords,
  computePratikDateRange,
  getDisplayStageInfo,
  isPratikShahUser,
  parseTimestampMs,
  shiftAnchorDate,
} from '../lib/pratikProfileProgress';
import { Modal } from './Modal';
import { FreeTrialBadge } from './FreeTrialBadge';
import { ShiftPreferenceBadge } from './ShiftPreferenceBadge';

interface PratikProfileProgressListProps {
  user: User | null | undefined;
  candidates: Candidate[];
  allUsers: User[];
  applications: Application[];
  followUps: FollowUp[];
  resumeRequests: ResumeChangeRequest[];
  interviews: InterviewSupportRequest[];
  targetRequests: TargetReductionRequest[];
  onSelectCandidate: (candidate: Candidate) => void;
  mode?: 'higher_authority' | 'pratik';
}

type ProgressFilterType =
  | 'all'
  | 'fully_onboarded'
  | 'in_progress'
  | 'not_started'
  | 'pending_followups'
  | 'with_discussions';

type SortOptionType =
  | 'updated_desc'
  | 'created_desc'
  | 'progress_desc'
  | 'apps_desc'
  | 'name_asc';

type RowExtraProps = {
  items: ProfileProgressRecord[];
  hasDateFilter: boolean;
  onOpenDetails: (record: ProfileProgressRecord) => void;
  onSelectCandidate: (candidate: Candidate) => void;
};

const DATE_PRESETS: { id: PratikDateFilterPreset; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'custom', label: 'Custom Range' },
];

const MOBILE_PAGE_SIZE = 100;

const MILESTONE_GROUPS = Array.from(
  new Set(ONBOARDING_MILESTONES.map((m) => m.group))
);

function formatShortDate(raw?: unknown): string {
  const ms = parseTimestampMs(raw);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString();
}

function getInitials(name?: string | null): string {
  const parts = (name || 'C').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  return parts
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const ProfileProgressRow = React.memo(
  ({
    index,
    style,
    items,
    hasDateFilter,
    onOpenDetails,
    onSelectCandidate,
  }: {
    index: number;
    style: React.CSSProperties;
  } & RowExtraProps) => {
    const record = items[index];
    if (!record) return null;

    const { candidate } = record;
    const quickTags = [
      { key: 'agreement_signed', short: 'Agr Signed' },
      { key: 'qc_checklist_done', short: 'QC' },
      { key: 'resume_approved', short: 'Resume' },
      { key: 'marketing_email_created', short: 'Email' },
      { key: 'linkedin_optimized', short: 'LinkedIn' },
    ];

    return (
      <div
        style={style}
        className="border-b border-border-primary hover:bg-bg-tertiary/30 transition-colors flex items-center px-4 gap-3 text-xs"
      >
        {/* 1. Profile & Contact */}
        <div className="flex-1 min-w-[240px] flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-2xl bg-accent-blue/10 text-accent-blue border border-accent-blue/20 flex items-center justify-center font-bold text-xs shrink-0">
            {getInitials(candidate.full_name)}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => onOpenDetails(record)}
                className="font-bold text-text-primary hover:text-accent-blue transition-colors truncate text-left"
                title={candidate.full_name}
              >
                {candidate.full_name || 'Unnamed Profile'}
              </button>
              <span className="text-[10px] font-mono text-text-muted bg-bg-tertiary px-1.5 py-0.5 rounded border border-border-primary shrink-0">
                {candidate.id}
              </span>
              <ShiftPreferenceBadge shift={candidate.shift_preference} size="xs" showNotSet={false} />
              {candidate.is_free_trial && (
                <FreeTrialBadge
                  size="sm"
                  startDate={candidate.free_trial_start_date}
                  endDate={candidate.free_trial_end_date}
                />
              )}
            </div>
            <p className="text-[11px] text-text-muted truncate" title={`${candidate.email || ''} ${candidate.phone || ''}`}>
              {candidate.email || 'No email'} · {candidate.phone || 'No phone'}
            </p>
            <p className="text-[10px] text-text-secondary truncate">
              {candidate.lead_source || 'Direct'} · {candidate.job_interest || candidate.domain_suggested || 'General'}
            </p>
          </div>
        </div>

        {/* 2. Stage & Status */}
        <div className="w-48 shrink-0 space-y-1 overflow-hidden">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-bg-tertiary border border-border-primary rounded-full max-w-full">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: record.stageColor }}
            />
            <span className="text-[10px] font-bold text-text-primary uppercase tracking-wider truncate">
              {record.stageLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-text-muted truncate">
            <span>
              {record.stageStepIndex ? `Step ${record.stageStepIndex}/${STAGE_ORDER.length}` : 'Closed / Hold'}
            </span>
            <span>·</span>
            <span className={record.hasPortalAccess ? 'text-accent-green font-semibold' : 'text-text-muted'}>
              {record.hasPortalAccess ? 'Portal On' : 'No Portal'}
            </span>
            {record.hasResumeFile && (
              <>
                <span>·</span>
                <span className="text-accent-blue font-semibold">CV</span>
              </>
            )}
            {record.hasAgreementFile && (
              <>
                <span>·</span>
                <span className="text-accent-teal font-semibold">Agr</span>
              </>
            )}
          </div>
        </div>

        {/* 3. Onboarding Progress */}
        <div className="w-52 shrink-0 space-y-1.5 overflow-hidden">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-text-primary">
              {record.completedMilestones}/{record.totalMilestones} Steps
            </span>
            <span
              className={cn(
                'font-black',
                record.isFullyOnboarded
                  ? 'text-accent-green'
                  : record.milestonePercent >= 50
                  ? 'text-accent-blue'
                  : 'text-text-muted'
              )}
            >
              {record.milestonePercent}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-bg-tertiary rounded-full overflow-hidden border border-border-primary/40">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                record.isFullyOnboarded ? 'bg-accent-green' : 'bg-accent-blue'
              )}
              style={{ width: `${record.milestonePercent}%` }}
            />
          </div>
          <div className="flex items-center gap-1 overflow-hidden">
            {quickTags.map((tag) => {
              const done = Boolean(candidate.flags?.[tag.key as keyof Candidate['flags']]);
              return (
                <span
                  key={tag.key}
                  className={cn(
                    'px-1.5 py-0.5 rounded text-[9px] font-bold border whitespace-nowrap',
                    done
                      ? 'bg-accent-green/10 text-accent-green border-accent-green/25'
                      : 'bg-bg-tertiary text-text-muted border-border-primary/60'
                  )}
                >
                  {tag.short}
                </span>
              );
            })}
          </div>
        </div>

        {/* 4. Apps & Activity */}
        <div className="w-44 shrink-0 space-y-1 overflow-hidden">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="font-bold text-text-primary">
              Today: {record.todayApps}/{record.dailyTarget}
            </span>
            <span className="text-text-muted">·</span>
            <span className="text-text-secondary">
              {hasDateFilter ? `Period: ${record.periodApps}` : `Mo: ${record.monthApps}`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {record.pendingFollowUpsCount > 0 && (
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded text-[9px] font-bold border',
                  record.overdueFollowUpsCount > 0
                    ? 'bg-accent-red/10 text-accent-red border-accent-red/25'
                    : 'bg-accent-amber/10 text-accent-amber border-accent-amber/25'
                )}
              >
                {record.pendingFollowUpsCount} Follow-up{record.pendingFollowUpsCount === 1 ? '' : 's'}
                {record.overdueFollowUpsCount > 0 ? ` (${record.overdueFollowUpsCount} due)` : ''}
              </span>
            )}
            {record.pendingResumeRequestsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-accent-blue/10 text-accent-blue border border-accent-blue/25">
                {record.pendingResumeRequestsCount} CV Req
              </span>
            )}
            {record.discussionsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-accent-purple/10 text-accent-purple border border-accent-purple/25">
                {record.discussionsCount}{' '}
                {isInterviewProxyTerminologyHidden()
                  ? record.discussionsCount === 1
                    ? 'Discussion'
                    : 'Discussions'
                  : record.discussionsCount === 1
                  ? 'Interview'
                  : 'Interviews'}
              </span>
            )}
            {record.pendingFollowUpsCount === 0 &&
              record.pendingResumeRequestsCount === 0 &&
              record.discussionsCount === 0 && (
                <span className="text-[10px] text-text-muted">No open alerts</span>
              )}
          </div>
        </div>

        {/* 5. Assigned Team */}
        <div className="w-44 shrink-0 hidden xl:block space-y-0.5 overflow-hidden text-[10px] leading-tight">
          <p className="truncate text-text-secondary" title={`Sales: ${record.assignedTeam.sales}`}>
            <span className="text-text-muted font-bold">SLS:</span> {record.assignedTeam.sales}
          </p>
          <p className="truncate text-text-secondary" title={`CS: ${record.assignedTeam.cs}`}>
            <span className="text-text-muted font-bold">CS:</span> {record.assignedTeam.cs}
          </p>
          <p className="truncate text-text-secondary" title={`TL: ${record.assignedTeam.marketingLeader}`}>
            <span className="text-text-muted font-bold">TL:</span> {record.assignedTeam.marketingLeader}
          </p>
          <p className="truncate text-text-secondary" title={`REC: ${record.assignedTeam.recruiter}`}>
            <span className="text-text-muted font-bold">REC:</span> {record.assignedTeam.recruiter}
          </p>
        </div>

        {/* 6. Updated & Actions */}
        <div className="w-52 shrink-0 flex items-center justify-end gap-1.5">
          <span className="text-[10px] text-text-muted mr-1 hidden lg:inline">
            {formatShortDate(candidate.updated_at)}
          </span>
          <button
            type="button"
            onClick={() => onOpenDetails(record)}
            className="px-2.5 py-1.5 bg-accent-blue text-white hover:bg-accent-blue/90 rounded-lg text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            Progress Details
          </button>
          <button
            type="button"
            onClick={() => onSelectCandidate(candidate)}
            className="p-1.5 bg-bg-tertiary hover:bg-border-primary text-text-secondary hover:text-text-primary rounded-lg border border-border-primary transition-colors cursor-pointer"
            title="Quick View Sheet"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <a
            href={`#candidate?id=${candidate.id}`}
            className="p-1.5 bg-bg-tertiary hover:bg-accent-blue/10 text-text-secondary hover:text-accent-blue rounded-lg border border-border-primary transition-colors"
            title="Open Full Profile"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    );
  }
);

ProfileProgressRow.displayName = 'ProfileProgressRow';

export const PratikProfileProgressList: React.FC<PratikProfileProgressListProps> = ({
  user,
  candidates,
  allUsers,
  applications,
  followUps,
  resumeRequests,
  interviews,
  targetRequests,
  onSelectCandidate,
  mode = 'higher_authority',
}) => {
  const isHigherAuthorityMode = mode === 'higher_authority';
  const isAuthorized = isHigherAuthorityMode
    ? canViewProfileProgressList(user)
    : isPratikShahUser(user);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [salesRepFilter, setSalesRepFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [progressFilter, setProgressFilter] = useState<ProgressFilterType>('all');
  const [shiftFilter, setShiftFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOptionType>('updated_desc');
  const [mobileVisibleCount, setMobileVisibleCount] = useState(MOBILE_PAGE_SIZE);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);

  // Date filter & calendar picker state (defaults to All Time to preserve existing view)
  const [datePreset, setDatePreset] = useState<PratikDateFilterPreset>('all');
  const [anchorDate, setAnchorDate] = useState<string>(() => getEasternDate());
  const [customStart, setCustomStart] = useState<string>(() => getEasternDate());
  const [customEnd, setCustomEnd] = useState<string>(() => getEasternDate());
  const [historicalApps, setHistoricalApps] = useState<Application[] | null>(null);
  const [isLoadingRangeApps, setIsLoadingRangeApps] = useState(false);
  const historicalAppsCacheRef = useRef<Map<string, Application[]>>(new Map());

  const activeDateRange = useMemo(
    () => computePratikDateRange(datePreset, anchorDate, customStart, customEnd),
    [datePreset, anchorDate, customStart, customEnd]
  );

  // On-demand bounded Firestore query when a date range extends earlier than current month
  useEffect(() => {
    if (!isAuthorized || !activeDateRange) {
      setHistoricalApps(null);
      setIsLoadingRangeApps(false);
      return;
    }

    const startOfCurrentMonth = `${getEasternDate().slice(0, 7)}-01`;
    if (activeDateRange.startDate >= startOfCurrentMonth) {
      setHistoricalApps(null);
      setIsLoadingRangeApps(false);
      return;
    }

    const cacheKey = `${activeDateRange.startDate}_${activeDateRange.endDate}`;
    const cached = historicalAppsCacheRef.current.get(cacheKey);
    if (cached) {
      setHistoricalApps(cached);
      setIsLoadingRangeApps(false);
      return;
    }

    let cancelled = false;
    setIsLoadingRangeApps(true);

    const appsQuery = query(
      collection(db, 'jpc_applications'),
      where('applied_at', '>=', activeDateRange.startDate),
      where('applied_at', '<=', activeDateRange.endDate)
    );

    getDocs(appsQuery)
      .then((snap) => {
        if (cancelled) return;
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Application, 'id'>) }))
          .filter((a) => a.crm_brand !== 'aurrum');
        historicalAppsCacheRef.current.set(cacheKey, rows);
        setHistoricalApps(rows);
      })
      .catch((err) => {
        if (!cancelled) {
          console.warn('[PratikProfileProgressList] Could not fetch historical applications:', err);
          setHistoricalApps(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingRangeApps(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthorized, activeDateRange]);

  const effectiveApplications = historicalApps ?? applications;

  const salesRepOptions = useMemo(() => {
    if (!isHigherAuthorityMode || !isAuthorized) return [];
    const usersById = new Map<string, User>();
    allUsers.forEach((u) => {
      if (u.id !== undefined && u.id !== null) {
        usersById.set(String(u.id).trim(), u);
      }
    });

    const counts = new Map<string, number>();
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c || Boolean(c.deleted_at) || c.crm_brand === 'aurrum') continue;
      if (!canUserAccessCandidate(c, user || null, allUsers)) continue;
      const key = String(c.assigned_sales || '').trim() || 'unassigned';
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    return Array.from(counts.entries())
      .map(([id, count]) => {
        const matched = id === 'unassigned' ? null : usersById.get(id);
        const label = id === 'unassigned' ? 'Unassigned Sales' : matched?.display_name || matched?.username || id;
        return { id, label, count };
      })
      .sort((a, b) => {
        if (a.id === 'unassigned') return 1;
        if (b.id === 'unassigned') return -1;
        return b.count - a.count || a.label.localeCompare(b.label);
      });
  }, [isHigherAuthorityMode, isAuthorized, candidates, allUsers, user]);

  const records = useMemo(
    () =>
      isHigherAuthorityMode
        ? buildHigherAuthorityProfileProgressRecords({
            user,
            candidates,
            allUsers,
            applications: effectiveApplications,
            followUps,
            resumeRequests,
            interviews,
            targetRequests,
            dateRange: activeDateRange,
            salesRepId: salesRepFilter,
          })
        : buildPratikProfileProgressRecords({
            user,
            candidates,
            allUsers,
            applications: effectiveApplications,
            followUps,
            resumeRequests,
            interviews,
            targetRequests,
            dateRange: activeDateRange,
          }),
    [
      isHigherAuthorityMode,
      user,
      candidates,
      allUsers,
      effectiveApplications,
      followUps,
      resumeRequests,
      interviews,
      targetRequests,
      activeDateRange,
      salesRepFilter,
    ]
  );

  const summary = useMemo(() => {
    let activePipeline = 0;
    let inMarketingOps = 0;
    let fullyOnboarded = 0;
    let withPendingFollowUps = 0;
    let overdueFollowUps = 0;
    let closedOrInactive = 0;
    let totalPeriodApps = 0;

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      totalPeriodApps += r.periodApps;
      if (r.lifecycleCategory === 'inactive' || r.lifecycleCategory === 'backout') {
        closedOrInactive += 1;
      } else {
        activePipeline += 1;
      }
      if (r.lifecycleCategory === 'marketing') {
        inMarketingOps += 1;
      }
      if (r.isFullyOnboarded) {
        fullyOnboarded += 1;
      }
      if (r.pendingFollowUpsCount > 0) {
        withPendingFollowUps += 1;
      }
      overdueFollowUps += r.overdueFollowUpsCount;
    }

    return {
      total: records.length,
      activePipeline,
      inMarketingOps,
      fullyOnboarded,
      withPendingFollowUps,
      overdueFollowUps,
      closedOrInactive,
      totalPeriodApps,
    };
  }, [records]);

  const stageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (let i = 0; i < records.length; i++) {
      const key = String(records[i].stageKey);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();

    const filtered = records.filter((r) => {
      const c = r.candidate;

      if (q) {
        const haystack = [
          c.full_name,
          c.id,
          c.email,
          c.phone,
          c.location,
          c.job_interest,
          c.domain_suggested,
          c.lead_source,
          c.notes,
          c.remarks,
          r.stageLabel,
          r.assignedTeam.sales,
          r.assignedTeam.cs,
          r.assignedTeam.marketingLeader,
          r.assignedTeam.recruiter,
          r.assignedTeam.resume,
          r.assignedTeam.leadGen,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (stageFilter === 'active_only') {
        if (r.lifecycleCategory === 'inactive' || r.lifecycleCategory === 'backout') return false;
      } else if (stageFilter !== 'all' && String(r.stageKey) !== stageFilter) {
        return false;
      }

      if (progressFilter === 'fully_onboarded' && !r.isFullyOnboarded) return false;
      if (
        progressFilter === 'in_progress' &&
        (r.completedMilestones === 0 || r.isFullyOnboarded)
      ) {
        return false;
      }
      if (progressFilter === 'not_started' && r.completedMilestones !== 0) return false;
      if (progressFilter === 'pending_followups' && r.pendingFollowUpsCount === 0) return false;
      if (progressFilter === 'with_discussions' && r.discussionsCount === 0) return false;

      if (shiftFilter !== 'all') {
        const currentShift = (c.shift_preference || '').trim();
        if (shiftFilter === 'Not Set') {
          if (currentShift && currentShift !== 'Not Set') return false;
        } else if (currentShift !== shiftFilter) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'created_desc') {
        const tA = parseTimestampMs(a.candidate.created_at);
        const tB = parseTimestampMs(b.candidate.created_at);
        return tB - tA;
      }
      if (sortBy === 'progress_desc') {
        return (
          b.milestonePercent - a.milestonePercent ||
          b.monthApps - a.monthApps
        );
      }
      if (sortBy === 'apps_desc') {
        return (
          b.periodApps - a.periodApps ||
          b.monthApps - a.monthApps ||
          b.todayApps - a.todayApps
        );
      }
      if (sortBy === 'name_asc') {
        return (a.candidate.full_name || '').localeCompare(b.candidate.full_name || '');
      }
      const uA = parseTimestampMs(a.candidate.updated_at || a.candidate.created_at);
      const uB = parseTimestampMs(b.candidate.updated_at || b.candidate.created_at);
      return uB - uA;
    });

    return sorted;
  }, [records, debouncedSearch, stageFilter, progressFilter, shiftFilter, sortBy]);

  useEffect(() => {
    setMobileVisibleCount(MOBILE_PAGE_SIZE);
  }, [debouncedSearch, salesRepFilter, stageFilter, progressFilter, shiftFilter, sortBy, datePreset, anchorDate, customStart, customEnd]);

  const hasActiveFilters =
    datePreset !== 'all' ||
    salesRepFilter !== 'all' ||
    search.trim() !== '' ||
    stageFilter !== 'all' ||
    progressFilter !== 'all' ||
    shiftFilter !== 'all' ||
    sortBy !== 'updated_desc';

  const resetFilters = useCallback(() => {
    const today = getEasternDate();
    setDatePreset('all');
    setAnchorDate(today);
    setCustomStart(today);
    setCustomEnd(today);
    setSalesRepFilter('all');
    setSearch('');
    setStageFilter('all');
    setProgressFilter('all');
    setShiftFilter('all');
    setSortBy('updated_desc');
  }, []);

  const selectedRecord = useMemo(
    () => (selectedCandidateId ? records.find((r) => r.candidate.id === selectedCandidateId) || null : null),
    [records, selectedCandidateId]
  );

  const handleOpenDetails = useCallback((record: ProfileProgressRecord) => {
    setSelectedCandidateId(record.candidate.id);
  }, []);

  const rowData = useMemo<RowExtraProps>(
    () => ({
      items: filteredRecords,
      hasDateFilter: Boolean(activeDateRange),
      onOpenDetails: handleOpenDetails,
      onSelectCandidate,
    }),
    [filteredRecords, activeDateRange, handleOpenDetails, onSelectCandidate]
  );

  const stageFilterOptions = useMemo(() => {
    const keys = Array.from(stageCounts.keys());
    return keys
      .map((key) => ({
        key,
        label: getDisplayStageInfo(key).label,
        count: stageCounts.get(key) || 0,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [stageCounts]);

  const kpiCards = [
    {
      label: isHigherAuthorityMode ? 'Total Profiles' : 'Total Assigned Profiles',
      value: summary.total,
      sub: isHigherAuthorityMode ? 'Across team scope' : 'Assigned to Pratik Shah',
      icon: Users,
      color: 'text-accent-blue',
      bg: 'bg-accent-blue/10',
    },
    {
      label: 'Active Pipeline',
      value: summary.activePipeline,
      sub: 'Open progression stages',
      icon: Activity,
      color: 'text-accent-teal',
      bg: 'bg-accent-teal/10',
    },
    {
      label: 'Marketing & Active Ops',
      value: summary.inMarketingOps,
      sub: 'Marketing / Discussions / App',
      icon: TrendingUp,
      color: 'text-accent-purple',
      bg: 'bg-accent-purple/10',
    },
    {
      label: 'Fully Onboarded (10/10)',
      value: summary.fullyOnboarded,
      sub: 'All 10 status flags done',
      icon: ShieldCheck,
      color: 'text-accent-green',
      bg: 'bg-accent-green/10',
    },
    {
      label: 'Pending Follow-Ups',
      value: summary.withPendingFollowUps,
      sub: `${summary.overdueFollowUps} due/overdue`,
      icon: Clock,
      color: 'text-accent-amber',
      bg: 'bg-accent-amber/10',
    },
    {
      label: 'Closed / Inactive',
      value: summary.closedOrInactive,
      sub: 'Not interested / Eligible / Backout',
      icon: XCircle,
      color: 'text-accent-red',
      bg: 'bg-accent-red/10',
    },
  ];

  const paymentsHidden = isPaymentsRevenueDisabled();
  const proxyTerminologyHidden = isInterviewProxyTerminologyHidden();

  // Strict authorization guard: only higher-authority roles (or Pratik in legacy mode) may view
  if (!isAuthorized) {
    return null;
  }

  return (
    <section
      id="pratik-profile-progress-section"
      className="bg-bg-secondary border border-border-primary rounded-2xl sm:rounded-[32px] p-5 sm:p-8 shadow-sm space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-accent-blue/10 text-accent-blue border border-accent-blue/20 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold text-text-primary tracking-tight">
                Profile Progress Data List
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-accent-blue/10 text-accent-blue border border-accent-blue/20">
                {isHigherAuthorityMode
                  ? `Team Oversight (${records.length})`
                  : `Pratik Shah Assigned Only (${records.length})`}
              </span>
              {activeDateRange && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-accent-teal/10 text-accent-teal border border-accent-teal/25">
                  {DATE_PRESETS.find((p) => p.id === datePreset)?.label}: {activeDateRange.label}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-text-secondary mt-1">
              {isHigherAuthorityMode
                ? activeDateRange
                  ? `Showing ${records.length} profile${records.length === 1 ? '' : 's'} with creation, updates, applications, follow-ups, or recruitment activity in ${activeDateRange.label}.`
                  : `Overseeing ${records.length} candidate profiles across all team members' pipelines, onboarding milestones, applications, follow-ups, and discussions.`
                : activeDateRange
                ? `Showing ${records.length} Pratik Shah profile${records.length === 1 ? '' : 's'} with creation, updates, applications, follow-ups, or recruitment activity in ${activeDateRange.label}.`
                : `Complete stage, onboarding milestone, application target, follow-up, and team progress details across all ${records.length} profiles assigned to Pratik Shah.`}
            </p>
          </div>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="self-start lg:self-auto flex items-center gap-1.5 px-3.5 py-2 bg-bg-tertiary hover:bg-border-primary border border-border-primary rounded-xl text-xs font-bold text-text-primary transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </button>
        )}
      </div>

      {/* Date Filter & Calendar Date Picker Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-bg-tertiary/30 p-3.5 rounded-2xl border border-border-primary">
        <div className="flex flex-wrap items-center gap-1.5">
          {DATE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setDatePreset(preset.id)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border',
                datePreset === preset.id
                  ? 'bg-accent-blue text-white border-accent-blue shadow-sm'
                  : 'bg-bg-secondary text-text-secondary border-border-primary hover:text-text-primary hover:border-accent-blue/40'
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {datePreset !== 'all' && (
          <div className="flex flex-wrap items-center gap-2">
            {datePreset !== 'custom' ? (
              <>
                <button
                  type="button"
                  onClick={() => setAnchorDate((prev) => shiftAnchorDate(datePreset, prev, -1))}
                  className="p-2 bg-bg-secondary hover:bg-bg-tertiary border border-border-primary rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                  title="Previous period"
                  aria-label="Previous period"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="relative flex items-center bg-bg-secondary border border-border-primary rounded-xl px-3 py-1.5 gap-2">
                  <Calendar className="w-3.5 h-3.5 text-accent-blue shrink-0" />
                  <input
                    type="date"
                    value={anchorDate}
                    onChange={(e) => e.target.value && setAnchorDate(e.target.value)}
                    aria-label="Select reference calendar date"
                    className="bg-transparent text-xs font-bold text-text-primary focus:outline-none cursor-pointer"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAnchorDate((prev) => shiftAnchorDate(datePreset, prev, 1))}
                  className="p-2 bg-bg-secondary hover:bg-bg-tertiary border border-border-primary rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                  title="Next period"
                  aria-label="Next period"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setAnchorDate(getEasternDate())}
                  className="px-2.5 py-1.5 bg-bg-secondary hover:bg-accent-blue/10 border border-border-primary hover:border-accent-blue/40 rounded-xl text-[11px] font-bold text-accent-blue transition-colors cursor-pointer"
                >
                  Today
                </button>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 bg-bg-secondary border border-border-primary rounded-xl px-3 py-1.5 text-xs">
                  <span className="text-[10px] font-black uppercase text-text-muted">From</span>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => e.target.value && setCustomStart(e.target.value)}
                    aria-label="Custom start date"
                    className="bg-transparent text-xs font-bold text-text-primary focus:outline-none cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-1.5 bg-bg-secondary border border-border-primary rounded-xl px-3 py-1.5 text-xs">
                  <span className="text-[10px] font-black uppercase text-text-muted">To</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => e.target.value && setCustomEnd(e.target.value)}
                    aria-label="Custom end date"
                    className="bg-transparent text-xs font-bold text-text-primary focus:outline-none cursor-pointer"
                  />
                </label>
              </div>
            )}

            {activeDateRange && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-bg-secondary border border-border-primary text-[11px]">
                {isLoadingRangeApps ? (
                  <Loader2 className="w-3.5 h-3.5 text-accent-blue animate-spin shrink-0" />
                ) : (
                  <span className="font-bold text-text-primary">{activeDateRange.label}</span>
                )}
                <span className="text-text-muted">·</span>
                <span className="font-bold text-accent-teal">
                  Period Apps: {summary.totalPeriodApps}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Summary KPI Bar */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-bg-tertiary/40 border border-border-primary rounded-2xl p-3.5 flex flex-col justify-between gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider line-clamp-2">
                {card.label}
              </span>
              <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center shrink-0', card.bg, card.color)}>
                <card.icon className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-xl font-black text-text-primary">{card.value}</p>
              <p className="text-[10px] text-text-muted truncate mt-0.5">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <div
        className={cn(
          'grid grid-cols-1 sm:grid-cols-2 gap-3 bg-bg-tertiary/30 p-3.5 rounded-2xl border border-border-primary',
          isHigherAuthorityMode ? 'lg:grid-cols-7' : 'lg:grid-cols-6'
        )}
      >
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, ID, email, phone, source, team, notes..."
            className="w-full bg-bg-secondary border border-border-primary rounded-xl pl-10 pr-4 py-2 text-xs text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
          />
        </div>

        {isHigherAuthorityMode && (
          <select
            value={salesRepFilter}
            onChange={(e) => setSalesRepFilter(e.target.value)}
            aria-label="Filter by Sales Owner"
            className="w-full bg-bg-secondary border border-border-primary rounded-xl px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent-blue cursor-pointer"
          >
            <option value="all">All Team Members</option>
            {salesRepOptions.map((rep) => (
              <option key={rep.id} value={rep.id}>
                {rep.label} ({rep.count})
              </option>
            ))}
          </select>
        )}

        <div className="relative">
          <Filter className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="w-full bg-bg-secondary border border-border-primary rounded-xl pl-8 pr-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent-blue cursor-pointer"
          >
            <option value="all">All Stages ({records.length})</option>
            <option value="active_only">Active Pipeline Only ({summary.activePipeline})</option>
            {stageFilterOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label} ({opt.count})
              </option>
            ))}
          </select>
        </div>

        <select
          value={progressFilter}
          onChange={(e) => setProgressFilter(e.target.value as ProgressFilterType)}
          className="w-full bg-bg-secondary border border-border-primary rounded-xl px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent-blue cursor-pointer"
        >
          <option value="all">All Progress</option>
          <option value="fully_onboarded">Fully Onboarded (10/10)</option>
          <option value="in_progress">In Progress (1–9/10)</option>
          <option value="not_started">Not Started (0/10)</option>
          <option value="pending_followups">With Pending Follow-Ups</option>
          <option value="with_discussions">
            {proxyTerminologyHidden ? 'With Client Discussions' : 'With Interviews / Discussions'}
          </option>
        </select>

        <select
          value={shiftFilter}
          onChange={(e) => setShiftFilter(e.target.value)}
          className="w-full bg-bg-secondary border border-border-primary rounded-xl px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent-blue cursor-pointer"
        >
          <option value="all">All Shifts</option>
          <option value="Day Shift">Day Shift</option>
          <option value="Night Shift">Night Shift</option>
          <option value="Not Set">Not Set</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOptionType)}
          className="w-full bg-bg-secondary border border-border-primary rounded-xl px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent-blue cursor-pointer"
        >
          <option value="updated_desc">Sort: Recently Updated</option>
          <option value="created_desc">Sort: Newest Created</option>
          <option value="progress_desc">Sort: Highest Progress %</option>
          <option value="apps_desc">
            {activeDateRange ? 'Sort: Most Period Apps' : 'Sort: Most Monthly Apps'}
          </option>
          <option value="name_asc">Sort: Name (A–Z)</option>
        </select>
      </div>

      {/* Desktop Virtualized Table */}
      <div className="hidden md:flex flex-col bg-bg-tertiary/20 rounded-2xl border border-border-primary overflow-hidden">
        <div className="overflow-x-auto touch-scroll custom-scrollbar">
          <div className="min-w-[1040px]">
            {/* Header */}
            <div className="bg-bg-tertiary/70 border-b border-border-primary flex items-center px-4 py-3 gap-3 text-[10px] font-black text-text-muted uppercase tracking-widest">
              <div className="flex-1 min-w-[240px]">Profile & Contact</div>
              <div className="w-48 shrink-0">Stage & Status</div>
              <div className="w-52 shrink-0">Onboarding Progress</div>
              <div className="w-44 shrink-0">Apps & Activity</div>
              <div className="w-44 shrink-0 hidden xl:block">Assigned Team</div>
              <div className="w-52 shrink-0 text-right">Updated & Actions</div>
            </div>

            {filteredRecords.length > 0 ? (
              <List<RowExtraProps>
                rowCount={filteredRecords.length}
                rowHeight={96}
                style={{ height: Math.min(600, Math.max(192, filteredRecords.length * 96)), width: '100%' }}
                rowProps={rowData}
                className="custom-scrollbar"
                rowComponent={ProfileProgressRow as any}
              />
            ) : (
              <div className="py-16 text-center px-6">
                <Users className="w-10 h-10 text-text-muted mx-auto mb-3" />
                <p className="text-sm font-bold text-text-primary">No matching profiles found</p>
                <p className="text-xs text-text-muted mt-1">
                  Try clearing or adjusting the search or filters above.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="px-4 py-3 bg-bg-secondary border-t border-border-primary flex items-center justify-between text-xs text-text-muted">
          <span>
            Showing <strong className="text-text-primary">{filteredRecords.length}</strong> of{' '}
            <strong className="text-text-primary">{records.length}</strong>{' '}
            {isHigherAuthorityMode ? 'profiles across team scope' : 'profiles assigned to Pratik Shah'}
          </span>
          <span className="text-[11px] font-semibold">
            Click "Progress Details" on any row to view full milestone & status breakdown
          </span>
        </div>
      </div>

      {/* Mobile Card View */}
      <div className="block md:hidden space-y-3">
        {filteredRecords.slice(0, mobileVisibleCount).map((record) => {
          const c = record.candidate;
          return (
            <div
              key={c.id}
              className="bg-bg-tertiary/30 border border-border-primary rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="font-bold text-sm text-text-primary truncate">{c.full_name || 'Unnamed Profile'}</h4>
                    <ShiftPreferenceBadge shift={c.shift_preference} size="xs" showNotSet={false} />
                    {c.is_free_trial && (
                      <FreeTrialBadge
                        size="sm"
                        startDate={c.free_trial_start_date}
                        endDate={c.free_trial_end_date}
                      />
                    )}
                  </div>
                  <p className="text-[10px] font-mono text-text-muted mt-0.5">{c.id}</p>
                  <p className="text-[11px] text-text-secondary truncate mt-0.5">
                    {c.email || '—'} · {c.phone || '—'}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-bg-secondary border border-border-primary text-text-primary shrink-0">
                  {record.stageLabel}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-text-secondary">
                    Onboarding: {record.completedMilestones}/{record.totalMilestones}
                  </span>
                  <span className="font-black text-accent-blue">{record.milestonePercent}%</span>
                </div>
                <div className="w-full h-1.5 bg-bg-secondary rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      record.isFullyOnboarded ? 'bg-accent-green' : 'bg-accent-blue'
                    )}
                    style={{ width: `${record.milestonePercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] bg-bg-secondary/70 p-2.5 rounded-xl border border-border-primary/60">
                <div className="truncate">
                  <span className="text-[9px] font-bold text-text-muted uppercase block">
                    {activeDateRange ? 'Apps (Today / Period)' : 'Apps (Today / Mo)'}
                  </span>
                  <span className="font-bold text-text-primary">
                    {record.todayApps}/{record.dailyTarget} ·{' '}
                    {activeDateRange ? `${record.periodApps} period` : `${record.monthApps} mo`}
                  </span>
                </div>
                <div className="truncate">
                  <span className="text-[9px] font-bold text-text-muted uppercase block">Follow-Ups / CS</span>
                  <span className="font-bold text-text-primary truncate block">
                    {record.pendingFollowUpsCount} open · {record.assignedTeam.cs}
                  </span>
                </div>
              </div>

              {c.notes && (
                <p className="text-[11px] text-text-muted line-clamp-2 italic">"{c.notes}"</p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenDetails(record)}
                  className="flex-1 py-2 px-3 bg-accent-blue text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Progress Details
                </button>
                <a
                  href={`#candidate?id=${c.id}`}
                  className="py-2 px-3 bg-bg-secondary border border-border-primary text-text-primary rounded-xl text-xs font-bold"
                >
                  Full Profile
                </a>
              </div>
            </div>
          );
        })}

        {filteredRecords.length === 0 && (
          <div className="p-8 text-center bg-bg-tertiary/30 border border-dashed border-border-primary rounded-2xl text-xs text-text-muted">
            No matching profiles found.
          </div>
        )}

        {filteredRecords.length > mobileVisibleCount && (
          <button
            type="button"
            onClick={() => setMobileVisibleCount((prev) => prev + MOBILE_PAGE_SIZE)}
            className="w-full py-2.5 bg-bg-tertiary hover:bg-accent-blue/10 border border-border-primary hover:border-accent-blue/40 rounded-xl text-xs font-bold text-text-primary transition-colors cursor-pointer"
          >
            Load More ({filteredRecords.length - mobileVisibleCount} remaining)
          </button>
        )}
      </div>

      {/* Detailed Profile Progress Modal */}
      <Modal
        isOpen={Boolean(selectedRecord)}
        onClose={() => setSelectedCandidateId(null)}
        title={
          selectedRecord
            ? `${selectedRecord.candidate.full_name || 'Unnamed Profile'} — Complete Profile Progress`
            : 'Profile Progress Details'
        }
        maxWidth="max-w-4xl"
        footer={
          selectedRecord ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const cand = selectedRecord.candidate;
                  setSelectedCandidateId(null);
                  onSelectCandidate(cand);
                }}
                className="px-4 py-2 bg-bg-secondary hover:bg-bg-tertiary border border-border-primary rounded-xl text-xs font-bold text-text-primary cursor-pointer"
              >
                Open Quick Sheet
              </button>
              <a
                href={`#candidate?id=${selectedRecord.candidate.id}`}
                className="px-4 py-2 bg-accent-blue hover:bg-accent-blue/90 text-white rounded-xl text-xs font-bold text-center"
              >
                Open Full CRM Profile
              </a>
            </>
          ) : undefined
        }
      >
        {selectedRecord && (
          <div className="space-y-6 text-xs">
            {/* Identity & Lifecycle Header */}
            <div className="bg-bg-tertiary/40 border border-border-primary rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-bg-secondary border border-border-primary flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: selectedRecord.stageColor }}
                    />
                    {selectedRecord.stageLabel}
                  </span>
                  <span className="text-[11px] font-mono text-text-muted bg-bg-secondary px-2 py-1 rounded-lg border border-border-primary">
                    ID: {selectedRecord.candidate.id}
                  </span>
                  <ShiftPreferenceBadge shift={selectedRecord.candidate.shift_preference} size="sm" />
                  {selectedRecord.candidate.is_free_trial && (
                    <FreeTrialBadge
                      size="md"
                      showDaysRemaining
                      startDate={selectedRecord.candidate.free_trial_start_date}
                      endDate={selectedRecord.candidate.free_trial_end_date}
                    />
                  )}
                </div>
                <span className="font-black text-accent-blue text-sm">
                  {selectedRecord.completedMilestones}/{selectedRecord.totalMilestones} Milestones ({selectedRecord.milestonePercent}%)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-border-primary/50">
                <div className="flex items-center gap-2 text-text-secondary">
                  <Mail className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span className="break-all">{selectedRecord.candidate.email || '—'}</span>
                </div>
                <div className="flex items-center gap-2 text-text-secondary">
                  <Phone className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>{selectedRecord.candidate.phone || '—'}</span>
                </div>
                <div className="flex items-center gap-2 text-text-secondary">
                  <MapPin className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>{selectedRecord.candidate.location || '—'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-text-muted uppercase block">Domain / Job Interest</span>
                  <span className="font-semibold text-text-primary">
                    {selectedRecord.candidate.domain_suggested || selectedRecord.candidate.domain_interested || '—'} ·{' '}
                    {selectedRecord.candidate.job_interest || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-text-muted uppercase block">Lead Source & Dates</span>
                  <span className="font-semibold text-text-primary">
                    {selectedRecord.candidate.lead_source || '—'} · Created {formatShortDate(selectedRecord.candidate.created_at)} · Updated{' '}
                    {formatShortDate(selectedRecord.candidate.updated_at)}
                  </span>
                </div>
                {!paymentsHidden && (selectedRecord.candidate.package_name || selectedRecord.candidate.package_amount) && (
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Package</span>
                    <span className="font-semibold text-text-primary">
                      {selectedRecord.candidate.package_name || 'Standard'}
                      {Number.isFinite(Number(selectedRecord.candidate.package_amount)) &&
                      Number(selectedRecord.candidate.package_amount) > 0
                        ? ` ($${Number(selectedRecord.candidate.package_amount).toLocaleString()})`
                        : ''}
                    </span>
                  </div>
                )}
              </div>

              {(selectedRecord.candidate.backed_out_at ||
                selectedRecord.candidate.backout_reason ||
                selectedRecord.candidate.not_interested_at ||
                selectedRecord.candidate.not_eligible_at) && (
                <div className="p-3 bg-accent-red/5 border border-accent-red/20 rounded-xl text-[11px] text-accent-red space-y-1">
                  {selectedRecord.candidate.backed_out_at && (
                    <p>
                      <strong>Backed Out:</strong> {formatShortDate(selectedRecord.candidate.backed_out_at)}
                      {selectedRecord.candidate.backout_reason ? ` — ${selectedRecord.candidate.backout_reason}` : ''}
                    </p>
                  )}
                  {selectedRecord.candidate.not_interested_at && (
                    <p>
                      <strong>Marked Not Interested:</strong> {formatShortDate(selectedRecord.candidate.not_interested_at)}
                    </p>
                  )}
                  {selectedRecord.candidate.not_eligible_at && (
                    <p>
                      <strong>Marked Not Eligible:</strong> {formatShortDate(selectedRecord.candidate.not_eligible_at)}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* 10 Onboarding Milestones Grouped by Team */}
            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-text-primary flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-accent-green" />
                Onboarding Status Flags Checklist
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {MILESTONE_GROUPS.map((group) => (
                  <div
                    key={group}
                    className="bg-bg-tertiary/30 border border-border-primary rounded-2xl p-3.5 space-y-2"
                  >
                    <p className="text-[10px] font-black text-text-muted uppercase tracking-widest border-b border-border-primary pb-1">
                      {group}
                    </p>
                    <div className="space-y-1.5">
                      {selectedRecord.milestones
                        .filter((m) => m.group === group)
                        .map((m) => (
                          <div key={m.key} className="flex items-center justify-between gap-2">
                            <span className="font-medium text-text-primary">{m.label}</span>
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-full text-[10px] font-bold border',
                                m.done
                                  ? 'bg-accent-green/10 text-accent-green border-accent-green/25'
                                  : 'bg-bg-secondary text-text-muted border-border-primary'
                              )}
                            >
                              {m.done ? 'Done' : 'Pending'}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Assigned Team & Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-bg-tertiary/30 border border-border-primary rounded-2xl p-4 space-y-2.5">
                <h4 className="text-xs font-black uppercase tracking-wider text-text-primary flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-accent-blue" />
                  Assigned Team Roster
                </h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Sales Owner</span>
                    <span className="font-bold text-text-primary">{selectedRecord.assignedTeam.sales}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">CS Representative</span>
                    <span className="font-semibold text-text-primary">{selectedRecord.assignedTeam.cs}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Marketing Leader</span>
                    <span className="font-semibold text-text-primary">{selectedRecord.assignedTeam.marketingLeader}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Recruiter</span>
                    <span className="font-semibold text-text-primary">{selectedRecord.assignedTeam.recruiter}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Resume Team</span>
                    <span className="font-semibold text-text-primary">{selectedRecord.assignedTeam.resume}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Lead Gen By</span>
                    <span className="font-semibold text-text-primary">{selectedRecord.assignedTeam.leadGen}</span>
                  </div>
                </div>
              </div>

              <div className="bg-bg-tertiary/30 border border-border-primary rounded-2xl p-4 space-y-2.5">
                <h4 className="text-xs font-black uppercase tracking-wider text-text-primary flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-accent-teal" />
                  Application, Documents & Activity Status
                </h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Today / Daily Target</span>
                    <span className="font-bold text-text-primary">
                      {selectedRecord.todayApps} / {selectedRecord.dailyTarget} ({selectedRecord.dailyTargetPercent}%)
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">
                      {activeDateRange ? `Period Apps (${activeDateRange.label})` : 'This Month Apps'}
                    </span>
                    <span className="font-bold text-text-primary">
                      {activeDateRange ? selectedRecord.periodApps : selectedRecord.monthApps}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Profiles / Target Req</span>
                    <span className="font-semibold text-text-primary">
                      {selectedRecord.profilesCount} Profile(s)
                      {selectedRecord.hasPendingTargetRequest ? ' · Reduction Pending' : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Documents & Portal</span>
                    <span className="font-semibold text-text-primary">
                      CV: {selectedRecord.hasResumeFile ? `Yes (${selectedRecord.resumeVersionsCount} ver)` : 'No'} · Agr:{' '}
                      {selectedRecord.hasAgreementFile ? 'Yes' : 'No'} · Portal: {selectedRecord.hasPortalAccess ? 'Active' : 'No'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">Resume Requests</span>
                    <span className="font-semibold text-text-primary">
                      {selectedRecord.pendingResumeRequestsCount} pending / {selectedRecord.totalResumeRequestsCount} total
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase block">
                      {proxyTerminologyHidden ? 'Candidate Discussions' : 'Discussions / Interviews'}
                    </span>
                    <span className="font-semibold text-text-primary">
                      {selectedRecord.discussionsCount > 0
                        ? `${selectedRecord.discussionsCount} (${selectedRecord.latestDiscussionCompany || 'Client'} · ${selectedRecord.latestDiscussionStatus || 'Active'})`
                        : 'None'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Next Follow-up & Notes / Remarks */}
            <div className="space-y-3">
              {selectedRecord.nextFollowUp && (
                <div className="p-3.5 bg-accent-amber/5 border border-accent-amber/20 rounded-2xl flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-accent-amber shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-text-primary">
                      Next Pending Follow-Up ({formatShortDate(selectedRecord.nextFollowUp.date)}) · {selectedRecord.pendingFollowUpsCount} open (
                      {selectedRecord.overdueFollowUpsCount} due/overdue)
                    </p>
                    {selectedRecord.nextFollowUp.note && (
                      <p className="text-text-secondary mt-0.5 whitespace-pre-wrap">
                        {selectedRecord.nextFollowUp.note}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {(selectedRecord.candidate.notes || selectedRecord.candidate.remarks) && (
                <div className="bg-bg-tertiary/30 border border-border-primary rounded-2xl p-4 space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-text-primary flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-accent-purple" />
                    Full Notes & Remarks
                  </h4>
                  {selectedRecord.candidate.notes && (
                    <div>
                      <span className="text-[10px] font-bold text-text-muted uppercase block">Notes</span>
                      <p className="text-text-secondary whitespace-pre-wrap mt-0.5">
                        {selectedRecord.candidate.notes}
                      </p>
                    </div>
                  )}
                  {selectedRecord.candidate.remarks && (
                    <div className="pt-2 border-t border-border-primary/40">
                      <span className="text-[10px] font-bold text-text-muted uppercase block">Remarks</span>
                      <p className="text-text-secondary whitespace-pre-wrap mt-0.5">
                        {selectedRecord.candidate.remarks}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
};
