import { onMounted, ref } from 'vue';

export function useExampleData<T extends Record<string, any>>() {
  const data = ref<T[] | null>(null);

  onMounted(() => {
    fetch('http://localhost:5173/example_data.csv')
      .then((r) => r.text())
      .then((r) => (data.value = csvToArray<T>(r)));
  });

  return data;
}

export function dataGroup<T extends Record<string, any>, K extends keyof T>(input: T[], key: K) {
  const groups = new Map<T[K], T[]>();
  for (const row of input) {
    const k = row[key];
    let arr = groups.get(k);
    if (arr === undefined) {
      arr = [];
      groups.set(k, arr);
    }
    arr.push(row);
  }

  return groups;
}

function csvToArray<T extends Record<string, any>>(input: string) {
  const lines = input.trim().split('\n');
  const headerLine = lines.shift()!;
  const headers = headerLine.split(',');

  return lines.map((line) => {
    const values = line.split(',');

    if (values.length !== headers.length) {
      throw Error('values.length !== headers.length');
    }

    return headers.reduce(
      (acc, header, idx) => {
        const value = values[idx];
        acc[header] = value;
        return acc;
      },
      {} as Record<string, string>,
    );
  }) as T[];
}

const XML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

function escapeXmlText(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => XML_ESCAPE_MAP[ch]);
}

function sanitizeXmlTag(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9_.-]/g, '_') || 'field';
  return /^[a-zA-Z_]/.test(cleaned) ? cleaned : `_${cleaned}`;
}

export function toXml(input: Record<string, any>[]) {
  const headers = input.length ? Object.keys(input[0]) : [];
  const tags = headers.map(sanitizeXmlTag);

  const parts: string[] = ['<?xml version="1.0" encoding="UTF-8"?>\n<items>'];

  for (let i = 0; i < input.length; i++) {
    const row = input[i];
    parts.push('\n  <item>');
    for (let j = 0; j < headers.length; j++) {
      const tag = tags[j];
      parts.push(`<${tag}>${escapeXmlText(row[headers[j]])}</${tag}>`);
    }
    parts.push('</item>');
  }

  parts.push('\n</items>');
  return parts.join('');
}
