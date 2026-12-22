'use client';

import { useState, useEffect, useCallback, use } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowLeftRight,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Loader2,
  X,
  History,
  Wrench,
  SearchX,
  Pencil,
  Trash2,
} from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';

function getStateHeroClass(state) {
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

function getRecordBadgeClass(recordType) {
  if (recordType === 'Allocated') return 'badge-orange';
  if (recordType === 'Returned') return 'badge-green';
  if (recordType === 'Marked Missing' || recordType === 'Marked Damaged') return 'badge-red';
  if (recordType === 'Marked Available') return 'badge-green';
  return 'badge-blue';
}

export default function PlateDetailPage({ params }) {
  const { plate: rawPlate } = use(params);
  const plateParam = decodeURIComponent(rawPlate);

  const [plate, setPlate] = useState(null);
  const [history, setHistory] = useState([]);
  const [teams, setTeams] = useState([]);
  const [plateStatuses, setPlateStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Modal state for Mark Missing / Damaged / Available
  const [actionModal, setActionModal] = useState(null); // 'Missing' | 'Damaged' | 'Available' | null
  const [modalStatus, setModalStatus] = useState('');
  const [modalRemarks, setModalRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal state for editing a past history record
  const [editingRecord, setEditingRecord] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [syncCurrent, setSyncCurrent] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal state for deleting a past history record
  const [deletingRecord, setDeletingRecord] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const fetchDetail = useCallback(
    async (forceRefresh = false) => {
      try {
        if (forceRefresh) setRefreshing(true);
        else setLoading(true);
        setError('');

        const res = await fetch(
          `/api/plates/${encodeURIComponent(plateParam)}${forceRefresh ? '?refresh=true' : ''}`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Failed to load plate details.');
        }

        setPlate(data.plate);
        setHistory(data.history || []);
        setTeams(data.lists?.teams || []);
        setPlateStatuses(data.lists?.plateStatuses || []);
      } catch (err) {
        setError(err.message || 'Unable to load plate details.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [plateParam]
  );

  useEffect(() => {
    fetchDetail(false);
  }, [fetchDetail]);

  const openStateModal = (targetState) => {
    setActionModal(targetState);
    setModalStatus(plate?.plateStatus || '');
    setModalRemarks('');
    setMessage('');
  };

  const openEditRecordModal = (row, isLatest) => {
    setEditingRecord(row);
    setEditForm({
      recordType: row.recordType || '',
      teamName: row.teamName || '',
      requestorName: row.requestorName || '',
      requestorNumber: row.requestorNumber || '',
      vehicleId: row.vehicleId || '',
      dateGiven: row.dateGiven || '',
      expectedReturnDate: row.expectedReturnDate || '',
      actualReturnDate: row.actualReturnDate || '',
      plateStatus: row.plateStatus || '',
      state: row.state || 'Available',
      allocatedBy: row.allocatedBy || '',
      receivedBy: row.receivedBy || '',
      remarks: row.remarks || '',
    });
    setSyncCurrent(Boolean(isLatest));
    setError('');
    setMessage('');
  };

  const handleSaveHistoryEdit = async (e) => {
    e.preventDefault();
    if (!editingRecord) return;

    try {
      setSavingEdit(true);
      setError('');

      const res = await fetch(
        `/api/plates/${encodeURIComponent(plate.plateNumber)}/history`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recordId: editingRecord.recordId,
            rowIndex: editingRecord.rowIndex,
            updates: editForm,
            syncCurrent,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update history record.');
      }

      setEditingRecord(null);
      setMessage('History record updated successfully.');
      await fetchDetail(true);
    } catch (err) {
      setError(err.message || 'Could not update history record.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeleteRecord = async () => {
    if (!deletingRecord) return;

    try {
      setDeletingBusy(true);
      setError('');

      const res = await fetch(
        `/api/plates/${encodeURIComponent(plate.plateNumber)}/history`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recordId: deletingRecord.recordId,
            rowIndex: deletingRecord.rowIndex,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete history record.');
      }

      setDeletingRecord(null);
      setMessage('History record deleted.');
      await fetchDetail(true);
    } catch (err) {
      setError(err.message || 'Could not delete history record.');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleStateSubmit = async (e) => {
    e.preventDefault();
    if (!actionModal) return;

    try {
      setSubmitting(true);
      setError('');

      const res = await fetch(`/api/plates/${encodeURIComponent(plate.plateNumber)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: actionModal,
          plateStatus: modalStatus,
          remarks: modalRemarks,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update plate status.');
      }

      setActionModal(null);
      setMessage(`Plate ${plate.plateNumber} marked as ${actionModal}.`);
      await fetchDetail(true);
    } catch (err) {
      setError(err.message || 'Failed to update plate.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="card-panel center-state">
        <Loader2 size={32} className="spin" style={{ color: 'var(--accent)' }} />
        <p>Loading details for {plateParam}...</p>
      </div>
    );
  }

  if (error && !plate) {
    return (
      <div className="animate-fade">
        <div className="page-header-row">
          <Link href="/" className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} />
            <span>Back to Dashboard</span>
          </Link>
        </div>
        <div className="alert alert-error">
          <AlertTriangle size={18} />
          <div>{error}</div>
        </div>
      </div>
    );
  }

  const isTaken = plate.state === 'Taken';
  const isAvailable = plate.state === 'Available';
  const isIssue = plate.state === 'Missing' || plate.state === 'Damaged';

  return (
    <div className="animate-fade">
      <div className="page-header-row">
        <div>
          <Link
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.85rem',
              color: 'var(--text-secondary)',
              marginBottom: '0.5rem',
            }}
          >
            <ArrowLeft size={15} />
            <span>Back to Dashboard</span>
          </Link>
          <h1 className="page-title">Plate Details</h1>
          <p className="page-subtitle">
            Subsheet tab: <code style={{ color: '#93c5fd' }}>{plate.tabName}</code>
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fetchDetail(true)}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={18} />
          <div>{error}</div>
        </div>
      )}

      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <div>{message}</div>
        </div>
      )}

      {/* Hero Summary */}
      <div className={`detail-hero ${getStateHeroClass(plate.state)}`}>
        <div className="detail-top-row">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span className="detail-plate-number">{plate.plateNumber}</span>
              <span className={`badge ${getStateBadgeClass(plate.state)}`} style={{ fontSize: '0.85rem' }}>
                {plate.state}
              </span>
              {plate.plateStatus && (
                <span className="badge badge-neutral" style={{ fontSize: '0.8rem' }}>
                  {plate.plateStatus}
                </span>
              )}
            </div>
            {plate.updatedAt && (
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.45rem' }}>
                Last updated: {plate.updatedAt} (IST)
              </p>
            )}
          </div>

          <div className="header-actions">
            {isAvailable && (
              <Link
                href={`/allocate?mode=allocate&plate=${encodeURIComponent(plate.plateNumber)}`}
                className="btn btn-primary btn-sm"
              >
                <ArrowLeftRight size={15} />
                <span>Allocate Plate</span>
              </Link>
            )}
            {isTaken && (
              <Link
                href={`/allocate?mode=return&plate=${encodeURIComponent(plate.plateNumber)}`}
                className="btn btn-success btn-sm"
              >
                <CheckCircle2 size={15} />
                <span>Get Back (Return)</span>
              </Link>
            )}
            {plate.state !== 'Missing' && (
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                onClick={() => openStateModal('Missing')}
              >
                <SearchX size={15} />
                <span>Mark Missing</span>
              </button>
            )}
            {plate.state !== 'Damaged' && (
              <button
                type="button"
                className="btn btn-warning-outline btn-sm"
                onClick={() => openStateModal('Damaged')}
              >
                <Wrench size={15} />
                <span>Mark Damaged</span>
              </button>
            )}
            {isIssue && (
              <button
                type="button"
                className="btn btn-success-outline btn-sm"
                onClick={() => openStateModal('Available')}
              >
                <CheckCircle2 size={15} />
                <span>Mark Available</span>
              </button>
            )}
          </div>
        </div>

        <div className="detail-grid">
          <div className="detail-field">
            <div className="detail-field-label">
              {isIssue ? 'Last Known Holder' : 'Current Holder'}
            </div>
            <div className="detail-field-value">{plate.currentHolder || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Team Name</div>
            <div className="detail-field-value">{plate.currentTeam || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Requestor Number</div>
            <div className="detail-field-value">{plate.requestorNumber || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Vehicle ID</div>
            <div className="detail-field-value">{plate.vehicleId || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Date Given</div>
            <div className="detail-field-value">{plate.dateGiven || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Expected Return Date</div>
            <div className="detail-field-value">{plate.expectedReturnDate || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Plate Status Tag</div>
            <div className="detail-field-value">{plate.plateStatus || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Allocated By</div>
            <div className="detail-field-value">{plate.allocatedBy || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Last Received By</div>
            <div className="detail-field-value">{plate.receivedBy || '—'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">Remarks</div>
            <div className="detail-field-value">{plate.remarks || '—'}</div>
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="table-panel">
        <div className="table-header-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <History size={18} style={{ color: 'var(--accent)' }} />
            <h2 className="table-title">Past History & Activity Log</h2>
          </div>
          <span className="badge badge-blue">{history.length} record{history.length === 1 ? '' : 's'}</span>
        </div>

        <div className="table-wrapper">
          {history.length === 0 ? (
            <div className="center-state" style={{ padding: '2.5rem' }}>
              <History size={30} style={{ color: 'var(--text-muted)' }} />
              <p>No history records logged for this plate yet.</p>
            </div>
          ) : (
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Team</th>
                  <th>Requestor</th>
                  <th>Phone</th>
                  <th>Vehicle ID</th>
                  <th>Date Given</th>
                  <th>Expected Return</th>
                  <th>Actual Return</th>
                  <th>Plate Status</th>
                  <th>State</th>
                  <th>Allocated By</th>
                  <th>Received By</th>
                  <th>Remarks</th>
                  <th>Recorded At</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row, idx) => (
                  <tr key={row.recordId || `${row.rowIndex}-${idx}`}>
                    <td>
                      <span className={`badge ${getRecordBadgeClass(row.recordType)}`}>
                        {row.recordType || '—'}
                      </span>
                    </td>
                    <td>{row.teamName || '—'}</td>
                    <td style={{ fontWeight: 600 }}>{row.requestorName || '—'}</td>
                    <td>{row.requestorNumber || '—'}</td>
                    <td>{row.vehicleId || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{row.dateGiven || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{row.expectedReturnDate || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{row.actualReturnDate || '—'}</td>
                    <td>{row.plateStatus || '—'}</td>
                    <td>
                      {row.state ? (
                        <span className={`badge ${getStateBadgeClass(row.state)}`}>{row.state}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{row.allocatedBy || '—'}</td>
                    <td>{row.receivedBy || '—'}</td>
                    <td style={{ minWidth: '160px', maxWidth: '280px', whiteSpace: 'normal' }}>
                      {row.remarks || '—'}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                      {row.recordedAt || '—'}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="combo-icon-btn"
                          title="Edit record"
                          aria-label="Edit record"
                          style={{ color: '#93c5fd', padding: '0.35rem' }}
                          onClick={() => openEditRecordModal(row, idx === 0)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="combo-icon-btn"
                          title="Delete record"
                          aria-label="Delete record"
                          style={{ color: '#fca5a5', padding: '0.35rem' }}
                          onClick={() => {
                            setDeletingRecord(row);
                            setError('');
                            setMessage('');
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Action Modal */}
      {actionModal && (
        <div className="modal-backdrop" onClick={() => !submitting && setActionModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="section-title" style={{ marginBottom: 0 }}>
                Mark {plate.plateNumber} as {actionModal}
              </h3>
              <button
                type="button"
                className="combo-icon-btn"
                onClick={() => setActionModal(null)}
                disabled={submitting}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '1.15rem' }}>
              {actionModal === 'Available'
                ? 'This will clear any active holder info and show the plate as green (Available) on the dashboard.'
                : `This will highlight the plate in red (${actionModal}) on the dashboard and record the event in its subsheet.${
                    isTaken ? ' The last holder details will remain visible for reference.' : ''
                  }`}
            </p>

            <form onSubmit={handleStateSubmit}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label" htmlFor="modal-plate-status">
                  Plate Status Tag (optional)
                </label>
                <SearchableSelect
                  id="modal-plate-status"
                  options={plateStatuses}
                  value={modalStatus}
                  onChange={setModalStatus}
                  placeholder="Select plate condition/status..."
                  emptyMessage="No statuses yet. Add values in Manage."
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label" htmlFor="modal-remarks">
                  Remarks {actionModal !== 'Available' ? '(reason / details)' : '(optional)'}
                </label>
                <textarea
                  id="modal-remarks"
                  className="form-textarea"
                  placeholder={
                    actionModal === 'Missing'
                      ? 'Where was it last seen, who reported it missing...'
                      : actionModal === 'Damaged'
                      ? 'Describe the damage (bent, cracked, unreadable)...'
                      : 'e.g. Found / Repaired / Replaced plate...'
                  }
                  value={modalRemarks}
                  onChange={(e) => setModalRemarks(e.target.value)}
                />
              </div>

              <div className="btn-row" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActionModal(null)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`btn btn-sm ${
                    actionModal === 'Available' ? 'btn-success' : 'btn-danger'
                  }`}
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={15} className="spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Confirm {actionModal}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit History Record Modal */}
      {editingRecord && (
        <div className="modal-backdrop" onClick={() => !savingEdit && setEditingRecord(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '680px', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 className="section-title" style={{ marginBottom: 0 }}>
                Edit History Record
              </h3>
              <button
                type="button"
                className="combo-icon-btn"
                onClick={() => setEditingRecord(null)}
                disabled={savingEdit}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveHistoryEdit}>
              <div className="form-grid" style={{ marginBottom: '1rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-record-type">
                    Event Type
                  </label>
                  <select
                    id="edit-record-type"
                    className="form-select"
                    value={editForm.recordType || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, recordType: e.target.value }))}
                  >
                    <option value="Allocated">Allocated</option>
                    <option value="Returned">Returned</option>
                    <option value="Marked Missing">Marked Missing</option>
                    <option value="Marked Damaged">Marked Damaged</option>
                    <option value="Marked Available">Marked Available</option>
                    <option value="Plate Added">Plate Added</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-state">
                    State
                  </label>
                  <select
                    id="edit-state"
                    className="form-select"
                    value={editForm.state || 'Available'}
                    onChange={(e) => setEditForm((f) => ({ ...f, state: e.target.value }))}
                  >
                    <option value="Available">Available</option>
                    <option value="Taken">Taken</option>
                    <option value="Missing">Missing</option>
                    <option value="Damaged">Damaged</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-team">
                    Team Name
                  </label>
                  <SearchableSelect
                    id="edit-team"
                    options={teams}
                    value={editForm.teamName || ''}
                    onChange={(val) => setEditForm((f) => ({ ...f, teamName: val }))}
                    placeholder="Select team..."
                    emptyMessage="No teams added yet."
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-plate-status">
                    Plate Status
                  </label>
                  <SearchableSelect
                    id="edit-plate-status"
                    options={plateStatuses}
                    value={editForm.plateStatus || ''}
                    onChange={(val) => setEditForm((f) => ({ ...f, plateStatus: val }))}
                    placeholder="Select plate status..."
                    emptyMessage="No plate statuses added yet."
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-requestor">
                    Requestor Name
                  </label>
                  <input
                    id="edit-requestor"
                    type="text"
                    className="form-input"
                    value={editForm.requestorName || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, requestorName: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-phone">
                    Requestor Number
                  </label>
                  <input
                    id="edit-phone"
                    type="text"
                    className="form-input"
                    value={editForm.requestorNumber || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, requestorNumber: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-vehicle">
                    Vehicle ID
                  </label>
                  <input
                    id="edit-vehicle"
                    type="text"
                    className="form-input"
                    value={editForm.vehicleId || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, vehicleId: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-date-given">
                    Date Given
                  </label>
                  <input
                    id="edit-date-given"
                    type="date"
                    className="form-input"
                    value={editForm.dateGiven || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, dateGiven: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-expected-return">
                    Expected Return Date
                  </label>
                  <input
                    id="edit-expected-return"
                    type="date"
                    className="form-input"
                    value={editForm.expectedReturnDate || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, expectedReturnDate: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-actual-return">
                    Actual Return Date
                  </label>
                  <input
                    id="edit-actual-return"
                    type="date"
                    className="form-input"
                    value={editForm.actualReturnDate || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, actualReturnDate: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-allocated-by">
                    Allocated By
                  </label>
                  <input
                    id="edit-allocated-by"
                    type="text"
                    className="form-input"
                    value={editForm.allocatedBy || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, allocatedBy: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-received-by">
                    Received By
                  </label>
                  <input
                    id="edit-received-by"
                    type="text"
                    className="form-input"
                    value={editForm.receivedBy || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, receivedBy: e.target.value }))}
                  />
                </div>

                <div className="form-group full-width">
                  <label className="form-label" htmlFor="edit-remarks">
                    Remarks
                  </label>
                  <textarea
                    id="edit-remarks"
                    className="form-textarea"
                    value={editForm.remarks || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, remarks: e.target.value }))}
                  />
                </div>

                <div className="form-group full-width">
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.55rem',
                      fontSize: '0.86rem',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={syncCurrent}
                      onChange={(e) => setSyncCurrent(e.target.checked)}
                    />
                    <span>Also update current plate summary on Dashboard</span>
                  </label>
                </div>
              </div>

              <div className="btn-row" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingRecord(null)}
                  disabled={savingEdit}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingEdit}>
                  {savingEdit ? (
                    <>
                      <Loader2 size={15} className="spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete History Record Confirmation Modal */}
      {deletingRecord && (
        <div className="modal-backdrop" onClick={() => !deletingBusy && setDeletingRecord(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="section-title" style={{ marginBottom: 0 }}>
                Delete History Record?
              </h3>
              <button
                type="button"
                className="combo-icon-btn"
                onClick={() => setDeletingRecord(null)}
                disabled={deletingBusy}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
              Are you sure you want to permanently delete this{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{deletingRecord.recordType || 'history'}</strong>{' '}
              record
              {deletingRecord.requestorName ? (
                <>
                  {' '}for <strong style={{ color: 'var(--text-primary)' }}>{deletingRecord.requestorName}</strong>
                </>
              ) : null}
              {deletingRecord.dateGiven ? ` (${deletingRecord.dateGiven})` : ''}?
            </p>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
              Note: This removes the row from the plate&apos;s subsheet log. To change the plate&apos;s current Dashboard state, use the status buttons above.
            </p>

            <div className="btn-row" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDeletingRecord(null)}
                disabled={deletingBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleConfirmDeleteRecord}
                disabled={deletingBusy}
              >
                {deletingBusy ? (
                  <>
                    <Loader2 size={15} className="spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={14} />
                    <span>Yes, Delete Record</span>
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
