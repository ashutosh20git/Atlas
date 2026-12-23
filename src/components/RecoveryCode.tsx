'use client';

import { useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function RecoveryCode({ code, onDone }: { code: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const text = useRef<HTMLElement>(null);
  async function copy() {
    try { await navigator.clipboard.writeText(code); }
    catch {
      // Selecting the code lets the older copy command work, or the reader copy it by hand.
      getSelection()?.selectAllChildren(text.current!);
      if (!document.execCommand('copy')) { setBlocked(true); return; }
    }
    setBlocked(false); setCopied(true);
  }
  return <div className="recovery"><p>This code is the only way to reset your password. Keep it somewhere safe. It is shown once.</p>
    <code ref={text}>{code}</code>
    {blocked && <p className="form-error" role="alert">This browser blocked copying. The code is selected, so copy it yourself or write it down.</p>}
    <button type="button" className="secondary-button full" onClick={() => void copy()}>{copied ? <Check size={17}/> : <Copy size={17}/>} {copied ? 'Copied' : 'Copy code'}</button>
    <button type="button" className="primary-button full" onClick={onDone}>I saved it</button></div>;
}
