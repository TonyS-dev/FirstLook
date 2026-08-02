import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

export type LlmProviderName = 'anthropic' | 'gemini';

const PROVIDER_LABEL: Record<LlmProviderName, string> = {
  anthropic: 'Anthropic',
  gemini: 'Gemini',
};

type ApiKeyInputProps = {
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  provider: LlmProviderName;
  onProviderChange: (value: LlmProviderName) => void;
};

const LABEL_CLASS = 'text-xs font-medium tracking-wider text-muted-foreground uppercase';
// Only the corner radius changes (matches the sharp-edged report below).
// Border, background, and padding stay: stripping those earlier removed
// enough visual weight that the provider dropdown stopped reading as a
// clickable control at all.
const FIELD_CLASS = 'rounded-none';

// Never persisted beyond in-memory React state (no localStorage/
// sessionStorage/cookies), but the key still travels client-side to
// whichever provider is selected and is visible in devtools' network tab:
// a known gap, not something this component can fix, documented in
// README's "known gaps" (Task 8). Provider choice was hardcoded to Claude
// in Task 6; this is where the user picks instead.
export function ApiKeyInput({ apiKey, onApiKeyChange, provider, onProviderChange }: ApiKeyInputProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="api-key" className={LABEL_CLASS}>
            API key
          </Label>
          <Input
            id="api-key"
            type="password"
            autoComplete="off"
            placeholder="sk-ant-... or AIza..."
            value={apiKey}
            onChange={(event) => onApiKeyChange(event.target.value)}
            className={FIELD_CLASS}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="provider" className={LABEL_CLASS}>
            Provider
          </Label>
          <Select value={provider} onValueChange={(value) => onProviderChange(value as LlmProviderName)}>
            <SelectTrigger id="provider" className={`w-36 ${FIELD_CLASS}`}>
              {/* SelectValue shows the raw `value` ("anthropic") once
                  closed unless told otherwise, mismatching the Title
                  Case shown in the open list. */}
              <SelectValue>{(value: LlmProviderName) => PROVIDER_LABEL[value]}</SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-none border border-border shadow-none ring-0">
              {(Object.keys(PROVIDER_LABEL) as LlmProviderName[]).map((value) => (
                <SelectItem key={value} value={value} className="rounded-none focus:bg-accent focus:text-accent-foreground">
                  {PROVIDER_LABEL[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Optional: adds a client-ready summary and kickoff questions on top of the computed findings below, which
        work either way.
      </p>
    </div>
  );
}
