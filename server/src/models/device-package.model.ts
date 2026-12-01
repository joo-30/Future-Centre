import mongoose, { Schema } from 'mongoose';
import { schemaOptions } from './options.js';

export interface DevicePackageRecord {
  id: string;
  name: string;
  deviceType: string;
  defaultPrice: number;
  defaultSessions: number;
  description: string;
  active: boolean;
}

const devicePackageSchema = new Schema<DevicePackageRecord>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    deviceType: { type: String, default: '' },
    defaultPrice: { type: Number, default: 0 },
    defaultSessions: { type: Number, default: 0 },
    description: { type: String, default: '' },
    active: { type: Boolean, default: true },
  },
  schemaOptions,
);

export const DevicePackageModel = mongoose.model<DevicePackageRecord>(
  'DevicePackage',
  devicePackageSchema,
);

export async function ensureDefaultDevicePackages() {
  const count = await DevicePackageModel.countDocuments();
  if (count > 0) return;

  const defaults = [
    {
      id: 'german-device',
      name: 'الجهاز الألماني (تفتيت ونحت مكثف)',
      deviceType: 'تفتيت دهون وتجميد متطور',
      defaultPrice: 5500,
      defaultSessions: 5,
      description: 'جلسات التفتيت والنحت بأحدث تقنية ألمانية للمناطق العنيدة مع شد الأنسجة.',
      active: true,
    },
    {
      id: 'spanish-device',
      name: 'الجهاز الإسباني (كافيتيشن وشد ترهلات)',
      deviceType: 'كافيتيشن وموجات صوتية',
      defaultPrice: 4000,
      defaultSessions: 5,
      description: 'جلسات الموجات الصوتية الإسبانية لتفتيت الدهون الموضعية وتنسيق القوام.',
      active: true,
    },
    {
      id: 'cryo-ice-system',
      name: 'كرايو تجميد الدهون الموضعية (Cryo)',
      deviceType: 'تجميد دهون متطور',
      defaultPrice: 3500,
      defaultSessions: 4,
      description: 'تجميد وتكسير الخلايا الدهنية بالتبريد مع تصريف لمفاوي.',
      active: true,
    },
  ];

  for (const pkg of defaults) {
    await DevicePackageModel.updateOne({ id: pkg.id }, { $set: pkg }, { upsert: true });
  }
}
