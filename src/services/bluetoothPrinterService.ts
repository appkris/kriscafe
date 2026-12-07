import type { Transaction, TransactionItem } from '../types/database';
import type { StoreProfile } from '../db/repositories/settingsRepository';

const KNOWN_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2'
];

// Minimal Web Bluetooth type definitions for TypeScript
interface BleCharacteristic {
  properties: {
    write: boolean;
    writeWithoutResponse: boolean;
  };
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
  writeValue: (data: BufferSource) => Promise<void>;
}

interface BleService {
  getCharacteristics: () => Promise<BleCharacteristic[]>;
}

interface BleGattServer {
  connected: boolean;
  connect: () => Promise<BleGattServer>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BleService[]>;
}

interface BleDevice {
  name?: string;
  gatt?: BleGattServer;
  addEventListener: (event: string, listener: () => void) => void;
}

class BluetoothPrinterService {
  private device: BleDevice | null = null;
  private characteristic: BleCharacteristic | null = null;

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.characteristic);
  }

  getDeviceName(): string | null {
    return this.device?.name || null;
  }

  async connect(): Promise<string> {
    if (!this.isSupported()) {
      throw new Error('Browser/perangkat ini belum mendukung Web Bluetooth. Gunakan dialog cetak standar.');
    }

    const nav = navigator as unknown as {
      bluetooth: {
        requestDevice: (opts: {
          acceptAllDevices?: boolean;
          optionalServices?: string[];
        }) => Promise<BleDevice>;
      };
    };

    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: KNOWN_PRINTER_SERVICES
    });

    if (!device.gatt) {
      throw new Error('Perangkat Bluetooth tidak memiliki GATT server.');
    }

    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();

    let writableChar: BleCharacteristic | null = null;
    for (const service of services) {
      try {
        const chars = await service.getCharacteristics();
        for (const ch of chars) {
          if (ch.properties.writeWithoutResponse || ch.properties.write) {
            writableChar = ch;
            break;
          }
        }
        if (writableChar) break;
      } catch {
        // Lewati service yang tidak dapat diakses
      }
    }

    if (!writableChar) {
      server.disconnect();
      throw new Error('Tidak ditemukan karakteristik tulis ESC/POS pada printer ini.');
    }

    device.addEventListener('gattserverdisconnected', () => {
      this.characteristic = null;
    });

    this.device = device;
    this.characteristic = writableChar;

    return device.name || 'Printer Thermal BT';
  }

  disconnect(): void {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.characteristic = null;
  }

  private formatRupiahPlain(val: number): string {
    return 'Rp' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val);
  }

  private padRow(left: string, right: string, width: number = 32): string {
    const cleanLeft = left.slice(0, Math.max(1, width - right.length - 1));
    const spaces = Math.max(1, width - cleanLeft.length - right.length);
    return cleanLeft + ' '.repeat(spaces) + right;
  }

  private buildEscPosBytes(
    transaction: Transaction,
    items: TransactionItem[],
    profile?: StoreProfile
  ): Uint8Array {
    const encoder = new TextEncoder();
    const chunks: number[] = [];

    const pushBytes = (...bytes: number[]) => chunks.push(...bytes);
    const pushText = (text: string) => {
      const encoded = encoder.encode(text);
      for (let i = 0; i < encoded.length; i++) {
        chunks.push(encoded[i]);
      }
    };

    const storeName = (profile?.storeName || 'KRISCAFE').toUpperCase();
    const storeAddress = profile?.storeAddress || 'Kantin Sentral';
    const storePhone = profile?.storePhone || '081234567890';
    const receiptFooter = profile?.receiptFooter || 'Terima kasih atas kunjungannya!';
    const divider = '--------------------------------\n';

    // ESC @ (Reset), Center
    pushBytes(0x1b, 0x40);
    pushBytes(0x1b, 0x61, 0x01); // Center
    pushBytes(0x1d, 0x21, 0x11); // Double size
    pushText(`${storeName}\n`);
    pushBytes(0x1d, 0x21, 0x00); // Normal size
    pushText(`${storeAddress}\n`);
    pushText(`Telp: ${storePhone}\n`);

    // Left align
    pushBytes(0x1b, 0x61, 0x00);
    pushText(divider);
    pushText(this.padRow('Invoice:', transaction.invoice_number) + '\n');
    pushText(
      this.padRow(
        'Waktu:',
        new Date(transaction.created_at).toLocaleString('id-ID', {
          dateStyle: 'short',
          timeStyle: 'short'
        })
      ) + '\n'
    );
    pushText(this.padRow('Kasir:', transaction.cashier_name) + '\n');
    pushText(
      this.padRow(
        'Tipe:',
        transaction.order_type === 'DINE_IN'
          ? `Dine-In (Meja ${transaction.table_number || '-'})`
          : 'Takeaway'
      ) + '\n'
    );
    pushText(divider);

    for (const item of items) {
      const left = `${item.quantity}x ${item.menu_name}`;
      const right = this.formatRupiahPlain(item.item_subtotal);
      pushText(this.padRow(left, right) + '\n');
      if (item.notes) {
        pushText(`  > ${item.notes}\n`);
      }
    }

    pushText(divider);
    if (transaction.discount > 0) {
      pushText(this.padRow('Subtotal', this.formatRupiahPlain(transaction.subtotal)) + '\n');
      pushText(this.padRow('Diskon', `-${this.formatRupiahPlain(transaction.discount)}`) + '\n');
    }

    pushBytes(0x1b, 0x45, 0x01); // Bold on
    pushText(this.padRow('TOTAL', this.formatRupiahPlain(transaction.total)) + '\n');
    pushBytes(0x1b, 0x45, 0x00); // Bold off

    pushText(this.padRow(`Bayar (${transaction.payment_method})`, this.formatRupiahPlain(transaction.amount_paid)) + '\n');
    pushText(this.padRow('KEMBALIAN', this.formatRupiahPlain(transaction.change_due)) + '\n');
    pushText(divider);

    pushBytes(0x1b, 0x61, 0x01); // Center
    pushText(`${receiptFooter}\n`);
    pushText('Selamat menikmati hidangan kami.\n\n\n\n');

    return new Uint8Array(chunks);
  }

  async printReceipt(
    transaction: Transaction,
    items: TransactionItem[],
    profile?: StoreProfile
  ): Promise<void> {
    if (!this.isConnected() || !this.characteristic) {
      throw new Error('Printer Bluetooth belum terhubung.');
    }

    const data = this.buildEscPosBytes(transaction, items, profile);
    const chunkSize = 20; // Aman untuk MTU BLE standar

    for (let offset = 0; offset < data.length; offset += chunkSize) {
      const slice = data.slice(offset, offset + chunkSize);
      if (this.characteristic.properties.writeWithoutResponse && this.characteristic.writeValueWithoutResponse) {
        await this.characteristic.writeValueWithoutResponse(slice);
      } else {
        await this.characteristic.writeValue(slice);
      }
    }
  }
}

export const bluetoothPrinterService = new BluetoothPrinterService();
