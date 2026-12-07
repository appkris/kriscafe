import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { 
  ShoppingBag, 
  Trash2, 
  Plus, 
  Minus, 
  Utensils, 
  Package, 
  ArrowRight,
  X,
  PauseCircle,
  FolderOpen,
  Tag
} from 'lucide-react';
import { db } from '../../db';
import type { DiscountType, HeldOrder } from '../../types/database';
import { useCartStore } from '../../store/cartStore';
import { useConfirmStore } from '../../store/confirmStore';
import { Button } from '../common/Button';
import './CartSidebar.css';

interface CartSidebarProps {
  onProceedToCheckout: () => void;
}

export const CartSidebar: React.FC<CartSidebarProps> = ({ onProceedToCheckout }) => {
  const {
    items,
    orderType,
    tableNumber,
    customerName,
    discountType,
    discountValue,
    isMobileCartOpen,
    removeItem,
    updateQuantity,
    setOrderType,
    setDiscount,
    setIsMobileCartOpen,
    loadFromHeldOrder,
    clearCart,
    getSubtotal,
    getDiscountAmount,
    getTotal,
    getTotalItems
  } = useCartStore();

  const showConfirm = useConfirmStore((s) => s.showConfirm);
  const heldOrders = useLiveQuery(() => db.held_orders.orderBy('created_at').reverse().toArray(), []) || [];

  const [showDiscountBox, setShowDiscountBox] = useState(false);
  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  const [holdLabelInput, setHoldLabelInput] = useState('');
  const [isHeldListOpen, setIsHeldListOpen] = useState(false);

  const subtotal = getSubtotal();
  const discountAmount = getDiscountAmount();
  const total = getTotal();
  const totalItems = getTotalItems();

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(val);
  };

  const handleClearCart = () => {
    if (items.length === 0) return;
    showConfirm({
      title: 'Kosongkan Pesanan?',
      message: 'Apakah Anda yakin ingin menghapus seluruh item pesanan di keranjang kasir?',
      confirmText: 'Ya, Kosongkan',
      cancelText: 'Batal',
      variant: 'danger',
      onConfirm: () => {
        clearCart();
        setShowDiscountBox(false);
      }
    });
  };

  const handleOpenHoldModal = () => {
    if (items.length === 0) return;
    const defaultLabel =
      customerName.trim() ||
      (orderType === 'DINE_IN' ? `Meja ${tableNumber || '01'}` : `Takeaway ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`);
    setHoldLabelInput(defaultLabel);
    setIsHoldModalOpen(true);
  };

  const handleConfirmHoldOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    const label = holdLabelInput.trim() || `Pesanan ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
    const newHeld: HeldOrder = {
      id: `hold-${Date.now()}`,
      label,
      order_type: orderType,
      table_number: tableNumber,
      customer_name: customerName,
      discount_type: discountType,
      discount_value: discountValue,
      items: [...items],
      created_at: new Date().toISOString()
    };
    await db.held_orders.add(newHeld);
    clearCart();
    setShowDiscountBox(false);
    setIsHoldModalOpen(false);
  };

  const handleResumeHeldOrder = async (order: HeldOrder) => {
    const applyOrder = async () => {
      loadFromHeldOrder(order);
      await db.held_orders.delete(order.id);
      setIsHeldListOpen(false);
    };

    if (items.length > 0) {
      showConfirm({
        title: 'Ganti Pesanan Aktif?',
        message: `Keranjang saat ini masih berisi ${totalItems} item. Muat pesanan "${order.label}" dan timpa keranjang saat ini?`,
        confirmText: 'Ya, Muat Pesanan',
        cancelText: 'Batal',
        variant: 'warning',
        onConfirm: applyOrder
      });
    } else {
      await applyOrder();
    }
  };

  const handleDeleteHeldOrder = async (orderId: string) => {
    await db.held_orders.delete(orderId);
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isMobileCartOpen && (
        <div 
          className="mobile-cart-overlay" 
          onClick={() => setIsMobileCartOpen(false)} 
        />
      )}

      {/* Main Sidebar */}
      <aside className={`cart-sidebar ${isMobileCartOpen ? 'cart-sidebar--mobile-open' : ''}`}>
        {/* Cart Header */}
        <div className="cart-header">
          <div className="cart-header-top">
            <div className="cart-title">
              <ShoppingBag size={18} color="var(--accent-hover)" />
              <span>Pesanan Kasir</span>
              {totalItems > 0 && (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  ({totalItems} item)
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              {heldOrders.length > 0 && (
                <button
                  type="button"
                  className="cart-held-badge-btn"
                  onClick={() => setIsHeldListOpen(true)}
                  title="Lihat pesanan tersimpan (Open Bill)"
                >
                  <FolderOpen size={13} />
                  <span>Tersimpan ({heldOrders.length})</span>
                </button>
              )}

              {items.length > 0 && (
                <button
                  type="button"
                  className="cart-clear-btn"
                  onClick={handleClearCart}
                  title="Kosongkan pesanan"
                >
                  <Trash2 size={13} />
                  <span>Reset</span>
                </button>
              )}

              {/* Close button on mobile */}
              <button
                type="button"
                className="cart-close-mobile-btn"
                onClick={() => setIsMobileCartOpen(false)}
                title="Tutup Keranjang"
                aria-label="Tutup Keranjang"
              >
                <X size={16} />
                <span>Tutup</span>
              </button>
            </div>
          </div>

          {/* Dine-In vs Takeaway Toggle */}
          <div className="order-type-toggle">
            <button
              type="button"
              className={`order-type-btn ${orderType === 'DINE_IN' ? 'order-type-btn--active' : ''}`}
              onClick={() => setOrderType('DINE_IN')}
            >
              <Utensils size={14} />
              <span>Dine-In</span>
            </button>
            <button
              type="button"
              className={`order-type-btn ${orderType === 'TAKEAWAY' ? 'order-type-btn--active' : ''}`}
              onClick={() => setOrderType('TAKEAWAY')}
            >
              <Package size={14} />
              <span>Takeaway</span>
            </button>
          </div>
        </div>

        {/* Cart Items List */}
        <div className="cart-items-list">
          {items.length === 0 ? (
            <div className="cart-empty-state">
              <ShoppingBag size={40} strokeWidth={1.2} />
              <div>
                <div style={{ fontWeight: 'var(--weight-semibold)', color: 'var(--text-secondary)' }}>
                  Keranjang Kosong
                </div>
                <div style={{ fontSize: 'var(--text-xs)' }}>
                  Sentuh kartu menu di samping untuk menambahkan item.
                </div>
              </div>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="cart-item-card">
                <div className="cart-item-info">
                  <div>
                    <div className="cart-item-name">{item.name}</div>
                    <div className="cart-item-unit-price">{formatRupiah(item.price)}</div>
                    {item.notes && (
                      <div className="cart-item-notes">{item.notes}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="cart-item-remove-btn"
                    onClick={() => removeItem(item.id)}
                    title="Hapus menu ini"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="cart-item-controls">
                  <span className="cart-item-subtotal">
                    {formatRupiah(item.price * item.quantity)}
                  </span>

                  {/* Quantity Stepper */}
                  <div className="qty-counter">
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      title="Kurangi pesanan"
                      aria-label="Kurangi pesanan"
                    >
                      <Minus size={13} />
                    </button>
                    <span className="qty-number">{item.quantity}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      title="Tambah pesanan"
                      aria-label="Tambah pesanan"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart Footer / Checkout Trigger */}
        <div className="cart-footer">
          {/* Toggle & Input Diskon */}
          {items.length > 0 && (
            <div className="cart-discount-section">
              {!showDiscountBox && discountAmount === 0 ? (
                <button
                  type="button"
                  className="cart-discount-toggle-btn"
                  onClick={() => setShowDiscountBox(true)}
                >
                  <Tag size={13} />
                  <span>+ Tambah Diskon</span>
                </button>
              ) : (
                <div className="cart-discount-box">
                  <div className="cart-discount-type-group">
                    <button
                      type="button"
                      className={`cart-discount-type-btn ${discountType === 'NOMINAL' ? 'active' : ''}`}
                      onClick={() => setDiscount('NOMINAL', discountValue)}
                    >
                      Rp
                    </button>
                    <button
                      type="button"
                      className={`cart-discount-type-btn ${discountType === 'PERCENT' ? 'active' : ''}`}
                      onClick={() => setDiscount('PERCENT', Math.min(100, discountValue))}
                    >
                      %
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={discountType === 'PERCENT' ? 100 : subtotal}
                    className="cart-discount-input"
                    placeholder={discountType === 'PERCENT' ? '0 - 100%' : 'Nominal Rp'}
                    value={discountValue || ''}
                    onChange={(e) => setDiscount(discountType as DiscountType, Number(e.target.value) || 0)}
                  />
                  <button
                    type="button"
                    className="cart-discount-clear-btn"
                    onClick={() => {
                      setDiscount('NOMINAL', 0);
                      setShowDiscountBox(false);
                    }}
                    title="Hapus Diskon"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="cart-summary-line">
            <span className="cart-summary-label">Subtotal</span>
            <span className="cart-summary-val">{formatRupiah(subtotal)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="cart-summary-line">
              <span className="cart-summary-label" style={{ color: 'var(--status-success)' }}>
                Diskon {discountType === 'PERCENT' ? `(${Math.min(100, discountValue)}%)` : ''}
              </span>
              <span className="cart-summary-val" style={{ color: 'var(--status-success)' }}>
                -{formatRupiah(discountAmount)}
              </span>
            </div>
          )}
          <div className="cart-summary-line cart-summary-line--total">
            <span className="cart-summary-label">Total Tagihan</span>
            <span className="cart-summary-val total-amount">{formatRupiah(total)}</span>
          </div>

          <div className="cart-footer-actions">
            {items.length > 0 && (
              <Button
                variant="secondary"
                size="lg"
                onClick={handleOpenHoldModal}
                icon={<PauseCircle size={18} />}
                title="Simpan pesanan sementara (Open Bill)"
              >
                Simpan
              </Button>
            )}
            <Button
              variant="primary"
              size="lg"
              disabled={items.length === 0}
              onClick={() => {
                setIsMobileCartOpen(false);
                onProceedToCheckout();
              }}
              icon={<ArrowRight size={18} />}
              style={{ flex: 1 }}
            >
              Bayar ({totalItems})
            </Button>
          </div>
        </div>
      </aside>

      {/* Modal Simpan Pesanan Sementara (Hold Order) */}
      {isHoldModalOpen && (
        <div className="cart-modal-overlay" onClick={() => setIsHoldModalOpen(false)}>
          <div className="cart-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="cart-modal-header">
              <span>Simpan Pesanan Sementara</span>
              <button type="button" className="cart-modal-close" onClick={() => setIsHoldModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmHoldOrder} className="cart-modal-body">
              <label className="cart-modal-label" htmlFor="inputHoldLabel">
                Label / Nama Meja atau Pelanggan
              </label>
              <input
                id="inputHoldLabel"
                type="text"
                className="cart-modal-input"
                value={holdLabelInput}
                onChange={(e) => setHoldLabelInput(e.target.value)}
                placeholder="Contoh: Meja 04 / Mas Budi"
                autoFocus
              />
              <div className="cart-modal-actions">
                <Button variant="ghost" size="md" type="button" onClick={() => setIsHoldModalOpen(false)}>
                  Batal
                </Button>
                <Button variant="primary" size="md" type="submit" icon={<PauseCircle size={16} />}>
                  Simpan ke Daftar
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Daftar Pesanan Tersimpan (Open Bills) */}
      {isHeldListOpen && (
        <div className="cart-modal-overlay" onClick={() => setIsHeldListOpen(false)}>
          <div className="cart-modal-card cart-modal-card--wide" onClick={(e) => e.stopPropagation()}>
            <div className="cart-modal-header">
              <span>Pesanan Tersimpan ({heldOrders.length})</span>
              <button type="button" className="cart-modal-close" onClick={() => setIsHeldListOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="cart-modal-body">
              {heldOrders.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', textAlign: 'center', margin: 'var(--space-4) 0' }}>
                  Belum ada pesanan yang disimpan sementara.
                </p>
              ) : (
                <div className="held-orders-list">
                  {heldOrders.map((order) => {
                    const orderSub = order.items.reduce((s, it) => s + it.price * it.quantity, 0);
                    return (
                      <div key={order.id} className="held-order-card">
                        <div className="held-order-info">
                          <div className="held-order-title">{order.label}</div>
                          <div className="held-order-meta">
                            {order.order_type === 'DINE_IN' ? 'Dine-In' : 'Takeaway'} • {order.items.reduce((s, i) => s + i.quantity, 0)} item •{' '}
                            {new Date(order.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          <div className="held-order-price">{formatRupiah(orderSub)}</div>
                        </div>
                        <div className="held-order-actions">
                          <Button variant="primary" size="sm" onClick={() => handleResumeHeldOrder(order)}>
                            Muat
                          </Button>
                          <button
                            type="button"
                            className="held-order-delete-btn"
                            onClick={() => handleDeleteHeldOrder(order.id)}
                            title="Hapus pesanan tersimpan"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Cart Bar (Khusus Layar HP Standar) */}
      {totalItems > 0 && !isMobileCartOpen && (
        <div 
          className="mobile-cart-floating-bar"
          onClick={() => setIsMobileCartOpen(true)}
          role="button"
          tabIndex={0}
          id="btn-mobile-cart-floating"
          title="Buka Pesanan Kasir"
        >
          <div className="mobile-cart-floating-left">
            <div className="mobile-cart-floating-icon">
              <ShoppingBag size={18} />
              <span className="mobile-cart-floating-count">{totalItems}</span>
            </div>
            <div className="mobile-cart-floating-price-wrap">
              <span className="mobile-cart-floating-label">{orderType === 'DINE_IN' ? 'Dine-In' : 'Takeaway'}</span>
              <span className="mobile-cart-floating-total">{formatRupiah(total)}</span>
            </div>
          </div>

          <div className="mobile-cart-floating-cta">
            <span>Lihat Pesanan</span>
            <ArrowRight size={16} />
          </div>
        </div>
      )}
    </>
  );
};
