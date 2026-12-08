import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Shield,
  ArrowRightLeft,
  Search,
  TrendingUp,
  AlertCircle,
  Activity,
  AlertTriangle,
  HelpCircle,
  ExternalLink,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useDebounce } from '../lib/hooks';
import { STAGES } from '../constants';
import {
  isCompletedStageDisabled,
  isOfferStageDisabled,
} from '../lib/featureFlags';
import {
  canReassignTeamProfiles,
  canViewTeamProfileDistribution,
} from '../lib/permissions';
import { buildTeamLeaderProfileClusters } from '../lib/teamProfileDistribution';
import { User, Candidate, Stage } from '../types';

interface MarketingProfileDashboardProps {
  team: User[];
  candidates: Candidate[];
  onReassignClick: (recruiter: User) => void;
  currentUser: User | null;
}

function getStageLabel(stage?: string | null): string {
  if (!stage) return 'Unknown';
  if (stage === 'offer' && isOfferStageDisabled()) return 'Under Review';
  if (stage === 'completed' && isCompletedStageDisabled()) return 'Placed';
  return STAGES[stage as Stage]?.label || stage.replace(/_/g, ' ');
}

function getStageShortLabel(stage?: string | null): string {
  const full = getStageLabel(stage);
  return full.split('. ')[1] || full;
}

