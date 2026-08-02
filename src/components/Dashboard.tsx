import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { KeyRound, Printer } from 'lucide-react';
import { FileUpload } from './FileUpload';
import { ApiKeyInput, type LlmProviderName } from './ApiKeyInput';
import { Button } from './ui/button';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { ExecutiveSummary } from './ExecutiveSummary';
import { FindingGroups } from './FindingGroups';
import { KickoffQuestions } from './KickoffQuestions';
import { TechnicalDetail } from './TechnicalDetail';
import { SeverityChart } from './SeverityChart';
import { detectDuplicateIdentities, detectFormatInconsistencies, detectNulls } from '../lib/analysis';
import { resolveCustomerIdColumn, resolveNameColumn, resolveNumericColumns } from '../lib/columnResolver';
import { labelColumns } from '../lib/columnLabels';
import { anthropicProvider } from '../lib/anthropicProvider';
import { geminiProvider } from '../lib/geminiProvider';
import { buildFallbackNarratives, listRequiredFindingKeys } from '../lib/llmClient';
import { getFindingSeverity, getOverallSeverity } from '../lib/findingPresentation';
import { Spinner } from './ui/spinner';
import { Notice } from './Notice';
import type { AnalysisResult, ColumnLabel, LlmResult, ParsedRow } from '../types';

type MastheadProps = {
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  provider: LlmProviderName;
  onProviderChange: (value: LlmProviderName) => void;
  onExport?: () => void;
};

// The title + tagline are the real hero: the API key control used to be a
// full-width row competing with them for attention before anything else on
// the page. Now it's a small icon that opens a popover, so the first thing
// anyone sees is the product, not a settings form. The key icon itself
// changes color once a key is entered, the only visual cue that something
// is configured without needing the field open.
function Masthead({ apiKey, onApiKeyChange, provider, onProviderChange, onExport }: MastheadProps) {
  return (
    <header className="flex items-start justify-between gap-4 border-b-2 border-secondary pb-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-6xl text-foreground">FirstLook</h1>
        <p className="font-serif text-base text-muted-foreground italic">
          An honest first read on a client's CSV, before kickoff — “Every finding computed, never guessed.”
        </p>
      </div>
      {/* Both actions hidden in print via one data-print-hide: neither the
          settings control nor the export trigger itself belongs in a
          finished PDF, only their output does. */}
      <div className="flex shrink-0 items-center gap-2" data-print-hide>
        {onExport && (
          // Neutral, not primary: Settings/the API key control is the button
          // that actually needs a reader's attention (an unset key changes
          // what the report contains), export is a secondary, always-available
          // action that shouldn't visually compete with it.
          <Button
            variant="ghost"
            size="sm"
            onClick={onExport}
            aria-label="Print report"
            className="rounded-none border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted"
          >
            <Printer className="size-3.5" />
            Print report
          </Button>
        )}
        <Popover>
          <PopoverTrigger
            className="relative flex shrink-0 cursor-pointer items-center gap-1.5 border border-primary bg-card px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-primary/10"
            aria-label="API key and provider settings"
          >
            {/* A pulsing dot, not the whole button: draws the eye to an
                unset key without making the control itself look broken or
                loading. Gone the moment a key exists. Primary here (matching
                Upload CSV), secondary lives on the header's own underline
                instead -- two buttons in two different accents read as a
                clash, a button + a decorative rule doesn't. */}
            {!apiKey && (
              <span className="absolute -top-1 -right-1 flex size-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-primary" />
              </span>
            )}
            <KeyRound className="size-3.5" style={{ color: 'var(--primary)' }} />
            Settings
          </PopoverTrigger>
          <PopoverContent align="end" className="w-96 rounded-none">
            <ApiKeyInput
              apiKey={apiKey}
              onApiKeyChange={onApiKeyChange}
              provider={provider}
              onProviderChange={onProviderChange}
            />
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <p className="pt-4 text-center font-serif text-sm text-muted-foreground italic">
      "What the code found, not what the AI guessed."
    </p>
  );
}

type AtAGlanceProps = {
  totalRows: number;
  criticalCount: number;
  warningCount: number;
};

