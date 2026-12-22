'use client';

import { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';

function getTodayIst() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().split('T')[0];
}

function AllocateContent() {
  const searchParams = useSearchParams();
  const initialMode = searchParams.get('mode') === 'return' ? 'return' : 'allocate';
  const initialPlate = searchParams.get('plate') || '';

  const [mode, setMode] = useState(initialMode);
  const [plates, setPlates] = useState([]);
  const [teams, setTeams] = useState([]);
  const [plateStatuses, setPlateStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);

  // Allocate form state
  const [allocPlate, setAllocPlate] = useState(initialMode === 'allocate' ? initialPlate : '');
  const [teamName, setTeamName] = useState('');
  const [dateGiven, setDateGiven] = useState(getTodayIst());
  const [returnDate, setReturnDate] = useState('');
  const [requestorName, setRequestorName] = useState('');
  const [requestorNumber, setRequestorNumber] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [plateStatus, setPlateStatus] = useState('');
  const [allocatedBy, setAllocatedBy] = useState('');
  const [remarks, setRemarks] = useState('');

  // Return form state
  const [retPlate, setRetPlate] = useState(initialMode === 'return' ? initialPlate : '');
  const [actualReturnDate, setActualReturnDate] = useState(getTodayIst());
  const [retPlateStatus, setRetPlateStatus] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [retRemarks, setRetRemarks] = useState('');

  const loadData = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch(`/api/plates${forceRefresh ? '?refresh=true' : ''}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load data.');
      }
      setPlates(data.plates || []);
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

  const availablePlates = useMemo(
    () =>
      plates
        .filter((p) => p.state === 'Available')
        .sort((a, b) => a.plateNumber.localeCompare(b.plateNumber)),
    [plates]
  );

  const takenPlates = useMemo(
    () =>
      plates
        .filter((p) => p.state === 'Taken')
        .sort((a, b) => a.plateNumber.localeCompare(b.plateNumber)),
    [plates]
  );

  const selectedReturnPlate = useMemo(
    () => takenPlates.find((p) => p.plateNumber === retPlate) || null,
    [takenPlates, retPlate]
  );

  const handleSelectAllocPlate = (val) => {
    setAllocPlate(val);
    const p = availablePlates.find((item) => item.plateNumber === val);
    if (p && p.plateStatus && !plateStatus) {
      setPlateStatus(p.plateStatus);
    }
  };

  const handleSelectReturnPlate = (val) => {
    setRetPlate(val);
    const p = takenPlates.find((item) => item.plateNumber === val);
    if (p) {
      setRetPlateStatus(p.plateStatus || '');
    }
  };

  const handleAllocateSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessInfo(null);

    if (
      !allocPlate ||
      !teamName ||
      !dateGiven ||
      !requestorName ||
      !requestorNumber ||
      !vehicleId ||
      !plateStatus ||
      !allocatedBy.trim()
    ) {
      setError('Please fill in all required fields marked with *.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/allocate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'allocate',
          plateNumber: allocPlate,
          teamName,
          dateGiven,
          returnDate,
          requestorName,
          requestorNumber,
          vehicleId,
          plateStatus,
          allocatedBy: allocatedBy.trim(),
          remarks,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to allocate number plate.');
      }

      setSuccessInfo({
        text: `Allocated ${allocPlate} to ${requestorName} (${teamName}) by ${allocatedBy.trim()}.`,
        plate: allocPlate,
      });

      // Reset fields
      setAllocPlate('');
      setTeamName('');
      setDateGiven(getTodayIst());
      setReturnDate('');
      setRequestorName('');
      setRequestorNumber('');
      setVehicleId('');
      setPlateStatus('');
      setAllocatedBy('');
      setRemarks('');

      await loadData(true);
    } catch (err) {
      setError(err.message || 'Allocation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessInfo(null);

    if (!retPlate) {
      setError('Please select a taken number plate to get back.');
      return;
    }
    if (!receivedBy.trim()) {
      setError('Please enter the receiver name.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/allocate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'return',
          plateNumber: retPlate,
          actualReturnDate,
          plateStatus: retPlateStatus,
          receivedBy: receivedBy.trim(),
          remarks: retRemarks,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to return number plate.');
      }

      setSuccessInfo({
        text: `Number plate ${retPlate} returned (received by ${receivedBy.trim()}) and marked Available.`,
        plate: retPlate,
      });

      setRetPlate('');
      setActualReturnDate(getTodayIst());
      setRetPlateStatus('');
      setReceivedBy('');
      setRetRemarks('');

      await loadData(true);
    } catch (err) {
      setError(err.message || 'Return failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-fade">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Allocate / Return Plate</h1>
          <p className="page-subtitle">
            Issue an available number plate to a team or log a returned plate back into inventory
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => loadData(true)}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
          <span>Refresh Lists</span>
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="mode-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'allocate'}
          className={`mode-tab ${mode === 'allocate' ? 'active' : ''}`}
          onClick={() => {
            setMode('allocate');
            setError('');
            setSuccessInfo(null);
          }}
        >
          <ArrowUpRight size={17} />
          <span>Allocate Plate ({availablePlates.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'return'}
          className={`mode-tab return-tab ${mode === 'return' ? 'active' : ''}`}
          onClick={() => {
            setMode('return');
            setError('');
            setSuccessInfo(null);
          }}
        >
          <ArrowDownLeft size={17} />
          <span>Get Back / Return ({takenPlates.length})</span>
        </button>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div>{error}</div>
        </div>
      )}

      {successInfo && (
        <div className="alert alert-success" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <CheckCircle2 size={18} />
            <span>{successInfo.text}</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Link href={`/plates/${encodeURIComponent(successInfo.plate)}`} className="btn btn-success-outline btn-sm">
              View Plate
            </Link>
            <Link href="/" className="btn btn-secondary btn-sm">
              Dashboard
            </Link>
          </div>
        </div>
      )}

      {loading ? (
        <div className="card-panel center-state">
          <Loader2 size={30} className="spin" style={{ color: 'var(--accent)' }} />
          <p>Loading plates and dropdown values...</p>
        </div>
      ) : mode === 'allocate' ? (
        <div className="card-panel">
          <h2 className="section-title">Allocate Number Plate</h2>
          <p className="section-subtitle">
            Team Name and Plate Status are searchable dropdowns managed on the{' '}
            <Link href="/manage" style={{ color: '#93c5fd', textDecoration: 'underline' }}>
              Manage page
            </Link>
            .
          </p>

          {availablePlates.length === 0 ? (
            <div className="alert alert-warning">
              <AlertTriangle size={18} />
              <div>
                No available number plates to allocate right now. Add new plates in{' '}
                <Link href="/manage" style={{ textDecoration: 'underline' }}>
                  Manage
                </Link>{' '}
                or return a taken plate first.
              </div>
            </div>
          ) : null}

          <form onSubmit={handleAllocateSubmit}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="alloc-plate">
                  Number Plate <span className="required-star">*</span>
                </label>
                <SearchableSelect
                  id="alloc-plate"
                  options={availablePlates.map((p) => ({
                    value: p.plateNumber,
                    label: p.plateNumber,
                    subLabel: p.plateStatus ? `Status: ${p.plateStatus}` : 'Available',
                  }))}
                  value={allocPlate}
                  onChange={handleSelectAllocPlate}
                  placeholder="Search available plate..."
                  emptyMessage="No available plates found."
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="alloc-team">
                  Team Name <span className="required-star">*</span>
                </label>
                <SearchableSelect
                  id="alloc-team"
                  options={teams}
                  value={teamName}
                  onChange={setTeamName}
                  placeholder="Search or select team..."
                  emptyMessage="No teams added yet. Go to Manage to add Team Names."
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="alloc-date-given">
                  Date Given <span className="required-star">*</span>
                </label>
                <input
                  id="alloc-date-given"
                  type="date"
                  className="form-input"
                  value={dateGiven}
                  onChange={(e) => setDateGiven(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="alloc-return-date">
                  Return Date (Expected)
                </label>
                <input
                  id="alloc-return-date"
                  type="date"
                  className="form-input"
                  value={returnDate}
                  min={dateGiven || undefined}
                  onChange={(e) => setReturnDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="alloc-requestor-name">
                  Requestor Name <span className="required-star">*</span>
                </label>
                <input
                  id="alloc-requestor-name"
                  type="text"
                  className="form-input"
                  placeholder="Enter requestor full name"
                  value={requestorName}
                  onChange={(e) => setRequestorName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="alloc-requestor-number">
                  Requestor Number <span className="required-star">*</span>
                </label>
                <input
                  id="alloc-requestor-number"
                  type="tel"
                  className="form-input"
                  placeholder="Enter phone / contact number"
                  value={requestorNumber}
                  onChange={(e) => setRequestorNumber(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="alloc-vehicle-id">
                  Vehicle ID <span className="required-star">*</span>
                </label>
                <input
                  id="alloc-vehicle-id"
                  type="text"
                  className="form-input"
                  placeholder="Enter vehicle UID / registration"
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="alloc-plate-status">
                  Plate Status <span className="required-star">*</span>
                </label>
                <SearchableSelect
                  id="alloc-plate-status"
                  options={plateStatuses}
                  value={plateStatus}
                  onChange={setPlateStatus}
                  placeholder="Search or select plate status..."
                  emptyMessage="No plate statuses added yet. Go to Manage to add them."
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="alloc-by">
                  Allocator Name <span className="required-star">*</span>
                </label>
                <input
                  id="alloc-by"
                  type="text"
                  className="form-input"
                  placeholder="Name of person handing over the plate"
                  value={allocatedBy}
                  onChange={(e) => setAllocatedBy(e.target.value)}
                  required
                />
              </div>

              <div className="form-group full-width">
                <label className="form-label" htmlFor="alloc-remarks">
                  Remarks
                </label>
                <textarea
                  id="alloc-remarks"
                  className="form-textarea"
                  placeholder="Optional notes (purpose of ride, condition notes, etc.)"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>
            </div>

            <div className="btn-row">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || availablePlates.length === 0}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    <span>Allocating...</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRight size={16} />
                    <span>Confirm Allocation</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="card-panel">
          <h2 className="section-title">Get Back (Return) Number Plate</h2>
          <p className="section-subtitle">
            Select a currently taken plate to check it back in as Available and update its history log.
          </p>

          {takenPlates.length === 0 ? (
            <div className="alert alert-success">
              <CheckCircle2 size={18} />
              <div>All plates are currently in! No plates are marked as Taken.</div>
            </div>
          ) : null}

          <form onSubmit={handleReturnSubmit}>
            <div className="form-grid">
              <div className="form-group full-width">
                <label className="form-label" htmlFor="ret-plate">
                  Taken Number Plate <span className="required-star">*</span>
                </label>
                <SearchableSelect
                  id="ret-plate"
                  options={takenPlates.map((p) => ({
                    value: p.plateNumber,
                    label: p.plateNumber,
                    subLabel: `${p.currentHolder || 'Unknown'} • ${p.currentTeam || 'No Team'} • ${p.vehicleId || 'No Vehicle'}`,
                  }))}
                  value={retPlate}
                  onChange={handleSelectReturnPlate}
                  placeholder="Search taken plate or holder name..."
                  emptyMessage="No taken plates found."
                />
              </div>
            </div>

            {selectedReturnPlate && (
              <div className="info-preview-box">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.95rem', color: '#fdba74' }}>
                    Currently Held By: {selectedReturnPlate.currentHolder || 'Unknown'}
                  </strong>
                  <span className="badge badge-orange">Taken</span>
                </div>
                <div className="info-preview-grid">
                  <div>
                    <div className="detail-field-label">Team</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{selectedReturnPlate.currentTeam || '—'}</div>
                  </div>
                  <div>
                    <div className="detail-field-label">Phone</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{selectedReturnPlate.requestorNumber || '—'}</div>
                  </div>
                  <div>
                    <div className="detail-field-label">Vehicle ID</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{selectedReturnPlate.vehicleId || '—'}</div>
                  </div>
                  <div>
                    <div className="detail-field-label">Date Given</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{selectedReturnPlate.dateGiven || '—'}</div>
                  </div>
                  <div>
                    <div className="detail-field-label">Expected Return</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{selectedReturnPlate.expectedReturnDate || '—'}</div>
                  </div>
                  <div>
                    <div className="detail-field-label">Allocated By</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{selectedReturnPlate.allocatedBy || '—'}</div>
                  </div>
                  <div>
                    <div className="detail-field-label">Previous Remarks</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{selectedReturnPlate.remarks || '—'}</div>
                  </div>
                </div>
              </div>
            )}

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="ret-actual-date">
                  Actual Return Date <span className="required-star">*</span>
                </label>
                <input
                  id="ret-actual-date"
                  type="date"
                  className="form-input"
                  value={actualReturnDate}
                  onChange={(e) => setActualReturnDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ret-plate-status">
                  Plate Status on Return
                </label>
                <SearchableSelect
                  id="ret-plate-status"
                  options={plateStatuses}
                  value={retPlateStatus}
                  onChange={setRetPlateStatus}
                  placeholder="Condition/status after return..."
                  emptyMessage="No plate statuses yet. Add values in Manage."
                />
              </div>

              <div className="form-group full-width">
                <label className="form-label" htmlFor="ret-received-by">
                  Receiver Name <span className="required-star">*</span>
                </label>
                <input
                  id="ret-received-by"
                  type="text"
                  className="form-input"
                  placeholder="Name of person receiving the plate back"
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  required
                />
              </div>

              <div className="form-group full-width">
                <label className="form-label" htmlFor="ret-remarks">
                  Return Remarks
                </label>
                <textarea
                  id="ret-remarks"
                  className="form-textarea"
                  placeholder="Optional notes on plate condition when received..."
                  value={retRemarks}
                  onChange={(e) => setRetRemarks(e.target.value)}
                />
              </div>
            </div>

            <div className="btn-row">
              <button
                type="submit"
                className="btn btn-success"
                disabled={submitting || !retPlate}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    <span>Saving Return...</span>
                  </>
                ) : (
                  <>
                    <ArrowDownLeft size={16} />
                    <span>Confirm Plate Return</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function AllocatePage() {
  return (
    <Suspense
      fallback={
        <div className="card-panel center-state">
          <Loader2 size={30} className="spin" style={{ color: 'var(--accent)' }} />
          <p>Loading form...</p>
        </div>
      }
    >
      <AllocateContent />
    </Suspense>
  );
}
