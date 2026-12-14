import React, { useEffect, useMemo, useState } from 'react';
import {
  ShippingOrder,
  PackageType,
  formatOrderId,
  BoxDeterminationResult,
} from '../types';
import {
  X,
  Merge,
  AlertTriangle,
  CheckCircle2,
  Package,
  Scale,
  MapPin,
  Store,
  Loader2,
  Info,
} from 'lucide-react';

interface CombineOrdersModalProps {
  orders: ShippingOrder[];
  packages: PackageType[];
  onClose: () => void;
  onConfirmCombine: (payload: {
    orderIds: string[];
    primaryOrderId: string;
    addressSourceOrderId: string;
    boxId: string;
    weightOz: number;
  }) => Promise<void>;
}

function normalizeAddrKey(o: ShippingOrder): string {
  return [
    (o.street1 || '').trim().toLowerCase().replace(/\s+/g, ' '),
    (o.street2 || '').trim().toLowerCase().replace(/\s+/g, ' '),
    (o.city || '').trim().toLowerCase(),
    (o.state || '').trim().toLowerCase(),
    (o.zip || '').trim().slice(0, 5),
    (o.country || 'US').trim().toUpperCase(),
  ].join('|');
}

function checkOrderEligible(order: ShippingOrder): { ok: boolean; reason?: string } {
  const dbStatusLower = String(order.dbStatus || order.shippingStatus || '').trim().toLowerCase();
  if (order.status === 'shipped' || dbStatusLower === 'shipped' || Boolean(order.trackingNumber?.trim())) {
    return { ok: false, reason: `Order #${formatOrderId(order.orderNumber)} is already shipped.` };
  }
  if (order.status === 'cancelled' || dbStatusLower === 'cancelled' || dbStatusLower === 'canceled') {
    return { ok: false, reason: `Order #${formatOrderId(order.orderNumber)} is cancelled.` };
  }
  if (order.combinedIntoId || dbStatusLower === 'combined') {
    return { ok: false, reason: `Order #${formatOrderId(order.orderNumber)} is already combined into another shipment.` };
  }
  if (order.combinedOrderNumbers && order.combinedOrderNumbers.length > 0) {
    return {
      ok: false,
      reason: `Order #${formatOrderId(order.orderNumber)} is already a combined shipment. Uncombine it first to regroup.`,
    };
  }
  if (order.status === 'address_error') {
    return {
      ok: false,
      reason: `Order #${formatOrderId(order.orderNumber)} has an address or box validation error.`,
    };
  }
  const isComplete =
    dbStatusLower === 'complete' ||
    dbStatusLower === 'completed' ||
    dbStatusLower === 'ready_to_ship' ||
    dbStatusLower === 'ready to ship';
  if (!isComplete || order.status !== 'ready_to_ship') {
    return {
      ok: false,
      reason: `Order #${formatOrderId(order.orderNumber)} is not Complete / Ready to Ship (status: ${order.dbStatus || order.status}).`,
    };
  }
  return { ok: true };
}

