import { Alert, Share } from 'react-native';

function escapeCsvCell(val: unknown): string {
  const s = val == null ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function exportCsvReport(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>,
): Promise<void> {
  if (!rows.length) {
    Alert.alert('Nothing to Export', 'There are no records in the current view to export.');
    return;
  }
  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
  try {
    await Share.share({
      title: `${filename}.csv`,
      message: csv,
    });
  } catch (e: any) {
    Alert.alert('Export Error', e?.message || 'Unable to open share sheet.');
  }
}
