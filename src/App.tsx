import React, { useState, useEffect } from 'react';
import { ShippingOrder, PackageType, AppSetting, CarrierType } from './types';
import { Navbar } from './components/Navbar';
import { LoginModal } from './components/LoginModal';
import { Dashboard } from './components/Dashboard';
import { AddressFixModal } from './components/AddressFixModal';
import { CompareRatesModal } from './components/CompareRatesModal';
import { OrderDetailModal } from './components/OrderDetailModal';
import { WeightCorrectionModal } from './components/WeightCorrectionModal';
import { ManualOrderModal } from './components/ManualOrderModal';
import { BatchPrintModal } from './components/BatchPrintModal';
import { LabelPrintDialog } from './components/LabelPrintDialog';
import { SearchShipped } from './components/SearchShipped';
import { ReshipModal } from './components/ReshipModal';
import { RefundConfirmModal } from './components/RefundConfirmModal';
import { CombineOrdersModal } from './components/CombineOrdersModal';
import { ScanFormModal } from './components/ScanFormModal';
import { Reports } from './components/Reports';
import { SettingsPage } from './components/SettingsPage';
import { EasyPostErrorModal, EasyPostErrorInfo } from './components/EasyPostErrorModal';
import { EnvLoadingOverlay, EnvSwitchState } from './components/EnvLoadingOverlay';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return Boolean(localStorage.getItem('shipping_auth_token'));
  });
  const [currentUser, setCurrentUser] = useState<{ username: string; fullName?: string; role?: string } | null>(() => {
    try {
      const stored = localStorage.getItem('shipping_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState<'dashboard' | 'search' | 'reports' | 'settings'>('dashboard');

  useEffect(() => {
    const token = localStorage.getItem('shipping_auth_token');
    if (token) {
      fetch('/api/auth/session', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data && data.isAuthenticated) {
            setIsAuthenticated(true);
            if (data.user) {
              setCurrentUser(data.user);
              localStorage.setItem('shipping_user', JSON.stringify(data.user));
            }
          } else {
            localStorage.removeItem('shipping_auth_token');
            localStorage.removeItem('shipping_user');
            setIsAuthenticated(false);
            setCurrentUser(null);
          }
        })
        .catch(() => {
          // Keep authenticated if transient network error
        });
    }
  }, []);

  const handleLoginSuccess = (token?: string, user?: any) => {
    if (token) {
      localStorage.setItem('shipping_auth_token', token);
    }
    if (user) {
      localStorage.setItem('shipping_user', JSON.stringify(user));
      setCurrentUser(user);
    }
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    const token = localStorage.getItem('shipping_auth_token');
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    localStorage.removeItem('shipping_auth_token');
    localStorage.removeItem('shipping_user');
    setIsAuthenticated(false);
    setCurrentUser(null);
  };

  useEffect(() => {
    if (activeTab === 'settings' && currentUser?.role?.toLowerCase() !== 'admin') {
      setActiveTab('dashboard');
    }
  }, [activeTab, currentUser]);


  const [orders, setOrders] = useState<ShippingOrder[]>([]);
  const [totalShippedCount, setTotalShippedCount] = useState<number>(0);
  const [packages, setPackages] = useState<PackageType[]>([]);
  const [settings, setSettings] = useState<AppSetting | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [hasValidatedOnLoad, setHasValidatedOnLoad] = useState<boolean>(false);

  // EasyPost Wallet Balance state
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [walletLoading, setWalletLoading] = useState<boolean>(false);

  // EasyPost Error Modal state (modal does NOT auto-close)
  const [easyPostError, setEasyPostError] = useState<EasyPostErrorInfo | null>(null);

  // Dedicated Environment Switch Loading State
  const [envSwitchState, setEnvSwitchState] = useState<EnvSwitchState | null>(null);

  // Modals state
  const [addressFixOrder, setAddressFixOrder] = useState<ShippingOrder | null>(null);
  const [weightCorrectionOrder, setWeightCorrectionOrder] = useState<ShippingOrder | null>(null);
  const [compareRatesOrder, setCompareRatesOrder] = useState<ShippingOrder | null>(null);
  const [orderDetailOrder, setOrderDetailOrder] = useState<ShippingOrder | null>(null);
  const [showManualOrderModal, setShowManualOrderModal] = useState<boolean>(false);
  const [showScanFormModal, setShowScanFormModal] = useState<boolean>(false);
  const [printOrders, setPrintOrders] = useState<ShippingOrder[] | null>(null);
  const [purchasedLabelOrder, setPurchasedLabelOrder] = useState<ShippingOrder | null>(null);
  const [reshipTargetOrder, setReshipTargetOrder] = useState<ShippingOrder | null>(null);
  const [refundConfirmOrder, setRefundConfirmOrder] = useState<ShippingOrder | null>(null);
  const [combineOrdersSelection, setCombineOrdersSelection] = useState<ShippingOrder[] | null>(null);

  // Notification Toast stack (supports concurrent shipping + inventory deduction confirmations)
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; type: 'success' | 'error' | 'info' }>>([]);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 10000);
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  const showInventoryDeductionToast = (
    webhookResult?: {
      ok?: boolean;
      processed?: boolean;
      pvcMm?: number;
      washersDeducted?: number | Record<string, any>;
    } | null
  ) => {
    if (!webhookResult || webhookResult.ok !== true || webhookResult.processed !== true) return;
    const pvcMm = typeof webhookResult.pvcMm === 'number' && Number.isFinite(webhookResult.pvcMm)
      ? Math.round(webhookResult.pvcMm * 100) / 100
      : 0;
    let washersCount = 0;
    const rawWashers = webhookResult.washersDeducted;
    if (typeof rawWashers === 'number' && Number.isFinite(rawWashers)) {
      washersCount = rawWashers;
    } else if (rawWashers && typeof rawWashers === 'object') {
      if (typeof rawWashers.total === 'number' && Number.isFinite(rawWashers.total)) {
        washersCount = rawWashers.total;
      } else {
        washersCount = Object.values(rawWashers).reduce<number>((sum, v) => {
          const n = Number(v);
          return Number.isFinite(n) ? sum + n : sum;
        }, 0);
      }
    }
    const washerLabel = `${washersCount} Spinolution washer${washersCount === 1 ? '' : 's'}`;
    showToast(`Inventory updated: deducted ${pvcMm}mm PVC core & ${washerLabel}.`, 'info');
  };

  // Fetch live wallet balance from EasyPost
  const fetchWalletBalance = async () => {
    try {
      setWalletLoading(true);
      const res = await fetch('/api/easypost/wallet-balance');
      const data = await res.json();
      if (data.success && typeof data.balance === 'number') {
        setWalletBalance(data.balance);
      } else {
        setWalletBalance(0);
      }
    } catch (err) {
      console.warn('Could not fetch EasyPost wallet balance:', err);
    } finally {
      setWalletLoading(false);
    }
  };

  // Initial Data Fetch
  const refreshAllData = async () => {
    try {
      setLoading(true);
      const [ordersRes, pkgsRes, settingsRes] = await Promise.all([
        fetch('/api/orders'),
        fetch('/api/packages'),
        fetch('/api/settings'),
      ]);

      const ordersData = await ordersRes.json();
      const pkgsData = await pkgsRes.json();
      const settingsData = await settingsRes.json();

      const shippedCountHeader = ordersRes.headers.get('X-Total-Shipped-Count');
      if (shippedCountHeader) {
        setTotalShippedCount(parseInt(shippedCountHeader, 10));
      }

      setOrders(ordersData);
      setPackages(pkgsData);
      setSettings(settingsData);

      // Fetch EasyPost wallet balance
      fetchWalletBalance();

      // Requirement: Once the dashboard is loaded, it should validate addresses with EasyPost and report any issues
      if (!hasValidatedOnLoad && Array.isArray(ordersData)) {
        setHasValidatedOnLoad(true);
        const pendingCheckOrders = ordersData.filter((o) => o.status === 'pending_validation');
        if (pendingCheckOrders.length > 0) {
          fetch('/api/orders/validate-addresses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          })
            .then((r) => r.json())
            .then((valRes) => {
              if (valRes.orders) {
                setOrders(valRes.orders);
                showToast('EasyPost validated addresses on queue load.', 'info');
              }
            })
            .catch(() => {});
        }
      }

      // Requirement: Update live carrier rates from EasyPost when loading the page
      fetch('/api/orders/update-carrier-rates', { method: 'POST' })
        .then((r) => r.json())
        .then((ratesRes) => {
          if (ratesRes.orders && Array.isArray(ratesRes.orders)) {
            setOrders(ratesRes.orders);
          }
        })
        .catch((err) => console.warn('Could not auto-update carrier rates on page load:', err));
    } catch (err) {
      console.error('Data load error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRerunPackagingRules = async () => {
    try {
      const res = await fetch('/api/orders/reapply-packaging-rules', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to rerun packaging rules.');
      if (data.orders) setOrders(data.orders);
      showToast(
        `Packaging rules evaluated across all open orders: updated ${data.updatedCount || 0} order(s) and synced boxes & live carrier rates to SQL database.`,
        'success'
      );
    } catch (err: any) {
      showToast(err.message || 'Error rerunning packaging rules.', 'error');
    }
  };

  const handleUpdateCarrierRates = async () => {
    try {
      const res = await fetch('/api/orders/update-carrier-rates', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update carrier rates.');
      if (data.orders) setOrders(data.orders);
      showToast(`Updated live carrier rates for ${data.updatedCount || 0} open order(s).`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Error updating carrier rates.', 'error');
    }
  };

  useEffect(() => {
    refreshAllData();
  }, []);

  // Update Box Selection for an Order (Writes back to DB)
  const handleUpdateOrderBox = async (orderId: string, boxId: string) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ boxId }),
      });
      const updatedOrder = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
      showToast(`Updated box selection for ${updatedOrder.orderNumber} in DB.`, 'success');
    } catch (err) {
      showToast('Failed to update box selection in database.', 'error');
    }
  };

  // Address Validation Request
  const handleValidateAddresses = async (orderIds?: string[]) => {
    try {
      const res = await fetch('/api/orders/validate-addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEasyPostError({
          title: 'EasyPost Address Validation Error',
          message: data.error || 'Failed to validate addresses with EasyPost.',
          problemOrders: data.problemOrders,
          statusCode: res.status,
        });
        return;
      }
      if (data.orders) {
        setOrders(data.orders);
        showToast(data.message, 'success');
      }
    } catch (err: any) {
      setEasyPostError({
        title: 'EasyPost Connection Error',
        message: err?.message || 'Failed to connect to EasyPost Address Validation service.',
      });
    }
  };

  // Save Fixed Address
  const handleSaveFixedAddress = async (orderId: string, updatedFields: Partial<ShippingOrder>) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedFields),
      });
      const updated = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      showToast(`Address for ${updated.orderNumber} updated & re-validated!`, 'success');
    } catch (err) {
      showToast('Error updating address in database.', 'error');
    }
  };

  // Save Order Details (Address, Box, Weight, Carrier, etc.)
  const handleSaveOrderDetails = async (orderId: string, updates: Partial<ShippingOrder>) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const updated = await res.json();
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === orderId || o.orderNumber === orderId);
        if (exists) {
          return prev.map((o) => (o.id === orderId || o.orderNumber === orderId ? updated : o));
        }
        return [updated, ...prev];
      });
      if (printOrders) {
        setPrintOrders((prev) =>
          prev ? prev.map((o) => (o.id === orderId || o.orderNumber === orderId ? updated : o)) : prev
        );
      }
      showToast(`Order #${updated.orderNumber} updated & saved to database!`, 'success');
      showInventoryDeductionToast(updated.inventoryWebhook);
    } catch (err) {
      showToast('Error saving order updates to database.', 'error');
    }
  };

  // Dedicated Save Order Weight Handler
  const handleSaveOrderWeight = async (orderId: string, weightOz: number) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weightOz }),
      });
      const updated = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      if (orderDetailOrder?.id === orderId) {
        setOrderDetailOrder(updated);
      }
      showToast(`Updated weight for Order #${updated.orderNumber} to ${weightOz} oz!`, 'success');
    } catch (err) {
      showToast('Error saving order weight to database.', 'error');
    }
  };

  // Rate Selection Handler
  const handleSelectRate = async (
    orderId: string,
    carrier: 'USPS' | 'UPS',
    serviceLevel: string,
    rate: number
  ) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          carrier,
          serviceLevel,
          shippingCost: rate,
        }),
      });
      const updated = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      showToast(
        `Selected ${carrier} ${serviceLevel} ($${rate.toFixed(2)}) for #${updated.orderNumber}`,
        'success'
      );
    } catch (err) {
      showToast('Failed to save selected carrier rate.', 'error');
    }
  };

  // Create Manual Order
  const handleCreateManualOrder = async (orderData: any) => {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create manual order');
    }
    const newOrder = await res.json();
    setOrders((prev) => [newOrder, ...prev]);
    showToast(`Created manual order ${newOrder.orderNumber}!`, 'success');
  };

  // Batch Label Generation
  const handleGenerateBatchLabels = async (selectedIds: string[]) => {
    try {
      const res = await fetch('/api/orders/create-labels-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds: selectedIds }),
      });
      const data = await res.json();

      if (!res.ok) {
        setEasyPostError({
          title: 'EasyPost Batch Label Purchase Failed',
          message: data.error || 'Failed to generate labels via EasyPost API.',
          problemOrders: data.problemOrders,
          statusCode: res.status,
        });
        return;
      }

      const updated = data.processedOrders || data.orders;
      if (data.success && updated && updated.length > 0) {
        // Update local orders state
        setOrders((prev) =>
          prev.map((o) => {
            const match = updated.find((p: ShippingOrder) => p.id === o.id || p.orderNumber === o.orderNumber);
            return match || o;
          })
        );

        fetchWalletBalance();

        // Open PDF batch printer modal
        setPrintOrders(updated);
        showToast(`Purchased ${updated.length} EasyPost label(s) & packing slip(s) ($${data.totalCost || 0} written to DB)!`, 'success');
        showInventoryDeductionToast(data.inventoryWebhookSummary);
      }
    } catch (err: any) {
      setEasyPostError({
        title: 'EasyPost Connection Error',
        message: err?.message || 'Failed to connect to EasyPost label creation service.',
      });
    }
  };

  // Single EasyPost Label Purchase Handler
  const handlePurchaseSingleLabel = async (
    orderId: string,
    carrier?: CarrierType,
    serviceLevel?: string,
    rateCost?: number
  ) => {
    try {
      const res = await fetch(`/api/orders/${orderId}/purchase-label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ carrier, serviceLevel, rateCost }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEasyPostError({
          title: 'EasyPost Label Purchase Error',
          message: data.error || 'Failed to purchase EasyPost label for this order.',
          statusCode: res.status,
        });
        return;
      }
      if (data.order) {
        setOrders((prev) => prev.map((o) => (o.id === orderId || o.orderNumber === orderId ? data.order : o)));
        if (orderDetailOrder?.id === orderId) {
          setOrderDetailOrder(data.order);
        }
        setPurchasedLabelOrder(data.order);
        fetchWalletBalance();
        showToast(data.message || `Purchased EasyPost label for Order #${data.order.orderNumber}!`, 'success');
        showInventoryDeductionToast(data.inventoryWebhook);
      }
    } catch (err: any) {
      setEasyPostError({
        title: 'EasyPost API Error',
        message: err?.message || 'Failed to purchase label from EasyPost.',
      });
    }
  };

  // Batch EasyPost Label Purchase Handler
  const handlePurchaseBatchLabels = async (orderIds: string[]) => {
    try {
      const res = await fetch('/api/orders/batch-purchase-labels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEasyPostError({
          title: 'EasyPost Batch Purchase Error',
          message: data.error || 'Failed to purchase batch labels.',
          statusCode: res.status,
        });
        return;
      }
      const updated = data.processedOrders || data.orders;
      if (updated && updated.length > 0) {
        setOrders((prev) =>
          prev.map((o) => {
            const match = updated.find((p: ShippingOrder) => p.id === o.id || p.orderNumber === o.orderNumber);
            return match || o;
          })
        );
        fetchWalletBalance();
        setPrintOrders(updated);
        showToast(data.message || `Purchased EasyPost labels for ${updated.length} order(s)!`, 'success');
        showInventoryDeductionToast(data.inventoryWebhookSummary);
      }
    } catch (err: any) {
      setEasyPostError({
        title: 'EasyPost Batch Error',
        message: err?.message || 'Failed to purchase batch labels from EasyPost.',
      });
    }
  };

  // Re-Ship Request
  const handleConfirmReship = async (orderId: string, reason: string) => {
    try {
      const res = await fetch(`/api/orders/${orderId}/reship`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setEasyPostError({
          title: 'EasyPost Re-Shipment Error',
          message: data.error || 'Failed to create re-shipment order.',
          statusCode: res.status,
        });
        return;
      }
      if (data.order) {
        setOrders((prev) => [data.order, ...prev]);
        setActiveTab('dashboard');
        showToast(data.message, 'success');
      }
    } catch (err: any) {
      setEasyPostError({
        title: 'Re-Shipment Error',
        message: err?.message || 'Failed to create re-shipment order.',
      });
    }
  };

  // Request Postage Label Refund & Return Order to Completed Status
  const handleConfirmRefund = async (order: ShippingOrder) => {
    try {
      const res = await fetch(`/api/orders/${order.id}/refund-label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit refund request to EasyPost.');
      }

      const updatedOrder: ShippingOrder = data.order || {
        ...order,
        status: 'ready_to_ship',
        dbStatus: 'Complete',
        shippingStatus: 'Complete',
        trackingNumber: undefined,
        shippingCost: 0,
        shippingDate: undefined,
        easypostShipmentId: undefined,
        hasLabelData: false,
        LabelData: null,
        labelBinary: undefined,
        marketplacenotified: 'No',
      };

      setOrders((prev) =>
        prev.map((o) => (o.id === order.id || o.orderNumber === order.orderNumber ? updatedOrder : o))
      );

      if (orderDetailOrder?.id === order.id || orderDetailOrder?.orderNumber === order.orderNumber) {
        setOrderDetailOrder(updatedOrder);
      }

      setRefundConfirmOrder(null);
      fetchWalletBalance();
      refreshAllData();
      showToast(
        data.message || `Postage refund requested for Order #${order.orderNumber}! Shipping info cleared.`,
        'success'
      );
    } catch (err: any) {
      throw err;
    }
  };

  const fetchJsonWithRetry = async (url: string, options: RequestInit, retries = 1): Promise<{ res: Response; data: any }> => {
    const mergedOptions: RequestInit = {
      credentials: 'same-origin',
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    };
    for (let attempt = 0; attempt <= retries; attempt++) {
      const res = await fetch(url, mergedOptions);
      const rawText = await res.text();
      const trimmed = rawText.trim();
      const looksHtml = trimmed.startsWith('<');

      if (looksHtml && (res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }

      if (looksHtml || trimmed.length === 0) {
        if (res.status === 404) {
          throw new Error(
            'The server did not recognize this endpoint (HTTP 404). Please refresh the page (or republish if using a shared link) and try again.'
          );
        }
        throw new Error(
          `Server returned an unexpected HTML response (HTTP ${res.status}). Please refresh the page and try again.`
        );
      }

      try {
        const data = JSON.parse(rawText);
        return { res, data };
      } catch {
        throw new Error(`Invalid server response (HTTP ${res.status}). Please refresh the page and try again.`);
      }
    }
    throw new Error('Request failed after retry. Please refresh the page and try again.');
  };

  // Combine Multiple Complete / Ready-to-Ship Orders into One Shipment
  const handleConfirmCombine = async (payload: {
    orderIds: string[];
    primaryOrderId: string;
    addressSourceOrderId: string;
    boxId: string;
    weightOz: number;
  }) => {
    const { res, data } = await fetchJsonWithRetry('/api/orders/combine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to combine selected orders.');
    }
    if (Array.isArray(data.orders)) {
      setOrders(data.orders);
    } else {
      await refreshAllData();
    }
    setCombineOrdersSelection(null);
    showToast(data.message || 'Orders combined into one shipment!', 'success');
  };

  // Uncombine / Split a Combined Shipment back into Separate Ready-to-Ship Orders
  const handleUncombineOrder = async (order: ShippingOrder) => {
    try {
      const { res, data } = await fetchJsonWithRetry(`/api/orders/${order.id}/uncombine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to uncombine order.', 'error');
        return;
      }
      if (Array.isArray(data.orders)) {
        setOrders(data.orders);
      } else {
        await refreshAllData();
      }
      showToast(data.message || `Order #${order.orderNumber} uncombined.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to uncombine order.', 'error');
    }
  };

  // Environment Switch Handler with dedicated loading screen
  const handleToggleAppEnv = async (targetEnv: 'dev' | 'prod') => {
    if (envSwitchState?.isSwitching) return;

    const currentEnv = settings?.appEnv || (settings?.easyPostMode === 'test' ? 'dev' : 'prod');
    const startTime = Date.now();

    setEnvSwitchState({
      isSwitching: true,
      targetEnv,
      fromEnv: currentEnv,
      status: 'switching',
    });

    try {
      setLoading(true);
      const res = await fetch('/api/settings/environment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env: targetEnv }),
      });
      const data = await res.json();
      if (data.settings) {
        setSettings(data.settings);
      }
      if (data.orders) {
        setOrders(data.orders);
      }
      fetchWalletBalance();

      // Ensure minimum display time of 850ms so the user sees the progress steps smoothly
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 850 - elapsed);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }

      const activeTableName = data.activeTable || (targetEnv === 'prod' ? '[dbo].[Shipping]' : '[dbo].[shippingdev]');
      const orderCount = Array.isArray(data.orders) ? data.orders.length : 0;
      const successMsg = `Switched to ${targetEnv.toUpperCase()} mode (Table: ${activeTableName}, ${orderCount} records loaded)`;

      setEnvSwitchState({
        isSwitching: true,
        targetEnv,
        fromEnv: currentEnv,
        status: 'success',
        message: successMsg,
        orderCount,
        tableName: activeTableName,
      });

      showToast(successMsg, 'info');

      // Keep success message visible briefly for 650ms, then smoothly dismiss
      setTimeout(() => {
        setEnvSwitchState(null);
      }, 650);
    } catch (err: any) {
      setEnvSwitchState({
        isSwitching: true,
        targetEnv,
        fromEnv: currentEnv,
        status: 'error',
        message: err?.message || 'Failed to switch database / EasyPost environment.',
      });
      showToast('Failed to switch database / EasyPost environment.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Settings & Package Handlers
  const handleUpdateSettings = async (updated: Partial<AppSetting>) => {
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to save settings to database.', 'error');
        return;
      }
      if (data.settings) {
        setSettings(data.settings);
        showToast('Settings saved to database!', 'success');
      }
    } catch (err) {
      showToast('Failed to save settings to database.', 'error');
    }
  };

  const handleCreatePackage = async (pkgData: Partial<PackageType>) => {
    try {
      const res = await fetch('/api/packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pkgData),
      });
      const newPkg = await res.json();
      setPackages((prev) => [...prev, newPkg]);
      showToast(`Added box ${newPkg.name} to packages DB table!`, 'success');
    } catch (err) {
      showToast('Failed to add package box to database.', 'error');
    }
  };

  const handleDeletePackage = async (id: string) => {
    try {
      await fetch(`/api/packages/${id}`, { method: 'DELETE' });
      setPackages((prev) => prev.filter((p) => p.id !== id));
      showToast('Package box deleted from DB table.', 'info');
    } catch (err) {
      showToast('Failed to delete package.', 'error');
    }
  };

  // MS SQL Sync Handler
  const handleSyncMssql = async (action: 'pull' | 'push' = 'pull') => {
    try {
      const res = await fetch('/api/mssql/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.orders) {
          setOrders(data.orders);
        }
        showToast(data.message, 'success');
      } else {
        showToast(data.message || 'Sync with MS SQL failed', 'error');
      }
    } catch (err) {
      showToast('Error syncing with MS SQL database.', 'error');
    }
  };

  if (!isAuthenticated) {
    return (
      <LoginModal
        initialMssqlConnected={settings?.mssqlConnected}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const isCancelledOrder = (o: ShippingOrder) => {
    const s = (o.dbStatus || o.shippingStatus || o.status || '').toString().trim().toLowerCase();
    return o.status === 'cancelled' || s === 'cancelled' || s === 'canceled';
  };
  const pendingCount = orders.filter((o) => o.status === 'pending_validation' && !isCancelledOrder(o)).length;
  const errorCount = orders.filter((o) => o.status === 'address_error' && !isCancelledOrder(o)).length;
  const readyCount = orders.filter((o) => {
    if (o.status === 'shipped' || isCancelledOrder(o)) return false;
    const orderStatus = (o.dbStatus || o.shippingStatus || o.status || '').toString().trim().toLowerCase();
    return orderStatus === 'complete' || orderStatus === 'completed' || orderStatus === 'assembly';
  }).length;
  const shippedOrders = orders.filter((o) => o.status === 'shipped' || isCancelledOrder(o));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-indigo-600 selection:text-white">
      {/* Toast Notification Banners */}
      {toasts.length > 0 && (
        <div className="fixed top-20 right-6 z-50 flex flex-col items-end space-y-2 max-w-md">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-3 rounded-xl shadow-xl text-xs font-semibold flex items-center space-x-2 border backdrop-blur-md ${
                t.type === 'success'
                  ? 'bg-emerald-900/90 text-emerald-100 border-emerald-500/40'
                  : t.type === 'error'
                  ? 'bg-rose-900/90 text-rose-100 border-rose-500/40'
                  : 'bg-indigo-900/90 text-indigo-100 border-indigo-500/40'
              }`}
            >
              {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />}
              {t.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />}
              {t.type === 'info' && <Info className="w-4 h-4 text-indigo-300 shrink-0" />}
              <span>{t.message}</span>
              <button
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="ml-2 hover:opacity-80 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Top Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        openManualOrderModal={() => setShowManualOrderModal(true)}
        openScanFormModal={() => setShowScanFormModal(true)}
        pendingValidationCount={pendingCount}
        addressErrorCount={errorCount}
        readyToShipCount={readyCount}
        mssqlConnected={settings?.mssqlConnected ?? true}
        easyPostMode={settings?.easyPostMode ?? 'production'}
        appEnv={settings?.appEnv || (settings?.easyPostMode === 'test' ? 'dev' : 'prod')}
        onToggleAppEnv={handleToggleAppEnv}
        onLogout={handleLogout}
        onSyncMssql={handleSyncMssql}
        currentUser={currentUser}
        walletBalance={walletBalance}
        walletLoading={walletLoading}
        onRefreshWallet={fetchWalletBalance}
        shippedHistoryCount={totalShippedCount}
      />


      {/* Primary Workspace View Switcher */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-2 sm:px-4 py-4">
        {activeTab === 'dashboard' && (
          <Dashboard
            orders={orders}
            packages={packages}
            settings={settings || ({} as AppSetting)}
            onUpdateOrderBox={handleUpdateOrderBox}
            onValidateAddresses={handleValidateAddresses}
            onOpenAddressFixModal={(order) => setAddressFixOrder(order)}
            onOpenWeightCorrectionModal={(order) => setWeightCorrectionOrder(order)}
            onOpenCompareRatesModal={(order) => setCompareRatesOrder(order)}
            onOpenOrderDetailModal={(order) => setOrderDetailOrder(order)}
            onGenerateBatchLabels={handleGenerateBatchLabels}
            onPurchaseLabel={handlePurchaseSingleLabel}
            onRefreshData={refreshAllData}
            onSyncMssql={handleSyncMssql}
            onOpenScanFormModal={() => setShowScanFormModal(true)}
            onToggleAppEnv={handleToggleAppEnv}
            onRerunPackagingRules={handleRerunPackagingRules}
            onRefreshRates={handleUpdateCarrierRates}
            onOpenCombineModal={(selected) => setCombineOrdersSelection(selected)}
            onUncombineOrder={handleUncombineOrder}
            loading={loading}
          />
        )}

        {activeTab === 'search' && (
          <SearchShipped
            shippedOrders={shippedOrders}
            settings={settings || ({} as AppSetting)}
            onReshipOrder={(order) => setReshipTargetOrder(order)}
            onOpenPrintModal={(ordersToPrint) => setPrintOrders(ordersToPrint)}
            onOpenScanFormModal={() => setShowScanFormModal(true)}
            onOpenOrderDetailModal={(order) => setOrderDetailOrder(order)}
            onRefundLabel={(order) => setRefundConfirmOrder(order)}
            totalShippedCount={totalShippedCount}
          />
        )}

        {activeTab === 'reports' && <Reports />}

        {activeTab === 'settings' && settings && (
          <SettingsPage
            settings={settings}
            packages={packages}
            onUpdateSettings={handleUpdateSettings}
            onCreatePackage={handleCreatePackage}
            onDeletePackage={handleDeletePackage}
            onToggleAppEnv={handleToggleAppEnv}
            showToast={showToast}
            onRefreshOrders={refreshAllData}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs font-medium text-slate-500">
        ShipStation Management Portal &bull; EasyPost API &amp; MSSQL Integration &bull; {new Date().getFullYear()}
      </footer>

      {/* MODALS */}
      {addressFixOrder && (
        <AddressFixModal
          order={addressFixOrder}
          onClose={() => setAddressFixOrder(null)}
          onSaveAddress={handleSaveFixedAddress}
        />
      )}

      {weightCorrectionOrder && (
        <WeightCorrectionModal
          order={weightCorrectionOrder}
          onClose={() => setWeightCorrectionOrder(null)}
          onSaveWeight={handleSaveOrderWeight}
        />
      )}

      {compareRatesOrder && (
        <CompareRatesModal
          order={compareRatesOrder}
          packages={packages}
          settings={settings || ({} as AppSetting)}
          onClose={() => setCompareRatesOrder(null)}
          onSelectRate={handleSelectRate}
          onPurchaseLabel={handlePurchaseSingleLabel}
        />
      )}

      {orderDetailOrder && (
        <OrderDetailModal
          order={orderDetailOrder}
          packages={packages}
          settings={settings || ({} as AppSetting)}
          onClose={() => setOrderDetailOrder(null)}
          onSaveOrder={handleSaveOrderDetails}
          onPurchaseLabel={handlePurchaseSingleLabel}
          onRefundLabel={async (order) => {
            setOrderDetailOrder(null);
            setRefundConfirmOrder(order);
          }}
          onUncombineOrder={handleUncombineOrder}
          onOpenCompareRatesModal={(order) => {
            setOrderDetailOrder(null);
            setCompareRatesOrder(order);
          }}
        />
      )}

      {combineOrdersSelection && combineOrdersSelection.length >= 2 && (
        <CombineOrdersModal
          orders={combineOrdersSelection}
          packages={packages}
          onClose={() => setCombineOrdersSelection(null)}
          onConfirmCombine={handleConfirmCombine}
        />
      )}

      {refundConfirmOrder && (
        <RefundConfirmModal
          order={refundConfirmOrder}
          onClose={() => setRefundConfirmOrder(null)}
          onConfirmRefund={handleConfirmRefund}
        />
      )}

      {showManualOrderModal && (
        <ManualOrderModal
          packages={packages}
          onClose={() => setShowManualOrderModal(false)}
          onCreateOrder={handleCreateManualOrder}
        />
      )}

      {showScanFormModal && settings && (
        <ScanFormModal
          shippedOrders={shippedOrders}
          settings={settings}
          onClose={() => setShowScanFormModal(false)}
          onScanFormCreated={(sf) => showToast(`USPS SCAN Form (${sf.id}) generated successfully!`, 'success')}
        />
      )}

      {printOrders && settings && (
        <BatchPrintModal
          orders={printOrders}
          settings={settings}
          onClose={() => setPrintOrders(null)}
          onPurchaseBatchLabels={handlePurchaseBatchLabels}
          onOrdersRecreated={(updatedOrders, updatedSettings) => {
            setPrintOrders(updatedOrders);
            if (updatedSettings) {
              setSettings((prev) => (prev ? { ...prev, ...updatedSettings } : updatedSettings));
            }
            setOrders((prev) => {
              const next = [...prev];
              for (const uo of updatedOrders) {
                const idx = next.findIndex((x) => x.id === uo.id || x.orderNumber === uo.orderNumber);
                if (idx >= 0) {
                  next[idx] = uo;
                } else {
                  next.push(uo);
                }
              }
              return next;
            });
          }}
        />
      )}

      {purchasedLabelOrder && (
        <LabelPrintDialog
          order={purchasedLabelOrder}
          settings={settings}
          onClose={() => setPurchasedLabelOrder(null)}
        />
      )}

      {reshipTargetOrder && (
        <ReshipModal
          order={reshipTargetOrder}
          onClose={() => setReshipTargetOrder(null)}
          onConfirmReship={handleConfirmReship}
        />
      )}

      {/* EasyPost Error Modal Window (Never auto-closes) */}
      {easyPostError && (
        <EasyPostErrorModal
          error={easyPostError}
          onClose={() => setEasyPostError(null)}
        />
      )}

      {/* Dedicated Environment Switch Loading Overlay */}
      <EnvLoadingOverlay
        state={envSwitchState}
        onDismiss={() => setEnvSwitchState(null)}
      />

      {!isAuthenticated && (
        <LoginModal
          onLoginSuccess={handleLoginSuccess}
        />
      )}
    </div>
  );
}