export const CombineOrdersModal: React.FC<CombineOrdersModalProps> = ({
  orders,
  packages,
  onClose,
  onConfirmCombine,
}) => {
  const sortedOrders = useMemo(
    () =>
      [...orders].sort(
        (a, b) => new Date(a.orderDate).getTime() - new Date(b.orderDate).getTime()
      ),
    [orders]
  );

  const [primaryOrderId, setPrimaryOrderId] = useState<string>(sortedOrders[0]?.id || '');
  const [addressSourceOrderId, setAddressSourceOrderId] = useState<string>(sortedOrders[0]?.id || '');

  const summedWeight = useMemo(
    () =>
      Math.round(
        sortedOrders.reduce((sum, o) => sum + (Number(o.weightOz) || 0), 0) * 100
      ) / 100,
    [sortedOrders]
  );

  const [weightOz, setWeightOz] = useState<string>(String(summedWeight || 16));
  const [boxId, setBoxId] = useState<string>(sortedOrders[0]?.boxId || packages[0]?.id || '');
  const [boxRuleResult, setBoxRuleResult] = useState<BoxDeterminationResult | null>(null);
  const [loadingBoxRule, setLoadingBoxRule] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const mergedItemsWithOrigin = useMemo(() => {
    const primary = sortedOrders.find((o) => o.id === primaryOrderId) || sortedOrders[0];
    const ordered = primary
      ? [primary, ...sortedOrders.filter((o) => o.id !== primary.id)]
      : sortedOrders;
    return ordered.flatMap((ord) =>
      (ord.items || []).map((item, idx) => ({
        ...item,
        _originOrderNumber: ord.orderNumber,
        _key: `${ord.id}-${idx}`,
      }))
    );
  }, [sortedOrders, primaryOrderId]);

  const ineligibleIssues = useMemo(
    () =>
      sortedOrders
        .map((o) => checkOrderEligible(o))
        .filter((res) => !res.ok)
        .map((res) => res.reason || 'Order is not eligible to combine.'),
    [sortedOrders]
  );

  const mismatches = useMemo(() => {
    const recipientSet = new Set(
      sortedOrders.map((o) => (o.recipientName || '').trim().toLowerCase())
    );
    const addrSet = new Set(sortedOrders.map((o) => normalizeAddrKey(o)));
    const marketplaceSet = new Set(
      sortedOrders.map((o) => (o.marketplace || 'Etsy').trim().toLowerCase())
    );

    const warnings: string[] = [];
    if (recipientSet.size > 1) {
      warnings.push(
        `Recipient names differ (${sortedOrders.map((o) => o.recipientName).join(' vs ')}).`
      );
    }
    if (addrSet.size > 1) {
      warnings.push(
        'Shipping addresses do not match exactly. Choose which order address to ship to below.'
      );
    }
    if (marketplaceSet.size > 1) {
      const uniquePlatforms = Array.from(
        new Set(sortedOrders.map((o) => o.marketplace || 'Etsy'))
      );
      warnings.push(
        `Orders come from different marketplaces (${uniquePlatforms.join(' & ')}). Each order will keep its original marketplace and receive the shared tracking number.`
      );
    }
    return {
      hasRecipientDiff: recipientSet.size > 1,
      hasAddressDiff: addrSet.size > 1,
      hasMarketplaceDiff: marketplaceSet.size > 1,
      warnings,
    };
  }, [sortedOrders]);

  // Evaluate Bobbin Packaging Rules for the combined item set
  useEffect(() => {
    let active = true;
    const evaluateBox = async () => {
      if (mergedItemsWithOrigin.length === 0) return;
      setLoadingBoxRule(true);
      try {
        const res = await fetch('/api/packaging-rules/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: mergedItemsWithOrigin }),
        });
        if (res.ok) {
          const data: BoxDeterminationResult = await res.json();
          if (active) {
            setBoxRuleResult(data);
            if (data.boxId) {
              setBoxId(data.boxId);
            }
          }
        }
      } catch {
        // Non-fatal; user can select box manually
      } finally {
        if (active) setLoadingBoxRule(false);
      }
    };
    evaluateBox();
    return () => {
      active = false;
    };
  }, [mergedItemsWithOrigin.length]);

  const handleSelectPrimary = (id: string) => {
    setPrimaryOrderId(id);
    if (!mismatches.hasAddressDiff && !mismatches.hasRecipientDiff) {
      setAddressSourceOrderId(id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ineligibleIssues.length > 0) return;

    const parsedWeight = parseFloat(weightOz);
    if (isNaN(parsedWeight) || parsedWeight <= 0) {
      setError('Please enter a valid combined weight greater than 0 oz.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onConfirmCombine({
        orderIds: sortedOrders.map((o) => o.id),
        primaryOrderId,
        addressSourceOrderId: addressSourceOrderId || primaryOrderId,
        boxId,
        weightOz: parsedWeight,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to combine selected orders.');
    } finally {
      setSubmitting(false);
    }
  };

  const activePackages = packages.filter((p) => p.isActive !== false);
  const totalQty = mergedItemsWithOrigin.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
  const primaryOrder = sortedOrders.find((o) => o.id === primaryOrderId) || sortedOrders[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full p-5 sm:p-6 space-y-4 relative my-6 animate-in fade-in zoom-in-95 duration-150">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-start space-x-3 border-b border-slate-100 pb-3.5">
          <div className="w-11 h-11 rounded-xl bg-violet-600 flex items-center justify-center text-white shrink-0 shadow-sm">
            <Merge className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Combine {sortedOrders.length} Orders into 1 Shipment
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Purchases 1 shipping label and 1 packing slip while keeping all order records synced for Etsy &amp; Square notifications.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Status Eligibility Blocker */}
          {ineligibleIssues.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 space-y-1">
              <div className="font-bold flex items-center space-x-1.5 text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Only Complete / Ready to Ship orders can be combined:</span>
              </div>
              <ul className="list-disc list-inside space-y-0.5 pl-1">
                {ineligibleIssues.map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Address / Recipient / Marketplace Mismatch Warning */}
          {mismatches.warnings.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-xs text-amber-900 space-y-1">
              <div className="font-bold flex items-center space-x-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Differences Detected Across Selected Orders</span>
              </div>
              <ul className="list-disc list-inside space-y-0.5 pl-1 text-amber-800">
                {mismatches.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 font-medium">
              {error}
            </div>
          )}

          {/* Selected Orders List: Choose Primary & Shipping Address */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Orders to Combine ({sortedOrders.length})
              </label>
              <span className="text-[11px] text-slate-500">
                Primary receives full postage; linked order records $0.00
              </span>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
              {sortedOrders.map((ord) => {
                const isPrimary = ord.id === primaryOrderId;
                const isAddrSource = ord.id === addressSourceOrderId;
                const itemQty = (ord.items || []).reduce((s, it) => s + (Number(it.quantity) || 1), 0);
                return (
                  <div
                    key={ord.id}
                    className={`rounded-xl border p-3 transition-all ${
                      isPrimary
                        ? 'bg-violet-50/70 border-violet-300 ring-1 ring-violet-200'
                        : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => handleSelectPrimary(ord.id)}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                            isPrimary
                              ? 'bg-violet-600 text-white'
                              : 'bg-white border border-slate-300 text-slate-700 hover:border-violet-400 hover:text-violet-700'
                          }`}
                        >
                          {isPrimary ? 'Primary Order' : 'Make Primary'}
                        </button>
                        <span className="font-mono text-xs font-bold text-indigo-700">
                          #{formatOrderId(ord.orderNumber)}
                        </span>
                        <span className="inline-flex items-center space-x-1 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                          <Store className="w-3 h-3 text-slate-400" />
                          <span>{ord.marketplace || 'Etsy'}</span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {itemQty} item{itemQty !== 1 ? 's' : ''} &bull; {ord.weightOz} oz
                        </span>
                      </div>

                      {(mismatches.hasAddressDiff || mismatches.hasRecipientDiff) && (
                        <button
                          type="button"
                          onClick={() => setAddressSourceOrderId(ord.id)}
                          className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                            isAddrSource
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-amber-300 text-amber-800 hover:bg-amber-50'
                          }`}
                        >
                          <MapPin className="w-3 h-3" />
                          <span>{isAddrSource ? 'Using This Address' : 'Use This Address'}</span>
                        </button>
                      )}
                    </div>

                    <div className="mt-1.5 text-xs text-slate-700 flex flex-wrap items-center gap-x-2">
                      <span className="font-semibold text-slate-900">{ord.recipientName}</span>
                      <span className="text-slate-400">&bull;</span>
                      <span>
                        {ord.street1}
                        {ord.street2 ? `, ${ord.street2}` : ''}, {ord.city}, {ord.state} {ord.zip}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Combined Package Weight & Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center space-x-1">
                <Scale className="w-3.5 h-3.5 text-indigo-600" />
                <span>Combined Total Weight (oz)</span>
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={weightOz}
                onChange={(e) => setWeightOz(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Sum of selected orders: <span className="font-mono font-semibold">{summedWeight} oz</span>
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center space-x-1">
                <Package className="w-3.5 h-3.5 text-indigo-600" />
                <span>Shipping Box</span>
                {loadingBoxRule && <Loader2 className="w-3 h-3 animate-spin text-indigo-500 ml-1" />}
              </label>
              <select
                value={boxId}
                onChange={(e) => setBoxId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500"
              >
                {activePackages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.name} ({pkg.length}x{pkg.width}x{pkg.height}&quot;)
                  </option>
                ))}
              </select>
              {boxRuleResult?.boxName && !boxRuleResult.error && (
                <p className="text-[11px] text-emerald-700 mt-1 flex items-center space-x-1">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>Rule recommendation: <strong>{boxRuleResult.boxName}</strong></span>
                </p>
              )}
              {boxRuleResult?.error && (
                <p className="text-[11px] text-amber-700 mt-1">
                  {boxRuleResult.error}
                </p>
              )}
            </div>
          </div>

          {/* Combined Line Items Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Unified Packing Slip Items ({totalQty} total unit{totalQty !== 1 ? 's' : ''})
              </span>
              <span className="text-[11px] text-slate-500">
                1 slip showing all order #s
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-36 overflow-y-auto">
              {mergedItemsWithOrigin.map((item) => (
                <div
                  key={item._key}
                  className="px-3 py-1.5 text-xs flex items-center justify-between gap-2"
                >
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">
                      {item.quantity}x
                    </span>
                    <span className="font-semibold text-slate-800">{item.name}</span>
                    {item.itemType && (
                      <span className="text-[11px] bg-indigo-50 text-indigo-700 px-1.5 py-0.2 rounded">
                        {item.itemType}
                      </span>
                    )}
                    {item.color && (
                      <span className="text-[11px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded">
                        {item.color}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    #{formatOrderId(item._originOrderNumber)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Marketplace Sync Note */}
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 text-[11px] text-indigo-900 flex items-start space-x-2">
            <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <strong>Marketplace Sync Ready:</strong> When you purchase the label for{' '}
              <span className="font-mono font-bold">#{formatOrderId(primaryOrder?.orderNumber)}</span>, the same tracking number will automatically be written to all {sortedOrders.length} rows in MySQL with{' '}
              <span className="font-mono font-semibold">marketplacenotified = Pending</span> so Etsy / Square notifies the customer for every order. You can also uncombine at any time before shipping.
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || ineligibleIssues.length > 0}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Combining Orders...</span>
                </>
              ) : (
                <>
                  <Merge className="w-3.5 h-3.5" />
                  <span>Confirm Combine ({sortedOrders.length} Orders)</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