export const MarketingProfileDashboard: React.FC<MarketingProfileDashboardProps> = ({
  team,
  candidates,
  onReassignClick,
  currentUser,
}) => {
  const [viewMode, setViewMode] = useState<'hierarchy' | 'leaderboard'>('hierarchy');
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 300);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'leave'>('all');
  const [expandedLeaderboardRows, setExpandedLeaderboardRows] = useState<Record<string, boolean>>({});

  // Build actual CRM clusters & recruiter-wise profile lists with strict role isolation
  const distribution = useMemo(
    () => buildTeamLeaderProfileClusters(team, candidates, currentUser),
    [team, candidates, currentUser]
  );

  // Load calculations
  const getWorkloadClass = (count: number) => {
    if (count <= 2) {
      return {
        label: 'Light Load',
        badge: 'bg-accent-blue/10 text-accent-blue border-accent-blue/20',
        bar: 'bg-accent-blue',
      };
    }
    if (count <= 8) {
      return {
        label: 'Optimal Load',
        badge: 'bg-accent-green/10 text-accent-green border-accent-green/20',
        bar: 'bg-accent-green',
      };
    }
    if (count <= 14) {
      return {
        label: 'Heavy Load',
        badge: 'bg-accent-amber/10 text-accent-amber border-accent-amber/20',
        bar: 'bg-accent-amber',
      };
    }
    return {
      label: 'Overloaded',
      badge: 'bg-accent-red/10 text-accent-red border-accent-red/30 animate-pulse',
      bar: 'bg-accent-red',
    };
  };

  // Summary statistics derived from scoped distribution
  const stats = useMemo(() => {
    const visibleRecruiters = distribution.globalLeaderboard;
    const directAssignedCount = distribution.clusters.reduce(
      (sum, c) => sum + c.directCount,
      0
    );
    const totalAssigned =
      visibleRecruiters.reduce((sum, r) => sum + r.count, 0) + directAssignedCount;
    const activeRecruiters = visibleRecruiters.filter((r) => !r.recruiter.is_on_leave);
    const averageLoad =
      activeRecruiters.length > 0
        ? (totalAssigned / activeRecruiters.length).toFixed(1)
        : '0';

    const unassignedCount = candidates.filter(
      (c) =>
        !c.deleted_at &&
        c.crm_brand !== 'aurrum' &&
        !c.assigned_marketing_leader &&
        !c.assigned_recruiter &&
        c.current_stage !== 'completed' &&
        c.current_stage !== 'not_interested' &&
        c.current_stage !== 'not_eligible'
    ).length;

    let overloadedCount = 0;
    let underloadedCount = 0;
    visibleRecruiters.forEach((r) => {
      if (r.count > 14) overloadedCount++;
      if (r.count <= 2) underloadedCount++;
    });

    return {
      totalAssigned,
      averageLoad,
      unassignedCount,
      overloadedCount,
      underloadedCount,
      totalRecruiters: visibleRecruiters.length,
    };
  }, [distribution, candidates]);

  const queryLower = debouncedSearch.trim().toLowerCase();

  const matchesRecruiterOrProfiles = (
    recruiter: User,
    recCandidates: Candidate[],
    leaderMatch = false
  ): boolean => {
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && !recruiter.is_on_leave) ||
      (statusFilter === 'leave' && recruiter.is_on_leave);
    if (!matchesStatus) return false;
    if (!queryLower || leaderMatch) return true;

    const recruiterText = `${recruiter.display_name || ''} ${recruiter.username || ''}`.toLowerCase();
    if (recruiterText.includes(queryLower)) return true;

    return recCandidates.some((c) =>
      `${c.full_name || ''} ${c.id || ''}`.toLowerCase().includes(queryLower)
    );
  };

  // Filtered clusters for Marketing Cluster Hierarchy view
  const filteredClusters = useMemo(() => {
    return distribution.clusters
      .map((cluster) => {
        const leaderText = `${cluster.leader.display_name || ''} ${cluster.leader.username || ''}`.toLowerCase();
        const leaderMatches = Boolean(queryLower && leaderText.includes(queryLower));
        const directMatch = Boolean(
          queryLower &&
            cluster.directCandidates.some((c) =>
              `${c.full_name || ''} ${c.id || ''}`.toLowerCase().includes(queryLower)
            )
        );

        const filteredRecruiters = cluster.recruitersDetails.filter((rd) =>
          matchesRecruiterOrProfiles(rd.recruiter, rd.candidates, leaderMatches)
        );

        if (queryLower && !leaderMatches && !directMatch && filteredRecruiters.length === 0) {
          return null;
        }

        const filteredDirect =
          queryLower && !leaderMatches
            ? cluster.directCandidates.filter((c) =>
                `${c.full_name || ''} ${c.id || ''}`.toLowerCase().includes(queryLower)
              )
            : cluster.directCandidates;

        return {
          ...cluster,
          directCandidates: filteredDirect,
          recruitersDetails: filteredRecruiters,
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);
  }, [distribution.clusters, queryLower, statusFilter]);

  const filteredIndependentRecruiters = useMemo(() => {
    return distribution.independentRecruiters.filter((rd) =>
      matchesRecruiterOrProfiles(rd.recruiter, rd.candidates)
    );
  }, [distribution.independentRecruiters, queryLower, statusFilter]);

  const filteredLeaderboard = useMemo(() => {
    return distribution.globalLeaderboard.filter((item) => {
      const leaderMatches = Boolean(
        queryLower && item.leaderName.toLowerCase().includes(queryLower)
      );
      return matchesRecruiterOrProfiles(item.recruiter, item.candidates, leaderMatches);
    });
  }, [distribution.globalLeaderboard, queryLower, statusFilter]);

  // Strict authorization guard (placed after all hooks)
  if (!canViewTeamProfileDistribution(currentUser)) {
    return null;
  }

  const toggleLeaderboardExpand = (recruiterId: string | number) => {
    const key = String(recruiterId);
    setExpandedLeaderboardRows((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderRecruiterCard = (
    recruiter: User,
    recCandidates: Candidate[],
    count: number,
    stages: Record<string, number>
  ) => {
    const loadInfo = getWorkloadClass(count);
    const canReassign = canReassignTeamProfiles(currentUser, recruiter);

    return (
      <div
        key={recruiter.id}
        className="bg-bg-tertiary border border-border-primary hover:border-border-secondary p-5 rounded-2xl transition-all shadow-sm flex flex-col justify-between min-h-[14rem] relative group"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h6 className="font-bold text-text-primary text-sm truncate">
                {recruiter.display_name}
              </h6>
              <p className="text-[10px] text-text-muted truncate">@{recruiter.username}</p>
            </div>
            <span
              className={cn(
                'px-2 py-0.5 border rounded text-[9px] font-black uppercase whitespace-nowrap shrink-0',
                loadInfo.badge
              )}
            >
              {count} Profile{count === 1 ? '' : 's'} • {loadInfo.label}
            </span>
          </div>

          {/* Workload health bar */}
          <div className="w-full bg-border-primary h-1.5 rounded-full overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all duration-500', loadInfo.bar)}
              style={{ width: `${Math.min((count / 20) * 100, 100)}%` }}
            />
          </div>

          {/* Quick stage counts */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {Object.entries(stages).length === 0 ? (
              <span className="text-[10px] text-text-muted italic">No active pipelines</span>
            ) : (
              Object.entries(stages).map(([stage, num]) => (
                <div
                  key={stage}
                  className="flex items-center gap-1 bg-bg-secondary px-2 py-0.5 border border-border-primary rounded-md text-[10px] text-text-secondary font-semibold"
                >
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full shrink-0',
                      stage === 'interviewing'
                        ? 'bg-accent-purple'
                        : stage === 'marketing_active'
                        ? 'bg-accent-green'
                        : stage === 'sys_admin'
                        ? 'bg-accent-amber'
                        : stage === 'recruiter'
                        ? 'bg-accent-blue'
                        : 'bg-text-muted'
                    )}
                  />
                  <span className="truncate max-w-[110px]">{getStageShortLabel(stage)}:</span>
                  <span className="text-text-primary font-bold">{num}</span>
                </div>
              ))
            )}
          </div>

          {/* Assigned Profiles List */}
          <div className="pt-2 border-t border-border-primary/50 space-y-1.5">
            <p className="text-[10px] font-black text-text-muted uppercase tracking-wider">
              Assigned Profiles ({count})
            </p>
            {recCandidates.length === 0 ? (
              <p className="text-[11px] text-text-muted italic">No profiles assigned</p>
            ) : (
              <div className="max-h-40 overflow-y-auto custom-scrollbar space-y-1 pr-1">
                {recCandidates.map((cand) => (
                  <a
                    key={cand.id}
                    href={`#candidate?id=${cand.id}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-bg-secondary/70 hover:bg-bg-secondary border border-border-primary/60 hover:border-accent-blue/50 transition-colors group/item"
                    title={`${cand.full_name} (${getStageLabel(cand.current_stage)})`}
                  >
                    <span className="text-[11px] font-semibold text-text-primary group-hover/item:text-accent-blue truncate">
                      {cand.full_name || 'Unnamed Profile'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-bg-tertiary border border-border-primary text-[9px] font-bold text-text-secondary whitespace-nowrap shrink-0">
                      {getStageShortLabel(cand.current_stage)}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-4 mt-4 border-t border-border-primary/50">
          <div className="flex items-center gap-1.5">
            <div
              className={cn(
                'w-1.5 h-1.5 rounded-full',
                recruiter.is_on_leave ? 'bg-accent-red' : 'bg-accent-green'
              )}
            />
            <span className="text-[9px] font-bold text-text-muted uppercase">
              {recruiter.is_on_leave ? 'On Leave' : 'Active'}
            </span>
          </div>

          {canReassign ? (
            <button
              type="button"
              onClick={() => onReassignClick(recruiter)}
              className="p-1 px-2.5 bg-bg-secondary hover:bg-accent-blue hover:text-white border border-border-primary rounded-lg text-[10px] font-bold text-text-secondary transition-all flex items-center gap-1 cursor-pointer"
              title="Reassign / Unload Profiles"
            >
              <ArrowRightLeft className="w-3 h-3" />
              Reassign
            </button>
          ) : (
            <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
              View Only
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8" id="marketing_profile_distribution_dashboard">
      {/* Overview Stat Widgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div
          className="bg-bg-secondary p-6 rounded-3xl border border-border-primary flex items-center gap-4 shadow-sm"
          id="widget-total-profiles"
        >
          <div className="w-12 h-12 rounded-2xl bg-accent-blue/10 flex items-center justify-center text-accent-blue">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-text-muted uppercase tracking-wider">
              Assigned Marketing Profiles
            </p>
            <h3 className="text-2xl font-black text-text-primary mt-1">{stats.totalAssigned}</h3>
          </div>
        </div>

        <div
          className="bg-bg-secondary p-6 rounded-3xl border border-border-primary flex items-center gap-4 shadow-sm"
          id="widget-average-load"
        >
          <div className="w-12 h-12 rounded-2xl bg-accent-teal/10 flex items-center justify-center text-accent-teal">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-text-muted uppercase tracking-wider">
              Avg Profile Load / Active
            </p>
            <h3 className="text-2xl font-black text-text-primary mt-1">{stats.averageLoad}</h3>
          </div>
        </div>

        <div
          className="bg-bg-secondary p-6 rounded-3xl border border-border-primary flex items-center gap-4 shadow-sm"
          id="widget-unassigned-leads"
        >
          <div className="w-12 h-12 rounded-2xl bg-accent-amber/10 flex items-center justify-center text-accent-amber">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-text-muted uppercase tracking-wider">
              Unassigned Active Leads
            </p>
            <div className="flex items-center gap-2 mt-1">
              <h3 className="text-2xl font-black text-text-primary">{stats.unassignedCount}</h3>
              {stats.unassignedCount > 0 && (
                <span className="px-2 py-0.5 bg-accent-red/10 text-accent-red text-[10px] font-bold rounded">
                  Needs Action
                </span>
              )}
            </div>
          </div>
        </div>

        <div
          className="bg-bg-secondary p-6 rounded-3xl border border-border-primary flex items-center gap-4 shadow-sm"
          id="widget-alert-counts"
        >
          <div className="w-12 h-12 rounded-2xl bg-accent-red/10 flex items-center justify-center text-accent-red">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-text-muted uppercase tracking-wider">
              Workload Incidents
            </p>
            <p className="text-sm font-semibold text-text-primary mt-1">
              <span className="text-accent-red font-black">{stats.overloadedCount}</span> overloaded •{' '}
              <span className="text-accent-blue font-black">{stats.underloadedCount}</span> light
            </p>
          </div>
        </div>
      </div>

      {/* Main Interface Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-bg-secondary p-4 rounded-3xl border border-border-primary">
        <div className="flex bg-bg-tertiary p-1.5 rounded-2xl border border-border-primary w-fit">
          <button
            type="button"
            onClick={() => setViewMode('hierarchy')}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
              viewMode === 'hierarchy'
                ? 'bg-bg-secondary text-text-primary shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <Shield className="w-4 h-4" />
            Marketing Cluster Hierarchy
          </button>
          <button
            type="button"
            onClick={() => setViewMode('leaderboard')}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
              viewMode === 'leaderboard'
                ? 'bg-bg-secondary text-text-primary shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <Users className="w-4 h-4" />
            Recruiter Workload Leaderboard
          </button>
        </div>

        {/* Search & Status Filters across both Hierarchy and Leaderboard */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Search TL, recruiter, or profile..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-bg-tertiary border border-border-primary rounded-xl pl-9 pr-4 py-2 text-xs text-text-primary focus:outline-none focus:border-accent-blue transition-colors w-64"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'leave')}
            className="bg-bg-tertiary border border-border-primary rounded-xl px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent-blue transition-colors appearance-none cursor-pointer"
          >
            <option value="all">Status: All</option>
            <option value="active">Active Only</option>
            <option value="leave">On Leave Only</option>
          </select>
        </div>
      </div>

      {/* Render Workspace Content based on Selected Tab View */}
      <AnimatePresence mode="wait">
        {viewMode === 'hierarchy' ? (
          <motion.div
            key="hierarchy"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-8"
          >
            {filteredClusters.length === 0 && filteredIndependentRecruiters.length === 0 ? (
              <div className="bg-bg-secondary rounded-3xl border border-dashed border-border-primary p-10 text-center text-xs text-text-muted">
                No Team Leader clusters or recruiters match your current search or filter criteria.
              </div>
            ) : (
              filteredClusters.map((cluster) => (
                <div
                  key={cluster.leader.id}
                  className="bg-bg-secondary rounded-3xl border border-border-primary p-6 shadow-sm space-y-6"
                  id={`cluster-card-${cluster.leader.id}`}
                >
                  {/* Cluster Leader Header and info */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border-primary">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-accent-purple/10 to-accent-blue/10 flex items-center justify-center text-accent-purple font-bold shrink-0">
                        {cluster.leader.display_name
                          .split(' ')
                          .filter(Boolean)
                          .map((n) => n[0])
                          .join('')}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-md font-bold text-text-primary flex items-center gap-2 flex-wrap">
                          <span className="truncate">{cluster.leader.display_name}</span>
                          <span className="px-2 py-0.5 bg-accent-purple/10 text-accent-purple rounded text-[10px] uppercase font-bold tracking-tight">
                            Marketing Leader (TL)
                          </span>
                        </h4>
                        <p className="text-xs text-text-muted mt-1 truncate">
                          @{cluster.leader.username} • {cluster.leader.email}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 self-end sm:self-center">
                      <div className="text-right">
                        <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block">
                          Cluster Size
                        </span>
                        <span className="text-lg font-black text-text-primary">
                          {cluster.totalCount} active profile{cluster.totalCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      {cluster.directCount > 0 && (
                        <div className="px-4 py-2 bg-bg-tertiary rounded-2xl border border-border-primary text-center">
                          <span className="text-[10px] text-text-muted uppercase tracking-wider block">
                            Assigned Direct
                          </span>
                          <span className="text-sm font-bold text-text-secondary">
                            {cluster.directCount}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Direct Team Leader Profiles (not yet assigned to a specific recruiter) */}
                  {cluster.directCandidates.length > 0 && (
                    <div className="bg-bg-tertiary/40 border border-border-primary/70 rounded-2xl p-4 space-y-2">
                      <p className="text-[10px] font-black text-text-muted uppercase tracking-widest">
                        Direct Team Leader Profiles ({cluster.directCandidates.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {cluster.directCandidates.map((cand) => (
                          <a
                            key={cand.id}
                            href={`#candidate?id=${cand.id}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-bg-secondary border border-border-primary hover:border-accent-blue text-[11px] font-semibold text-text-primary hover:text-accent-blue transition-colors"
                          >
                            <span className="truncate max-w-[180px]">{cand.full_name}</span>
                            <span className="text-[9px] text-text-muted">
                              ({getStageShortLabel(cand.current_stage)})
                            </span>
                            <ExternalLink className="w-2.5 h-2.5 opacity-60 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Cluster Recruiters List */}
                  <div>
                    <h5 className="text-xs font-bold text-text-muted uppercase tracking-widest mb-4">
                      Assigned Recruiters ({cluster.recruitersDetails.length})
                    </h5>
                    {cluster.recruitersDetails.length === 0 ? (
                      <div className="p-8 border border-dashed border-border-primary rounded-2xl text-center text-xs text-text-muted">
                        No recruiters matching your filters in this cluster.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {cluster.recruitersDetails.map(({ recruiter, candidates: recCands, count, stages }) =>
                          renderRecruiterCard(recruiter, recCands, count, stages)
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {/* Render Independent recruiters section */}
            {filteredIndependentRecruiters.length > 0 && (
              <div
                className="bg-bg-secondary rounded-3xl border border-border-primary p-6 shadow-sm space-y-6"
                id="independent-recruiter-section"
              >
                <div className="flex items-center gap-4 pb-4 border-b border-border-primary">
                  <div className="w-12 h-12 rounded-2xl bg-bg-tertiary flex items-center justify-center text-text-secondary font-bold">
                    IR
                  </div>
                  <div>
                    <h4 className="text-md font-bold text-text-primary flex items-center gap-2">
                      Independent Recruiters
                      <span className="px-2 py-0.5 bg-text-muted/15 text-text-secondary rounded text-[10px] uppercase font-bold tracking-tight">
                        No Leader Assigned
                      </span>
                    </h4>
                    <p className="text-xs text-text-muted mt-1">
                      These recruiters operate autonomously or have no designated team leads.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredIndependentRecruiters.map(({ recruiter, candidates: recCands, count, stages }) =>
                    renderRecruiterCard(recruiter, recCands, count, stages)
                  )}
                </div>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="leaderboard"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="bg-bg-secondary border border-border-primary rounded-3xl p-6 shadow-sm overflow-hidden"
          >
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="border-b border-border-primary text-text-muted text-[10px] font-black uppercase tracking-widest">
                    <th className="pb-4 pl-4">Rank</th>
                    <th className="pb-4">Recruiter</th>
                    <th className="pb-4">Team Leader / TL</th>
                    <th className="pb-4 text-center">Profile Count</th>
                    <th className="pb-4">Assigned Profiles</th>
                    <th className="pb-4">Workload Status</th>
                    <th className="pb-4">Operation Status</th>
                    <th className="pb-4 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-primary/40 text-xs">
                  {filteredLeaderboard.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-12 text-text-muted italic">
                        No recruiters found matching the filters.
                      </td>
                    </tr>
                  ) : (
                    filteredLeaderboard.map((item, index) => {
                      const loadInfo = getWorkloadClass(item.count);
                      const rowKey = String(item.recruiter.id);
                      const isExpanded = Boolean(expandedLeaderboardRows[rowKey]);
                      const visibleProfiles = isExpanded
                        ? item.candidates
                        : item.candidates.slice(0, 5);
                      const hiddenCount = item.candidates.length - visibleProfiles.length;
                      const canReassign = canReassignTeamProfiles(currentUser, item.recruiter);

                      return (
                        <tr key={item.recruiter.id} className="hover:bg-bg-tertiary/40 transition-colors align-top">
                          <td className="py-4 pl-4 font-black text-text-secondary text-sm">
                            #{index + 1}
                          </td>
                          <td className="py-4">
                            <p className="font-bold text-text-primary text-sm truncate max-w-[160px]">
                              {item.recruiter.display_name}
                            </p>
                            <p className="text-[10px] text-text-muted mt-0.5 truncate max-w-[160px]">
                              @{item.recruiter.username}
                            </p>
                          </td>
                          <td className="py-4">
                            <span className="font-semibold text-text-secondary truncate block max-w-[140px]">
                              {item.leaderName}
                            </span>
                          </td>
                          <td className="py-4 text-center">
                            <span className="text-md font-black text-text-primary">{item.count}</span>
                          </td>
                          <td className="py-4 max-w-[300px]">
                            {item.candidates.length === 0 ? (
                              <span className="text-[11px] text-text-muted italic">No profiles</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {visibleProfiles.map((cand) => (
                                  <a
                                    key={cand.id}
                                    href={`#candidate?id=${cand.id}`}
                                    className="px-2 py-0.5 rounded-md bg-bg-tertiary hover:bg-accent-blue/10 border border-border-primary hover:border-accent-blue/40 text-[10px] font-semibold text-text-primary hover:text-accent-blue truncate max-w-[160px] transition-colors"
                                    title={`${cand.full_name} (${getStageLabel(cand.current_stage)})`}
                                  >
                                    {cand.full_name || 'Unnamed Profile'}
                                  </a>
                                ))}
                                {item.candidates.length > 5 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleLeaderboardExpand(rowKey)}
                                    className="px-2 py-0.5 rounded-md bg-accent-blue/10 text-accent-blue text-[10px] font-bold hover:bg-accent-blue/20 transition-colors cursor-pointer"
                                  >
                                    {isExpanded ? 'Show less' : `Show all (${item.candidates.length})`}
                                    {!isExpanded && hiddenCount > 0 ? '' : ''}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-4">
                            <span
                              className={cn(
                                'px-2.5 py-1 rounded-xl text-[10px] font-bold border whitespace-nowrap',
                                loadInfo.badge
                              )}
                            >
                              {loadInfo.label}
                            </span>
                          </td>
                          <td className="py-4">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase whitespace-nowrap',
                                item.recruiter.is_on_leave
                                  ? 'bg-accent-red/10 text-accent-red'
                                  : 'bg-accent-green/10 text-accent-green'
                              )}
                            >
                              <span
                                className={cn(
                                  'w-1 h-1 rounded-full',
                                  item.recruiter.is_on_leave ? 'bg-accent-red' : 'bg-accent-green'
                                )}
                              />
                              {item.recruiter.is_on_leave ? 'On Leave' : 'Active'}
                            </span>
                          </td>
                          <td className="py-4 pr-4 text-right">
                            {canReassign ? (
                              <button
                                type="button"
                                onClick={() => onReassignClick(item.recruiter)}
                                className="px-3 py-1.5 bg-bg-tertiary hover:bg-accent-blue hover:text-white border border-border-primary rounded-xl text-[10px] font-extrabold text-text-secondary transition-all flex items-center gap-1 ml-auto cursor-pointer whitespace-nowrap"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                Reassign All
                              </button>
                            ) : (
                              <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                                View Only
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Advice Section & Unassigned Warning */}
      {stats.unassignedCount > 0 && canReassignTeamProfiles(currentUser) && (
        <div
          className="bg-accent-amber/5 border border-accent-amber/20 p-6 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          id="warning-unassigned-profiles-bar"
        >
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-accent-amber/10 flex items-center justify-center text-accent-amber shrink-0 mt-0.5">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h5 className="font-bold text-text-primary text-sm">
                Action Suggested: Map {stats.unassignedCount} Active Candidates
              </h5>
              <p className="text-xs text-text-secondary mt-1">
                There are active profiles that have no Marketing TL or Assigned Recruiter. Go to
                the Candidates view to filter by stage and assign them to load-balanced team
                members.
              </p>
            </div>
          </div>
          <a
            href="#candidates"
            className="px-5 py-2.5 bg-accent-amber text-bg-secondary text-xs font-bold rounded-2xl hover:bg-accent-amber/90 transition-all text-center whitespace-nowrap self-start sm:self-center"
          >
            Assign Profiles
          </a>
        </div>
      )}
    </div>
  );
};
