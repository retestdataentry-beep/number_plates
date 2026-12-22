'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  AlertTriangle,
  Users,
  Search,
  RefreshCw,
  ArrowLeftRight,
  User,
  Phone,
  Bike,
  Calendar,
  Loader2,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react';

function getTodayIst() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().split('T')[0];
}

function parseIsoDateUtcMs(dateStr) {
  const clean = String(dateStr || '').trim();
  if (!clean) return null;
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return Date.UTC(Number(y), Number(m) - 1, Number(d));
  }
  const parsed = Date.parse(clean);
  if (Number.isNaN(parsed)) return null;
  const dt = new Date(parsed);
  return Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

function getDaysOverdue(expectedReturnDate, todayStr) {
  const dueMs = parseIsoDateUtcMs(expectedReturnDate);
  const todayMs = parseIsoDateUtcMs(todayStr);
  if (dueMs === null || todayMs === null) return 0;
  return Math.floor((todayMs - dueMs) / (24 * 60 * 60 * 1000));
}

export default function OverduePage() {
  const [plates, setPlates] = useState([]);
  const [teams, setTeams] = useState([]);
  const [plateStatuses, setPlateStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [todayIst, setTodayIst] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState('All');
  const [plateStatusFilter, setPlateStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState('days-desc');
  const [filtersReady, setFiltersReady] = useState(false);

  const FILTER_STORAGE_KEY = 'platetrack_overdue_filters';

  useEffect(() => {
    setTodayIst(getTodayIst());
    try {
      const raw = sessionStorage.getItem(FILTER_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (typeof saved.searchQuery === 'string') setSearchQuery(saved.searchQuery);
        if (typeof saved.teamFilter === 'string') setTeamFilter(saved.teamFilter);
        if (typeof saved.plateStatusFilter === 'string') setPlateStatusFilter(saved.plateStatusFilter);
        if (typeof saved.sortBy === 'string') setSortBy(saved.sortBy);
      }
    } catch {
      // Ignore storage errors
    } finally {
      setFiltersReady(true);
    }
  }, []);

  useEffect(() => {
    if (!filtersReady) return;
    try {
      sessionStorage.setItem(
        FILTER_STORAGE_KEY,
        JSON.stringify({ searchQuery, teamFilter, plateStatusFilter, sortBy })
      );
    } catch {
      // Ignore storage errors
    }
  }, [filtersReady, searchQuery, teamFilter, plateStatusFilter, sortBy]);

  const fetchOverdue = useCallback(async (forceRefresh = false) => {
    try {
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');

      const res = await fetch(`/api/plates${forceRefresh ? '?refresh=true' : ''}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load number plates.');
      }

      setPlates(data.plates || []);
      setTeams(data.lists?.teams || []);
      setPlateStatuses(data.lists?.plateStatuses || []);
      setTodayIst(getTodayIst());
    } catch (err) {
      setError(err.message || 'Unable to connect to Google Sheets.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchOverdue(false);
  }, [fetchOverdue]);

  const overduePlates = useMemo(() => {
    const today = todayIst || getTodayIst();
    return plates
      .filter((p) => p.state === 'Taken' && p.expectedReturnDate)
      .map((p) => ({
        ...p,
        daysOverdue: getDaysOverdue(p.expectedReturnDate, today),
      }))
      .filter((p) => p.daysOverdue > 0);
  }, [plates, todayIst]);

  const teamOptions = useMemo(() => {
    const set = new Set(teams.filter(Boolean));
    for (const p of overduePlates) {
      if (p.currentTeam) set.add(p.currentTeam);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [teams, overduePlates]);

  const plateStatusOptions = useMemo(() => {
    const set = new Set(plateStatuses.filter(Boolean));
    for (const p of overduePlates) {
      if (p.plateStatus) set.add(p.plateStatus);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [plateStatuses, overduePlates]);

  const stats = useMemo(() => {
    const affectedTeams = new Set(overduePlates.map((p) => p.currentTeam).filter(Boolean));
    const maxDays = overduePlates.reduce((max, p) => Math.max(max, p.daysOverdue), 0);
    return {
      total: overduePlates.length,
      maxDays,
      teamsCount: affectedTeams.size,
    };
  }, [overduePlates]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    teamFilter !== 'All' ||
    plateStatusFilter !== 'All';

  const clearAllFilters = () => {
    setSearchQuery('');
    setTeamFilter('All');
    setPlateStatusFilter('All');
  };

  const filteredPlates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched = overduePlates.filter((p) => {
      if (teamFilter !== 'All') {
        if ((p.currentTeam || '').trim().toLowerCase() !== teamFilter.toLowerCase()) {
          return false;
        }
      }

      if (plateStatusFilter !== 'All') {
        if ((p.plateStatus || '').trim().toLowerCase() !== plateStatusFilter.toLowerCase()) {
          return false;
        }
      }

      if (!q) return true;
      return [
        p.plateNumber,
        p.plateStatus,
        p.currentHolder,
        p.currentTeam,
        p.vehicleId,
        p.requestorNumber,
        p.allocatedBy,
        p.remarks,
        p.expectedReturnDate,
      ]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q));
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'due-asc':
          return (a.expectedReturnDate || '').localeCompare(b.expectedReturnDate || '');
        case 'plate-asc':
          return a.plateNumber.localeCompare(b.plateNumber);
        case 'team-asc':
          return (a.currentTeam || 'zzz').localeCompare(b.currentTeam || 'zzz');
        case 'holder-asc':
          return (a.currentHolder || 'zzz').localeCompare(b.currentHolder || 'zzz');
        case 'days-desc':
        default: {
          const diff = b.daysOverdue - a.daysOverdue;
          return diff !== 0 ? diff : a.plateNumber.localeCompare(b.plateNumber);
        }
      }
    });

    return sorted;
  }, [overduePlates, searchQuery, teamFilter, plateStatusFilter, sortBy]);

  return (
    <div className="animate-fade">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Overdue Plates</h1>
          <p className="page-subtitle">
            Taken plates whose expected return date is past{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{todayIst || 'today'}</strong> (IST)
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fetchOverdue(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <Link href="/allocate?mode=return" className="btn btn-success btn-sm">
            <ArrowLeftRight size={15} />
            <span>Return a Plate</span>
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="stats-grid">
        <div className="stat-card" style={{ cursor: 'default' }}>
          <div className="stat-icon-container red">
            <CalendarClock size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Overdue Plates</span>
            <span className="stat-value" style={{ color: 'var(--danger)' }}>
              {loading ? '—' : stats.total}
            </span>
          </div>
        </div>

        <div className="stat-card" style={{ cursor: 'default' }}>
          <div className="stat-icon-container orange">
            <AlertTriangle size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Most Overdue</span>
            <span className="stat-value" style={{ color: 'var(--warning)' }}>
              {loading ? '—' : stats.maxDays > 0 ? `${stats.maxDays}d` : '0d'}
            </span>
          </div>
        </div>

        <div className="stat-card" style={{ cursor: 'default' }}>
          <div className="stat-icon-container">
            <Users size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Affected Teams</span>
            <span className="stat-value">{loading ? '—' : stats.teamsCount}</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div>
            <strong>Could not load sheet data:</strong> {error}
          </div>
        </div>
      )}

      {/* Search, Team, Plate Status & Sort Toolbar */}
      <div className="toolbar-panel">
        <div className="search-input-wrap">
          <Search size={17} className="search-input-icon" />
          <input
            type="text"
            className="form-input search-input"
            placeholder="Search plate, holder, phone, team, vehicle ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="toolbar-controls">
          <select
            className="form-select sort-select"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            aria-label="Filter overdue plates by team"
          >
            <option value="All">Team: All</option>
            {teamOptions.map((team) => (
              <option key={team} value={team}>
                {team}
              </option>
            ))}
          </select>

          <select
            className="form-select sort-select"
            value={plateStatusFilter}
            onChange={(e) => setPlateStatusFilter(e.target.value)}
            aria-label="Filter overdue plates by plate status"
          >
            <option value="All">Plate Status: All</option>
            {plateStatusOptions.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>

          <select
            className="form-select sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort overdue plates"
          >
            <option value="days-desc">Sort: Most Overdue</option>
            <option value="due-asc">Sort: Return Date (Earliest)</option>
            <option value="plate-asc">Sort: Plate (A–Z)</option>
            <option value="team-asc">Sort: Team (A–Z)</option>
            <option value="holder-asc">Sort: Holder (A–Z)</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={clearAllFilters}
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {!loading && overduePlates.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '0.85rem',
            fontSize: '0.84rem',
            color: 'var(--text-secondary)',
          }}
        >
          <span>
            Showing <strong style={{ color: 'var(--text-primary)' }}>{filteredPlates.length}</strong> of{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{overduePlates.length}</strong> overdue plate
            {overduePlates.length === 1 ? '' : 's'}
          </span>
        </div>
      )}

      {/* Overdue Grid */}
      {loading ? (
        <div className="card-panel center-state">
          <Loader2 size={32} className="spin" style={{ color: 'var(--accent)' }} />
          <p>Checking overdue number plates...</p>
        </div>
      ) : overduePlates.length === 0 ? (
        <div className="card-panel center-state">
          <CheckCircle2 size={42} style={{ color: 'var(--success)' }} />
          <h3 style={{ color: 'var(--text-primary)' }}>No overdue plates</h3>
          <p style={{ maxWidth: '420px' }}>
            Every taken plate with an expected return date is still on schedule.
          </p>
          <Link href="/" className="btn btn-secondary btn-sm" style={{ marginTop: '0.5rem' }}>
            Back to Dashboard
          </Link>
        </div>
      ) : filteredPlates.length === 0 ? (
        <div className="card-panel center-state">
          <Search size={36} style={{ color: 'var(--text-muted)' }} />
          <h3 style={{ color: 'var(--text-primary)' }}>No matching overdue plates</h3>
          <p>Try clearing your search text or changing the team / status filters.</p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={clearAllFilters}
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="plates-grid">
          {filteredPlates.map((plate) => {
            const detailHref = `/plates/${encodeURIComponent(plate.plateNumber)}`;
            const returnHref = `/allocate?mode=return&plate=${encodeURIComponent(plate.plateNumber)}`;

            return (
              <div key={plate.plateNumber} className="plate-card state-missing" style={{ cursor: 'default' }}>
                <div className="plate-card-top">
                  <Link href={detailHref} className="plate-number-badge" style={{ textDecoration: 'none' }}>
                    {plate.plateNumber}
                  </Link>
                  <span className="badge badge-red">
                    {plate.daysOverdue} {plate.daysOverdue === 1 ? 'day' : 'days'} overdue
                  </span>
                </div>

                <div className="plate-card-body">
                  <div className="plate-holder-name">
                    <User size={15} style={{ color: 'var(--danger)', flexShrink: 0 }} />
                    <span>{plate.currentHolder || 'Unknown Holder'}</span>
                  </div>
                  {plate.currentTeam && (
                    <div className="plate-meta-line">
                      <Users size={13} style={{ flexShrink: 0 }} />
                      <span>{plate.currentTeam}</span>
                    </div>
                  )}
                  {plate.requestorNumber && (
                    <div className="plate-meta-line">
                      <Phone size={13} style={{ flexShrink: 0 }} />
                      <a href={`tel:${plate.requestorNumber}`} style={{ color: '#93c5fd' }}>
                        {plate.requestorNumber}
                      </a>
                    </div>
                  )}
                  {plate.vehicleId && (
                    <div className="plate-meta-line">
                      <Bike size={13} style={{ flexShrink: 0 }} />
                      <span>Vehicle: {plate.vehicleId}</span>
                    </div>
                  )}
                  <div className="plate-meta-line" style={{ color: '#fca5a5', fontWeight: 600 }}>
                    <Calendar size={13} style={{ flexShrink: 0 }} />
                    <span>Due: {plate.expectedReturnDate}</span>
                  </div>
                  {plate.dateGiven && (
                    <div className="plate-meta-line">
                      <span>Given: {plate.dateGiven}</span>
                    </div>
                  )}
                </div>

                <div className="plate-card-footer" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span className="badge badge-neutral">
                    {plate.plateStatus || 'No Status Tag'}
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Link href={returnHref} className="btn btn-success-outline btn-sm" style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}>
                      Return
                    </Link>
                    <Link
                      href={detailHref}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.15rem', fontWeight: 600, fontSize: '0.78rem' }}
                    >
                      <span>View</span>
                      <ChevronRight size={14} />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
