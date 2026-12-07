import React, { useState, useEffect, useCallback } from 'react';
import { 
  TrendingUp, 
  Receipt, 
  Coins, 
  QrCode, 
  Flame, 
  Clock, 
  Printer, 
  PlayCircle, 
  StopCircle,
  X,
  Calendar,
  Download,
  Ban,
  History,
  Bluetooth
} from 'lucide-react';
import { transactionRepository, shiftRepository, settingsRepository } from '../../db';
import { useConfirmStore } from '../../store/confirmStore';
import type { DailySummary, Transaction, TransactionItem, CashierShift } from '../../types/database';
import { receiptService } from '../../services/receiptService';
import { bluetoothPrinterService } from '../../services/bluetoothPrinterService';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Card } from '../common/Card';
import { ThermalReceipt58 } from '../receipt/ThermalReceipt58';
import { ShiftModal } from './ShiftModal';
import './DailyReportsView.css';

type DatePreset = 'TODAY' | '7D' | '30D' | 'CUSTOM';

const toLocalYmd = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const DailyReportsView: React.FC = () => {
  const [datePreset, setDatePreset] = useState<DatePreset>('TODAY');
  const [customStart, setCustomStart] = useState<string>(() => toLocalYmd(new Date()));
  const [customEnd, setCustomEnd] = useState<string>(() => toLocalYmd(new Date()));

  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [currentShift, setCurrentShift] = useState<CashierShift | undefined>(undefined);
  const [closedShifts, setClosedShifts] = useState<CashierShift[]>([]);
  const [isShiftModalOpen, setIsShiftModalOpen] = useState<boolean>(false);

  const showConfirm = useConfirmStore((s) => s.showConfirm);

  // Modal Cetak Ulang Struk
  const [reprintModalData, setReprintModalData] = useState<{
    transaction: Transaction;
    items: TransactionItem[];
  } | null>(null);

  const getDateRange = useCallback((): { startIso: string; endIso: string; label: string } => {
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    let end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    let label = 'Hari Ini';

    if (datePreset === '7D') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
      label = '7 Hari Terakhir';
    } else if (datePreset === '30D') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
      label = '30 Hari Terakhir';
    } else if (datePreset === 'CUSTOM' && customStart && customEnd) {
      const [sy, sm, sd] = customStart.split('-').map(Number);
      const [ey, em, ed] = customEnd.split('-').map(Number);
      start = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
      end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
      label = `${customStart} s/d ${customEnd}`;
    }

    return { startIso: start.toISOString(), endIso: end.toISOString(), label };
  }, [datePreset, customStart, customEnd]);

  const loadData = useCallback(async () => {
    try {
      const { startIso, endIso, label } = getDateRange();
      const [sum, list, shift, pastShifts] = await Promise.all([
        transactionRepository.getSummaryByDateRange(startIso, endIso, label),
        transactionRepository.getByDateRange(startIso, endIso),
        shiftRepository.getCurrentOpenShift(),
        shiftRepository.getRecentClosedShifts(10)
      ]);
      setSummary(sum);
      setTransactions(list);
      setCurrentShift(shift);
      setClosedShifts(pastShifts);
    } catch (err) {
      console.error('Failed to load reports data:', err);
    }
  }, [getDateRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenReprint = async (transactionId: string) => {
    const data = await transactionRepository.getByIdWithItems(transactionId);
    if (data) {
      setReprintModalData(data);
    }
  };

  const handleVoidTransaction = (trx: Transaction) => {
    showConfirm({
      title: `Batalkan Transaksi ${trx.invoice_number}?`,
      message: `Total ${receiptService.formatRupiah(trx.total)} akan dikeluarkan dari omzet dan kuota stok menu pada transaksi ini akan dikembalikan otomatis.`,
      confirmText: 'Ya, Batalkan (Void)',
      cancelText: 'Tutup',
      variant: 'danger',
      onConfirm: async () => {
        await transactionRepository.voidTransaction(trx.id);
        await loadData();
      }
    });
  };

  const handleExportCsv = () => {
    if (transactions.length === 0) return;

    const headers = [
      'No Invoice',
      'Waktu',
      'Status',
      'Tipe Pesanan',
      'No Meja',
      'Pelanggan',
      'Kasir',
      'Metode Bayar',
      'Subtotal',
      'Diskon',
      'Total',
      'Bayar',
      'Kembalian'
    ];

    const escapeCsv = (val: string | number | undefined) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = transactions.map((t) => [
      t.invoice_number,
      new Date(t.created_at).toLocaleString('id-ID'),
      t.status,
      t.order_type,
      t.table_number || '-',
      t.customer_name || '-',
      t.cashier_name,
      t.payment_method,
      t.subtotal,
      t.discount,
      t.total,
      t.amount_paid,
      t.change_due
    ].map(escapeCsv).join(','));

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kriscafe-laporan-${toLocalYmd(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="reports-view-container">
      {/* Filter Rentang Tanggal & Ekspor */}
      <div className="reports-filter-bar">
        <div className="reports-filter-presets">
          <Calendar size={16} color="var(--accent-hover)" />
          <button
            type="button"
            className={`reports-preset-btn ${datePreset === 'TODAY' ? 'active' : ''}`}
            onClick={() => setDatePreset('TODAY')}
          >
            Hari Ini
          </button>
          <button
            type="button"
            className={`reports-preset-btn ${datePreset === '7D' ? 'active' : ''}`}
            onClick={() => setDatePreset('7D')}
          >
            7 Hari
          </button>
          <button
            type="button"
            className={`reports-preset-btn ${datePreset === '30D' ? 'active' : ''}`}
            onClick={() => setDatePreset('30D')}
          >
            30 Hari
          </button>
          <button
            type="button"
            className={`reports-preset-btn ${datePreset === 'CUSTOM' ? 'active' : ''}`}
            onClick={() => setDatePreset('CUSTOM')}
          >
            Pilih Tanggal
          </button>
        </div>

        {datePreset === 'CUSTOM' && (
          <div className="reports-custom-dates">
            <input
              type="date"
              className="reports-date-input"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
            />
            <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>s/d</span>
            <input
              type="date"
              className="reports-date-input"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* 4 Kartu Metrik Utama */}
      <div className="reports-metrics-grid">
        <div className="metric-card">
          <div className="metric-card-label">
            <TrendingUp size={16} color="var(--accent-hover)" />
            <span>Omzet ({summary?.date || 'Hari Ini'})</span>
          </div>
          <div className="metric-card-val metric-card-val--accent">
            {receiptService.formatRupiah(summary?.totalRevenue || 0)}
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-card-label">
            <Receipt size={16} />
            <span>Jumlah Transaksi</span>
          </div>
          <div className="metric-card-val">
            {summary?.totalTransactions || 0} Trx
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-card-label">
            <Coins size={16} color="var(--status-success)" />
            <span>Pendapatan Tunai</span>
          </div>
          <div className="metric-card-val" style={{ color: 'var(--status-success)' }}>
            {receiptService.formatRupiah(summary?.totalCash || 0)}
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-card-label">
            <QrCode size={16} color="var(--status-info)" />
            <span>Pendapatan QRIS</span>
          </div>
          <div className="metric-card-val" style={{ color: 'var(--status-info)' }}>
            {receiptService.formatRupiah(summary?.totalQris || 0)}
          </div>
        </div>
      </div>

      {/* 2-Kolom: Status Shift Kasir & Menu Terlaris */}
      <div className="reports-two-col">
        {/* Card Shift Kasir */}
        <Card elevated>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontWeight: 'var(--weight-bold)', fontSize: 'var(--text-base)' }}>
              <Clock size={18} color="var(--accent-hover)" />
              <span>Sesi Shift Kasir</span>
            </div>
            {currentShift ? (
              <Badge variant="success">Shift Aktif</Badge>
            ) : (
              <Badge variant="warning">Belum Ada Shift</Badge>
            )}
          </div>

          {currentShift ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              <div>Kasir Bertugas: <strong style={{ color: 'var(--text-primary)' }}>{currentShift.cashier_name}</strong></div>
              <div>Mulai: {new Date(currentShift.start_time).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</div>
              <div>Modal Awal: <strong className="font-mono">{receiptService.formatRupiah(currentShift.starting_cash)}</strong></div>

              <div style={{ marginTop: 'var(--space-3)' }}>
                <Button
                  variant="danger"
                  size="md"
                  icon={<StopCircle size={16} />}
                  onClick={() => setIsShiftModalOpen(true)}
                >
                  Tutup Shift Kasir
                </Button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                Buka shift kasir untuk mencatat modal kembalian awal di laci kas dan memantau uang fisik saat toko tutup.
              </p>
              <div style={{ marginTop: 'var(--space-2)' }}>
                <Button
                  variant="primary"
                  size="md"
                  icon={<PlayCircle size={16} />}
                  onClick={() => setIsShiftModalOpen(true)}
                >
                  Buka Shift Kasir Baru
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* 5 Menu Terlaris */}
        <Card elevated>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontWeight: 'var(--weight-bold)', fontSize: 'var(--text-base)' }}>
            <Flame size={18} color="var(--accent-hover)" />
            <span>5 Menu Terlaris Hari Ini</span>
          </div>

          <div className="best-seller-list">
            {summary?.topSellingItems && summary.topSellingItems.length > 0 ? (
              summary.topSellingItems.map((item, idx) => (
                <div key={item.menu_id} className="best-seller-item">
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <div className="best-seller-rank">#{idx + 1}</div>
                    <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                      {item.menu_name}
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--accent-hover)' }}>
                      {item.quantity} porsi
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {receiptService.formatRupiah(item.revenue)}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', padding: 'var(--space-4) 0' }}>
                Belum ada transaksi penjualan hari ini.
              </p>
            )}
          </div>
        </Card>
      </div>

      {/* Riwayat Transaksi Terakhir */}
      <div className="transaction-list-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontWeight: 'var(--weight-bold)', fontSize: 'var(--text-base)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <Receipt size={18} color="var(--accent-hover)" />
            <span>Riwayat Transaksi Penjualan ({transactions.length})</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download size={14} />}
              disabled={transactions.length === 0}
              onClick={handleExportCsv}
            >
              Ekspor CSV
            </Button>
            <Button variant="ghost" size="sm" onClick={loadData}>
              Segarkan
            </Button>
          </div>
        </div>

        {transactions.length === 0 ? (
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', padding: 'var(--space-6) 0', textAlign: 'center' }}>
            Belum ada riwayat transaksi pada rentang tanggal yang dipilih.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="transaction-table">
              <thead>
                <tr>
                  <th>No. Invoice</th>
                  <th>Waktu</th>
                  <th>Tipe Pesanan</th>
                  <th>Metode</th>
                  <th>Status</th>
                  <th>Total Tagihan</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => {
                  const isCancelled = t.status === 'CANCELLED';
                  return (
                    <tr key={t.id} style={isCancelled ? { opacity: 0.6 } : undefined}>
                      <td className="font-mono" style={{ fontWeight: 700, color: isCancelled ? 'var(--text-muted)' : 'var(--accent-hover)', textDecoration: isCancelled ? 'line-through' : 'none' }}>
                        {t.invoice_number}
                      </td>
                      <td>
                        {new Date(t.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td>
                        <Badge variant="default">
                          {t.order_type === 'DINE_IN' ? `Meja ${t.table_number || '-'}` : 'Takeaway'}
                        </Badge>
                      </td>
                      <td>
                        <Badge variant={t.payment_method === 'CASH' ? 'success' : 'accent'}>
                          {t.payment_method}
                        </Badge>
                      </td>
                      <td>
                        <Badge variant={isCancelled ? 'danger' : 'success'}>
                          {isCancelled ? 'DIBATALKAN' : 'SELESAI'}
                        </Badge>
                      </td>
                      <td className="font-mono" style={{ fontWeight: 700, textDecoration: isCancelled ? 'line-through' : 'none' }}>
                        {receiptService.formatRupiah(t.total)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<Printer size={13} />}
                            onClick={() => handleOpenReprint(t.id)}
                          >
                            Struk
                          </Button>
                          {!isCancelled && (
                            <Button
                              variant="danger"
                              size="sm"
                              icon={<Ban size={13} />}
                              onClick={() => handleVoidTransaction(t)}
                              title="Batalkan transaksi (Void) & kembalikan stok"
                            >
                              Void
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Riwayat Tutup Shift Kasir */}
      <div className="transaction-list-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-3)' }}>
          <div style={{ fontWeight: 'var(--weight-bold)', fontSize: 'var(--text-base)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <History size={18} color="var(--accent-hover)" />
            <span>Riwayat Tutup Shift Kasir ({closedShifts.length})</span>
          </div>
        </div>

        {closedShifts.length === 0 ? (
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', padding: 'var(--space-4) 0', textAlign: 'center' }}>
            Belum ada riwayat shift yang ditutup.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="transaction-table">
              <thead>
                <tr>
                  <th>Kasir</th>
                  <th>Waktu Shift</th>
                  <th>Modal Awal</th>
                  <th>Kas Sistem</th>
                  <th>Kas Fisik</th>
                  <th>Selisih</th>
                </tr>
              </thead>
              <tbody>
                {closedShifts.map((s) => {
                  const diff = s.cash_difference ?? 0;
                  return (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 600 }}>{s.cashier_name}</td>
                      <td style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                        {new Date(s.start_time).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        {' → '}
                        {s.end_time ? new Date(s.end_time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'}
                      </td>
                      <td className="font-mono">{receiptService.formatRupiah(s.starting_cash)}</td>
                      <td className="font-mono">{receiptService.formatRupiah(s.expected_cash ?? 0)}</td>
                      <td className="font-mono">{receiptService.formatRupiah(s.actual_cash ?? 0)}</td>
                      <td className="font-mono" style={{ fontWeight: 700, color: diff < 0 ? 'var(--status-danger)' : diff > 0 ? 'var(--status-success)' : 'var(--text-primary)' }}>
                        {diff > 0 ? '+' : ''}{receiptService.formatRupiah(diff)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Shift */}
      <ShiftModal
        isOpen={isShiftModalOpen}
        activeShift={currentShift}
        cashSalesTotal={summary?.totalCash || 0}
        onClose={() => setIsShiftModalOpen(false)}
        onShiftUpdated={loadData}
      />

      {/* Modal Cetak Ulang Struk */}
      {reprintModalData && (
        <div className="shift-modal-overlay" onClick={() => setReprintModalData(null)}>
          <div className="shift-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="shift-modal-header">
              <span style={{ fontWeight: 'bold' }}>Cetak Ulang Struk Transaksi</span>
              <button 
                type="button" 
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                onClick={() => setReprintModalData(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="shift-modal-body">
              <ThermalReceipt58
                transaction={reprintModalData.transaction}
                items={reprintModalData.items}
              />
            </div>
            <div className="shift-modal-footer" style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <Button
                variant="primary"
                size="md"
                fullWidth
                icon={<Printer size={16} />}
                onClick={() => receiptService.triggerPrint()}
              >
                Cetak Struk Thermal
              </Button>
              {bluetoothPrinterService.isSupported() && (
                <Button
                  variant="secondary"
                  size="md"
                  icon={<Bluetooth size={16} />}
                  onClick={async () => {
                    try {
                      if (!bluetoothPrinterService.isConnected()) {
                        await bluetoothPrinterService.connect();
                      }
                      const profile = await settingsRepository.getStoreProfile();
                      await bluetoothPrinterService.printReceipt(
                        reprintModalData.transaction,
                        reprintModalData.items,
                        profile
                      );
                    } catch (err) {
                      alert(err instanceof Error ? err.message : 'Gagal mencetak via Bluetooth');
                    }
                  }}
                >
                  Cetak BT
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
