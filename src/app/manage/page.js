'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Users,
  Tag,
  Plus,
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  X,
  RefreshCw,
} from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';

function getStateBadgeClass(state) {
  if (state === 'Available') return 'badge-green';
  if (state === 'Taken') return 'badge-orange';
  return 'badge-red';
}

export default function ManagePage() {
  const [plates, setPlates] = useState([]);
  const [teams, setTeams] = useState([]);
  const [plateStatuses, setPlateStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Add Plate form
  const [newPlateNumber, setNewPlateNumber] = useState('');
  const [newPlateStatus, setNewPlateStatus] = useState('');
  const [newPlateRemarks, setNewPlateRemarks] = useState('');
  const [addingPlate, setAddingPlate] = useState(false);

  // Add Team form
  const [newTeam, setNewTeam] = useState('');
  const [addingTeam, setAddingTeam] = useState(false);

  // Add Plate Status form
  const [newStatus, setNewStatus] = useState('');
  const [addingStatus, setAddingStatus] = useState(false);

  // Delete confirmations
  const [confirmRemovePlate, setConfirmRemovePlate] = useState(null);
  const [busyKey, setBusyKey] = useState('');

  const loadData = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch(`/api/plates${forceRefresh ? '?refresh=true' : ''}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load management data.');
      }
      setPlates((data.plates || []).sort((a, b) => a.plateNumber.localeCompare(b.plateNumber)));
      setTeams(data.lists?.teams || []);
      setPlateStatuses(data.lists?.plateStatuses || []);
    } catch (err) {
      setError(err.message || 'Unable to connect to Google Sheets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const handleAddPlate = async (e) => {
    e.preventDefault();
    if (!newPlateNumber.trim()) return;

    try {
      setAddingPlate(true);
      setError('');
      setMessage('');

      const res = await fetch('/api/plates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plateNumber: newPlateNumber,
          plateStatus: newPlateStatus || (plateStatuses[0] || ''),
          remarks: newPlateRemarks,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to add number plate.');
      }

      setMessage(`Added number plate "${data.plate.plateNumber}" and created its subsheet tab.`);
      setNewPlateNumber('');
      setNewPlateStatus('');
      setNewPlateRemarks('');
      await loadData(true);
    } catch (err) {
      setError(err.message || 'Could not add number plate.');
    } finally {
      setAddingPlate(false);
    }
  };

  const handleConfirmRemovePlate = async () => {
    if (!confirmRemovePlate) return;
    try {
      setBusyKey(`plate:${confirmRemovePlate.plateNumber}`);
      setError('');
      setMessage('');

      const res = await fetch(
        `/api/plates?plate=${encodeURIComponent(confirmRemovePlate.plateNumber)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to remove number plate.');
      }

      setMessage(`Removed number plate "${confirmRemovePlate.plateNumber}".`);
      setConfirmRemovePlate(null);
      await loadData(true);
    } catch (err) {
      setError(err.message || 'Could not remove plate.');
    } finally {
      setBusyKey('');
    }
  };

  const handleAddListItem = async (category, value, clearFn, setAddingFn) => {
    const clean = value.trim();
    if (!clean) return;
    try {
      setAddingFn(true);
      setError('');
      setMessage('');

      const res = await fetch('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, value: clean }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to add ${category}.`);
      }

      setTeams(data.teams || []);
      setPlateStatuses(data.plateStatuses || []);
      clearFn('');
      setMessage(`Added "${clean}" to ${category} list.`);
    } catch (err) {
      setError(err.message || `Could not add ${category}.`);
    } finally {
      setAddingFn(false);
    }
  };

  const handleRemoveListItem = async (category, value) => {
    try {
      setBusyKey(`${category}:${value}`);
      setError('');
      setMessage('');

      const res = await fetch(
        `/api/lists?category=${encodeURIComponent(category)}&value=${encodeURIComponent(value)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to remove ${value}.`);
      }

      setTeams(data.teams || []);
      setPlateStatuses(data.plateStatuses || []);
      setMessage(`Removed "${value}" from ${category} list.`);
    } catch (err) {
      setError(err.message || `Could not remove ${value}.`);
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div className="animate-fade">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Manage Plates & Dropdowns</h1>
          <p className="page-subtitle">
            Add or remove test-ride number plates, team names, and plate status options
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => loadData(true)}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div>{error}</div>
        </div>
      )}

      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div>{message}</div>
        </div>
      )}

      {loading ? (
        <div className="card-panel center-state">
          <Loader2 size={30} className="spin" style={{ color: 'var(--accent)' }} />
          <p>Loading plates and lists...</p>
        </div>
      ) : (
        <>
          {/* Number Plates Management Card */}
          <div className="card-panel" style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.3rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <CreditCard size={19} style={{ color: 'var(--accent)' }} />
                <h2 className="section-title" style={{ marginBottom: 0 }}>Number Plates</h2>
              </div>
              <span className="badge badge-blue">{plates.length} plate{plates.length === 1 ? '' : 's'}</span>
            </div>
            <p className="section-subtitle">
              Adding a plate automatically creates its own dedicated subsheet tab in the Google Sheet.
            </p>

            <form onSubmit={handleAddPlate} style={{ marginBottom: '1.35rem' }}>
              <div className="form-grid" style={{ marginBottom: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="new-plate-num">
                    Plate Number <span className="required-star">*</span>
                  </label>
                  <input
                    id="new-plate-num"
                    type="text"
                    className="form-input"
                    placeholder="e.g. TN 01 TR 1234"
                    value={newPlateNumber}
                    onChange={(e) => setNewPlateNumber(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="new-plate-status">
                    Initial Plate Status
                  </label>
                  <SearchableSelect
                    id="new-plate-status"
                    options={plateStatuses}
                    value={newPlateStatus}
                    onChange={setNewPlateStatus}
                    placeholder="Select initial status (optional)"
                    emptyMessage="Add statuses below first."
                  />
                </div>

                <div className="form-group full-width">
                  <label className="form-label" htmlFor="new-plate-remarks">
                    Remarks (optional)
                  </label>
                  <input
                    id="new-plate-remarks"
                    type="text"
                    className="form-input"
                    placeholder="Optional notes (e.g. red trade plate, temporary frame)"
                    value={newPlateRemarks}
                    onChange={(e) => setNewPlateRemarks(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-sm" disabled={addingPlate || !newPlateNumber.trim()}>
                {addingPlate ? (
                  <>
                    <Loader2 size={15} className="spin" />
                    <span>Adding Plate & Creating Subsheet...</span>
                  </>
                ) : (
                  <>
                    <Plus size={15} />
                    <span>Add Number Plate</span>
                  </>
                )}
              </button>
            </form>

            {plates.length === 0 ? (
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                No number plates added yet. Use the form above to add your first plate.
              </p>
            ) : (
              <div className="manage-list">
                {plates.map((plate) => (
                  <div key={plate.plateNumber} className="manage-list-item">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                      <Link
                        href={`/plates/${encodeURIComponent(plate.plateNumber)}`}
                        style={{ fontWeight: 700, fontSize: '0.96rem', letterSpacing: '0.03em' }}
                      >
                        {plate.plateNumber}
                      </Link>
                      <span className={`badge ${getStateBadgeClass(plate.state)}`}>{plate.state}</span>
                      {plate.plateStatus && (
                        <span className="badge badge-neutral">{plate.plateStatus}</span>
                      )}
                      {plate.state === 'Taken' && plate.currentHolder && (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          Held by {plate.currentHolder}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      disabled={busyKey === `plate:${plate.plateNumber}`}
                      onClick={() => setConfirmRemovePlate(plate)}
                    >
                      <Trash2 size={14} />
                      <span>Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Teams & Plate Status Dropdown Lists */}
          <div className="manage-grid">
            {/* Team Names */}
            <div className="card-panel">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Users size={18} style={{ color: 'var(--accent)' }} />
                  <h2 className="section-title" style={{ marginBottom: 0 }}>Team Names</h2>
                </div>
                <span className="badge badge-blue">{teams.length}</span>
              </div>
              <p className="section-subtitle">
                Values shown in the searchable Team Name dropdown when allocating a plate.
              </p>

              <form
                className="inline-add-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddListItem('Team', newTeam, setNewTeam, setAddingTeam);
                }}
              >
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Endurance Testing"
                  value={newTeam}
                  onChange={(e) => setNewTeam(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={addingTeam || !newTeam.trim()}>
                  {addingTeam ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
                  <span>Add</span>
                </button>
              </form>

              {teams.length === 0 ? (
                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                  No teams added yet.
                </p>
              ) : (
                <div className="manage-list">
                  {teams.map((t) => (
                    <div key={t} className="manage-list-item">
                      <span style={{ fontWeight: 500 }}>{t}</span>
                      <button
                        type="button"
                        className="combo-icon-btn"
                        title={`Remove ${t}`}
                        style={{ color: '#fca5a5' }}
                        disabled={busyKey === `Team:${t}`}
                        onClick={() => handleRemoveListItem('Team', t)}
                      >
                        {busyKey === `Team:${t}` ? (
                          <Loader2 size={15} className="spin" />
                        ) : (
                          <Trash2 size={15} />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Plate Status */}
            <div className="card-panel">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Tag size={18} style={{ color: 'var(--accent)' }} />
                  <h2 className="section-title" style={{ marginBottom: 0 }}>Plate Status Options</h2>
                </div>
                <span className="badge badge-blue">{plateStatuses.length}</span>
              </div>
              <p className="section-subtitle">
                Condition/status tags shown in the searchable Plate Status dropdown on Allocate & Return.
              </p>

              <form
                className="inline-add-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddListItem('Plate Status', newStatus, setNewStatus, setAddingStatus);
                }}
              >
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Bent, Faded, Good"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={addingStatus || !newStatus.trim()}>
                  {addingStatus ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
                  <span>Add</span>
                </button>
              </form>

              {plateStatuses.length === 0 ? (
                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                  No plate statuses added yet.
                </p>
              ) : (
                <div className="manage-list">
                  {plateStatuses.map((s) => (
                    <div key={s} className="manage-list-item">
                      <span style={{ fontWeight: 500 }}>{s}</span>
                      <button
                        type="button"
                        className="combo-icon-btn"
                        title={`Remove ${s}`}
                        style={{ color: '#fca5a5' }}
                        disabled={busyKey === `Plate Status:${s}`}
                        onClick={() => handleRemoveListItem('Plate Status', s)}
                      >
                        {busyKey === `Plate Status:${s}` ? (
                          <Loader2 size={15} className="spin" />
                        ) : (
                          <Trash2 size={15} />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Confirm Remove Plate Modal */}
      {confirmRemovePlate && (
        <div className="modal-backdrop" onClick={() => !busyKey && setConfirmRemovePlate(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="section-title" style={{ marginBottom: 0 }}>
                Remove {confirmRemovePlate.plateNumber}?
              </h3>
              <button
                type="button"
                className="combo-icon-btn"
                onClick={() => setConfirmRemovePlate(null)}
                disabled={Boolean(busyKey)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {confirmRemovePlate.state === 'Taken' && (
              <div className="alert alert-warning">
                <AlertTriangle size={17} style={{ flexShrink: 0 }} />
                <div>
                  This plate is currently <strong>Taken</strong> by{' '}
                  <strong>{confirmRemovePlate.currentHolder || 'someone'}</strong>.
                </div>
              </div>
            )}

            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              Removing this plate will delete its row from the master <code>Plates</code> tab and permanently delete its subsheet tab (<code>{confirmRemovePlate.tabName}</code>) along with its history.
            </p>

            <div className="btn-row" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmRemovePlate(null)}
                disabled={Boolean(busyKey)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleConfirmRemovePlate}
                disabled={Boolean(busyKey)}
              >
                {busyKey ? (
                  <>
                    <Loader2 size={14} className="spin" />
                    <span>Removing...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={14} />
                    <span>Yes, Remove Plate</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
