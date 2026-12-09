import { useEffect, useRef, useState } from 'react';
import { announceCopied } from './a11y';

/**
 * Copy-to-clipboard for the copy chips. Returns the value copied in the last two seconds
 * (its chip shows a check, and the shared live region says so) and the copy action.
 */
export const useCopyToClipboard = () => {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => announceCopied(copiedValue), [copiedValue]);

  const copyToClipboard = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // No clipboard permission (or an insecure context): copy through a temporary textarea
      const textArea = document.createElement('textarea');
      textArea.value = value;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    }
    setCopiedValue(value);
    // A second copy restarts the two seconds, so the first one's timer cannot clear its check
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiedValue(null), 2000);
  };

  return [copiedValue, copyToClipboard] as const;
};