// Fills the side rail below TechnicalDetail's compact trigger card instead
// of leaving it blank: the main column (kickoff questions, finding groups)
// runs much longer than a single small card, and a report's sidebar is a
// natural place for a quick "at a glance" fact box, same register as the
// rest of the page (hairline rule, mono label, no card chrome).
// Dots, not colored text/numbers: the same severity hues measure
// 1.06-1.31:1 as direct text on --card in light mode (see
// findingPresentation.ts), unreadable regardless of font size. A dot only
// lights up when its count is actually nonzero, so a clean file doesn't
// show an alarming red dot next to "0".
function CountRow({ label, count, severity }: { label: string; count: number; severity: 'critical' | 'warning' }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="flex items-center gap-2 text-muted-foreground">
        <span
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: count > 0 ? `var(--severity-${severity})` : 'var(--border)' }}
          aria-hidden="true"
        />
        {label}
      </dt>
      <dd className="font-medium text-foreground">{count}</dd>
    </div>
  );
}

function AtAGlance({ totalRows, criticalCount, warningCount }: AtAGlanceProps) {
  return (
    <div className="flex flex-col gap-3 border-t-2 border-accent bg-card px-5 py-4">
      <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">At a glance</span>
      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex items-center justify-between">
          <dt className="flex items-center gap-2 text-muted-foreground">
            <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--accent)' }} aria-hidden="true" />
            Rows analyzed
          </dt>
          <dd className="font-medium text-foreground">{totalRows}</dd>
        </div>
        <CountRow label="Critical findings" count={criticalCount} severity="critical" />
        <CountRow label="Warning findings" count={warningCount} severity="warning" />
      </dl>
    </div>
  );
}

// llmResult.reason is written for a developer reading logs (anthropicProvider.ts/
// geminiProvider.ts), sometimes literally the raw SDK error text (e.g. a 401
// response's JSON body). Presentation Design's "plain language, never raw
// jargon" rule applies here too, not just to findings: pattern-match the
// handful of failure shapes that actually occur and translate each to one
// short sentence, never render the raw reason string in the UI.
function friendlyLlmFailureMessage(reason: string): string {
  const lower = reason.toLowerCase();
  if (lower.includes('api key') || lower.includes('401') || lower.includes('authentication')) {
    return "That API key doesn't look valid. Double-check it and try again.";
  }
  if (lower.includes('429') || lower.includes('rate') || lower.includes('quota') || lower.includes('credit')) {
    return 'This provider is rate-limited or out of credit right now.';
  }
  if (lower.includes('model') && (lower.includes('not found') || lower.includes('404'))) {
    return 'The selected model is not available right now.';
  }
  if (lower.includes('timeout') || lower.includes('network') || lower.includes('fetch')) {
    return "Couldn't reach the AI provider right now.";
  }
  if (lower.includes('truncated')) {
    return 'This file had too many issues to summarize in one response. Try a smaller file, or one with fewer inconsistent columns.';
  }
  return "Couldn't get the plain-language read from the AI provider right now.";
}

