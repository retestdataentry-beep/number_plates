'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  RefreshCw,
  ArrowLeftRight,
  User,
  Users,
  Bike,
  Calendar,
  ChevronRight,
  Loader2,
  Plus,
} from 'lucide-react';

const STATE_ORDER = {
  Available: 1,
  Taken: 2,
  Damaged: 3,
  Missing: 4,
};

function getStateCardClass(state) {
  if (state === 'Available') return 'state-available';
  if (state === 'Taken') return 'state-taken';
  if (state === 'Missing') return 'state-missing';
  if (state === 'Damaged') return 'state-damaged';
  return 'state-available';
}

function getStateBadgeClass(state) {
  if (state === 'Available') return 'badge-green';
  if (state === 'Taken') return 'badge-orange';
  return 'badge-red';
}

export default function DashboardPage() {
  const [plates, setPlates] = useState([]);
  const [teams, setTeams] = useState([]);
  const [plateStatuses, setPlateStatuses] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    available: 0,
    taken: 0,
    missing: 0,
    damaged: 0,
    missingOrDamaged: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('All');
  const [teamFilter, setTeamFilter] = useState('All');
  const [plateStatusFilter, setPlateStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState('plate-asc');
  const [filtersReady, setFiltersReady] = useState(false);

  const FILTER_STORAGE_KEY = 'platetrack_dashboard_filters';

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(FILTER_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (typeof saved.searchQuery === 'string') setSearchQuery(saved.searchQuery);
        if (typeof saved.stateFilter === 'string') setStateFilter(saved.stateFilter);
        if (typeof saved.teamFilter === 'string') setTeamFilter(saved.teamFilter);
        if (typeof saved.plateStatusFilter === 'string') setPlateStatusFilter(saved.plateStatusFilter);
        if (typeof saved.sortBy === 'string') setSortBy(saved.sortBy);
      }
    } catch {
      // Ignore storage errors (e.g. private browsing)
    } finally {
      setFiltersReady(true);
    }
  }, []);

  useEffect(() => {
    if (!filtersReady) return;
    try {
      sessionStorage.setItem(
        FILTER_STORAGE_KEY,
        JSON.stringify({ searchQuery, stateFilter, teamFilter, plateStatusFilter, sortBy })
      );
    } catch {
      // Ignore storage errors
    }
  }, [filtersReady, searchQuery, stateFilter, teamFilter, plateStatusFilter, sortBy]);

  const fetchDashboard = useCallback(async (forceRefresh = false) => {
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
      setStats(
        data.stats || {
          total: 0,
          available: 0,
          taken: 0,
          missing: 0,
          damaged: 0,
          missingOrDamaged: 0,
        }
      );
    } catch (err) {
      setError(err.message || 'Unable to connect to Google Sheets.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard(false);
  }, [fetchDashboard]);

  const teamOptions = useMemo(() => {
    const set = new Set(teams.filter(Boolean));
    for (const p of plates) {
      if (p.currentTeam) set.add(p.currentTeam);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [teams, plates]);

  const plateStatusOptions = useMemo(() => {
    const set = new Set(plateStatuses.filter(Boolean));
    for (const p of plates) {
      if (p.plateStatus) set.add(p.plateStatus);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [plateStatuses, plates]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    stateFilter !== 'All' ||
    teamFilter !== 'All' ||
    plateStatusFilter !== 'All';

  const clearAllFilters = () => {
    setSearchQuery('');
    setStateFilter('All');
    setTeamFilter('All');
    setPlateStatusFilter('All');
  };

  const filteredPlates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched = plates.filter((p) => {
      if (stateFilter === 'Issue') {
        if (p.state !== 'Missing' && p.state !== 'Damaged') return false;
      } else if (stateFilter !== 'All' && p.state !== stateFilter) {
        return false;
      }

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
        p.state,
        p.plateStatus,
        p.currentHolder,
        p.currentTeam,
        p.vehicleId,
        p.requestorNumber,
        p.allocatedBy,
        p.receivedBy,
        p.remarks,
      ]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q));
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'plate-desc':
          return b.plateNumber.localeCompare(a.plateNumber);
        case 'state': {
          const diff = (STATE_ORDER[a.state] || 99) - (STATE_ORDER[b.state] || 99);
          return diff !== 0 ? diff : a.plateNumber.localeCompare(b.plateNumber);
        }
        case 'holder-asc':
          return (a.currentHolder || 'zzz').localeCompare(b.currentHolder || 'zzz');
        case 'date-given-asc':
          return (a.dateGiven || '9999-99-99').localeCompare(b.dateGiven || '9999-99-99');
        case 'updated-desc':
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
        case 'plate-asc':
        default:
          return a.plateNumber.localeCompare(b.plateNumber);
      }
    });

    return sorted;
  }, [plates, searchQuery, stateFilter, teamFilter, plateStatusFilter, sortBy]);

  return (
    <div className="animate-fade">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Number Plates Dashboard</h1>
          <p className="page-subtitle">
            Live availability and holder tracking for all test-ride number plates
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fetchDashboard(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <Link href="/allocate" className="btn btn-primary btn-sm">
            <ArrowLeftRight size={15} />
            <span>Allocate / Return</span>
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="stats-grid">
        <div
          className={`stat-card ${stateFilter === 'All' ? 'selected' : ''}`}
          onClick={() => setStateFilter('All')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setStateFilter('All')}
        >
          <div className="stat-icon-container">
            <CreditCard size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Total Plates</span>
            <span className="stat-value">{loading ? '—' : stats.total}</span>
          </div>
        </div>

        <div
          className={`stat-card ${stateFilter === 'Available' ? 'selected' : ''}`}
          onClick={() => setStateFilter(stateFilter === 'Available' ? 'All' : 'Available')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setStateFilter('Available')}
        >
          <div className="stat-icon-container green">
            <CheckCircle2 size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Available</span>
            <span className="stat-value" style={{ color: 'var(--success)' }}>
              {loading ? '—' : stats.available}
            </span>
          </div>
        </div>

        <div
          className={`stat-card ${stateFilter === 'Taken' ? 'selected' : ''}`}
          onClick={() => setStateFilter(stateFilter === 'Taken' ? 'All' : 'Taken')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setStateFilter('Taken')}
        >
          <div className="stat-icon-container orange">
            <Clock size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Taken</span>
            <span className="stat-value" style={{ color: 'var(--warning)' }}>
              {loading ? '—' : stats.taken}
            </span>
          </div>
        </div>

        <div
          className={`stat-card ${stateFilter === 'Issue' ? 'selected' : ''}`}
          onClick={() => setStateFilter(stateFilter === 'Issue' ? 'All' : 'Issue')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setStateFilter('Issue')}
        >
          <div className="stat-icon-container red">
            <AlertTriangle size={24} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Missing / Damaged</span>
            <span className="stat-value" style={{ color: 'var(--danger)' }}>
              {loading ? '—' : stats.missingOrDamaged}
            </span>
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

      {/* Search, Filter & Sort Toolbar */}
      <div className="toolbar-panel">
        <div className="search-input-wrap">
          <Search size={17} className="search-input-icon" />
          <input
            type="text"
            className="form-input search-input"
            placeholder="Search plate, holder, team, vehicle ID, status..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="toolbar-controls">
          <div className="filter-chips">
            {[
              { key: 'All', label: 'All', cls: '' },
              { key: 'Available', label: 'Available', cls: 'green' },
              { key: 'Taken', label: 'Taken', cls: 'orange' },
              { key: 'Missing', label: 'Missing', cls: 'red' },
              { key: 'Damaged', label: 'Damaged', cls: 'red' },
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                className={`filter-chip ${chip.cls} ${stateFilter === chip.key ? 'active' : ''}`}
                onClick={() => setStateFilter(chip.key)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <select
            className="form-select sort-select"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            aria-label="Filter by team"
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
            aria-label="Filter by plate status"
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
            aria-label="Sort number plates"
          >
            <option value="plate-asc">Sort: Plate (A–Z)</option>
            <option value="plate-desc">Sort: Plate (Z–A)</option>
            <option value="state">Sort: Availability</option>
            <option value="holder-asc">Sort: Holder Name (A–Z)</option>
            <option value="date-given-asc">Sort: Date Given (Oldest)</option>
            <option value="updated-desc">Sort: Recently Updated</option>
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

      {!loading && plates.length > 0 && (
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
            <strong style={{ color: 'var(--text-primary)' }}>{plates.length}</strong> plate
            {plates.length === 1 ? '' : 's'}
          </span>
        </div>
      )}

      {/* Plates Grid */}
      {loading ? (
        <div className="card-panel center-state">
          <Loader2 size={32} className="spin" style={{ color: 'var(--accent)' }} />
          <p>Loading number plates from Google Sheets...</p>
        </div>
      ) : plates.length === 0 ? (
        <div className="card-panel center-state">
          <CreditCard size={40} style={{ color: 'var(--text-muted)' }} />
          <h3 style={{ color: 'var(--text-primary)' }}>No number plates yet</h3>
          <p style={{ maxWidth: '420px' }}>
            Start by adding your test-ride number plates in the Manage page. Each plate gets its own subsheet automatically.
          </p>
          <Link href="/manage" className="btn btn-primary btn-sm" style={{ marginTop: '0.5rem' }}>
            <Plus size={16} />
            <span>Add Number Plates</span>
          </Link>
        </div>
      ) : filteredPlates.length === 0 ? (
        <div className="card-panel center-state">
          <Search size={36} style={{ color: 'var(--text-muted)' }} />
          <h3 style={{ color: 'var(--text-primary)' }}>No matching plates</h3>
          <p>Try clearing your search text or changing the status filter.</p>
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
            const href = `/plates/${encodeURIComponent(plate.plateNumber)}`;
            const isTaken = plate.state === 'Taken';
            const isIssue = plate.state === 'Missing' || plate.state === 'Damaged';

            return (
              <Link key={plate.plateNumber} href={href} className={`plate-card ${getStateCardClass(plate.state)}`}>
                <div className="plate-card-top">
                  <div className="plate-number-badge">{plate.plateNumber}</div>
                  <span className={`badge ${getStateBadgeClass(plate.state)}`}>{plate.state}</span>
                </div>

                <div className="plate-card-body">
                  {isTaken ? (
                    <>
                      <div className="plate-holder-name">
                        <User size={15} style={{ color: 'var(--warning)', flexShrink: 0 }} />
                        <span>{plate.currentHolder || 'Unknown Holder'}</span>
                      </div>
                      {plate.currentTeam && (
                        <div className="plate-meta-line">
                          <Users size={13} style={{ flexShrink: 0 }} />
                          <span>{plate.currentTeam}</span>
                        </div>
                      )}
                      {plate.vehicleId && (
                        <div className="plate-meta-line">
                          <Bike size={13} style={{ flexShrink: 0 }} />
                          <span>Vehicle: {plate.vehicleId}</span>
                        </div>
                      )}
                      {plate.expectedReturnDate && (
                        <div className="plate-meta-line">
                          <Calendar size={13} style={{ flexShrink: 0 }} />
                          <span>Return: {plate.expectedReturnDate}</span>
                        </div>
                      )}
                    </>
                  ) : isIssue ? (
                    <>
                      <div className="plate-holder-name" style={{ color: '#fca5a5' }}>
                        <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                        <span>{plate.state}</span>
                      </div>
                      {plate.currentHolder && (
                        <div className="plate-meta-line">
                          <User size={13} style={{ flexShrink: 0 }} />
                          <span>Last holder: {plate.currentHolder}</span>
                        </div>
                      )}
                      {plate.remarks && (
                        <div className="plate-meta-line">
                          <span style={{ color: 'var(--text-secondary)' }}>{plate.remarks}</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="plate-holder-name" style={{ color: '#6ee7b7', fontWeight: 600 }}>
                        <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                        <span>Ready for allocation</span>
                      </div>
                      {plate.remarks && (
                        <div className="plate-meta-line">
                          <span>{plate.remarks}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="plate-card-footer">
                  <span className="badge badge-neutral">
                    {plate.plateStatus || 'No Status Tag'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontWeight: 600 }}>
                    <span>View</span>
                    <ChevronRight size={14} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
