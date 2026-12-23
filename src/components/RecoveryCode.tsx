'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function RecoveryCode({ code, onDone }: { code: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return <div className="recovery"><p>This code is the only way to reset your password. Keep it somewhere safe. It is shown once.</p>
    <code>{code}</code>
    <button type="button" className="secondary-button full" onClick={() => { void navigator.clipboard.writeText(code).then(() => setCopied(true)).catch(() => {}); }}>{copied ? <Check size={17}/> : <Copy size={17}/>} {copied ? 'Copied' : 'Copy code'}</button>
    <button type="button" className="primary-button full" onClick={onDone}>I saved it</button></div>;
}
