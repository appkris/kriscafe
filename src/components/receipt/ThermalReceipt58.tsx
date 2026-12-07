import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Transaction, TransactionItem } from '../../types/database';
import { settingsRepository, DEFAULT_STORE_PROFILE } from '../../db/repositories/settingsRepository';
import { receiptService } from '../../services/receiptService';
import './ThermalReceipt58.css';

interface ThermalReceiptProps {
  transaction: Transaction;
  items: TransactionItem[];
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
  receiptFooter?: string;
}

export const ThermalReceipt58: React.FC<ThermalReceiptProps> = ({
  transaction,
  items,
  storeName,
  storeAddress,
  storePhone,
  receiptFooter
}) => {
  const profile = useLiveQuery(() => settingsRepository.getStoreProfile(), []);

  const displayName = (storeName || profile?.storeName || DEFAULT_STORE_PROFILE.storeName).toUpperCase();
  const displayAddress = storeAddress || profile?.storeAddress || DEFAULT_STORE_PROFILE.storeAddress;
  const displayPhone = storePhone || profile?.storePhone || DEFAULT_STORE_PROFILE.storePhone;
  const displayFooter = receiptFooter || profile?.receiptFooter || DEFAULT_STORE_PROFILE.receiptFooter;

  const formattedDate = new Date(transaction.created_at).toLocaleString('id-ID', {
    dateStyle: 'short',
    timeStyle: 'short'
  });

  return (
    <div id="thermal-receipt-print-area" className="thermal-receipt-container">
      {/* Header Struk */}
      <div className="receipt-header">
        <div className="receipt-store-title">{displayName}</div>
        <div className="receipt-store-sub">{displayAddress}</div>
        <div className="receipt-store-sub">Telp: {displayPhone}</div>
      </div>

      <hr className="receipt-divider" />

      {/* Info Transaksi */}
      <div className="receipt-meta-row">
        <span>Invoice:</span>
        <span style={{ fontWeight: 700 }}>{transaction.invoice_number}</span>
      </div>
      <div className="receipt-meta-row">
        <span>Waktu:</span>
        <span>{formattedDate}</span>
      </div>
      <div className="receipt-meta-row">
        <span>Kasir:</span>
        <span>{transaction.cashier_name}</span>
      </div>
      <div className="receipt-meta-row">
        <span>Tipe:</span>
        <span>
          {transaction.order_type === 'DINE_IN' 
            ? `Dine-In (Meja ${transaction.table_number || '-'})` 
            : 'Takeaway'}
        </span>
      </div>

      <hr className="receipt-divider" />

      {/* Rincian Item */}
      <div className="receipt-items-table">
        {items.map((item) => (
          <div key={item.id} style={{ marginBottom: 6 }}>
            <div className="receipt-item-title-row">
              <span>{item.quantity}x {item.menu_name}</span>
              <span>{receiptService.formatRupiah(item.item_subtotal)}</span>
            </div>
            {item.notes && (
              <div className="receipt-item-notes">↳ {item.notes}</div>
            )}
          </div>
        ))}
      </div>

      <hr className="receipt-divider" />

      {/* Rangkuman Pembayaran */}
      {transaction.discount > 0 && (
        <>
          <div className="receipt-summary-row">
            <span>Subtotal</span>
            <span>{receiptService.formatRupiah(transaction.subtotal)}</span>
          </div>
          <div className="receipt-summary-row">
            <span>Diskon</span>
            <span>-{receiptService.formatRupiah(transaction.discount)}</span>
          </div>
        </>
      )}
      <div className="receipt-summary-row receipt-summary-total">
        <span>TOTAL</span>
        <span>{receiptService.formatRupiah(transaction.total)}</span>
      </div>
      <div className="receipt-summary-row">
        <span>Bayar ({transaction.payment_method})</span>
        <span>{receiptService.formatRupiah(transaction.amount_paid)}</span>
      </div>
      <div className="receipt-summary-row" style={{ fontWeight: 700 }}>
        <span>KEMBALIAN</span>
        <span>{receiptService.formatRupiah(transaction.change_due)}</span>
      </div>

      <hr className="receipt-divider" />

      {/* Footer */}
      <div className="receipt-footer-text">
        <div>{displayFooter}</div>
        <div style={{ marginTop: 2 }}>Selamat menikmati hidangan kami.</div>
      </div>
    </div>
  );
};
