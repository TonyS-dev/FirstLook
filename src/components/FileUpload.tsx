import { useRef, useState, type ChangeEvent } from 'react';
import { Button } from './ui/button';
import { Notice } from './Notice';
import { parseCSV } from '../lib/csvParser';
import type { ParsedRow } from '../types';

type FileUploadProps = {
  onParsed: (rows: ParsedRow[]) => void;
};

// Wiring only: reads the file, hands parsed rows upward. No analysis logic
// here (architecture.md's Component responsibilities), parseCSV itself
// makes no assumption about the column set (Task 2).
export function FileUpload({ onParsed }: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setError(null);

    // Fast, cheap first check on the file name: catches the common "picked
    // the wrong file" case immediately, before even reading its content.
    // It's not authoritative on its own (a renamed file passes this and
    // still fails parseCSV's content check below), so both checks stay:
    // this one for a quick, clear message, the content one as the real
    // guarantee.
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please upload a valid .csv file.');
      return;
    }

    try {
      const text = await file.text();
      onParsed(parseCSV(text));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read this file.');
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleChange} />
      <Button className="rounded-none" onClick={() => inputRef.current?.click()}>
        Upload CSV
      </Button>
      {error && <Notice tone="destructive">{error}</Notice>}
    </div>
  );
}
