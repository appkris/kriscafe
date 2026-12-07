import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { 
  Sliders, 
  Store, 
  KeyRound, 
  Database, 
  Save, 
  RefreshCw, 
  Check, 
  ShieldCheck, 
  HardDrive,
  QrCode,
  Upload,
  Trash2,
  Download
} from 'lucide-react';
import { db } from '../../db';
import { resetDatabaseToDefaults } from '../../db/seed';
import { useAuthStore } from '../../store/authStore';
import { useConfirmStore } from '../../store/confirmStore';
import './AdminSettingsView.css';

export const AdminSettingsView: React.FC = () => {
  const { getStoredPins, changePin } = useAuthStore();

  // Profil Kafe State
  const [storeName, setStoreName] = useState<string>('KrisCafe');
  const [storeTagline, setStoreTagline] = useState<string>('Kantin & Cafe Sederhana');
  const [storeAddress, setStoreAddress] = useState<string>('Kantin Sentral Lt. 1, Blok B-08');
  const [storePhone, setStorePhone] = useState<string>('081234567890');
  const [receiptFooter, setReceiptFooter] = useState<string>('Terima kasih atas kunjungannya!');
  const [qrisImage, setQrisImage] = useState<string>('');
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  // PIN Management State
  const [cashierPin, setCashierPin] = useState<string>('1234');
  const [adminPin, setAdminPin] = useState<string>('8888');
  const [pinSavedMsg, setPinSavedMsg] = useState<string | null>(null);

  // Database Reset State
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  // Live Counts from IndexedDB
  const menuCount = useLiveQuery(() => db.menus.count(), []);
  const categoryCount = useLiveQuery(() => db.categories.count(), []);
  const transactionCount = useLiveQuery(() => db.transactions.count(), []);

  // Ambil pengaturan saat komponen dimuat
  useEffect(() => {
    let isMounted = true;

    const loadSettings = async () => {
      const name = await db.settings.get('store_name');
      const tagline = await db.settings.get('store_tagline');
      const address = await db.settings.get('store_address');
      const phone = await db.settings.get('store_phone');
      const footer = await db.settings.get('receipt_footer');
      const qris = await db.settings.get('qris_image');
      const pins = await getStoredPins();

      if (!isMounted) return;

      if (name) setStoreName(name.value);
      if (tagline) setStoreTagline(tagline.value);
      if (address) setStoreAddress(address.value);
      if (phone) setStorePhone(phone.value);
      if (footer) setReceiptFooter(footer.value);
      if (qris) setQrisImage(qris.value);

      setCashierPin(pins.cashierPin);
      setAdminPin(pins.adminPin);
    };

    loadSettings();

    return () => {
      isMounted = false;
    };
  }, [getStoredPins]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await db.settings.put({ key: 'store_name', value: storeName });
    await db.settings.put({ key: 'store_tagline', value: storeTagline });
    await db.settings.put({ key: 'store_address', value: storeAddress });
    await db.settings.put({ key: 'store_phone', value: storePhone });
    await db.settings.put({ key: 'receipt_footer', value: receiptFooter });
    await db.settings.put({ key: 'qris_image', value: qrisImage });

    setProfileSavedMsg('✅ Profil kafe, QRIS & format struk berhasil disimpan!');
    setTimeout(() => setProfileSavedMsg(null), 3000);
  };

  const handleSavePins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cashierPin.length !== 4 || !/^\d{4}$/.test(cashierPin)) {
      setPinSavedMsg('❌ PIN Kasir harus berupa 4 digit angka!');
      return;
    }
    if (adminPin.length !== 4 || !/^\d{4}$/.test(adminPin)) {
      setPinSavedMsg('❌ PIN Admin harus berupa 4 digit angka!');
      return;
    }

    await changePin('CASHIER', cashierPin);
    await changePin('ADMIN', adminPin);

    setPinSavedMsg('✅ PIN Kasir & Admin berhasil diperbarui!');
    setTimeout(() => setPinSavedMsg(null), 3000);
  };

  const handleResetData = async () => {
    useConfirmStore.getState().showConfirm({
      title: 'Reset Menu ke Data Demo?',
      message: 'Apakah Anda yakin ingin memulihkan menu dan kategori bawaan KrisCafe? Data transaksi penjualan tetap aman.',
      confirmText: 'Ya, Pulihkan',
      cancelText: 'Batal',
      variant: 'warning',
      onConfirm: async () => {
        setIsResetting(true);
        await resetDatabaseToDefaults();
        setIsResetting(false);
        setResetSuccessMsg('✅ Data demo menu & kategori berhasil dipulihkan!');
        setTimeout(() => setResetSuccessMsg(null), 3000);
      }
    });
  };

  const handleExportBackup = async () => {
    try {
      const [categories, menus, transactions, transaction_items, cashier_shifts, settings, held_orders] =
        await Promise.all([
          db.categories.toArray(),
          db.menus.toArray(),
          db.transactions.toArray(),
          db.transaction_items.toArray(),
          db.cashier_shifts.toArray(),
          db.settings.toArray(),
          db.held_orders.toArray()
        ]);

      const payload = {
        app: 'KrisCafePOS',
        schemaVersion: 2,
        exportedAt: new Date().toISOString(),
        tables: {
          categories,
          menus,
          transactions,
          transaction_items,
          cashier_shifts,
          settings,
          held_orders
        }
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kriscafe-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setBackupMsg('✅ File backup JSON berhasil diunduh!');
      setTimeout(() => setBackupMsg(null), 3500);
    } catch (err) {
      console.error('Export backup error:', err);
      setBackupMsg('❌ Gagal membuat file backup.');
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (parsed?.app !== 'KrisCafePOS' || !parsed?.tables) {
          setBackupMsg('❌ Format file backup tidak valid untuk KrisCafe POS.');
          return;
        }

        useConfirmStore.getState().showConfirm({
          title: 'Pulihkan Data dari Backup?',
          message: `Seluruh data saat ini akan diganti dengan data dari file backup (${parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('id-ID') : 'tanpa tanggal'}). Lanjutkan?`,
          confirmText: 'Ya, Pulihkan Backup',
          cancelText: 'Batal',
          variant: 'danger',
          onConfirm: async () => {
            const t = parsed.tables;
            await db.transaction(
              'rw',
              [db.categories, db.menus, db.transactions, db.transaction_items, db.cashier_shifts, db.settings, db.held_orders],
              async () => {
                await Promise.all([
                  db.categories.clear(),
                  db.menus.clear(),
                  db.transactions.clear(),
                  db.transaction_items.clear(),
                  db.cashier_shifts.clear(),
                  db.settings.clear(),
                  db.held_orders.clear()
                ]);
                if (Array.isArray(t.categories) && t.categories.length) await db.categories.bulkPut(t.categories);
                if (Array.isArray(t.menus) && t.menus.length) await db.menus.bulkPut(t.menus);
                if (Array.isArray(t.transactions) && t.transactions.length) await db.transactions.bulkPut(t.transactions);
                if (Array.isArray(t.transaction_items) && t.transaction_items.length) await db.transaction_items.bulkPut(t.transaction_items);
                if (Array.isArray(t.cashier_shifts) && t.cashier_shifts.length) await db.cashier_shifts.bulkPut(t.cashier_shifts);
                if (Array.isArray(t.settings) && t.settings.length) await db.settings.bulkPut(t.settings);
                if (Array.isArray(t.held_orders) && t.held_orders.length) await db.held_orders.bulkPut(t.held_orders);
              }
            );
            setBackupMsg('✅ Data berhasil dipulihkan dari file backup!');
            setTimeout(() => setBackupMsg(null), 4000);
          }
        });
      } catch {
        setBackupMsg('❌ File JSON rusak atau tidak dapat dibaca.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="admin-settings-container">
      {/* Header View */}
      <div className="admin-settings-header">
        <h1 className="admin-settings-title">
          <Sliders size={26} color="var(--accent-hover)" />
          Pengaturan Sistem & Otoritas Admin
        </h1>
        <p className="admin-settings-subtitle">
          Kelola profil kafe, struk belanja, keamanan PIN staf, serta informasi database offline-first.
        </p>
      </div>

      <div className="admin-cards-grid">
        {/* Card 1: Profil Kafe & Struk */}
        <div className="admin-card">
          <div className="admin-card-header">
            <div className="admin-card-icon">
              <Store size={20} />
            </div>
            <div>
              <h2 className="admin-card-title">Profil Kafe & Format Struk</h2>
              <p className="admin-card-desc">Informasi ini akan tercetak otomatis pada struk thermal dan WhatsApp</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="admin-form-grid">
            <div className="admin-form-group">
              <label className="admin-form-label" htmlFor="inputStoreName">Nama Kafe / Usaha</label>
              <input
                id="inputStoreName"
                className="admin-form-input"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                required
              />
            </div>

            <div className="admin-form-group">
              <label className="admin-form-label" htmlFor="inputStoreTagline">Slogan / Tagline</label>
              <input
                id="inputStoreTagline"
                className="admin-form-input"
                value={storeTagline}
                onChange={(e) => setStoreTagline(e.target.value)}
              />
            </div>

            <div className="admin-form-group">
              <label className="admin-form-label" htmlFor="inputStorePhone">Nomor WhatsApp Kasir / Kafe</label>
              <input
                id="inputStorePhone"
                type="tel"
                className="admin-form-input"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="0812xxxx"
                required
              />
            </div>

            <div className="admin-form-group">
              <label className="admin-form-label" htmlFor="inputStoreAddress">Alamat Kafe</label>
              <input
                id="inputStoreAddress"
                className="admin-form-input"
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                placeholder="Lokasi gerai / kantin"
                required
              />
            </div>

            <div className="admin-form-group admin-form-group--full">
              <label className="admin-form-label" htmlFor="inputReceiptFooter">Pesan Kaki Struk (Receipt Footer)</label>
              <textarea
                id="inputReceiptFooter"
                className="admin-form-textarea"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                placeholder="Contoh: Terima kasih atas kunjungannya!"
              />
            </div>

            <div className="admin-form-group admin-form-group--full">
              <label className="admin-form-label">Gambar QRIS Statis Kafe (Opsional)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                {qrisImage ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', backgroundColor: 'var(--bg-surface-elevated)', padding: 'var(--space-2)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                    <img
                      src={qrisImage}
                      alt="QRIS Toko"
                      style={{ width: 72, height: 72, objectFit: 'contain', background: '#fff', borderRadius: 6 }}
                    />
                    <button
                      type="button"
                      className="admin-btn-save"
                      style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: '#F87171', borderColor: 'rgba(239,68,68,0.3)', padding: '6px 12px', fontSize: 'var(--text-xs)' }}
                      onClick={() => setQrisImage('')}
                    >
                      <Trash2 size={14} /> Hapus QRIS
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                    <QrCode size={20} />
                    <span>Belum ada gambar QRIS khusus (menggunakan QR default saat checkout)</span>
                  </div>
                )}

                <label
                  htmlFor="inputQrisUpload"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text-primary)',
                    fontSize: 'var(--text-xs)',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <Upload size={14} />
                  <span>{qrisImage ? 'Ganti Gambar QRIS' : 'Upload Gambar QRIS'}</span>
                  <input
                    id="inputQrisUpload"
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setQrisImage(reader.result);
                        }
                      };
                      reader.readAsDataURL(file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            {profileSavedMsg && (
              <div style={{ gridColumn: '1 / -1', color: 'var(--status-success)', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                {profileSavedMsg}
              </div>
            )}

            <button type="submit" className="admin-btn-save">
              <Save size={16} /> Simpan Profil Kafe
            </button>
          </form>
        </div>

        {/* Card 2: Keamanan PIN Akses */}
        <div className="admin-card">
          <div className="admin-card-header">
            <div className="admin-card-icon" style={{ backgroundColor: 'rgba(234, 179, 8, 0.15)', color: 'var(--status-warning)' }}>
              <KeyRound size={20} />
            </div>
            <div>
              <h2 className="admin-card-title">Keamanan PIN Akses (Kasir & Admin)</h2>
              <p className="admin-card-desc">Gunakan 4 digit angka untuk masing-masing peran saat login di layar awal</p>
            </div>
          </div>

          <form onSubmit={handleSavePins} className="admin-form-grid">
            <div className="admin-form-group">
              <label className="admin-form-label" htmlFor="inputCashierPin">
                <span>PIN Kasir (Area Kasir Saja)</span>
                <span style={{ color: 'var(--accent-hover)', fontFamily: 'var(--font-mono)' }}>Aktif: {cashierPin}</span>
              </label>
              <input
                id="inputCashierPin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                className="admin-form-input"
                style={{ textAlign: 'center', letterSpacing: '4px', fontFamily: 'var(--font-mono)' }}
                value={cashierPin}
                onChange={(e) => setCashierPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                required
              />
            </div>

            <div className="admin-form-group">
              <label className="admin-form-label" htmlFor="inputAdminPin">
                <span>PIN Admin (Akses Penuh)</span>
                <span style={{ color: 'var(--status-warning)', fontFamily: 'var(--font-mono)' }}>Aktif: {adminPin}</span>
              </label>
              <input
                id="inputAdminPin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                className="admin-form-input"
                style={{ textAlign: 'center', letterSpacing: '4px', fontFamily: 'var(--font-mono)' }}
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                required
              />
            </div>

            {pinSavedMsg && (
              <div style={{
                gridColumn: '1 / -1',
                color: pinSavedMsg.startsWith('✅') ? 'var(--status-success)' : 'var(--status-danger)',
                fontSize: 'var(--text-xs)',
                fontWeight: 600
              }}>
                {pinSavedMsg}
              </div>
            )}

            <button type="submit" className="admin-btn-save">
              <ShieldCheck size={16} /> Simpan Perubahan PIN
            </button>
          </form>
        </div>

        {/* Card 3: Status Sistem & Database Offline */}
        <div className="admin-card">
          <div className="admin-card-header">
            <div className="admin-card-icon" style={{ backgroundColor: 'rgba(34, 197, 94, 0.15)', color: 'var(--status-success)' }}>
              <Database size={20} />
            </div>
            <div>
              <h2 className="admin-card-title">Informasi Sistem & Database Offline-First</h2>
              <p className="admin-card-desc">Semua data tersimpan aman secara lokal di perangkat kasir via IndexedDB</p>
            </div>
          </div>

          <div className="admin-system-stats">
            <div className="admin-stat-box">
              <span className="admin-stat-num">{categoryCount ?? '...'}</span>
              <span className="admin-stat-label">Kategori Menu</span>
            </div>
            <div className="admin-stat-box">
              <span className="admin-stat-num">{menuCount ?? '...'}</span>
              <span className="admin-stat-label">Total Menu Terdaftar</span>
            </div>
            <div className="admin-stat-box">
              <span className="admin-stat-num">{transactionCount ?? '...'}</span>
              <span className="admin-stat-label">Transaksi Tersimpan</span>
            </div>
            <div className="admin-stat-box">
              <span className="admin-stat-num" style={{ color: 'var(--status-success)', fontSize: 'var(--text-base)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Check size={16} /> Offline Ready
              </span>
              <span className="admin-stat-label">PWA Service Worker Aktif</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap', marginTop: 'var(--space-2)' }}>
            <button
              type="button"
              className="admin-btn-save"
              onClick={handleExportBackup}
            >
              <Download size={15} />
              Export Backup (.json)
            </button>

            <label
              htmlFor="inputRestoreBackup"
              className="admin-btn-save"
              style={{ backgroundColor: 'var(--bg-surface-elevated)', color: 'var(--text-primary)', borderColor: 'var(--border-strong)', cursor: 'pointer' }}
            >
              <Upload size={15} />
              Restore Backup (.json)
              <input
                id="inputRestoreBackup"
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={handleImportBackup}
              />
            </label>

            <button
              type="button"
              className="admin-btn-save"
              style={{ backgroundColor: 'var(--bg-surface-elevated)', color: 'var(--text-secondary)', borderColor: 'var(--border-strong)' }}
              onClick={handleResetData}
              disabled={isResetting}
            >
              <RefreshCw size={15} className={isResetting ? 'spin' : ''} />
              {isResetting ? 'Memulihkan Data...' : 'Reset Menu ke Data Demo Awal'}
            </button>
          </div>

          {backupMsg && (
            <div style={{ color: backupMsg.startsWith('✅') ? 'var(--status-success)' : 'var(--status-danger)', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
              {backupMsg}
            </div>
          )}

          {resetSuccessMsg && (
            <div style={{ color: 'var(--status-success)', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
              {resetSuccessMsg}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: 'var(--text-muted)' }}>
            <HardDrive size={13} />
            <span>KrisCafe Engine v1.0.0 • SQLite/Capacitor Native Bridge Ready • Dexie 4.0</span>
          </div>
        </div>
      </div>
    </div>
  );
};
