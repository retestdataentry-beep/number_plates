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
                </tr>
              </thead>
              <tbody>
                {history.map((row, idx) => (
                  <tr key={row.recordId || idx}>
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
    </div>
  );
}
