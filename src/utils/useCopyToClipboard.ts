import { useEffect, useState } from 'react';
import { announceCopied } from './a11y';

/**
 * Copy-to-clipboard for the copy pills. Returns the value copied in the last two seconds
 * (the pill shows "Copied!" for it, and the shared live region says so) and the copy action.
 */
export const useCopyToClipboard = () => {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);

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
    setTimeout(() => setCopiedValue(null), 2000);
  };

  return [copiedValue, copyToClipboard] as const;
};
