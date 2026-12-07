import { db } from '../kriscafe-db';
import type { Category } from '../../types/database';

export const categoryRepository = {
  async getAll(): Promise<Category[]> {
    return await db.categories
      .orderBy('display_order')
      .toArray();
  },

  async getById(id: string): Promise<Category | undefined> {
    return await db.categories.get(id);
  }
};

export interface StoreProfile {
  storeName: string;
  storeTagline: string;
  storeAddress: string;
  storePhone: string;
  receiptFooter: string;
  qrisImage: string;
}

export const DEFAULT_STORE_PROFILE: StoreProfile = {
  storeName: 'KrisCafe',
  storeTagline: 'Kantin & Cafe Sederhana',
  storeAddress: 'Kantin Sentral Lt. 1, Blok B-08',
  storePhone: '081234567890',
  receiptFooter: 'Terima kasih atas kunjungannya!',
  qrisImage: ''
};

export const settingsRepository = {
  async getAll(): Promise<Record<string, string>> {
    const list = await db.settings.toArray();
    return list.reduce((acc, curr) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {} as Record<string, string>);
  },

  async get(key: string, defaultValue: string = ''): Promise<string> {
    const item = await db.settings.get(key);
    return item ? item.value : defaultValue;
  },

  async set(key: string, value: string): Promise<void> {
    await db.settings.put({ key, value });
  },

  async getStoreProfile(): Promise<StoreProfile> {
    const all = await this.getAll();
    return {
      storeName: all.store_name || DEFAULT_STORE_PROFILE.storeName,
      storeTagline: all.store_tagline || DEFAULT_STORE_PROFILE.storeTagline,
      storeAddress: all.store_address || DEFAULT_STORE_PROFILE.storeAddress,
      storePhone: all.store_phone || DEFAULT_STORE_PROFILE.storePhone,
      receiptFooter: all.receipt_footer || DEFAULT_STORE_PROFILE.receiptFooter,
      qrisImage: all.qris_image || ''
    };
  }
};
