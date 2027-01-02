import React, { useCallback, useEffect, useState } from 'react';
import {
  towsStrategyApi,
  type StrategyProposalDecisionItem,
  type StrategyProposalItem,
  type StrategyProposalStatus,
  type StrategyRecommendationPreview,
  type SwotReportSummary,
  type TowsMatrixItem,
} from '../../api/tows-strategy.api';
import { useAuth } from '../../contexts/AuthContext';
import { RoleCode } from '../../types/auth';

const STATUS_BADGE: Record<StrategyProposalStatus, string> = {
  PROPOSED: 'bg-slate-100 text-slate-700 border-slate-200',
  UNDER_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-800 border-rose-200',
  REVISED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};

interface TowsDecisionTabProps {
  selectedItemId?: string | null;
  period?: string;
}

export const TowsDecisionTab: React.FC<TowsDecisionTabProps> = ({
  selectedItemId,
  period,
}) => {
  const { hasRole } = useAuth();
  const canEdit = hasRole(
    RoleCode.SYSTEM_ADMIN,
    RoleCode.PROCUREMENT_MANAGER,
    RoleCode.PROCUREMENT_ANALYST,
  );
  const canDecide = hasRole(
    RoleCode.SYSTEM_ADMIN,
    RoleCode.PROCUREMENT_MANAGER,
  );

  const [swotReports, setSwotReports] = useState<SwotReportSummary[]>([]);
  const [selectedSwotId, setSelectedSwotId] = useState<string>('');
  const [matrices, setMatrices] = useState<TowsMatrixItem[]>([]);
  const [proposals, setProposals] = useState<StrategyProposalItem[]>([]);
  const [selectedProposalId, setSelectedProposalId] = useState<string>('');
  const [decisions, setDecisions] = useState<StrategyProposalDecisionItem[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // AI Preview state (never persisted until user explicitly confirms)
  const [confirmSourceSharing, setConfirmSourceSharing] = useState(false);
  const [confirmUploadSharing, setConfirmUploadSharing] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [preview, setPreview] = useState<StrategyRecommendationPreview | null>(
    null,
  );
  const [showConfirmPrompt, setShowConfirmPrompt] = useState(false);

  // Evaluation form state (3 independent 1..5 scores, no composite score)
  const [suitabilityScore, setSuitabilityScore] = useState<number>(3);
  const [impactScore, setImpactScore] = useState<number>(3);
  const [feasibilityScore, setFeasibilityScore] = useState<number>(3);
  const [evaluationNotes, setEvaluationNotes] = useState<string>('');

  // Decision confirmation state
  const [decisionComment, setDecisionComment] = useState<string>('');
  const [pendingDecision, setPendingDecision] = useState<
    'ACCEPTED' | 'REJECTED' | null
  >(null);

  const selectedProposal =
    proposals.find((p) => p.id === selectedProposalId) ?? proposals[0] ?? null;

  const loadWorkspaceForSwot = useCallback(async (swotId: string) => {
    if (!swotId) {
      setMatrices([]);
      setProposals([]);
      setSelectedProposalId('');
      setDecisions([]);
      return;
    }
    const [loadedMatrices, loadedProposals] = await Promise.all([
      towsStrategyApi.listTowsMatrices({ swotAnalysisId: swotId }),
      towsStrategyApi.listProposals({ swotAnalysisId: swotId }),
    ]);
    setMatrices(loadedMatrices);
    setProposals(loadedProposals);
    if (loadedProposals.length > 0) {
      setSelectedProposalId((prev) =>
        loadedProposals.some((p) => p.id === prev)
          ? prev
          : loadedProposals[0].id,
      );
    } else {
      setSelectedProposalId('');
      setDecisions([]);
    }
  }, []);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const reports = await towsStrategyApi.listSwotReports({
        itemId: selectedItemId || undefined,
        period: period || undefined,
      });
      setSwotReports(reports);
      const nextSwotId = reports[0]?.id ?? '';
      setSelectedSwotId(nextSwotId);
      await loadWorkspaceForSwot(nextSwotId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu TOWS và Strategy Proposals.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedItemId, period, loadWorkspaceForSwot]);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  const handleSelectSwot = async (nextSwotId: string) => {
    setSelectedSwotId(nextSwotId);
    setPreview(null);
    setShowConfirmPrompt(false);
    setError(null);
    try {
      await loadWorkspaceForSwot(nextSwotId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu TOWS cho SWOT đã chọn.',
      );
    }
  };

  useEffect(() => {
    if (!selectedProposal) {
      setDecisions([]);
      return;
    }
    setSuitabilityScore(selectedProposal.suitabilityScore ?? 3);
    setImpactScore(selectedProposal.impactScore ?? 3);
    setFeasibilityScore(selectedProposal.feasibilityScore ?? 3);
    setEvaluationNotes(selectedProposal.evaluationNotes ?? '');

    void towsStrategyApi
      .getProposalDecisions(selectedProposal.id)
      .then(setDecisions)
      .catch(() => setDecisions([]));
  }, [selectedProposal?.id, selectedProposal?.version]);

  const handleGeneratePreview = async () => {
    if (!selectedSwotId) return;
    setPreviewLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const generated = await towsStrategyApi.generateRecommendationPreview({
        swotAnalysisId: selectedSwotId,
        towsMatrixId: matrices[0]?.id,
        confirmSourceDataSharing: confirmSourceSharing,
        confirmUploadDataSharing: confirmUploadSharing,
      });
      setPreview(generated);
      setShowConfirmPrompt(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tạo AI Recommendation Preview.',
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmPreview = async () => {
    if (!preview) return;
    setConfirmLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await towsStrategyApi.confirmRecommendationPreview({
        previewToken: preview.previewToken,
        proposals: preview.recommendations,
      });
      setPreview(null);
      setShowConfirmPrompt(false);
      setSuccess(
        `Đã xác nhận và lưu ${res.proposals.length} đề xuất chiến lược.`,
      );
      await loadWorkspaceForSwot(selectedSwotId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể xác nhận preview đề xuất chiến lược.',
      );
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleEvaluate = async () => {
    if (!selectedProposal) return;
    setError(null);
    setSuccess(null);
    try {
      await towsStrategyApi.evaluateProposal(selectedProposal.id, {
        expectedVersion: selectedProposal.version,
        suitabilityScore,
        impactScore,
        feasibilityScore,
        evaluationNotes,
      });
      setSuccess('Đã lưu đánh giá 3 tiêu chí (Suitability, Impact, Feasibility).');
      await loadWorkspaceForSwot(selectedSwotId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể lưu đánh giá proposal.',
      );
    }
  };

  const handleSubmitReview = async () => {
    if (!selectedProposal) return;
    setError(null);
    setSuccess(null);
    try {
      await towsStrategyApi.submitForReview(selectedProposal.id, {
        expectedVersion: selectedProposal.version,
        comment: decisionComment || undefined,
      });
      setDecisionComment('');
      setSuccess('Đã chuyển đề xuất sang trạng thái UNDER_REVIEW.');
      await loadWorkspaceForSwot(selectedSwotId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể chuyển đề xuất sang review.',
      );
    }
  };

  const handleConfirmDecision = async () => {
    if (!selectedProposal || !pendingDecision) return;
    setError(null);
    setSuccess(null);
    try {
      await towsStrategyApi.decideProposal(selectedProposal.id, {
        expectedVersion: selectedProposal.version,
        decision: pendingDecision,
        comment: decisionComment || undefined,
      });
      setSuccess(
        pendingDecision === 'ACCEPTED'
          ? 'Đã phê duyệt (ACCEPTED) chiến lược.'
          : 'Đã từ chối (REJECTED) chiến lược.',
      );
      setPendingDecision(null);
      setDecisionComment('');
      await loadWorkspaceForSwot(selectedSwotId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể thực hiện quyết định chiến lược.',
      );
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500"
      >
        Đang tải dữ liệu TOWS Matrix, AI Recommendation và Strategy Proposals...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {success}
        </div>
      )}

      {/* Header & SWOT selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              TOWS Matrix, AI Recommendation & Phê duyệt chiến lược
            </h2>
            <p className="text-xs text-slate-500">
              Mọi đề xuất AI chỉ là preview cho đến khi người dùng xác nhận; tách biệt FACT và AI_INFERENCE.
            </p>
          </div>
          {swotReports.length > 0 && (
            <select
              aria-label="Chọn báo cáo SWOT"
              value={selectedSwotId}
              onChange={(e) => void handleSelectSwot(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700"
            >
              {swotReports.map((report) => (
                <option key={report.id} value={report.id}>
                  {report.title} ({report.scope} • {report.period})
                </option>
              ))}
            </select>
          )}
        </div>

        {swotReports.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Chưa có báo cáo SWOT phù hợp cho phạm vi hiện tại. Hãy tạo SWOT trước khi xây dựng TOWS và AI Recommendation.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="text-xs text-slate-600">
              Phiên bản TOWS Matrix hiện có:{' '}
              <strong>{matrices.length}</strong>
              {matrices[0] && (
                <>
                  {' '}
                  (Mới nhất: <strong>v{matrices[0].versionNumber}</strong> —{' '}
                  {matrices[0].strategies?.length ?? 0} chiến lược)
                </>
              )}
            </div>

            {canEdit && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={confirmSourceSharing}
                      onChange={(e) => setConfirmSourceSharing(e.target.checked)}
                    />
                    Cho phép gửi trích đoạn nguồn Research đã xác nhận sang LLM
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={confirmUploadSharing}
                      onChange={(e) => setConfirmUploadSharing(e.target.checked)}
                    />
                    Cho phép gửi nội dung tài liệu upload sang LLM
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGeneratePreview()}
                  disabled={previewLoading}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {previewLoading
                    ? 'Đang tạo AI Preview...'
                    : 'Tạo AI Recommendation Preview'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Unpersisted AI Preview Panel */}
      {preview && (
        <section
          aria-label="AI Recommendation Preview"
          className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-indigo-950">
                Bản xem trước AI Recommendation (Chưa lưu vào hệ thống)
              </h3>
              <p className="text-xs text-indigo-700">
                Model: {preview.llmProvider} / {preview.llmModel} • Nguồn Research có consent:{' '}
                {preview.consentedResearchSourceCount}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setShowConfirmPrompt(false);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy preview
              </button>
              {canEdit && !showConfirmPrompt && (
                <button
                  type="button"
                  onClick={() => setShowConfirmPrompt(true)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Xác nhận lưu đề xuất
                </button>
              )}
            </div>
          </div>

          {showConfirmPrompt && (
            <div className="rounded-xl border border-emerald-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-700">
                Xác nhận lưu {preview.recommendations.length} đề xuất chiến lược thành Strategy Proposals chính thức?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmPrompt(false)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-700"
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmPreview()}
                  disabled={confirmLoading}
                  className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {confirmLoading ? 'Đang lưu...' : 'Đồng ý xác nhận & Lưu'}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {preview.recommendations.map((rec, idx) => (
              <div
                key={`${rec.title}-${idx}`}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-slate-900">
                    {rec.title}
                  </div>
                  <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {rec.towsQuadrant ?? 'GENERAL'} • {rec.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-700">{rec.summary}</p>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-3 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                      FACT — Căn cứ dữ liệu
                    </div>
                    <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                      {rec.factualBasis.map((f, i) => (
                        <li key={i}>
                          {f.statement}{' '}
                          <span className="text-[11px] text-emerald-700">
                            [{f.sourceType}: {f.referenceId}]
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg border border-amber-100 bg-amber-50/50 p-3 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                      AI_INFERENCE — Suy luận của AI
                    </div>
                    <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                      {rec.aiInferences.length > 0 ? (
                        rec.aiInferences.map((inf, i) => <li key={i}>{inf}</li>)
                      ) : (
                        <li className="text-slate-400">Không có suy luận bổ sung.</li>
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Strategy Proposals & Decision Panel */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Danh sách đề xuất chiến lược ({proposals.length})
          </h3>
          {proposals.length === 0 ? (
            <p className="text-xs text-slate-500">
              Chưa có Strategy Proposal nào được xác nhận cho SWOT này.
            </p>
          ) : (
            <div className="space-y-2">
              {proposals.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedProposalId(p.id)}
                  className={`w-full text-left rounded-xl border p-3 transition ${
                    selectedProposal?.id === p.id
                      ? 'border-indigo-300 bg-indigo-50/50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 line-clamp-1">
                      {p.title}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[p.status]}`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    v{p.version} • {p.priority}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          {!selectedProposal ? (
            <p className="text-sm text-slate-500">
              Chọn một Strategy Proposal để xem căn cứ FACT/AI_INFERENCE, đánh giá 3 tiêu chí và lịch sử quyết định.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {selectedProposal.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Version {selectedProposal.version} • {selectedProposal.scope} •{' '}
                    {selectedProposal.period}
                  </p>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[selectedProposal.status]}`}
                >
                  {selectedProposal.status}
                </span>
              </div>

              <p className="text-sm text-slate-700">{selectedProposal.summary}</p>

              {/* FACT vs AI_INFERENCE */}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 space-y-1">
                  <div className="text-[11px] font-bold uppercase text-emerald-800">
                    FACT — Căn cứ dữ liệu
                  </div>
                  <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                    {(selectedProposal.factualBasis ?? []).map((f, i) => (
                      <li key={i}>
                        {f.statement}{' '}
                        <span className="text-[11px] text-emerald-700">
                          [{f.sourceType}: {f.referenceId}]
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/40 p-3 space-y-1">
                  <div className="text-[11px] font-bold uppercase text-amber-800">
                    AI_INFERENCE — Suy luận của AI
                  </div>
                  <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                    {(selectedProposal.aiInferences ?? []).map((inf, i) => (
                      <li key={i}>{inf}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 3 Independent Evaluation Criteria (no composite score) */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="text-xs font-bold text-slate-800">
                  Đánh giá độc lập 3 tiêu chí (1–5, không tự tính điểm tổng hợp)
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-xs text-slate-700 space-y-1 block">
                    <span>Suitability (1–5)</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      disabled={
                        !canEdit ||
                        selectedProposal.status === 'ACCEPTED' ||
                        selectedProposal.status === 'REJECTED'
                      }
                      value={suitabilityScore}
                      onChange={(e) => setSuitabilityScore(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                    />
                  </label>
                  <label className="text-xs text-slate-700 space-y-1 block">
                    <span>Impact (1–5)</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      disabled={
                        !canEdit ||
                        selectedProposal.status === 'ACCEPTED' ||
                        selectedProposal.status === 'REJECTED'
                      }
                      value={impactScore}
                      onChange={(e) => setImpactScore(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                    />
                  </label>
                  <label className="text-xs text-slate-700 space-y-1 block">
                    <span>Feasibility (1–5)</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      disabled={
                        !canEdit ||
                        selectedProposal.status === 'ACCEPTED' ||
                        selectedProposal.status === 'REJECTED'
                      }
                      value={feasibilityScore}
                      onChange={(e) => setFeasibilityScore(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                    />
                  </label>
                </div>
                <textarea
                  rows={2}
                  placeholder="Nhận xét đánh giá..."
                  disabled={
                    !canEdit ||
                    selectedProposal.status === 'ACCEPTED' ||
                    selectedProposal.status === 'REJECTED'
                  }
                  value={evaluationNotes}
                  onChange={(e) => setEvaluationNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                {canEdit &&
                  selectedProposal.status !== 'ACCEPTED' &&
                  selectedProposal.status !== 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() => void handleEvaluate()}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Lưu đánh giá
                    </button>
                  )}
              </div>

              {/* Workflow & Role-based Decision Actions */}
              {canEdit && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <input
                    type="text"
                    placeholder="Ghi chú chuyển trạng thái / quyết định..."
                    value={decisionComment}
                    onChange={(e) => setDecisionComment(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {(selectedProposal.status === 'PROPOSED' ||
                      selectedProposal.status === 'REVISED') && (
                      <button
                        type="button"
                        onClick={() => void handleSubmitReview()}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                      >
                        Đưa vào Review
                      </button>
                    )}

                    {/* Strictly rendered ONLY for SYSTEM_ADMIN and PROCUREMENT_MANAGER */}
                    {canDecide && selectedProposal.status === 'UNDER_REVIEW' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPendingDecision('ACCEPTED')}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          ACCEPT chiến lược
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDecision('REJECTED')}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                        >
                          REJECT chiến lược
                        </button>
                      </>
                    )}
                  </div>

                  {pendingDecision && canDecide && (
                    <div className="rounded-lg border border-amber-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-800">
                        Xác nhận quyết định cuối cùng:{' '}
                        <strong>{pendingDecision}</strong>? (Hành động sẽ được ghi vào lịch sử bất biến)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingDecision(null)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConfirmDecision()}
                          className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white"
                        >
                          Xác nhận {pendingDecision}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Append-only Decision History */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Lịch sử quyết định (Append-only)
                </h4>
                {decisions.length === 0 ? (
                  <p className="text-xs text-slate-400">Chưa có lịch sử quyết định.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {decisions.map((d) => (
                      <li key={d.id} className="p-3 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800">
                            {d.actionType}{' '}
                            {d.previousStatus
                              ? `(${d.previousStatus} → ${d.newStatus})`
                              : `(→ ${d.newStatus})`}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(d.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Actor: {d.actorId}
                          {d.comment ? ` • ${d.comment}` : ''}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
