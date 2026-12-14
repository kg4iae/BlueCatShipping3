import React, { useState } from 'react';
import { ShippingOrder, AppSetting, formatOrderId, formatCombinedOrderNumbers, HomeEvent } from '../types';
import { jsPDF } from 'jspdf';
import { Printer, Download, X, FileText, PackageCheck, Sparkles, Tag, ExternalLink, RefreshCw, Zap, CheckCircle2, AlertCircle, Calendar, Loader2 } from 'lucide-react';
import { printPdfToQZ, getDefaultQZPrinter } from '../lib/qzTray';
import { downloadOrOpenPdf } from '../lib/pdfDownloader';

function getActiveHomeEvents(settings?: AppSetting): HomeEvent[] {
  const raw = settings?.homeEventsList;
  if (!raw) return [];
  let list: any[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch (e) {
      list = [];
    }
  }
  return list.filter((e) => e && e.isActive !== false && (e.name || e.locationAndDate));
}

interface BatchPrintModalProps {
  orders: ShippingOrder[];
  settings: AppSetting;
  onClose: () => void;
  onPurchaseBatchLabels?: (orderIds: string[]) => Promise<void>;
  onOrdersRecreated?: (updatedOrders: ShippingOrder[], updatedSettings: AppSetting) => void;
}