// The only component holding real state (architecture.md): parsed rows,
// derived analysis, and the LLM call's result/loading state. Everything
// else here is orchestration; the actual checks live in analysis.ts/
// columnResolver.ts/columnLabels.ts, the narrative/severity rules live in
// llmClient.ts/findingPresentation.ts.
export function Dashboard() {
  const [rows, setRows] = useState<ParsedRow[] | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [provider, setProvider] = useState<LlmProviderName>('anthropic');
  const [llmResult, setLlmResult] = useState<LlmResult | null>(null);
  const [isLoadingInsights, setIsLoadingInsights] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const printedAtRef = useRef<HTMLParagraphElement>(null);

  // Drives the always-expanded print rendering in FindingGroups/TechnicalDetail
  // (see those files): both sit behind `isPrinting` instead of a CSS-only
  // `@media print` toggle because their collapsed content (an unmounted
  // Base UI accordion panel, a closed Dialog) doesn't exist in the DOM at
  // all until something actually renders it -- no stylesheet can reveal a
  // node that was never there. Listening at the window level, not just on
  // our own button, also covers a reader using the browser's native
  // Ctrl+P/Cmd+P instead of clicking "Print report".
  useEffect(() => {
    function handleBeforePrint() {
      setIsPrinting(true);
    }
    function handleAfterPrint() {
      setIsPrinting(false);
    }
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  // window.print() in Chrome doesn't block JS -- it fires 'beforeprint'
  // synchronously and then asks the browser to paint a print snapshot,
  // which can happen before React ever gets to commit a state update
  // from that event. Relying on the beforeprint listener alone printed
  // the *previous* DOM: collapsed accordion, visible API-key notice,
  // still there in the snapshot. flushSync forces the isPrinting commit
  // to actually land before print() is called, closing that race for the
  // one path we control (the button); the window listener below still
  // covers native Ctrl+P, where there's no click to flushSync around.
  // Same reasoning as the ref write for the date: don't trust an async
  // state update to land before a synchronous browser API reads the DOM.
  function handleExport() {
    if (printedAtRef.current) {
      printedAtRef.current.textContent = `Generated ${new Date().toLocaleString()}`;
    }
    flushSync(() => {
      setIsPrinting(true);
    });
    window.print();
  }

  const analysis = useMemo(() => {
    if (!rows || rows.length === 0) {
      return null;
    }
    const headers = Object.keys(rows[0]);
    const analysisResult: AnalysisResult = {
      nulls: detectNulls(rows),
      duplicates: detectDuplicateIdentities(rows, resolveNameColumn(headers), resolveCustomerIdColumn(headers)),
      formats: detectFormatInconsistencies(rows),
    };
    const columnLabels: ColumnLabel[] = labelColumns(headers);
    const numericColumns = new Set(resolveNumericColumns(rows));
    return { analysisResult, columnLabels, numericColumns };
  }, [rows]);

  useEffect(() => {
    if (!analysis || apiKey.trim() === '') {
      setLlmResult(null);
      return;
    }

    let cancelled = false;
    // Clear any previous attempt's result immediately, not just when this
    // one resolves: otherwise a stale error notice (or stale insights) from
    // the last attempt stays on screen the whole time this one is loading,
    // which reads as "it's failing and retrying at once."
    setLlmResult(null);
    setIsLoadingInsights(true);
    const providerImpl = provider === 'anthropic' ? anthropicProvider : geminiProvider;
    // Same severity rule the UI badges use (getFindingSeverity), computed
    // here rather than left for the LLM to guess: consultantTakeaway's
    // "start here" suggestion has to agree with what the user already sees
    // on screen, not invent its own notion of what's serious.
    const criticalFindingKeys = listRequiredFindingKeys(analysis.analysisResult).filter(
      (key) => getFindingSeverity(key, analysis.numericColumns) === 'critical',
    );

    providerImpl
      .getInsights(apiKey, analysis.analysisResult, analysis.columnLabels, criticalFindingKeys)
      .then((result) => {
        if (!cancelled) {
          setLlmResult(result);
          setIsLoadingInsights(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [analysis, apiKey, provider]);

  if (!analysis) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="mx-auto flex max-w-4xl flex-col gap-6">
          <Masthead apiKey={apiKey} onApiKeyChange={setApiKey} provider={provider} onProviderChange={setProvider} />
          <div className="flex flex-col gap-2">
            <FileUpload onParsed={setRows} />
            {/* Said before upload, not after: waiting through an analysis
                only to discover there's no plain-language layer reads
                worse than knowing upfront and deciding to add a key or
                not. Stays in the layout (invisible, not unmounted) once a
                key is typed, so this centered screen doesn't jump as its
                own height changes out from under it. */}
            <div className={apiKey.trim() ? 'invisible' : ''}>
              <Notice tone="warning">
                No API key set. You'll get computed findings without the client-ready summary.
              </Notice>
            </div>
          </div>
          <Footer />
        </div>
      </div>
    );
  }

  const { analysisResult, columnLabels, numericColumns } = analysis;
  const narratives =
    llmResult?.status === 'ok'
      ? llmResult.insights.findingNarratives
      : buildFallbackNarratives(analysisResult, columnLabels);
  const verdict =
    llmResult?.status === 'ok'
      ? llmResult.insights.verdict
      : narratives.length === 0
        ? 'Your data looks clean, no issues found.'
        : `We found ${narratives.length} issue${narratives.length === 1 ? '' : 's'} in your data. Review them below.`;
  const kickoffGroups = llmResult?.status === 'ok' ? llmResult.insights.kickoffQuestionGroups : [];
  const consultantTakeaway = llmResult?.status === 'ok' ? llmResult.insights.consultantTakeaway : null;
  const overallSeverity = getOverallSeverity(analysisResult, numericColumns);
  // Only surface a failure when a key was actually supplied and used: an
  // empty apiKey is the expected "haven't tried yet" state, not an error,
  // and showing this instead of the fallback narratives would misread as
  // "the assessment below is untrustworthy" when it's the same deterministic
  // findings either way, just without the LLM's narrative layer.
  const llmFailureReason =
    llmResult?.status === 'fallback' && apiKey.trim() !== '' ? llmResult.reason : null;
  // The other side of the same "haven't tried yet" state above: nobody
  // tells the user a richer report exists if they simply never open
  // Settings. Disappears the moment they type a key, same as the failure
  // notice disappears once a new attempt starts.
  const noApiKeyYet = apiKey.trim() === '' && !isLoadingInsights;
  const criticalCount = narratives.filter((n) => getFindingSeverity(n, numericColumns) === 'critical').length;
  const warningCount = narratives.length - criticalCount;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6 pb-24">
      <Masthead
        apiKey={apiKey}
        onApiKeyChange={setApiKey}
        provider={provider}
        onProviderChange={setProvider}
        onExport={handleExport}
      />
      {/* Empty until handleExport writes into it; only ever seen in print,
          so the empty state is invisible on screen either way. */}
      <p ref={printedAtRef} className="hidden font-mono text-xs text-muted-foreground print:block" />
      {/* Same Notice box as the failure/no-key states it can be replaced
          by, not a bare <p>: a plain text row is shorter than a bordered
          Notice, so the page's height (and everything below it) jumped
          the instant loading finished and a Notice took its place. */}
      {/* App-state banners (loading, LLM fallback reason, no-key nudge):
          none of these describe the assessment itself, so none belong in
          the printed report. */}
      {isLoadingInsights && (
        <div data-print-hide>
          <Notice>
            <span className="flex items-center gap-2">
              <Spinner /> Getting your client-ready summary...
            </span>
          </Notice>
        </div>
      )}
      {llmFailureReason && !isLoadingInsights && (
        <div data-print-hide>
          <Notice>{friendlyLlmFailureMessage(llmFailureReason)} The computed findings below are unaffected.</Notice>
        </div>
      )}
      {noApiKeyYet && (
        <div data-print-hide>
          <Notice tone="warning">
            You're seeing the computed findings only. Add an API key in Settings above for a client-ready summary and
            kickoff questions.
          </Notice>
        </div>
      )}
      {/* TechnicalDetail starts in the same row as ExecutiveSummary, not
          further down next to the finding groups: that verdict banner
          never fills the full width on its own, so starting the side rail
          there instead uses the whitespace next to it rather than leaving
          it blank until the finding groups begin. Once the LLM report
          exists, kickoff questions are the most immediately useful next
          thing to see, so they sit ahead of the findings themselves;
          KickoffQuestions renders null on its own when there's nothing to
          show, so this ordering costs nothing on the fallback path. */}
      {/* data-print-stack/data-print-static: `position: sticky` and a
          two-column grid have no sensible meaning once content is sliced
          into printed pages -- Chrome's print engine still tries to honor
          "stuck to the viewport" per page, which produced blank pages and
          overlapping text instead of a plain flowing document. Both are
          forced back to normal flow for print (see index.css). */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px] lg:items-start" data-print-stack>
        <div className="flex flex-col gap-6">
          <ExecutiveSummary verdict={verdict} severity={overallSeverity} consultantTakeaway={consultantTakeaway} />
          <KickoffQuestions groups={kickoffGroups} />
          <FindingGroups
            narratives={narratives}
            analysisResult={analysisResult}
            columnLabels={columnLabels}
            numericColumns={numericColumns}
            isPrinting={isPrinting}
          />
        </div>
        <div className="flex flex-col gap-6 lg:sticky lg:top-6" data-print-static>
          <TechnicalDetail analysisResult={analysisResult} columnLabels={columnLabels} isPrinting={isPrinting} />
          <AtAGlance
            totalRows={analysisResult.nulls.totalRows}
            criticalCount={criticalCount}
            warningCount={warningCount}
          />
          <SeverityChart narratives={narratives} numericColumns={numericColumns} />
        </div>
      </div>
      <Footer />
    </div>
  );
}
