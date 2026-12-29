import React from 'react';
import {
  Calendar,
  CheckSquare,
  DollarSign,
  Globe,
  Hash,
  Link2,
  List,
  Mail,
  Type,
} from 'lucide-react';
import type { CellValue, ColumnDataType } from '../types/mathesar';

interface DataTypeIconProps {
  type: ColumnDataType | 'array';
  isForeignKey?: boolean;
  className?: string;
}

export const DataTypeIcon: React.FC<DataTypeIconProps> = ({
  type,
  isForeignKey = false,
  className = 'w-3.5 h-3.5',
}) => {
  if (isForeignKey) {
    return <Link2 className={`${className} text-[#b65a9a] shrink-0`} aria-hidden="true" />;
  }
  switch (type) {
    case 'integer':
    case 'numeric':
      return <Hash className={`${className} text-[var(--ms-fg-subtle)] shrink-0`} aria-hidden="true" />;
    case 'money':
      return <DollarSign className={`${className} text-[var(--ms-fg-subtle)] shrink-0`} aria-hidden="true" />;
    case 'date':
    case 'timestamp':
      return <Calendar className={`${className} text-[#b86d64] shrink-0`} aria-hidden="true" />;
    case 'email':
      return <Mail className={`${className} text-[#b86d64] shrink-0`} aria-hidden="true" />;
    case 'uri':
      return <Globe className={`${className} text-[#5380b6] shrink-0`} aria-hidden="true" />;
    case 'boolean':
      return <CheckSquare className={`${className} text-[var(--ms-fg-subtle)] shrink-0`} aria-hidden="true" />;
    case 'array':
      return <List className={`${className} text-[var(--ms-fg-subtle)] shrink-0`} aria-hidden="true" />;
    case 'text':
    default:
      return <Type className={`${className} text-[#b86d64] shrink-0`} aria-hidden="true" />;
  }
};

export function formatCellValue(value: CellValue, type: ColumnDataType): string {
  if (value === null || value === undefined) return '';
  if (type === 'money' && typeof value === 'number') {
    return `$${value.toFixed(2)}`;
  }
  if (type === 'boolean') {
    return value ? 'true' : 'false';
  }
  return String(value);
}

export const ALL_COLUMN_TYPES: { value: ColumnDataType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'integer', label: 'Integer' },
  { value: 'numeric', label: 'Decimal Number' },
  { value: 'money', label: 'Money' },
  { value: 'date', label: 'Date' },
  { value: 'timestamp', label: 'Date & Time' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'email', label: 'Email' },
  { value: 'uri', label: 'URL / URI' },
];