export const BatchPrintModal: React.FC<BatchPrintModalProps> = ({
  orders: initialOrders,
  settings: initialSettings,
  onClose,
  onPurchaseBatchLabels,
  onOrdersRecreated,
}) => {
  const [orders, setOrders] = useState<ShippingOrder[]>(initialOrders);
  const [settings, setSettings] = useState<AppSetting>(initialSettings);
  const [viewMode, setViewMode] = useState<'both' | 'labels' | 'slips'>('both');
  const [isExporting, setIsExporting] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRecreatingSlips, setIsRecreatingSlips] = useState(false);
  const [recreatedTimestamp, setRecreatedTimestamp] = useState<number | null>(null);
  const [qzPrinting, setQzPrinting] = useState(false);
  const [qzStatus, setQzStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState<'labels' | 'slips' | 'both' | null>(null);

  React.useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  React.useEffect(() => {
    setSettings(initialSettings);
  }, [initialSettings]);

  const activeHomeEvents = getActiveHomeEvents(settings);

  const orderIdsStr = orders.map((o) => o.id).join(',');
  const packingSlipQueryUrl = `/api/orders/batch-packing-slips.pdf?orderIds=${orderIdsStr}${
    recreatedTimestamp ? `&recreate=true&t=${recreatedTimestamp}` : ''
  }`;

  const handleRecreatePackingSlips = async () => {
    setIsRecreatingSlips(true);
    setQzStatus(null);
    try {
      const res = await fetch('/api/orders/recreate-packing-slips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderIds: orders.map((o) => o.id) }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to re-create packing slips.');
      }
      const freshOrders: ShippingOrder[] = Array.isArray(data.orders) && data.orders.length > 0 ? data.orders : orders;
      const freshSettings: AppSetting = data.settings ? { ...settings, ...data.settings } : settings;
      setOrders(freshOrders);
      setSettings(freshSettings);
      setRecreatedTimestamp(Date.now());
      if (onOrdersRecreated) {
        onOrdersRecreated(freshOrders, freshSettings);
      }
      setQzStatus({
        type: 'success',
        msg:
          data.message ||
          `Re-created ${freshOrders.length} packing slip(s) with latest Packing Slip Content, Return Address, and Recipient Addresses!`,
      });
    } catch (err: any) {
      setQzStatus({
        type: 'error',
        msg: `Failed to re-create packing slips: ${err?.message || err}`,
      });
    } finally {
      setIsRecreatingSlips(false);
    }
  };

  const handleDirectQZPrintLabels = async () => {
    setQzPrinting(true);
    setQzStatus(null);
    try {
      const printer = settings.qzPrinterLabel || (await getDefaultQZPrinter()) || '';
      if (!printer) {
        setQzStatus({
          type: 'error',
          msg: 'No printer specified. Please configure your 4x6 Thermal Printer in Settings > QZ Tray Hardware Printing.',
        });
        return;
      }

      // Fetch combined batch PDF labels binary
      const pdfRes = await fetch(`/api/orders/batch-labels.pdf?orderIds=${orderIdsStr}`);
      if (!pdfRes.ok) {
        throw new Error(`Failed to generate batch PDF labels: HTTP ${pdfRes.status}`);
      }
      const buffer = await pdfRes.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Pdf = window.btoa(binary);

      const res = await printPdfToQZ(printer, base64Pdf, { scaleContent: true, rasterize: true });
      if (res.success) {
        setQzStatus({
          type: 'success',
          msg: `Successfully sent ${orders.length} label(s) directly to printer "${printer}" via QZ Tray!`,
        });
      } else {
        setQzStatus({
          type: 'error',
          msg: res.message,
        });
      }
    } catch (err: any) {
      setQzStatus({
        type: 'error',
        msg: err?.message || 'Failed to direct print via QZ Tray.',
      });
    } finally {
      setQzPrinting(false);
    }
  };

  const handleDirectQZPrintSlips = async () => {
    setQzPrinting(true);
    setQzStatus(null);
    try {
      const printer = settings.qzPrinterPackingSlip || (await getDefaultQZPrinter()) || '';
      if (!printer) {
        setQzStatus({
          type: 'error',
          msg: 'No packing slip printer specified. Please configure your Document Printer in Settings > QZ Tray Hardware Printing.',
        });
        return;
      }

      // Fetch combined batch PDF packing slips binary
      const pdfRes = await fetch(packingSlipQueryUrl);
      if (!pdfRes.ok) {
        throw new Error(`Failed to generate batch PDF packing slips: HTTP ${pdfRes.status}`);
      }
      const buffer = await pdfRes.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Pdf = window.btoa(binary);

      const res = await printPdfToQZ(printer, base64Pdf, { scaleContent: true, rasterize: false });
      if (res.success) {
        setQzStatus({
          type: 'success',
          msg: `Successfully sent ${orders.length} packing slip(s) directly to printer "${printer}" via QZ Tray!`,
        });
      } else {
        setQzStatus({
          type: 'error',
          msg: res.message,
        });
      }
    } catch (err: any) {
      setQzStatus({
        type: 'error',
        msg: err?.message || 'Failed to direct print packing slips via QZ Tray.',
      });
    } finally {
      setQzPrinting(false);
    }
  };

  const handleDirectQZPrintBoth = async () => {
    setQzPrinting(true);
    setQzStatus(null);
    try {
      const labelPrinter = settings.qzPrinterLabel || (await getDefaultQZPrinter()) || '';
      const slipPrinter = settings.qzPrinterPackingSlip || labelPrinter;

      if (!labelPrinter && !slipPrinter) {
        setQzStatus({
          type: 'error',
          msg: 'No printers specified. Please configure your printers in Settings > QZ Tray Hardware Printing.',
        });
        return;
      }

      const [labelRes, slipRes] = await Promise.all([
        fetch(`/api/orders/batch-labels.pdf?orderIds=${orderIdsStr}`),
        fetch(packingSlipQueryUrl),
      ]);

      if (!labelRes.ok || !slipRes.ok) {
        throw new Error('Failed to generate batch PDF documents.');
      }

      const [labelBuf, slipBuf] = await Promise.all([labelRes.arrayBuffer(), slipRes.arrayBuffer()]);

      let labelBin = '';
      const labelBytes = new Uint8Array(labelBuf);
      for (let i = 0; i < labelBytes.byteLength; i++) {
        labelBin += String.fromCharCode(labelBytes[i]);
      }

      let slipBin = '';
      const slipBytes = new Uint8Array(slipBuf);
      for (let i = 0; i < slipBytes.byteLength; i++) {
        slipBin += String.fromCharCode(slipBytes[i]);
      }

      const resLabel = await printPdfToQZ(labelPrinter, window.btoa(labelBin), { scaleContent: true, rasterize: true });
      const resSlip = await printPdfToQZ(slipPrinter, window.btoa(slipBin), { scaleContent: true, rasterize: false });

      if (resLabel.success && resSlip.success) {
        setQzStatus({
          type: 'success',
          msg: `Successfully sent ${orders.length} label(s) (to "${labelPrinter}") and ${orders.length} packing slip(s) (to "${slipPrinter}") via QZ Tray!`,
        });
      } else {
        setQzStatus({
          type: 'error',
          msg: `Label: ${resLabel.message} | Slip: ${resSlip.message}`,
        });
      }
    } catch (err: any) {
      setQzStatus({
        type: 'error',
        msg: err?.message || 'Failed to direct print labels and packing slips via QZ Tray.',
      });
    } finally {
      setQzPrinting(false);
    }
  };

  const handlePurchaseBatch = async () => {
    if (onPurchaseBatchLabels) {
      setIsPurchasing(true);
      await onPurchaseBatchLabels(orders.map((o) => o.id));
      setIsPurchasing(false);
    } else {
      try {
        setIsPurchasing(true);
        const res = await fetch('/api/orders/batch-purchase-labels', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderIds: orders.map((o) => o.id) }),
        });
        if (res.ok) {
          window.location.reload();
        }
      } catch (e) {
        console.error('Batch purchase error:', e);
      } finally {
        setIsPurchasing(false);
      }
    }
  };

  const handlePrintServerLabels = async () => {
    setDownloadingPdf('labels');
    setQzStatus(null);
    try {
      const filename = `Batch_Labels_${orders.length}_Orders_${new Date().toISOString().slice(0, 10)}.pdf`;
      await downloadOrOpenPdf(
        `/api/orders/batch-labels.pdf?orderIds=${orderIdsStr}`,
        filename,
        { mode: 'download' }
      );
      setQzStatus({
        type: 'success',
        msg: `PDF Labels downloaded successfully to your computer (${orders.length} order${orders.length === 1 ? '' : 's'}).`,
      });
    } catch (err: any) {
      console.error('PDF Labels generation failed:', err);
      setQzStatus({
        type: 'error',
        msg: `Failed to download PDF Labels: ${err?.message || err}`,
      });
    } finally {
      setDownloadingPdf(null);
    }
  };

  const handlePrintServerPackingSlips = async () => {
    setDownloadingPdf('slips');
    setQzStatus(null);
    try {
      const filename = `Batch_Packing_Slips_${orders.length}_Orders_${new Date().toISOString().slice(0, 10)}.pdf`;
      await downloadOrOpenPdf(
        packingSlipQueryUrl,
        filename,
        { mode: 'download' }
      );
      setQzStatus({
        type: 'success',
        msg: `PDF Packing Slips downloaded successfully to your computer (${orders.length} order${orders.length === 1 ? '' : 's'}).`,
      });
    } catch (err: any) {
      console.error('PDF Packing Slips generation failed:', err);
      setQzStatus({
        type: 'error',
        msg: `Failed to download PDF Packing Slips: ${err?.message || err}`,
      });
    } finally {
      setDownloadingPdf(null);
    }
  };

  const handlePrintBothServer = async () => {
    setDownloadingPdf('both');
    setQzStatus(null);
    try {
      await downloadOrOpenPdf(
        `/api/orders/batch-labels.pdf?orderIds=${orderIdsStr}`,
        `Batch_Labels_${orders.length}_Orders_${new Date().toISOString().slice(0, 10)}.pdf`,
        { mode: 'download' }
      );
      await downloadOrOpenPdf(
        packingSlipQueryUrl,
        `Batch_Packing_Slips_${orders.length}_Orders_${new Date().toISOString().slice(0, 10)}.pdf`,
        { mode: 'download' }
      );
      setQzStatus({
        type: 'success',
        msg: `Both PDF Labels and Packing Slips downloaded successfully to your computer!`,
      });
    } catch (err: any) {
      console.error('Print Both failed:', err);
      setQzStatus({
        type: 'error',
        msg: `Failed generating batch PDFs: ${err?.message || err}`,
      });
    } finally {
      setDownloadingPdf(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportLabelsOnlyPDF = () => {
    setIsExporting(true);
    try {
      const doc = new jsPDF({
        unit: 'in',
        format: [4, 6],
        orientation: 'portrait',
      });

      const retAddr = typeof settings?.returnAddress === 'string'
        ? JSON.parse(settings.returnAddress)
        : (settings?.returnAddress || {});
      const returnAddress = {
        name: retAddr.name || settings?.companyName || 'BlueCat Shipping Dept',
        company: retAddr.company || settings?.companyName || 'BlueCat Bobbins Shipping',
        street1: retAddr.street1 || '100 Bobbin Way',
        street2: retAddr.street2 || '',
        city: retAddr.city || 'Chicago',
        state: retAddr.state || 'IL',
        zip: retAddr.zip || '60601',
        country: retAddr.country || 'US',
      };

      orders.forEach((order, index) => {
        if (index > 0) {
          doc.addPage([4, 6], 'portrait');
        }

        const isIntl =
          order.country &&
          order.country.trim().toUpperCase() !== 'US' &&
          order.country.trim().toUpperCase() !== 'USA' &&
          order.country.trim().toUpperCase() !== 'UNITED STATES';
        const displayCarrier = isIntl ? 'USPS INTERNATIONAL' : order.carrier || 'USPS';
        const displayService = isIntl ? 'PRIORITY MAIL INTERNATIONAL' : order.serviceLevel || 'PRIORITY MAIL 2-DAY';

        // Outer Frame Border
        doc.setLineWidth(0.015);
        doc.setDrawColor(0, 0, 0);
        doc.rect(0.1, 0.1, 3.8, 5.8);

        // Header Box
        doc.setFontSize(14);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        doc.text(`${displayCarrier}`, 0.2, 0.38);
        if (isIntl) {
          doc.setFontSize(8);
          doc.text('INTL', 2.1, 0.38);
        }
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text(displayService, 0.2, 0.54);

        // Postage Paid Box
        doc.setLineWidth(0.01);
        doc.rect(2.6, 0.2, 1.2, 0.38);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'bold');
        const postageText = order.carrier === 'UPS' ? 'UPS POSTAGE PAID' : isIntl ? 'USPS INTL PAID' : 'US POSTAGE PAID';
        doc.text(postageText, 2.65, 0.42);

        doc.line(0.1, 0.65, 3.9, 0.65);

        // Return Address
        doc.setFontSize(7);
        doc.setFont('helvetica', 'bold');
        doc.text('SHIP FROM:', 0.2, 0.78);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(returnAddress.name, 0.2, 0.9);
        doc.setFont('helvetica', 'normal');
        let retY = 1.01;
        if (returnAddress.company) { doc.text(returnAddress.company, 0.2, retY); retY += 0.11; }
        doc.text(returnAddress.street1, 0.2, retY); retY += 0.11;
        if (returnAddress.street2) { doc.text(returnAddress.street2, 0.2, retY); retY += 0.11; }
        doc.text(`${returnAddress.city}, ${returnAddress.state} ${returnAddress.zip} ${returnAddress.country || 'UNITED STATES'}`, 0.2, retY);

        doc.line(0.1, 1.4, 3.9, 1.4);

        // Ship To Block with thick left border
        doc.setFillColor(0, 0, 0);
        doc.rect(0.2, 1.5, 0.04, 1.3, 'F');

        doc.setFontSize(7);
        doc.setFont('helvetica', 'bold');
        doc.text('SHIP TO:', 0.3, 1.62);
        doc.setFontSize(13);
        doc.setFont('helvetica', 'bold');
        doc.text(order.recipientName, 0.3, 1.82);

        doc.setFontSize(9);
        let shipY = 1.98;
        if (order.company) {
          doc.setFont('helvetica', 'bold');
          doc.text(order.company, 0.3, shipY);
          shipY += 0.16;
        }
        doc.setFont('helvetica', 'normal');
        doc.text(order.street1, 0.3, shipY);
        shipY += 0.16;
        if (order.street2) {
          doc.text(order.street2, 0.3, shipY);
          shipY += 0.16;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text(`${order.city.toUpperCase()}, ${order.state} ${order.zip}`, 0.3, shipY);
        shipY += 0.2;

        if (isIntl) {
          doc.setFontSize(9);
          doc.setFont('helvetica', 'bold');
          doc.text(`DESTINATION: ${order.country.toUpperCase()}`, 0.3, shipY);
          shipY += 0.2;

          // Customs Box
          doc.rect(0.2, shipY, 3.6, 0.55);
          doc.setFontSize(7);
          doc.text('USPS CUSTOMS DECLARATION (CN22 / CP72)', 0.25, shipY + 0.16);
          doc.setFont('helvetica', 'normal');
          doc.text(`Decl. Value: $${order.declaredValue || 100.0} USD | Merchandise`, 0.25, shipY + 0.34);
          doc.text(`Weight: ${order.weightOz || 16} oz | Verified`, 0.25, shipY + 0.48);
          shipY += 0.65;
        }

        // Barcode section
        const barcodeY = Math.max(shipY, 3.5);
        doc.line(0.1, barcodeY, 3.9, barcodeY);

        if (order.trackingNumber) {
          doc.setFillColor(0, 0, 0);
          doc.rect(0.2, barcodeY + 0.12, 3.6, 0.8, 'F');
          doc.setFontSize(10);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(0, 0, 0);
          doc.text(`TRACKING #: ${order.trackingNumber}`, 0.2, barcodeY + 1.12);
        } else {
          doc.setFontSize(10);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(180, 0, 0);
          doc.text('POSTAGE NOT PURCHASED YET', 0.2, barcodeY + 0.5);
        }

        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text(`Order #: ${formatOrderId(order.orderNumber)}  |  Weight: ${order.weightOz || 16} oz  |  Box: ${order.boxName || 'Standard'}`, 0.2, barcodeY + 1.32);
      });

      doc.save(`EasyPost_Labels_4x6_LabelPrinter_${Date.now()}.pdf`);
    } catch (err) {
      console.error('Labels PDF export error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPackingSlipsOnlyPDF = () => {
    setIsExporting(true);
    try {
      const doc = new jsPDF({
        unit: 'pt',
        format: 'letter',
      });

      const retAddr = typeof settings?.returnAddress === 'string'
        ? JSON.parse(settings.returnAddress)
        : (settings?.returnAddress || {});
      const returnAddress = {
        name: retAddr.name || settings?.companyName || 'BlueCat Shipping Dept',
        street1: retAddr.street1 || '100 Bobbin Way',
        street2: retAddr.street2 || '',
        city: retAddr.city || 'Chicago',
        state: retAddr.state || 'IL',
        zip: retAddr.zip || '60601',
        phone: retAddr.phone || '312-555-0144',
      };

      orders.forEach((order, index) => {
        if (index > 0) {
          doc.addPage('letter', 'portrait');
        }

        // Header Left: Company Info (Compact, single-page fit)
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15);
        doc.text(settings.companyName || 'BlueCat Bobbins Shipping', 36, 48);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(returnAddress.street1, 36, 62);
        doc.text(`${returnAddress.city}, ${returnAddress.state} ${returnAddress.zip}`, 36, 74);
        doc.text(`Phone: ${returnAddress.phone}`, 36, 86);

        // Header Right: PACKING SLIP Badge & Order Metadata
        doc.setFillColor(0, 0, 0);
        doc.rect(446, 34, 130, 22, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.text('PACKING SLIP', 511, 49, { align: 'center' });

        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        let rightY = 68;

        const platformName = (order.marketplace || order.company || '').trim();
        const isCombinedOrder = Boolean(order.combinedOrderNumbers && order.combinedOrderNumbers.length > 0);
        const platformLabel = platformName
          ? (platformName.toLowerCase().includes('order') ? platformName : `${platformName} Order #`)
          : 'Order #';
        const orderNumberDisplay = formatCombinedOrderNumbers(order);
        doc.setFontSize(isCombinedOrder && orderNumberDisplay.length > 20 ? 9 : 10.5);
        doc.text(`${platformLabel}: ${orderNumberDisplay}`, 576, rightY, { align: 'right' });

        rightY += 12;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        const dateLine = isCombinedOrder
          ? `Combined (${1 + (order.combinedOrderNumbers?.length || 0)} Orders)  •  Date: ${new Date(order.orderDate).toLocaleDateString()}`
          : `Date: ${new Date(order.orderDate).toLocaleDateString()}`;
        doc.text(dateLine, 576, rightY, { align: 'right' });
        rightY += 12;
        doc.text(`Box Used: ${order.boxName || 'Standard Package'}`, 576, rightY, { align: 'right' });

        // Divider Line
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(1);
        doc.line(36, 98, 576, 98);

        // Recipient & Shipping Details Grid Box (Blue background, compact height)
        doc.setFillColor(219, 234, 254); // blue-100
        doc.setDrawColor(147, 197, 253); // blue-300
        doc.rect(36, 106, 540, 78, 'FD');

        // Left Column: SHIP TO
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        doc.text('SHIP TO:', 48, 120);
        doc.setFontSize(11);
        doc.text(order.recipientName, 48, 134);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        let yLeft = 146;
        doc.text(order.street1, 48, yLeft); yLeft += 11;
        if (order.street2) { doc.text(order.street2, 48, yLeft); yLeft += 11; }
        doc.text(`${order.city}, ${order.state} ${order.zip}`, 48, yLeft); yLeft += 11;
        doc.text(`Phone: ${order.phone || 'N/A'}`, 48, yLeft);

        // Right Column: SHIPPING DETAILS
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('SHIPPING DETAILS:', 320, 120);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`Carrier: ${order.carrier || 'USPS'} (${order.serviceLevel || 'Priority'})`, 320, 134);
        doc.text('Tracking Number:', 320, 148);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text(order.trackingNumber || 'Not Purchased Yet (Postage Needed)', 320, 162);

        // Line Items Table Header
        const tableY = 192;
        doc.setFillColor(191, 219, 254); // blue-200
        doc.setDrawColor(147, 197, 253); // blue-300
        doc.rect(36, tableY, 540, 20, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        doc.text('QTY', 46, tableY + 14);
        doc.text('ITEM NAME', 88, tableY + 14);
        doc.text('TYPE', 320, tableY + 14);
        doc.text('COLOR', 415, tableY + 14);
        doc.text('WEIGHT', 510, tableY + 14);

        let itemY = tableY + 28;
        const itemFontSize = 9;
        const itemLineSpacing = itemFontSize * 1.3;
        doc.setFontSize(itemFontSize);
        doc.setTextColor(0, 0, 0);

        (order.items || []).forEach((item) => {
          const qtyLines = doc.splitTextToSize(String(item.quantity || 1), 32);
          const nameLines = doc.splitTextToSize(item.name || 'Order Item', 225);
          const typeLines = doc.splitTextToSize(item.itemType || '—', 88);
          const colorLines = doc.splitTextToSize(item.color || '—', 88);
          const weightLines = doc.splitTextToSize(`${item.weightOz || 12} oz`, 55);

          const maxLines = Math.max(qtyLines.length, nameLines.length, typeLines.length, colorLines.length, weightLines.length);

          doc.setFont('helvetica', 'bold');
          qtyLines.forEach((line, i) => doc.text(line, 46, itemY + i * itemLineSpacing));

          doc.setFont('helvetica', 'normal');
          nameLines.forEach((line, i) => doc.text(line, 88, itemY + i * itemLineSpacing));
          typeLines.forEach((line, i) => doc.text(line, 320, itemY + i * itemLineSpacing));
          colorLines.forEach((line, i) => doc.text(line, 415, itemY + i * itemLineSpacing));
          weightLines.forEach((line, i) => doc.text(line, 510, itemY + i * itemLineSpacing));

          itemY += maxLines * itemLineSpacing + 4;
        });

        // 1. Upcoming Events Box (from dbo.Configuration -> homeEventsList)
        const activeEvents = getActiveHomeEvents(settings);
        if (activeEvents.length > 0) {
          itemY += 8;
          const eventsTitle = (settings.homeEventsTitle || 'Upcoming Events:').trim();
          const eventTitleFontSize = 10.5;
          const eventUrlFontSize = 10;
          const eventTitleLineSpacing = 13.5;
          const eventUrlLineSpacing = 12.5;

          let contentH = 18;
          const preparedEvents: Array<{ titleLines: string[]; urlLines: string[] }> = [];

          activeEvents.forEach((evt) => {
            const titleText = `• ${evt.name}${evt.locationAndDate ? ` ${evt.locationAndDate}` : ''}`;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(eventTitleFontSize);
            const titleLines = doc.splitTextToSize(titleText, 510);

            let urlLines: string[] = [];
            if (evt.url) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(eventUrlFontSize);
              urlLines = doc.splitTextToSize(evt.url.trim(), 495);
            }

            preparedEvents.push({ titleLines, urlLines });
            contentH += titleLines.length * eventTitleLineSpacing + (urlLines.length ? urlLines.length * eventUrlLineSpacing : 0) + 3;
          });

          const eventsBoxHeight = Math.max(38, contentH + 6);

          if (itemY + eventsBoxHeight > 755) {
            doc.addPage('letter', 'portrait');
            itemY = 36;
          }

          doc.setFillColor(239, 246, 255); // blue-50
          doc.setDrawColor(147, 197, 253); // blue-300
          doc.roundedRect(36, itemY, 540, eventsBoxHeight, 5, 5, 'FD');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.setTextColor(30, 58, 138); // blue-900
          doc.text(eventsTitle, 46, itemY + 15);

          let currentEventY = itemY + 28;

          preparedEvents.forEach((pe) => {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(eventTitleFontSize);
            doc.setTextColor(15, 23, 42); // slate-900
            pe.titleLines.forEach((line) => {
              doc.text(line, 46, currentEventY);
              currentEventY += eventTitleLineSpacing;
            });

            if (pe.urlLines.length > 0) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(eventUrlFontSize);
              doc.setTextColor(29, 78, 216); // blue-700
              pe.urlLines.forEach((line) => {
                doc.text(line, 54, currentEventY);
                currentEventY += eventUrlLineSpacing;
              });
            }
            currentEventY += 3;
          });

          itemY += eventsBoxHeight + 6;
        }

        // 2. Custom Notice Box (+2pt font size)
        itemY += 4;
        const rawNotice = settings.packingSlipContent || 'Thank you for your order! Please inspect items upon arrival and contact us if you have any questions.';

        const noticeFontSize = 10.5;
        doc.setFontSize(noticeFontSize);

        const splitNotice = doc.splitTextToSize(rawNotice, 510);
        const noticeLineSpacing = noticeFontSize * 1.3;
        const textBlockHeight = splitNotice.length * noticeLineSpacing;
        const titlePadding = 20;
        const bottomPadding = 9;
        const noticeBoxHeight = Math.max(40, titlePadding + textBlockHeight + bottomPadding);

        if (itemY + noticeBoxHeight > 755) {
          doc.addPage('letter', 'portrait');
          itemY = 36;
        }

        doc.setFillColor(219, 234, 254); // blue-100
        doc.setDrawColor(147, 197, 253); // blue-300
        doc.roundedRect(36, itemY, 540, noticeBoxHeight, 5, 5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text('Important Notice & Customer Service Policy', 46, itemY + 15);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(noticeFontSize);
        doc.setTextColor(15, 23, 42);

        let noticeTextY = itemY + 28;
        splitNotice.forEach((line) => {
          doc.text(line, 46, noticeTextY);
          noticeTextY += noticeLineSpacing;
        });
      });

      doc.save(`Packing_Slips_Letter_${Date.now()}.pdf`);
    } catch (err) {
      console.error('Packing slips PDF export error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-100 border border-slate-200 rounded-xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col text-slate-800 relative my-auto">
        {/* Modal Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-white rounded-t-xl">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
                <span>Batch Label &amp; Packing Slip Generator</span>
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-2 py-0.5 rounded-full">
                  {orders.length} Order{orders.length > 1 ? 's' : ''} Ready
                </span>
              </h3>
              <p className="text-xs text-slate-500">Generated EasyPost Postage Labels and DB Packing Slips</p>
            </div>
          </div>

          {/* View Filter Switch */}
          <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              onClick={() => setViewMode('both')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === 'both' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Documents
            </button>
            <button
              onClick={() => setViewMode('labels')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === 'labels' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Shipping Labels
            </button>
            <button
              onClick={() => setViewMode('slips')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === 'slips' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Packing Slips
            </button>
          </div>

          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
            <button
              onClick={handleRecreatePackingSlips}
              disabled={isRecreatingSlips || qzPrinting || downloadingPdf !== null}
              className="flex items-center space-x-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-lg text-xs font-bold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
              title="Re-create new packing slips using the latest Packing Slip Content, Return Address, and Order Addresses from the database"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-amber-600 ${isRecreatingSlips ? 'animate-spin' : ''}`} />
              <span>{isRecreatingSlips ? 'Re-Creating Slips...' : 'Re-Create Packing Slips'}</span>
            </button>

            <button
              onClick={handleDirectQZPrintLabels}
              disabled={qzPrinting}
              className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              title="Send thermal labels directly to your printer via QZ Tray"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>{qzPrinting ? 'Printing...' : 'Direct Print Labels'}</span>
            </button>

            <button
              onClick={handleDirectQZPrintSlips}
              disabled={qzPrinting}
              className="flex items-center space-x-1.5 bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              title="Send packing slips directly to your document printer via QZ Tray"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>{qzPrinting ? 'Printing...' : 'Direct Print Slips'}</span>
            </button>

            <button
              onClick={handleDirectQZPrintBoth}
              disabled={qzPrinting}
              className="flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              title="Send both thermal labels and packing slips directly to your hardware printers via QZ Tray"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300 animate-bounce" />
              <span>{qzPrinting ? 'Printing Both...' : 'Direct Print Both (Labels & Slips)'}</span>
            </button>

            <button
              onClick={handlePrintServerLabels}
              disabled={downloadingPdf !== null}
              className="flex items-center space-x-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 px-3 py-1.5 rounded-lg text-xs font-bold shadow-2xs transition-all cursor-pointer"
              title="Download combined PDF labels to your computer"
            >
              {downloadingPdf === 'labels' ? (
                <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-indigo-600" />
              )}
              <span>{downloadingPdf === 'labels' ? 'Generating...' : 'Download PDF Labels'}</span>
            </button>

            <button
              onClick={handlePrintServerPackingSlips}
              disabled={downloadingPdf !== null}
              className="flex items-center space-x-1.5 bg-slate-100 border border-slate-300 text-slate-800 hover:bg-slate-200 disabled:opacity-60 px-3 py-1.5 rounded-lg text-xs font-bold shadow-2xs transition-all cursor-pointer"
              title="Download combined PDF packing slips to your computer"
            >
              {downloadingPdf === 'slips' ? (
                <Loader2 className="w-3.5 h-3.5 text-slate-600 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>{downloadingPdf === 'slips' ? 'Generating...' : 'Download PDF Slips'}</span>
            </button>

            <button
              onClick={handlePrintBothServer}
              disabled={downloadingPdf !== null}
              className="flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-60 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer"
              title="Download both Labels and Packing Slips files to your computer"
            >
              {downloadingPdf === 'both' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloadingPdf === 'both' ? 'Generating Both...' : 'Download Both'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable Documents Preview Area */}
        <div className="p-6 overflow-y-auto space-y-8 flex-1 bg-slate-50 print:bg-white print:p-0">
          {qzStatus && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center space-x-2 max-w-3xl mx-auto shadow-xs ${
                qzStatus.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              {qzStatus.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span className="flex-1">{qzStatus.msg}</span>
              <button
                type="button"
                onClick={() => setQzStatus(null)}
                className="text-slate-400 hover:text-slate-700 text-xs px-1.5 py-0.5 rounded"
              >
                ✕
              </button>
            </div>
          )}

          {orders.map((order, index) => (
            <div key={order.id} className="space-y-6 print:space-y-0">
              {/* --- 1. PACKING SLIP --- */}
              {(viewMode === 'both' || viewMode === 'slips') && (
                <div className="bg-white text-slate-900 rounded-xl p-6 shadow-xl max-w-3xl mx-auto border border-slate-200 print:shadow-none print:border-none print:rounded-none print:max-w-none print:p-5 page-break-after">
                  {/* Header */}
                  <div className="flex items-start justify-between border-b border-slate-200 pb-3 mb-3">
                    {(() => {
                      const retAddr = typeof settings?.returnAddress === 'string'
                        ? JSON.parse(settings.returnAddress)
                        : (settings?.returnAddress || {});
                      return (
                        <div>
                          <h1 className="text-lg font-bold text-slate-900">{settings.companyName || 'Acme Shipping Corp'}</h1>
                          <p className="text-[10px] text-slate-500 mt-0.5">{retAddr.street1 || '100 Bobbin Way'}, {retAddr.city || 'Chicago'}, {retAddr.state || 'IL'} {retAddr.zip || '60601'}</p>
                          <p className="text-[10px] text-slate-500">Phone: {retAddr.phone || '312-555-0144'}</p>
                        </div>
                      );
                    })()}
                    <div className="text-right">
                      <span className="inline-block bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded">
                        Packing Slip
                      </span>
                      <div className="text-xs font-bold text-slate-800 mt-1">
                        {(order.marketplace || order.company)
                          ? ((order.marketplace || order.company)!.toLowerCase().includes('order')
                              ? (order.marketplace || order.company)
                              : `${order.marketplace || order.company} Order #`)
                          : 'Order #'}: {formatCombinedOrderNumbers(order)}
                      </div>
                      {order.combinedOrderNumbers && order.combinedOrderNumbers.length > 0 && (
                        <div className="text-[10px] font-semibold text-violet-700">
                          Combined Shipment ({1 + order.combinedOrderNumbers.length} Orders)
                        </div>
                      )}
                      <div className="text-[10px] text-slate-500">Date: {new Date(order.orderDate).toLocaleDateString()}</div>
                      <div className="text-[10px] text-slate-600 font-medium">Box Used: {order.boxName || 'Standard Package'}</div>
                    </div>
                  </div>

                  {/* Recipient & Address Box */}
                  <div className="grid grid-cols-2 gap-4 bg-blue-100 p-3.5 rounded-lg border border-blue-300 mb-3 text-[9pt] text-slate-900">
                    <div>
                      <span className="font-bold text-slate-900 uppercase tracking-wider block mb-0.5 text-[8.5pt]">Ship To:</span>
                      <p className="font-bold text-slate-900 text-[11pt]">{order.recipientName}</p>
                      <p>{order.street1}</p>
                      {order.street2 && <p>{order.street2}</p>}
                      <p>{order.city}, {order.state} {order.zip}</p>
                      <p className="text-slate-900 mt-0.5 text-[8.5pt]">Phone: {order.phone || 'N/A'}</p>
                    </div>

                    <div>
                      <span className="font-bold text-slate-900 uppercase tracking-wider block mb-0.5 text-[8.5pt]">Shipping Details:</span>
                      <p>Carrier: <strong className="text-slate-900 font-bold">{order.carrier || 'USPS'}</strong> ({order.serviceLevel || 'Priority'})</p>
                      <p className="mt-0.5">Tracking Number:</p>
                      {order.trackingNumber ? (
                        <p className="font-mono bg-white px-2 py-0.5 rounded border border-blue-300 font-bold text-slate-900 inline-block mt-0.5 text-[9.5pt]">
                          {order.trackingNumber}
                        </p>
                      ) : (
                        <span className="inline-block bg-white text-slate-900 border border-blue-300 px-2 py-0.5 rounded text-[8.5pt] font-semibold mt-0.5">
                          Not Purchased Yet (Postage Needed)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Line Items Table */}
                  <div className="mb-3 overflow-hidden rounded-lg border border-blue-300">
                    <table className="w-full text-[9pt] text-left border-collapse text-slate-900 table-fixed">
                      <thead>
                        <tr className="bg-blue-200 text-slate-900 border-b border-blue-300 font-bold uppercase tracking-wider text-[8.5pt]">
                          <th className="py-1.5 px-2.5 text-center w-[10%] break-words">Qty</th>
                          <th className="py-1.5 px-2.5 w-[40%] break-words">Item Name</th>
                          <th className="py-1.5 px-2.5 w-[20%] break-words">Type</th>
                          <th className="py-1.5 px-2.5 w-[18%] break-words">Color</th>
                          <th className="py-1.5 px-2.5 text-right w-[12%] break-words">Weight</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-blue-200 bg-white">
                        {order.items.map((item, idx) => (
                          <tr key={idx} className="hover:bg-blue-50/50">
                            <td className="py-1.5 px-2.5 text-center font-bold text-slate-900 bg-blue-100/60 break-words align-top">{item.quantity}</td>
                            <td className="py-1.5 px-2.5 text-slate-900 font-semibold break-words align-top">{item.name}</td>
                            <td className="py-1.5 px-2.5 text-slate-900 break-words align-top">{item.itemType || '—'}</td>
                            <td className="py-1.5 px-2.5 text-slate-900 break-words align-top">{item.color || '—'}</td>
                            <td className="py-1.5 px-2.5 text-right text-slate-900 break-words align-top">{item.weightOz || 12} oz</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* FUTURE / UPCOMING EVENTS AREA (From dbo.Configuration -> homeEventsList) */}
                  {activeHomeEvents.length > 0 && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-slate-900 overflow-hidden break-words mb-2.5">
                      <div className="flex items-center space-x-1.5 font-bold text-blue-900 uppercase tracking-wide mb-1.5 text-[11pt]">
                        <Calendar className="w-4 h-4 text-blue-700 shrink-0" />
                        <span>{settings.homeEventsTitle || 'Upcoming Events:'}</span>
                      </div>
                      <div className="space-y-1.5 text-[10.5pt]">
                        {activeHomeEvents.map((evt, eIdx) => (
                          <div key={evt.id || eIdx} className="pl-1">
                            <div className="flex flex-wrap items-baseline gap-1 font-bold text-slate-900">
                              <span className="text-blue-600 font-bold">•</span>
                              <span>{evt.name}</span>
                              {evt.locationAndDate && (
                                <span className="text-slate-600 font-normal">{evt.locationAndDate}</span>
                              )}
                            </div>
                            {evt.url && (
                              <div className="text-[10pt] text-blue-700 font-mono pl-3.5 break-all mt-0.5">
                                {evt.url}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* CUSTOM PACKING SLIP CONTENT AREA (From Settings Table) */}
                  <div className="bg-blue-100 border border-blue-300 rounded-lg p-3 text-[10.5pt] text-slate-900 overflow-hidden break-words">
                    <div className="flex items-center space-x-1.5 font-bold text-slate-900 uppercase tracking-wide mb-1 text-[11pt]">
                      <Sparkles className="w-4 h-4 text-blue-800 shrink-0" />
                      <span>Important Notice &amp; Customer Service Policy</span>
                    </div>
                    <p className="leading-normal whitespace-pre-wrap break-words text-slate-900 text-[10.5pt]">
                      {settings.packingSlipContent || 'Thank you for your business! Please keep this packing slip for your records.'}
                    </p>
                  </div>
                </div>
              )}

              {/* --- 2. 4x6 SHIPPING LABEL --- */}
              {(viewMode === 'both' || viewMode === 'labels') && (() => {
                const hasPurchasedLabel = Boolean(
                  order.hasLabelData ||
                  (order.LabelData !== null && order.LabelData !== undefined && order.LabelData !== false) ||
                  order.trackingNumber ||
                  order.labelBinary ||
                  order.labelPngData ||
                  order.labelPngBase64 ||
                  order.status === 'shipped'
                );

                const realImageSrc =
                  order.labelPngData ||
                  (order.labelPngBase64 ? `data:image/png;base64,${order.labelPngBase64}` : null) ||
                  (order.easyPostLabelUrl && !order.easyPostLabelUrl.endsWith('.pdf') ? order.easyPostLabelUrl : null);

                if (hasPurchasedLabel) {
                  return (
                    <div className="bg-white rounded-xl p-4 shadow-xl max-w-md mx-auto border-2 border-slate-900 overflow-hidden print:shadow-none print:max-w-none print:w-[4in] print:h-[6in] print:p-0 page-break-after">
                      <div className="text-[11px] font-bold text-slate-700 uppercase mb-2 flex justify-between items-center print:hidden border-b border-slate-200 pb-2">
                        <span className="flex items-center space-x-1 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Official 4x6 Label · #{formatOrderId(order.orderNumber)}</span>
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-900">{order.trackingNumber || 'Postage Stored'}</span>
                      </div>

                      <div className="flex items-center justify-between mb-3 print:hidden bg-slate-50 p-2 rounded-lg border border-slate-200 text-xs">
                        <button
                          type="button"
                          onClick={() => downloadOrOpenPdf(`/api/orders/${order.id}/label.pdf`, `EasyPost_Label_${order.orderNumber}.pdf`, { mode: 'download' })}
                          className="flex items-center space-x-1.5 text-indigo-700 hover:text-indigo-900 font-bold px-2.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer shadow-2xs"
                        >
                          <Download className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Download 4x6 PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadOrOpenPdf(`/api/orders/${order.id}/label.pdf`, `EasyPost_Label_${order.orderNumber}.pdf`, { mode: 'open' })}
                          className="flex items-center space-x-1.5 text-slate-700 hover:text-slate-900 font-bold px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 cursor-pointer shadow-2xs"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                          <span>Open in New Tab</span>
                        </button>
                      </div>

                      {realImageSrc ? (
                        <img
                          src={realImageSrc}
                          alt={`Official EasyPost Postage Label for Order #${formatOrderId(order.orderNumber)}`}
                          className="w-full h-auto object-contain rounded border border-slate-200"
                        />
                      ) : (
                        <div className="w-full h-[520px] bg-slate-50 rounded border border-slate-300 overflow-hidden relative">
                          <object
                            data={`/api/orders/${order.id}/label.pdf#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                            type="application/pdf"
                            className="w-full h-full"
                          >
                            <iframe
                              src={`/api/orders/${order.id}/label.pdf#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                              className="w-full h-full border-0"
                              title={`Label for Order #${formatOrderId(order.orderNumber)}`}
                            />
                          </object>
                        </div>
                      )}
                    </div>
                  );
                }

                const isIntl = order.country && order.country.trim().toUpperCase() !== 'US' && order.country.trim().toUpperCase() !== 'USA' && order.country.trim().toUpperCase() !== 'UNITED STATES';
                const carrierName = order.carrier || 'USPS';
                const displayCarrier = carrierName === 'UPS' ? 'UPS WORLDWIDE' : isIntl ? 'USPS INTERNATIONAL' : carrierName;
                const displayService = order.serviceLevel ? order.serviceLevel.toUpperCase() : (isIntl ? 'PRIORITY MAIL INTERNATIONAL' : 'PRIORITY MAIL 2-DAY');

                return (
                  <div className="bg-white text-slate-900 rounded-xl p-6 shadow-xl max-w-md mx-auto border-2 border-slate-900 print:shadow-none print:max-w-none print:w-[4in] print:h-[6in] print:p-4 print:mx-0 page-break-after">
                    {/* Label Header */}
                    <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3 mb-3">
                      <div>
                        <div className="font-extrabold text-2xl tracking-tight text-slate-900 flex items-center space-x-1.5">
                          <span>{displayCarrier}</span>
                          {isIntl && (
                            <span className="bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded tracking-normal">
                              INTL
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-700 uppercase">
                          {displayService}
                        </div>
                      </div>
                      <div className="text-right border-2 border-slate-900 px-2 py-1 font-bold text-xs uppercase">
                        {carrierName === 'UPS' ? 'UPS POSTAGE PAID' : isIntl ? 'USPS INTL POSTAGE PAID' : 'US POSTAGE PAID'}
                      </div>
                    </div>

                    {/* Return Address */}
                    {(() => {
                      const retAddr = typeof settings?.returnAddress === 'string'
                        ? JSON.parse(settings.returnAddress)
                        : (settings?.returnAddress || {});
                      return (
                        <div className="text-[10px] text-slate-700 border-b border-slate-300 pb-2 mb-3">
                          <div className="font-bold text-slate-900">{retAddr.name || settings?.companyName || 'BlueCat Shipping Dept'}</div>
                          <div>{retAddr.street1 || '100 Bobbin Way'}</div>
                          {retAddr.street2 && <div>{retAddr.street2}</div>}
                          <div>{retAddr.city || 'Chicago'}, {retAddr.state || 'IL'} {retAddr.zip || '60601'} {retAddr.country || 'UNITED STATES'}</div>
                        </div>
                      );
                    })()}

                    {/* Recipient Ship-To Block */}
                    <div className="my-3 pl-3 border-l-4 border-slate-900">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">SHIP TO:</div>
                      <div className="text-base font-extrabold text-slate-900">{order.recipientName}</div>
                      {order.company && <div className="text-xs font-bold text-slate-800">{order.company}</div>}
                      <div className="text-sm font-semibold text-slate-900 mt-1">{order.street1}</div>
                      {order.street2 && <div className="text-sm text-slate-800">{order.street2}</div>}
                      <div className="text-base font-extrabold text-slate-900 mt-1">
                        {order.city.toUpperCase()}, {order.state} {order.zip}
                      </div>
                      {isIntl && (
                        <div className="mt-1.5 inline-block bg-slate-900 text-white text-xs font-extrabold px-2 py-0.5 rounded uppercase tracking-wider">
                          DESTINATION: {order.country.toUpperCase()}
                        </div>
                      )}
                    </div>

                    {/* Customs Declaration Box for International Orders */}
                    {isIntl && (
                      <div className="bg-slate-50 border border-slate-300 rounded p-2 my-2.5 text-[10px] text-slate-800">
                        <div className="font-bold flex justify-between uppercase text-[9px] text-slate-900 border-b border-slate-200 pb-1 mb-1">
                          <span>USPS Customs Form CN22 / CP72</span>
                          <span>NOEEI 30.37(a)</span>
                        </div>
                        <div className="flex justify-between text-[10px]">
                          <span>Contents: <strong>Merchandise</strong></span>
                          <span>Decl. Value: <strong>${order.declaredValue || 100.00} USD</strong></span>
                        </div>
                      </div>
                    )}

                    {/* Barcode & Tracking Block */}
                    <div className="pt-2 border-t-2 border-slate-900 text-center">
                      {order.trackingNumber ? (
                        <>
                          <div className="bg-slate-900 text-white font-mono text-center py-4 text-sm tracking-widest font-extrabold mb-1.5 rounded">
                            ||| | ||||| ||| |||| |||||| ||||| |||
                          </div>
                          <div className="text-[11px] font-mono font-bold text-slate-900">
                            TRACKING #: {order.trackingNumber}
                          </div>
                        </>
                      ) : (
                        <div className="bg-amber-50 border-2 border-dashed border-amber-400 text-amber-900 font-bold p-3 text-xs rounded my-2">
                          <div>POSTAGE NOT PURCHASED</div>
                          <div className="text-[10px] font-normal text-amber-800 mt-0.5">
                            Postage must be purchased before printing.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
